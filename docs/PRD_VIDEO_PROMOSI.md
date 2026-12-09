# PRD Video Promosi — Catatanku ID (Remotion)

## 1. Tujuan & Konsep
Membuat video promosi berdurasi **30 detik** untuk memperkenalkan aplikasi **Catatanku ID** kepada mahasiswa dan pekerja muda (khususnya audiens cewek) dengan visual **kawaii pastel** (biru muda `#B8E0F6`, pink lembut `#FFB7D5`, krem `#FFF9E6`, putih `#FFFFFF`, garis tebal `#1E3A5F`) yang **100% serasi dengan UI asli aplikasi**.

---

## 2. Spesifikasi Teknis Remotion
- **Resolusi Utama**: `1080 × 1920` (9:16 Vertical — TikTok, Instagram Reels, YouTube Shorts)
- **Resolusi Opsional**: `1920 × 1080` (16:9 Landscape — Website / YouTube)
- **Frame Rate**: `30 fps` (Total `900 frames` untuk 30 detik)
- **Aturan Animasi**:
  - Semua animasi masuk menggunakan `spring()` (tanpa *linear interpolation*).
  - Elemen muncul bertahap (*staggered* 4–6 frame).
  - Elemen diam memiliki *micro-motion* lembut (*sin-wave breathing*).
  - Tanpa karakter emoji unicode (semua ikon memakai custom SVG bergaris tebal `#1E3A5F`).

---

## 3. Storyboard & Breakdown Adegan (30 Detik)

| Waktu | Frame | Adegan | Visual & UI yang Ditampilkan | Teks On-Screen |
| :--- | :--- | :--- | :--- | :--- |
| **0–4s** | `0–120` | **Hook** | Latar biru pastel `#eef7fc`, awan bergaris tebal, maskot kucing bertanya (`CatQuestionNotebookSvg`) | *"Uang sering habis tanpa tahu ke mana?"* |
| **4–10s** | `120–300` | **Brand Reveal** | `CatatankuAppIcon` memantul masuk dengan `spring()`, judul **Catatanku ID** | *"Kenalin, Catatanku ID. Catat keuangan < 10 detik!"* |
| **10–18s** | `300–540` | **Demo UI Asli** | Mockup HP menampilkan Beranda, klik **Catat Cepat (1x Tap)** → popup **Setujui** → popup **Berhasil** (kucing + centang hijau) | *"Sekali tap, langsung tercatat rapi!"* |
| **18–25s** | `540–750` | **Fitur Pintar** | Kartu **Dompet Saya** (BCA, GoPay, Tunai), grafik donat **Laporan**, dan notifikasi **Ringkasan Pagi (07:00 WIB)** | *"Pantau dompet, target tabungan & pengingat harian."* |
| **25–30s** | `750–900` | **Call to Action (CTA)** | Maskot kucing + es matcha (`WelcomeUserModal` style) + QR / URL | *"Yuk, mulai catat harimu! catatanku-id.pages.dev"* |

---

## 4. Aset yang Digunakan (Sudah Tersedia di Proyek)
- `CatatankuAppIcon.tsx`
- `PastelIllustrations.tsx` (`CatAvatarSvg`, `CatCoinMascotSvg`, `CatCheckmarkSvg`, `SleepingWalletSvg`, `CatQuestionNotebookSvg`, `CatPieChartEmptySvg`)
- `WelcomeUserModal.tsx` (kucing + es matcha)
- `KawaiiPopups.tsx` & `ConfirmActionModal.tsx`

---

## 5. Naskah Narasi (Voiceover Script — 30 Detik)

- **0–4s (Hook)**: *"Pernah nggak sih, baru gajian atau dapat uang saku, eh tiba-tiba habis tanpa tahu ke mana?"*
- **4–10s (Brand Reveal)**: *"Kenalin, Catatanku ID! Aplikasi pencatat keuangan yang lucu, simpel, dan super cepat—catat transaksi kurang dari sepuluh detik."*
- **10–18s (Demo UI)**: *"Tinggal tap tombol catat cepat, setujui, dan langsung tersimpan rapi! Nggak ada lagi drama lupa catat pengeluaran."*
- **18–25s (Fitur Pintar)**: *"Semua dompetmu dari BCA, GoPay, sampai tunai terpantau otomatis. Lengkap sama target tabungan, laporan grafik, dan pengingat pagi tiap hari."*
- **25–30s (CTA)**: *"Yuk, seruput es matcha-mu dan mulai catat harimu dengan tenang! Coba sekarang di catatanku-id.pages.dev."*
