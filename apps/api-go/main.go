package main

import (
	"encoding/json"
	"fmt"
	"log"
	"net/http"
	"sync"
	"time"
)

type HealthResponse struct {
	Status  string `json:"status"`
	Service string `json:"service"`
	Time    string `json:"time"`
}

type FcmRegistration struct {
	Token        string `json:"token"`
	Timezone     string `json:"timezone"`
	ReminderTime string `json:"reminderTime"`
	UserName     string `json:"userName"`
	LastSentDate string `json:"lastSentDate"`
}

var (
	mu           sync.Mutex
	fcmTokens    = make(map[string]*FcmRegistration)
	lastSentDate string
)

func main() {
	go startDailyReminderScheduler()

	mux := http.NewServeMux()
	mux.HandleFunc("/health", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(HealthResponse{
			Status:  "ok",
			Service: "catatku-api-go",
			Time:    time.Now().Format(time.RFC3339),
		})
	})

	mux.HandleFunc("/api/notifications/register-token", func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost {
			http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
			return
		}
		var req FcmRegistration
		if err := json.NewDecoder(r.Body).Decode(&req); err != nil || req.Token == "" {
			http.Error(w, "Invalid payload", http.StatusBadRequest)
			return
		}
		if req.UserName == "" {
			req.UserName = "Kak"
		}
		mu.Lock()
		fcmTokens[req.Token] = &req
		mu.Unlock()
		w.WriteHeader(http.StatusNoContent)
	})

	log.Println("Catatanku ID Go API berjalan di :8080")
	if err := http.ListenAndServe(":8080", mux); err != nil {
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

		// Kirim maksimal 1x sehari pada pukul 20:00 WIB
		if local.Hour() == 20 && local.Minute() == 0 {
			mu.Lock()
			if lastSentDate != today {
				lastSentDate = today
				for token, reg := range fcmTokens {
					if reg.LastSentDate == today {
						continue
					}
					name := reg.UserName
					if name == "" {
						name = "Kak"
					}
					body := fmt.Sprintf("Udah mencatat hari ini, %s? Yuk catat pengeluaran atau pemasukanmu biar rapi.", name)
					log.Printf("[FCM Daily] Kirim ke %s: %s\n", token[:min(8, len(token))], body)
					reg.LastSentDate = today
				}
			}
			mu.Unlock()
		}
	}
}
