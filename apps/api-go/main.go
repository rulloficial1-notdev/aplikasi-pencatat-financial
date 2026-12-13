package main

import (
	"bytes"
	"crypto"
	"crypto/rand"
	"crypto/rsa"
	"crypto/sha256"
	"crypto/x509"
	"encoding/base64"
	"encoding/json"
	"encoding/pem"
	"fmt"
	"io"
	"log"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"
)

type HealthResponse struct {
	Status  string `json:"status"`
	Service string `json:"service"`
	Time    string `json:"time"`
}

type Wallet struct {
	ID      string `json:"id"`
	Name    string `json:"name"`
	Balance int64  `json:"balance"`
	Accent  string `json:"accent"`
}

type Transaction struct {
	ID         string `json:"id"`
	Title      string `json:"title"`
	Amount     int64  `json:"amount"`
	Type       string `json:"type"`
	Category   string `json:"category"`
	WalletID   string `json:"walletId"`
	ToWalletID string `json:"toWalletId,omitempty"`
	Date       string `json:"date"`
	Note       string `json:"note,omitempty"`
}

type Budget struct {
	ID       string `json:"id"`
	Category string `json:"category"`
	Limit    int64  `json:"limit"`
	Accent   string `json:"accent"`
}

type SavingsGoal struct {
	ID      string `json:"id"`
	Name    string `json:"name"`
	Target  int64  `json:"target"`
	Current int64  `json:"current"`
}

type DebtItem struct {
	ID      string `json:"id"`
	Person  string `json:"person"`
	Amount  int64  `json:"amount"`
	Kind    string `json:"kind"`
	Paid    bool   `json:"paid"`
	DueDate string `json:"dueDate"`
}

type UserFinanceState struct {
	Wallets      []Wallet      `json:"wallets"`
	Transactions []Transaction `json:"transactions"`
	Budgets      []Budget      `json:"budgets"`
	Goals        []SavingsGoal `json:"goals"`
	Debts        []DebtItem    `json:"debts"`
	UpdatedAt    int64         `json:"updatedAt"`
}

type FcmRegistration struct {
	Token        string `json:"token"`
	Timezone     string `json:"timezone"`
	ReminderTime string `json:"reminderTime"`
	UserName     string `json:"userName"`
	UserID       string `json:"userId,omitempty"`
	LastSentDate string `json:"lastSentDate"`
}

type PersistentStore struct {
	Users            map[string]*UserFinanceState `json:"users"`
	FcmTokens        map[string]*FcmRegistration  `json:"fcmTokens"`
	AdminNotifConfig map[string]any               `json:"adminNotifConfig,omitempty"`
}

var (
	mu           sync.Mutex
	store        = newEmptyStore()
	dataFilePath = resolveDataFilePath()
	lastSentDate string
)

func resolveDataFilePath() string {
	if env := strings.TrimSpace(os.Getenv("DATA_FILE")); env != "" {
		return env
	}
	return filepath.Join("data", "store.json")
}

func newEmptyStore() *PersistentStore {
	return &PersistentStore{
		Users:     make(map[string]*UserFinanceState),
		FcmTokens: make(map[string]*FcmRegistration),
	}
}

func defaultWallets() []Wallet {
	return []Wallet{
		{ID: "w-bca", Name: "BCA", Balance: 0, Accent: "sky"},
		{ID: "w-gopay", Name: "GoPay", Balance: 0, Accent: "pink"},
		{ID: "w-tunai", Name: "Tunai", Balance: 0, Accent: "slate"},
	}
}

func newUserFinanceState() *UserFinanceState {
	return &UserFinanceState{
		Wallets:      defaultWallets(),
		Transactions: []Transaction{},
		Budgets:      []Budget{},
		Goals:        []SavingsGoal{},
		Debts:        []DebtItem{},
		UpdatedAt:    0,
	}
}

func cloneUserFinanceState(src *UserFinanceState) *UserFinanceState {
	if src == nil {
		return newUserFinanceState()
	}
	dst := &UserFinanceState{
		Wallets:      append([]Wallet(nil), src.Wallets...),
		Transactions: append([]Transaction(nil), src.Transactions...),
		Budgets:      append([]Budget(nil), src.Budgets...),
		Goals:        append([]SavingsGoal(nil), src.Goals...),
		Debts:        append([]DebtItem(nil), src.Debts...),
		UpdatedAt:    src.UpdatedAt,
	}
	if dst.Wallets == nil {
		dst.Wallets = defaultWallets()
	}
	if dst.Transactions == nil {
		dst.Transactions = []Transaction{}
	}
	if dst.Budgets == nil {
		dst.Budgets = []Budget{}
	}
	if dst.Goals == nil {
		dst.Goals = []SavingsGoal{}
	}
	if dst.Debts == nil {
		dst.Debts = []DebtItem{}
	}
	return dst
}

func getOrCreateUserLocked(uid string) *UserFinanceState {
	st, ok := store.Users[uid]
	if !ok || st == nil {
		st = newUserFinanceState()
		store.Users[uid] = st
	}
	if st.Wallets == nil {
		st.Wallets = defaultWallets()
	}
	if st.Transactions == nil {
		st.Transactions = []Transaction{}
	}
	if st.Budgets == nil {
		st.Budgets = []Budget{}
	}
	if st.Goals == nil {
		st.Goals = []SavingsGoal{}
	}
	if st.Debts == nil {
		st.Debts = []DebtItem{}
	}
	return st
}

func loadStoreFromDisk() {
	raw, err := os.ReadFile(dataFilePath)
	if err != nil {
		if !os.IsNotExist(err) {
			log.Printf("Gagal membaca store %s: %v\n", dataFilePath, err)
		}
		return
	}
	var loaded PersistentStore
	if err := json.Unmarshal(raw, &loaded); err != nil {
		log.Printf("Gagal decode store %s: %v\n", dataFilePath, err)
		return
	}
	if loaded.Users == nil {
		loaded.Users = make(map[string]*UserFinanceState)
	}
	if loaded.FcmTokens == nil {
		loaded.FcmTokens = make(map[string]*FcmRegistration)
	}
	store = &loaded
}

func saveStoreLocked() error {
	if err := os.MkdirAll(filepath.Dir(dataFilePath), 0o755); err != nil {
		return err
	}
	payload, err := json.MarshalIndent(store, "", "  ")
	if err != nil {
		return err
	}
	tmpPath := dataFilePath + ".tmp"
	if err := os.WriteFile(tmpPath, payload, 0o600); err != nil {
		return err
	}
	return os.Rename(tmpPath, dataFilePath)
}

func applyTxToWallets(wallets []Wallet, tx Transaction, reverse bool) []Wallet {
	sign := int64(1)
	if reverse {
		sign = -1
	}
	out := append([]Wallet(nil), wallets...)
	for i := range out {
		switch tx.Type {
		case "income":
			if out[i].ID == tx.WalletID {
				out[i].Balance += sign * tx.Amount
			}
		case "expense":
			if out[i].ID == tx.WalletID {
				out[i].Balance -= sign * tx.Amount
			}
		case "transfer":
			if out[i].ID == tx.WalletID {
				out[i].Balance -= sign * tx.Amount
			}
			if tx.ToWalletID != "" && out[i].ID == tx.ToWalletID {
				out[i].Balance += sign * tx.Amount
			}
		}
	}
	return out
}

func extractUIDFromBearer(authHeader string) string {
	if !strings.HasPrefix(authHeader, "Bearer ") {
		return ""
	}
	token := strings.TrimSpace(strings.TrimPrefix(authHeader, "Bearer "))
	parts := strings.Split(token, ".")
	if len(parts) < 2 {
		return ""
	}
	decoded, err := base64.RawURLEncoding.DecodeString(parts[1])
	if err != nil {
		return ""
	}
	var claims map[string]any
	if err := json.Unmarshal(decoded, &claims); err != nil {
		return ""
	}
	if uid, ok := claims["user_id"].(string); ok && strings.TrimSpace(uid) != "" {
		return strings.TrimSpace(uid)
	}
	if sub, ok := claims["sub"].(string); ok && strings.TrimSpace(sub) != "" {
		return strings.TrimSpace(sub)
	}
	return ""
}

func resolveUserID(r *http.Request) string {
	if uid := extractUIDFromBearer(r.Header.Get("Authorization")); uid != "" {
		return uid
	}
	if uid := strings.TrimSpace(r.Header.Get("X-User-Id")); uid != "" {
		return uid
	}
	return ""
}

func writeJSON(w http.ResponseWriter, status int, data any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(data)
}

func writeError(w http.ResponseWriter, status int, msg string) {
	writeJSON(w, status, map[string]string{"error": msg})
}

func withCORS(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Access-Control-Allow-Origin", "*")
		w.Header().Set("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS")
		w.Header().Set("Access-Control-Allow-Headers", "Content-Type, Authorization, X-User-Id")
		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusNoContent)
			return
		}
		next.ServeHTTP(w, r)
	})
}

func decodePathID(raw string) string {
	decoded, err := url.PathUnescape(raw)
	if err != nil {
		return raw
	}
	return decoded
}

func main() {
	loadStoreFromDisk()
	go startDailyReminderScheduler()

	mux := http.NewServeMux()
	mux.HandleFunc("/health", func(w http.ResponseWriter, r *http.Request) {
		writeJSON(w, http.StatusOK, HealthResponse{
			Status:  "ok",
			Service: "catatku-api-go",
			Time:    time.Now().Format(time.RFC3339),
		})
	})

	mux.HandleFunc("/api/app/version", func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodGet {
			writeError(w, http.StatusMethodNotAllowed, "Method not allowed")
			return
		}
		versionName := strings.TrimSpace(os.Getenv("APP_LATEST_VERSION_NAME"))
		if versionName == "" {
			versionName = "2.0.5"
		}
		apkURL := strings.TrimSpace(os.Getenv("APP_LATEST_APK_URL"))
		if apkURL == "" {
			apkURL = "https://github.com/rulloficial1-notdev/aplikasi-pencatat-financial/releases/latest/download/catatanku-id-v2.0.5.apk"
		}
		writeJSON(w, http.StatusOK, map[string]any{
			"versionName": versionName,
			"versionCode": 7,
			"tagName":     "v" + versionName,
			"apkUrl":      apkURL,
			"changelog": []string{
				"Tur panduan interaktif 13 langkah lengkap dengan sorotan fitur, contoh tampilan (SS), jeda baca otomatis, dan live preview form.",
				"Fitur Isi Saldo Awal Kamu agar saldo tidak mulai dari Rp 0, serta dropdown dompet dengan ikon uang dan saldo live.",
				"Header lebih rapi (tombol Keluar dipindah ke Akun Saya) dan desain baru kartu Transaksi Terbaru.",
			},
		})
	})

	// Full user finance state sync
	mux.HandleFunc("/api/finance/state", func(w http.ResponseWriter, r *http.Request) {
		uid := resolveUserID(r)
		if uid == "" {
			writeError(w, http.StatusUnauthorized, "Identitas user tidak ditemukan.")
			return
		}
		switch r.Method {
		case http.MethodGet:
			mu.Lock()
			st := cloneUserFinanceState(getOrCreateUserLocked(uid))
			mu.Unlock()
			writeJSON(w, http.StatusOK, st)
		case http.MethodPut:
			var incoming UserFinanceState
			if err := json.NewDecoder(r.Body).Decode(&incoming); err != nil {
				writeError(w, http.StatusBadRequest, "Format data keuangan tidak valid.")
				return
			}
			if incoming.Wallets == nil {
				incoming.Wallets = defaultWallets()
			}
			if incoming.Transactions == nil {
				incoming.Transactions = []Transaction{}
			}
			if incoming.Budgets == nil {
				incoming.Budgets = []Budget{}
			}
			if incoming.Goals == nil {
				incoming.Goals = []SavingsGoal{}
			}
			if incoming.Debts == nil {
				incoming.Debts = []DebtItem{}
			}
			if incoming.UpdatedAt <= 0 {
				incoming.UpdatedAt = time.Now().UnixMilli()
			}

			mu.Lock()
			prev := cloneUserFinanceState(store.Users[uid])
			// Prevent stale empty snapshot from overwriting newer persisted records
			if prev.UpdatedAt > 0 && incoming.UpdatedAt < prev.UpdatedAt {
				mu.Unlock()
				writeJSON(w, http.StatusConflict, prev)
				return
			}
			store.Users[uid] = cloneUserFinanceState(&incoming)
			if err := saveStoreLocked(); err != nil {
				store.Users[uid] = prev
				mu.Unlock()
				writeError(w, http.StatusInternalServerError, "Gagal menulis data keuangan ke server.")
				return
			}
			saved := cloneUserFinanceState(store.Users[uid])
			mu.Unlock()
			writeJSON(w, http.StatusOK, saved)
		default:
			writeError(w, http.StatusMethodNotAllowed, "Method not allowed")
		}
	})

	// Wallets CRUD
	mux.HandleFunc("/api/wallets", func(w http.ResponseWriter, r *http.Request) {
		uid := resolveUserID(r)
		if uid == "" {
			writeError(w, http.StatusUnauthorized, "Identitas user tidak ditemukan.")
			return
		}
		switch r.Method {
		case http.MethodGet:
			mu.Lock()
			wallets := append([]Wallet(nil), getOrCreateUserLocked(uid).Wallets...)
			mu.Unlock()
			writeJSON(w, http.StatusOK, wallets)
		case http.MethodPost:
			var req Wallet
			if err := json.NewDecoder(r.Body).Decode(&req); err != nil || strings.TrimSpace(req.Name) == "" {
				writeError(w, http.StatusBadRequest, "Nama dompet wajib diisi.")
				return
			}
			if req.Balance < 0 {
				writeError(w, http.StatusBadRequest, "Saldo awal tidak valid.")
				return
			}
			mu.Lock()
			st := getOrCreateUserLocked(uid)
			prev := cloneUserFinanceState(st)
			if strings.TrimSpace(req.ID) == "" {
				req.ID = fmt.Sprintf("w-%d", time.Now().UnixMilli())
			}
			req.Name = strings.TrimSpace(req.Name)
			if req.Accent == "" {
				accents := []string{"sky", "pink", "slate"}
				req.Accent = accents[len(st.Wallets)%len(accents)]
			}
			st.Wallets = append(st.Wallets, req)
			st.UpdatedAt = time.Now().UnixMilli()
			if err := saveStoreLocked(); err != nil {
				store.Users[uid] = prev
				mu.Unlock()
				writeError(w, http.StatusInternalServerError, "Gagal menyimpan dompet ke server.")
				return
			}
			mu.Unlock()
			writeJSON(w, http.StatusCreated, req)
		default:
			writeError(w, http.StatusMethodNotAllowed, "Method not allowed")
		}
	})

	mux.HandleFunc("/api/wallets/", func(w http.ResponseWriter, r *http.Request) {
		uid := resolveUserID(r)
		if uid == "" {
			writeError(w, http.StatusUnauthorized, "Identitas user tidak ditemukan.")
			return
		}
		trimmed := strings.TrimPrefix(r.URL.Path, "/api/wallets/")
		parts := strings.Split(strings.Trim(trimmed, "/"), "/")
		if len(parts) == 0 || parts[0] == "" {
			writeError(w, http.StatusBadRequest, "ID dompet tidak valid.")
			return
		}
		walletID := decodePathID(parts[0])
		isBalanceRoute := len(parts) == 2 && parts[1] == "balance"

		if r.Method != http.MethodPatch && r.Method != http.MethodPut {
			writeError(w, http.StatusMethodNotAllowed, "Method not allowed")
			return
		}

		var body struct {
			Name    *string `json:"name"`
			Balance *int64  `json:"balance"`
		}
		if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
			writeError(w, http.StatusBadRequest, "Payload dompet tidak valid.")
			return
		}

		mu.Lock()
		st := getOrCreateUserLocked(uid)
		prev := cloneUserFinanceState(st)
		foundIdx := -1
		for i := range st.Wallets {
			if st.Wallets[i].ID == walletID {
				foundIdx = i
				break
			}
		}
		if foundIdx < 0 {
			mu.Unlock()
			writeError(w, http.StatusNotFound, "Dompet tidak ditemukan.")
			return
		}
		if isBalanceRoute {
			if body.Balance == nil {
				mu.Unlock()
				writeError(w, http.StatusBadRequest, "Nominal saldo wajib diisi.")
				return
			}
			st.Wallets[foundIdx].Balance = *body.Balance
		} else {
			if body.Name != nil && strings.TrimSpace(*body.Name) != "" {
				st.Wallets[foundIdx].Name = strings.TrimSpace(*body.Name)
			}
			if body.Balance != nil {
				st.Wallets[foundIdx].Balance = *body.Balance
			}
		}
		st.UpdatedAt = time.Now().UnixMilli()
		if err := saveStoreLocked(); err != nil {
			store.Users[uid] = prev
			mu.Unlock()
			writeError(w, http.StatusInternalServerError, "Gagal memperbarui dompet di server.")
			return
		}
		updated := st.Wallets[foundIdx]
		mu.Unlock()
		writeJSON(w, http.StatusOK, updated)
	})

	// Transactions CRUD
	mux.HandleFunc("/api/transactions", func(w http.ResponseWriter, r *http.Request) {
		uid := resolveUserID(r)
		if uid == "" {
			writeError(w, http.StatusUnauthorized, "Identitas user tidak ditemukan.")
			return
		}
		switch r.Method {
		case http.MethodGet:
			mu.Lock()
			txs := append([]Transaction(nil), getOrCreateUserLocked(uid).Transactions...)
			mu.Unlock()
			writeJSON(w, http.StatusOK, txs)
		case http.MethodPost:
			var req Transaction
			if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
				writeError(w, http.StatusBadRequest, "Data transaksi tidak valid.")
				return
			}
			if req.Amount <= 0 || strings.TrimSpace(req.WalletID) == "" {
				writeError(w, http.StatusBadRequest, "Nominal dan dompet transaksi wajib diisi.")
				return
			}
			if req.Type != "income" && req.Type != "expense" && req.Type != "transfer" {
				writeError(w, http.StatusBadRequest, "Tipe transaksi tidak valid.")
				return
			}
			if strings.TrimSpace(req.ID) == "" {
				req.ID = fmt.Sprintf("t-%d", time.Now().UnixMilli())
			}
			if strings.TrimSpace(req.Title) == "" {
				req.Title = req.Category
			}
			if strings.TrimSpace(req.Date) == "" {
				req.Date = time.Now().Format("2006-01-02")
			}

			mu.Lock()
			st := getOrCreateUserLocked(uid)
			prev := cloneUserFinanceState(st)
			// Avoid duplicate ID insertion
			filtered := make([]Transaction, 0, len(st.Transactions)+1)
			filtered = append(filtered, req)
			for _, existing := range st.Transactions {
				if existing.ID != req.ID {
					filtered = append(filtered, existing)
				}
			}
			st.Transactions = filtered
			st.Wallets = applyTxToWallets(st.Wallets, req, false)
			st.UpdatedAt = time.Now().UnixMilli()
			if err := saveStoreLocked(); err != nil {
				store.Users[uid] = prev
				mu.Unlock()
				writeError(w, http.StatusInternalServerError, "Gagal menyimpan transaksi ke server.")
				return
			}
			resp := map[string]any{
				"transaction": req,
				"wallets":     append([]Wallet(nil), st.Wallets...),
				"updatedAt":   st.UpdatedAt,
			}
			mu.Unlock()
			writeJSON(w, http.StatusCreated, resp)
		default:
			writeError(w, http.StatusMethodNotAllowed, "Method not allowed")
		}
	})

	mux.HandleFunc("/api/transactions/", func(w http.ResponseWriter, r *http.Request) {
		uid := resolveUserID(r)
		if uid == "" {
			writeError(w, http.StatusUnauthorized, "Identitas user tidak ditemukan.")
			return
		}
		txID := decodePathID(strings.Trim(strings.TrimPrefix(r.URL.Path, "/api/transactions/"), "/"))
		if txID == "" {
			writeError(w, http.StatusBadRequest, "ID transaksi tidak valid.")
			return
		}

		switch r.Method {
		case http.MethodPut, http.MethodPatch:
			var req Transaction
			if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
				writeError(w, http.StatusBadRequest, "Data ubah transaksi tidak valid.")
				return
			}
			if req.Amount <= 0 || strings.TrimSpace(req.WalletID) == "" {
				writeError(w, http.StatusBadRequest, "Nominal dan dompet transaksi wajib diisi.")
				return
			}
			req.ID = txID

			mu.Lock()
			st := getOrCreateUserLocked(uid)
			prev := cloneUserFinanceState(st)
			idx := -1
			for i := range st.Transactions {
				if st.Transactions[i].ID == txID {
					idx = i
					break
				}
			}
			if idx < 0 {
				mu.Unlock()
				writeError(w, http.StatusNotFound, "Transaksi tidak ditemukan.")
				return
			}
			oldTx := st.Transactions[idx]
			st.Wallets = applyTxToWallets(st.Wallets, oldTx, true)
			st.Transactions[idx] = req
			st.Wallets = applyTxToWallets(st.Wallets, req, false)
			st.UpdatedAt = time.Now().UnixMilli()
			if err := saveStoreLocked(); err != nil {
				store.Users[uid] = prev
				mu.Unlock()
				writeError(w, http.StatusInternalServerError, "Gagal memperbarui transaksi di server.")
				return
			}
			resp := map[string]any{
				"transaction": req,
				"wallets":     append([]Wallet(nil), st.Wallets...),
				"updatedAt":   st.UpdatedAt,
			}
			mu.Unlock()
			writeJSON(w, http.StatusOK, resp)
		case http.MethodDelete:
			mu.Lock()
			st := getOrCreateUserLocked(uid)
			prev := cloneUserFinanceState(st)
			idx := -1
			for i := range st.Transactions {
				if st.Transactions[i].ID == txID {
					idx = i
					break
				}
			}
			if idx < 0 {
				mu.Unlock()
				writeError(w, http.StatusNotFound, "Transaksi tidak ditemukan.")
				return
			}
			removed := st.Transactions[idx]
			st.Transactions = append(st.Transactions[:idx], st.Transactions[idx+1:]...)
			st.Wallets = applyTxToWallets(st.Wallets, removed, true)
			st.UpdatedAt = time.Now().UnixMilli()
			if err := saveStoreLocked(); err != nil {
				store.Users[uid] = prev
				mu.Unlock()
				writeError(w, http.StatusInternalServerError, "Gagal menghapus transaksi di server.")
				return
			}
			resp := map[string]any{
				"deletedId": txID,
				"wallets":   append([]Wallet(nil), st.Wallets...),
				"updatedAt": st.UpdatedAt,
			}
			mu.Unlock()
			writeJSON(w, http.StatusOK, resp)
		default:
			writeError(w, http.StatusMethodNotAllowed, "Method not allowed")
		}
	})

	// Budgets CRUD
	mux.HandleFunc("/api/budgets", func(w http.ResponseWriter, r *http.Request) {
		uid := resolveUserID(r)
		if uid == "" {
			writeError(w, http.StatusUnauthorized, "Identitas user tidak ditemukan.")
			return
		}
		switch r.Method {
		case http.MethodGet:
			mu.Lock()
			budgets := append([]Budget(nil), getOrCreateUserLocked(uid).Budgets...)
			mu.Unlock()
			writeJSON(w, http.StatusOK, budgets)
		case http.MethodPost:
			var req Budget
			if err := json.NewDecoder(r.Body).Decode(&req); err != nil || strings.TrimSpace(req.Category) == "" || req.Limit <= 0 {
				writeError(w, http.StatusBadRequest, "Kategori dan batas anggaran wajib diisi.")
				return
			}
			if strings.TrimSpace(req.ID) == "" {
				req.ID = fmt.Sprintf("b-%d", time.Now().UnixMilli())
			}
			if req.Accent == "" {
				req.Accent = "sky"
			}
			mu.Lock()
			st := getOrCreateUserLocked(uid)
			prev := cloneUserFinanceState(st)
			st.Budgets = append(st.Budgets, req)
			st.UpdatedAt = time.Now().UnixMilli()
			if err := saveStoreLocked(); err != nil {
				store.Users[uid] = prev
				mu.Unlock()
				writeError(w, http.StatusInternalServerError, "Gagal menyimpan anggaran ke server.")
				return
			}
			mu.Unlock()
			writeJSON(w, http.StatusCreated, req)
		default:
			writeError(w, http.StatusMethodNotAllowed, "Method not allowed")
		}
	})

	// Goals CRUD
	mux.HandleFunc("/api/goals", func(w http.ResponseWriter, r *http.Request) {
		uid := resolveUserID(r)
		if uid == "" {
			writeError(w, http.StatusUnauthorized, "Identitas user tidak ditemukan.")
			return
		}
		switch r.Method {
		case http.MethodGet:
			mu.Lock()
			goals := append([]SavingsGoal(nil), getOrCreateUserLocked(uid).Goals...)
			mu.Unlock()
			writeJSON(w, http.StatusOK, goals)
		case http.MethodPost:
			var req SavingsGoal
			if err := json.NewDecoder(r.Body).Decode(&req); err != nil || strings.TrimSpace(req.Name) == "" || req.Target <= 0 {
				writeError(w, http.StatusBadRequest, "Nama dan nominal target wajib diisi.")
				return
			}
			if strings.TrimSpace(req.ID) == "" {
				req.ID = fmt.Sprintf("g-%d", time.Now().UnixMilli())
			}
			if req.Current < 0 {
				req.Current = 0
			}
			mu.Lock()
			st := getOrCreateUserLocked(uid)
			prev := cloneUserFinanceState(st)
			st.Goals = append(st.Goals, req)
			st.UpdatedAt = time.Now().UnixMilli()
			if err := saveStoreLocked(); err != nil {
				store.Users[uid] = prev
				mu.Unlock()
				writeError(w, http.StatusInternalServerError, "Gagal menyimpan target ke server.")
				return
			}
			mu.Unlock()
			writeJSON(w, http.StatusCreated, req)
		default:
			writeError(w, http.StatusMethodNotAllowed, "Method not allowed")
		}
	})

	mux.HandleFunc("/api/goals/", func(w http.ResponseWriter, r *http.Request) {
		uid := resolveUserID(r)
		if uid == "" {
			writeError(w, http.StatusUnauthorized, "Identitas user tidak ditemukan.")
			return
		}
		trimmed := strings.Trim(strings.TrimPrefix(r.URL.Path, "/api/goals/"), "/")
		parts := strings.Split(trimmed, "/")
		if len(parts) != 2 || parts[1] != "deposit" || r.Method != http.MethodPatch {
			writeError(w, http.StatusMethodNotAllowed, "Endpoint atau method target tidak valid.")
			return
		}
		goalID := decodePathID(parts[0])
		var body struct {
			Amount int64 `json:"amount"`
		}
		if err := json.NewDecoder(r.Body).Decode(&body); err != nil || body.Amount <= 0 {
			writeError(w, http.StatusBadRequest, "Nominal setoran target tidak valid.")
			return
		}

		mu.Lock()
		st := getOrCreateUserLocked(uid)
		prev := cloneUserFinanceState(st)
		idx := -1
		for i := range st.Goals {
			if st.Goals[i].ID == goalID {
				idx = i
				break
			}
		}
		if idx < 0 {
			mu.Unlock()
			writeError(w, http.StatusNotFound, "Target tabungan tidak ditemukan.")
			return
		}
		st.Goals[idx].Current += body.Amount
		st.UpdatedAt = time.Now().UnixMilli()
		if err := saveStoreLocked(); err != nil {
			store.Users[uid] = prev
			mu.Unlock()
			writeError(w, http.StatusInternalServerError, "Gagal memperbarui setoran target di server.")
			return
		}
		updated := st.Goals[idx]
		mu.Unlock()
		writeJSON(w, http.StatusOK, updated)
	})

	// Debts CRUD
	mux.HandleFunc("/api/debts", func(w http.ResponseWriter, r *http.Request) {
		uid := resolveUserID(r)
		if uid == "" {
			writeError(w, http.StatusUnauthorized, "Identitas user tidak ditemukan.")
			return
		}
		switch r.Method {
		case http.MethodGet:
			mu.Lock()
			debts := append([]DebtItem(nil), getOrCreateUserLocked(uid).Debts...)
			mu.Unlock()
			writeJSON(w, http.StatusOK, debts)
		case http.MethodPost:
			var req DebtItem
			if err := json.NewDecoder(r.Body).Decode(&req); err != nil || strings.TrimSpace(req.Person) == "" || req.Amount <= 0 {
				writeError(w, http.StatusBadRequest, "Nama pihak dan nominal utang/piutang wajib diisi.")
				return
			}
			if strings.TrimSpace(req.ID) == "" {
				req.ID = fmt.Sprintf("d-%d", time.Now().UnixMilli())
			}
			if req.Kind != "debt" && req.Kind != "receivable" {
				req.Kind = "debt"
			}
			mu.Lock()
			st := getOrCreateUserLocked(uid)
			prev := cloneUserFinanceState(st)
			st.Debts = append(st.Debts, req)
			st.UpdatedAt = time.Now().UnixMilli()
			if err := saveStoreLocked(); err != nil {
				store.Users[uid] = prev
				mu.Unlock()
				writeError(w, http.StatusInternalServerError, "Gagal menyimpan utang/piutang ke server.")
				return
			}
			mu.Unlock()
			writeJSON(w, http.StatusCreated, req)
		default:
			writeError(w, http.StatusMethodNotAllowed, "Method not allowed")
		}
	})

	mux.HandleFunc("/api/debts/", func(w http.ResponseWriter, r *http.Request) {
		uid := resolveUserID(r)
		if uid == "" {
			writeError(w, http.StatusUnauthorized, "Identitas user tidak ditemukan.")
			return
		}
		trimmed := strings.Trim(strings.TrimPrefix(r.URL.Path, "/api/debts/"), "/")
		parts := strings.Split(trimmed, "/")
		if len(parts) != 2 || parts[1] != "status" || r.Method != http.MethodPatch {
			writeError(w, http.StatusMethodNotAllowed, "Endpoint atau method utang/piutang tidak valid.")
			return
		}
		debtID := decodePathID(parts[0])
		var body struct {
			Paid bool `json:"paid"`
		}
		if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
			writeError(w, http.StatusBadRequest, "Status pelunasan tidak valid.")
			return
		}

		mu.Lock()
		st := getOrCreateUserLocked(uid)
		prev := cloneUserFinanceState(st)
		idx := -1
		for i := range st.Debts {
			if st.Debts[i].ID == debtID {
				idx = i
				break
			}
		}
		if idx < 0 {
			mu.Unlock()
			writeError(w, http.StatusNotFound, "Catatan utang/piutang tidak ditemukan.")
			return
		}
		st.Debts[idx].Paid = body.Paid
		st.UpdatedAt = time.Now().UnixMilli()
		if err := saveStoreLocked(); err != nil {
			store.Users[uid] = prev
			mu.Unlock()
			writeError(w, http.StatusInternalServerError, "Gagal memperbarui status utang/piutang di server.")
			return
		}
		updated := st.Debts[idx]
		mu.Unlock()
		writeJSON(w, http.StatusOK, updated)
	})

	// Notifications & Admin endpoints
	mux.HandleFunc("/api/notifications/register-token", func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost {
			writeError(w, http.StatusMethodNotAllowed, "Method not allowed")
			return
		}
		var req FcmRegistration
		if err := json.NewDecoder(r.Body).Decode(&req); err != nil || req.Token == "" {
			writeError(w, http.StatusBadRequest, "Invalid payload")
			return
		}
		if req.UserName == "" {
			req.UserName = "Kak"
		}
		if uid := resolveUserID(r); uid != "" {
			req.UserID = uid
		}
		mu.Lock()
		prev := store.FcmTokens[req.Token]
		store.FcmTokens[req.Token] = &req
		if err := saveStoreLocked(); err != nil {
			if prev == nil {
				delete(store.FcmTokens, req.Token)
			} else {
				store.FcmTokens[req.Token] = prev
			}
			mu.Unlock()
			writeError(w, http.StatusInternalServerError, "Gagal menyimpan token FCM.")
			return
		}
		mu.Unlock()
		w.WriteHeader(http.StatusNoContent)
	})

	mux.HandleFunc("/api/admin/notifications/config", func(w http.ResponseWriter, r *http.Request) {
		switch r.Method {
		case http.MethodGet:
			mu.Lock()
			cfg := store.AdminNotifConfig
			mu.Unlock()
			if cfg == nil {
				w.WriteHeader(http.StatusNoContent)
				return
			}
			writeJSON(w, http.StatusOK, cfg)
		case http.MethodPut, http.MethodPost:
			var cfg map[string]any
			if err := json.NewDecoder(r.Body).Decode(&cfg); err != nil {
				writeError(w, http.StatusBadRequest, "Invalid config payload")
				return
			}
			mu.Lock()
			prev := store.AdminNotifConfig
			store.AdminNotifConfig = cfg
			if err := saveStoreLocked(); err != nil {
				store.AdminNotifConfig = prev
				mu.Unlock()
				writeError(w, http.StatusInternalServerError, "Gagal menyimpan konfigurasi notifikasi.")
				return
			}
			mu.Unlock()
			writeJSON(w, http.StatusOK, map[string]any{"status": "saved"})
		default:
			writeError(w, http.StatusMethodNotAllowed, "Method not allowed")
		}
	})

	mux.HandleFunc("/api/admin/notifications/broadcast", func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost {
			writeError(w, http.StatusMethodNotAllowed, "Method not allowed")
			return
		}
		var payload map[string]any
		if err := json.NewDecoder(r.Body).Decode(&payload); err != nil {
			writeError(w, http.StatusBadRequest, "Invalid broadcast payload")
			return
		}
		title, _ := payload["title"].(string)
		body, _ := payload["body"].(string)
		target, _ := payload["target"].(string)
		targetUserID, _ := payload["targetUserId"].(string)

		mu.Lock()
		var targetTokens []string
		for token, reg := range store.FcmTokens {
			if target == "user" && targetUserID != "" && reg.UserID != targetUserID {
				continue
			}
			targetTokens = append(targetTokens, token)
		}
		mu.Unlock()

		sentCount, failedCount, configured := dispatchFcmV1Batch(targetTokens, title, body)
		status := "queued_no_service_account"
		if configured {
			status = "sent"
		}
		log.Printf("[FCM Broadcast] status=%s target=%v title=%v tokens=%d sent=%d failed=%d\n",
			status, target, title, len(targetTokens), sentCount, failedCount)
		writeJSON(w, http.StatusOK, map[string]any{
			"status":       status,
			"activeTokens": len(targetTokens),
			"sentCount":    sentCount,
			"failedCount":  failedCount,
		})
	})

	port := strings.TrimSpace(os.Getenv("PORT"))
	if port == "" {
		port = "8080"
	}
	log.Printf("Catatanku ID Go API berjalan di :%s (store: %s)\n", port, dataFilePath)
	if err := http.ListenAndServe(":"+port, withCORS(mux)); err != nil {
		log.Fatal(err)
	}
}

func startDailyReminderScheduler() {
	wib := time.FixedZone("WIB", 7*3600)
	ticker := time.NewTicker(1 * time.Minute)
	defer ticker.Stop()

	for now := range ticker.C {
		local := now.In(wib)
		today := local.Format("2006-01-02")

		if local.Hour() == 20 && local.Minute() == 0 {
			type pendingDaily struct {
				token string
				body  string
			}
			var queue []pendingDaily

			mu.Lock()
			if lastSentDate != today {
				lastSentDate = today
				dirty := false
				for token, reg := range store.FcmTokens {
					if reg.LastSentDate == today {
						continue
					}
					name := reg.UserName
					if name == "" {
						name = "Kak"
					}
					body := fmt.Sprintf("Udah mencatat hari ini, %s? Yuk catat pengeluaran atau pemasukanmu biar rapi.", name)
					queue = append(queue, pendingDaily{token: token, body: body})
					reg.LastSentDate = today
					dirty = true
				}
				if dirty {
					_ = saveStoreLocked()
				}
			}
			mu.Unlock()

			for _, item := range queue {
				sent, _, configured := dispatchFcmV1Batch([]string{item.token}, "Pengingat Catatanku ID", item.body)
				log.Printf("[FCM Daily] token=%s configured=%v sent=%d\n", item.token[:min(8, len(item.token))], configured, sent)
			}
		}
	}
}

type firebaseServiceAccount struct {
	ProjectID   string `json:"project_id"`
	PrivateKey  string `json:"private_key"`
	ClientEmail string `json:"client_email"`
	TokenURI    string `json:"token_uri"`
}

func loadFirebaseServiceAccount() (*firebaseServiceAccount, error) {
	rawJSON := strings.TrimSpace(os.Getenv("FIREBASE_SERVICE_ACCOUNT_JSON"))
	if rawJSON == "" {
		credPath := strings.TrimSpace(os.Getenv("GOOGLE_APPLICATION_CREDENTIALS"))
		if credPath == "" {
			return nil, fmt.Errorf("no firebase service account configured")
		}
		data, err := os.ReadFile(credPath)
		if err != nil {
			return nil, err
		}
		rawJSON = string(data)
	}
	var sa firebaseServiceAccount
	if err := json.Unmarshal([]byte(rawJSON), &sa); err != nil {
		return nil, err
	}
	if sa.ProjectID == "" || sa.PrivateKey == "" || sa.ClientEmail == "" {
		return nil, fmt.Errorf("incomplete firebase service account")
	}
	if sa.TokenURI == "" {
		sa.TokenURI = "https://oauth2.googleapis.com/token"
	}
	return &sa, nil
}

func fetchFcmAccessToken(sa *firebaseServiceAccount) (string, error) {
	block, _ := pem.Decode([]byte(sa.PrivateKey))
	if block == nil {
		return "", fmt.Errorf("invalid private key PEM")
	}
	parsedKey, err := x509.ParsePKCS8PrivateKey(block.Bytes)
	if err != nil {
		return "", err
	}
	rsaKey, ok := parsedKey.(*rsa.PrivateKey)
	if !ok {
		return "", fmt.Errorf("private key is not RSA")
	}

	now := time.Now().Unix()
	headerJSON, _ := json.Marshal(map[string]string{"alg": "RS256", "typ": "JWT"})
	claimsJSON, _ := json.Marshal(map[string]any{
		"iss":   sa.ClientEmail,
		"scope": "https://www.googleapis.com/auth/firebase.messaging",
		"aud":   sa.TokenURI,
		"exp":   now + 3600,
		"iat":   now,
	})

	enc := base64.RawURLEncoding
	signingInput := enc.EncodeToString(headerJSON) + "." + enc.EncodeToString(claimsJSON)
	hash := sha256.Sum256([]byte(signingInput))
	sig, err := rsa.SignPKCS1v15(rand.Reader, rsaKey, crypto.SHA256, hash[:])
	if err != nil {
		return "", err
	}
	assertion := signingInput + "." + enc.EncodeToString(sig)

	form := url.Values{}
	form.Set("grant_type", "urn:ietf:params:oauth:grant-type:jwt-bearer")
	form.Set("assertion", assertion)

	client := &http.Client{Timeout: 10 * time.Second}
	resp, err := client.PostForm(sa.TokenURI, form)
	if err != nil {
		return "", err
	}
	defer resp.Body.Close()
	if resp.StatusCode >= 400 {
		bodyBytes, _ := io.ReadAll(resp.Body)
		return "", fmt.Errorf("oauth token error %d: %s", resp.StatusCode, string(bodyBytes))
	}
	var tok struct {
		AccessToken string `json:"access_token"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&tok); err != nil {
		return "", err
	}
	return tok.AccessToken, nil
}

func dispatchFcmV1Batch(tokens []string, title string, body string) (int, int, bool) {
	sa, err := loadFirebaseServiceAccount()
	if err != nil {
		return 0, 0, false
	}
	accessToken, err := fetchFcmAccessToken(sa)
	if err != nil {
		log.Printf("[FCM] OAuth2 token error: %v\n", err)
		return 0, len(tokens), true
	}

	if strings.TrimSpace(title) == "" {
		title = "Catatanku ID"
	}
	if strings.TrimSpace(body) == "" {
		body = "Ada pembaruan penting di Catatanku ID."
	}

	endpoint := fmt.Sprintf("https://fcm.googleapis.com/v1/projects/%s/messages:send", sa.ProjectID)
	client := &http.Client{Timeout: 10 * time.Second}
	sent := 0
	failed := 0

	for _, token := range tokens {
		msgPayload := map[string]any{
			"message": map[string]any{
				"token": token,
				"notification": map[string]string{
					"title": title,
					"body":  body,
				},
				"android": map[string]any{
					"priority": "high",
					"notification": map[string]string{
						"channel_id": "catatanku_ding_sound_v1",
						"sound":      "ding_notifikasi",
					},
				},
			},
		}
		raw, _ := json.Marshal(msgPayload)
		req, err := http.NewRequest(http.MethodPost, endpoint, bytes.NewReader(raw))
		if err != nil {
			failed++
			continue
		}
		req.Header.Set("Authorization", "Bearer "+accessToken)
		req.Header.Set("Content-Type", "application/json")
		resp, err := client.Do(req)
		if err != nil {
			failed++
			continue
		}
		_ = resp.Body.Close()
		if resp.StatusCode >= 200 && resp.StatusCode < 300 {
			sent++
		} else {
			failed++
		}
	}
	return sent, failed, true
}
