# Catatku Pastel

Aplikasi pencatat keuangan pribadi bertema **pastel (biru, putih, pink)** yang minimalis, anti-monoton, dan menggunakan ikon SVG.

## Arsitektur Monorepo
- `apps/web`: Frontend Web (**React 19 + TypeScript + Vite + Tailwind CSS**)
- `apps/api-go`: Backend API & Daily Reminder Scheduler (**Golang**)
- `apps/analytics-rust`: Service Analitik & Ekspor CSV (**Rust**)
- `apps/mobile-dart`: Struktur Aplikasi Mobile (**Flutter / Dart**)
- `firebase/`: Konfigurasi Firebase Auth & FCM Push Notification

## Menjalankan Web App
```bash
npm install
npm run dev:web
```

## Scan Struk AI (Gemini Vision + OCR offline)
Foto struk bisa langsung mengisi form Catat Transaksi (nominal, nama toko, tanggal, kategori, dompet, ringkasan item, dan lampiran foto).

- **Klien:** `apps/web/src/lib/receiptScanner.ts` (orkestrasi AI → OCR offline), `apps/web/src/lib/receiptParser.ts` (normalisasi hasil), `apps/web/src/components/ReceiptScanModal.tsx` (UI).
- **Server:** `functions/api/scan-receipt.ts` → `POST /api/scan-receipt`. Cloudflare Pages mendeteksi folder `functions/` di root repo, jadi function aktif di `/api/scan-receipt` setelah deploy (build command `npm run build:web`, output `apps/web/dist`).
- **Secret wajib:** `GEMINI_API_KEY` — `npx wrangler pages secret put GEMINI_API_KEY --project-name=catatanku-id`. Opsional: `GEMINI_MODEL` (default `gemini-2.5-flash`) dan `FIREBASE_PROJECT_ID` (default `catatanku-id`).
- **Verifikasi:** setiap request wajib membawa Firebase ID token (`Authorization: Bearer ...`) yang diverifikasi (RS256) di server, dan API key Gemini tidak pernah dikirim ke browser/APK.
- **Cadangan offline:** ML Kit Text Recognition di aplikasi Android (`CatatankuSecurityPlugin.recognizeReceiptText`). Di web offline, scan dinonaktifkan karena mesin Tesseract.js perlu diunduh.
- **Kuota:** batas scan AI per akun per hari diatur admin (default 20×) lewat **Admin Portal → Operasional → Scan Struk AI**; saat kuota habis / AI dimatikan, pengguna otomatis dialihkan ke pembaca offline.
- **Privasi:** foto hanya dikirim untuk dibaca dan tidak disimpan di server AI.

Uji cepat logika parser (tanpa browser):
```bash
npm test
```
