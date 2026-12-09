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
