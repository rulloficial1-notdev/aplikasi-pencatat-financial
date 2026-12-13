# Daftar Edge Case Catatanku ID (Audit & Mitigasi)

Dokumen ini mencatat seluruh *edge case* nyata yang ditemukan dari kode Catatanku ID (Web, PWA, Android Capacitor, Firestore Sync, Keamanan, & UI Responsif), beserta status mitigasinya pada versi **v2.0.13**.

---

## 1. Tampilan, Tema Gelap (*Dark Mode*) & Responsivitas Layar
| No | Edge Case | Dampak | Status & Lokasi Kode |
|----|-----------|--------|----------------------|
| 1 | **Navbar atas (`header`), bottom nav (`nav`), dan modal kaca (`bg-white/95`) tidak ikut gelap di Dark Mode** | Header/navigasi bawah tetap putih mencolok di mode gelap | **Diperbaiki** — aturan `.theme-dark header`, `.theme-dark nav`, `.theme-dark aside`, `.bg-white/95`, `.bg-white/90` disinkronkan dengan `#111c2e` / `#162338` di `apps/web/src/index.css`. |
| 2 | **Teks aksen pink/sky/amber gelap (`#9D174D`, `#0369A1`, `amber-900`) redup di kartu gelap & teks gelap di atas tombol biru/pink** | Kontras baca rendah / tombol sulit terbaca | **Diperbaiki** — semua token aksen dialihkan ke palet kontras AA (`#7dd3fc`, `#f9a8d4`, `#fde68a`, `#6ee7b7`) dan tombol solid (`#0369a1`, `#db2777`) di `apps/web/src/index.css`. |
| 3 | **Flash tema terang saat memuat halaman sebelum React mount** | Layar Auth/PIN sempat berkedip putih | **Diperbaiki** — `catatku_theme_v1` dibaca sinkron di `apps/web/src/main.tsx`. |
| 4 | **Header mobile meluap / wrap di layar sempit (`320px–360px`) saat tombol QRIS + Dark Mode + `?` + Lonceng + Profil tampil semua** | Nama "Catatanku ID" tertekan atau membungkus 2 baris | **Diperbaiki** — ukuran ikon (`w-4 h-4 sm:w-5 sm:h-5`), padding (`p-1.5 sm:p-2.5`), gap (`gap-1 sm:gap-2`), dan `whitespace-nowrap truncate` dirapatkan di `apps/web/src/App.tsx`. |
| 5 | **Nominal saldo panjang (`Rp 1.xxx.xxx.xxx`) pada `WalletsTab`, Home Balance Card, dan `ReportsTab`** | Angka terpotong atau menyebabkan scroll horizontal di HP kecil | **Diperbaiki** — `whitespace-nowrap` diubah menjadi `break-words` dengan `min-w-0` di `WalletsTab.tsx`, `ReportsTab.tsx`, dan `App.tsx`. |
| 6 | **Kartu Panduan (`TutorialModal`) terlalu tinggi dan menutupi UI di layar HP kecil** | Panduan menumpuk bersama preview modal Transaksi/Utang dan mendominasi layar | **Diperbaiki** — kartu diperkecil (`max-w-sm`, `max-h-[44vh]`), dot panjang diganti bar progres tipis, dan pratinjau contoh visual dilipat di tombol `Lihat contoh visual` di `apps/web/src/components/TutorialModal.tsx`. |

---

## 2. Penyimpanan Data, Foto Struk & Sinkronisasi Firestore
| No | Edge Case | Dampak | Status & Lokasi Kode |
|----|-----------|--------|----------------------|
| 7 | **Batas dokumen Firestore 1 MiB (1.048.576 byte) saat pengguna melampirkan banyak foto struk (`receiptImage`) atau ribuan transaksi** | `setDoc(doc(db, 'user_finance', userId))` akan gagal jika total dokumen >= 1 MiB | **Dimitigasi sebagian** — kompresi foto diperketat (`maxSide: 540px`, JPEG `0.58`) + penjaga `estimateSnapshotBytes(...) <= 850 KB` sebelum menyimpan struk baru di `App.tsx`. *Rencana lanjutan*: pindahkan struk ke subkoleksi `receipts` atau Firebase Storage. |
| 8 | **Penggandaan kuota `localStorage` karena legacy mirror (`catatku_transactions_v2`) menyalin `receiptImage` base64** | Risiko `QuotaExceededError` di WebView Android / Safari lebih cepat terjadi | **Diperbaiki** — `saveLocalFinanceSnapshot` di `apps/web/src/lib/financeSync.ts` menghapus field `receiptImage` saat menulis ke key legacy `catatku_transactions_v2`, sementara key utama `catatku_finance_state_v4_*` tetap utuh. |
| 9 | **Konflik edit offline antara 2 perangkat secara bersamaan** | Perangkat yang sinkron belakangan dapat menimpa transaksi perangkat lain | **Diperbaiki** — `mergeFinanceSnapshots` di `financeMath.ts` + `financeSync.ts` menggabungkan catatan unik per ID dari kedua perangkat dan merekonsiliasi saldo dompet. *(Catatan: jika **item ID yang sama persis** diedit di dua HP secara offline bersamaan, versi dengan `updatedAt` lebih baru yang dipakai.)* |
| 10 | **Perubahan di luar offline queue seperti penghapusan item di HP A saat HP B offline** | Item yang dihapus di HP A bisa muncul lagi bila ID-nya masih tersimpan di snapshot offline HP B | **Risiko Arsitektur** — karena model sinkronisasi snapshot belum memakai *tombstone* (`deletedIds`), penghapusan lintas perangkat saat offline mengikuti aturan union. |

---

## 3. Impor CSV, Tanggal & Kalkulasi Keuangan
| No | Edge Case | Dampak | Status & Lokasi Kode |
|----|-----------|--------|----------------------|
| 11 | **Impor CSV bertipe `Transfer` tanpa kolom/format dompet tujuan (`toWalletId`)** | `applyTransactionToWallets` akan memotong dompet asal tanpa menambah dompet mana pun (uang hilang di total saldo) | **Diperbaiki** — `buildCsvBytes` mengekspor transfer dengan format `Asal -> Tujuan` dan `parseCsvTransactions` di `exportBuilders.ts` memetakan kedua dompet atau otomatis menurunkan menjadi `expense` bila tujuan tidak valid. |
| 12 | **Input rentang tanggal terbalik (`Dari` > `Sampai`) di Laporan Keuangan** | Hasil filter menjadi 0 transaksi padahal hanya terbalik pilih tanggal | **Diperbaiki** — `filterTransactionsByDateRange` di `financeMath.ts` menukar batas tanggal secara otomatis bila `startDate > endDate`. |
| 13 | **Tanggal akhir bulan transaksi rutin (misal tgl 31 Jan -> Februari)** | Bisa lompat ke Maret bila memakai penambahan bulan JS mentah | **Sudah ditangani** — `advanceRecurringDate` di `financeMath.ts` melakukan *clamping* ke hari terakhir bulan tujuan (misal `2026-01-31` -> `2026-02-28`). |
| 14 | **Karakter non-ASCII / emoji pada judul transaksi saat Ekspor PDF** | Font Type1 Helvetica bawaan PDF 1.4 dapat menggeser offset byte `xref` atau menghasilkan karakter rusak | **Diperbaiki** — `toPdfAscii` di `exportBuilders.ts` menormalisasi string menjadi ASCII aman sehingga panjang karakter = panjang byte `xref` selalu presisi. |

---

## 4. Keamanan PIN, Biometrik & Akses Kontrol
| No | Edge Case | Dampak | Status & Lokasi Kode |
|----|-----------|--------|----------------------|
| 15 | **Percobaan tebak PIN berulang tanpa batas (*brute-force*)** | Pengguna fisik yang memegang HP bisa mencoba PIN berkali-kali tanpa jeda | **Diperbaiki** — setelah 5 kali salah berturut-turut, layar `PinLockScreen.tsx` mengunci tombol submit selama 30 detik. |
| 16 | **Pengguna lupa PIN lokal pada perangkat** | Terkunci permanen kecuali hapus data aplikasi | **Diperbaiki** — tombol **Lupa PIN?** di `PinLockScreen.tsx` mereset hash PIN lokal sekaligus memaksa `signOut` akun Firebase agar wajib verifikasi login ulang. |
| 17 | **Kunci PIN berpindah aplikasi sementara (misal salin nominal dari WhatsApp/M-Banking)** | Jika dikunci 0 detik langsung, pengguna terganggu tiap pindah tab | **Diperbaiki** — Auto-lock di `App.tsx` memakai batas jeda `45 detik` di latar belakang (`visibilitychange`). |
| 18 | **PIN disimpan hanya lokal per perangkat (`localStorage`), bukan di cloud** | Saat login di HP baru atau setelah clear storage browser, kunci PIN harus disetel ulang | **Batasan Desain** — disengaja agar kehilangan perangkat lain tidak mengunci perangkat baru, namun pengguna perlu mengaktifkan ulang PIN di HP baru. |

---

## 5. Android Native, Alarm & Push Notification
| No | Edge Case | Dampak | Status & Lokasi Kode |
|----|-----------|--------|----------------------|
| 19 | **Android 12–15 membatasi `SCHEDULE_EXACT_ALARM` atau optimasi baterai vendor (Xiaomi/Oppo/Vivo/Samsung)** | Pengingat harian / utang H-1 bisa tertunda atau dibatalkan oleh Doze Mode | **Dimitigasi** — `CatatankuTtsPlugin.java` menyediakan `getNotificationDiagnostics`, `openExactAlarmSettings`, dan `openBatteryOptimizationSettings` di `NotificationSettingsModal.tsx`. |
| 20 | **Double-sound `ding` saat notifikasi native & `SuccessPopup` berjalan bersamaan di Android** | Suara `ding` berbunyi dua kali berturut-turut | **Diperbaiki** — `triggerActivityDeviceNotification` mengembalikan `{ nativeScheduled }`; `SuccessPopup` menonaktifkan suara web bila kanal `CHANNEL_DING_SOUND` Android sudah menjadwalkan bunyi. |
| 21 | **Push FCM broadcast dari Admin saat APK dimatikan total (*force close*)** | Listener Firestore tidak aktif ketika proses APK mati total | **Ketergantungan Backend** — `apps/api-go/main.go` sudah dilengkapi pengirim **FCM HTTP v1**, namun membutuhkan server Go berjalan aktif dengan kredensial `FIREBASE_SERVICE_ACCOUNT_JSON` / `GOOGLE_APPLICATION_CREDENTIALS` dan `VITE_API_URL` terisi. |
| 22 | **Service Worker offline Web menahan update QRIS / Maintenance Admin jika salah strategi cache** | Pengguna web melihat status maintenance atau QRIS versi lama | **Diperbaiki** — `apps/web/public/firebase-messaging-sw.js` memakai strategi **Network-First** untuk HTML/navigasi dan tidak pernah meng-cache `/api/` atau request lintas domain (Firestore). |
