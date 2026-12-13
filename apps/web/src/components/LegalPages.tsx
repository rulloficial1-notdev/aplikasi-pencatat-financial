import { ArrowLeft, FileText, ShieldCheck } from 'lucide-react';
import { CatAvatarSvg } from './PastelIllustrations';

function LegalShell({
  badge,
  title,
  updatedAt,
  icon,
  children,
}: {
  badge: string;
  title: string;
  updatedAt: string;
  icon: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen w-full overflow-x-hidden bg-[#eef7fc] text-[#1E3A5F] py-6 px-4">
      <div className="max-w-2xl mx-auto space-y-4">
        <a
          href="/"
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white border-2 border-[#1E3A5F] shadow-[0_2px_0_#1E3A5F] text-xs font-extrabold text-[#1E3A5F] hover:bg-[#EBF5FF] transition"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Kembali ke Catatanku ID
        </a>

        <article className="bg-white rounded-3xl p-5 sm:p-7 border-2 border-[#1E3A5F] shadow-[0_6px_0_#1E3A5F] space-y-5">
          <div className="flex items-start justify-between gap-3 pb-4 border-b border-sky-100">
            <div className="space-y-1">
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#FFF0F6] border border-[#FFB7D5] text-[10px] font-extrabold text-[#9D174D]">
                {icon}
                {badge}
              </span>
              <h1 className="text-xl sm:text-2xl font-extrabold text-[#1E3A5F]">{title}</h1>
              <p className="text-[11px] text-slate-400">Terakhir diperbarui: {updatedAt}</p>
            </div>
            <div className="w-14 h-14 rounded-full bg-[#EBF5FF] border-2 border-[#1E3A5F] p-1 shrink-0">
              <CatAvatarSvg mood="happy" />
            </div>
          </div>

          <div className="space-y-4 text-xs sm:text-sm text-slate-600 leading-relaxed">
            {children}
          </div>
        </article>
      </div>
    </div>
  );
}

export function PrivacyPolicyPage() {
  return (
    <LegalShell
      badge="Privasi & Keamanan"
      title="Kebijakan Privasi Catatanku ID"
      updatedAt="14 Desember 2026"
      icon={<ShieldCheck className="w-3 h-3" />}
    >
      <section className="space-y-1.5">
        <h2 className="font-extrabold text-[#1E3A5F]">1. Data yang Kami Simpan</h2>
        <p>
          Ketika kamu masuk menggunakan akun Google atau Email, Catatanku ID menyimpan catatan
          keuanganmu (dompet, transaksi, anggaran, target tabungan, utang/piutang, aturan berulang,
          lampiran struk terkompresi, serta preferensi tema tampilan) di Google Firebase Firestore
          agar tersinkronisasi aman antar perangkat. Untuk mode tamu, seluruh catatan disimpan hanya
          di penyimpanan lokal perangkatmu.
        </p>
      </section>

      <section className="space-y-1.5">
        <h2 className="font-extrabold text-[#1E3A5F]">2. Penggunaan Izin Perangkat (Android &amp; Web)</h2>
        <ul className="list-disc pl-5 space-y-1">
          <li>
            <strong>Kamera &amp; Galeri:</strong> hanya dipakai ketika kamu memilih memotret atau
            mengunggah foto struk/bukti transfer dan QRIS dukungan.
          </li>
          <li>
            <strong>Biometrik / Sidik Jari:</strong> hanya memverifikasi identitasmu secara lokal di
            perangkat saat membuka kunci PIN. Data sidik jari tidak pernah keluar dari perangkat.
          </li>
          <li>
            <strong>Notification Listener (Opsional Android):</strong> hanya aktif bila kamu sendiri
            mengizinkannya di Pengaturan Android. Layanan hanya memfilter teks notifikasi mutasi
            transaksi (mengabaikan OTP dan promo) secara lokal menjadi draf 1-ketuk di perangkat.
          </li>
          <li>
            <strong>Notifikasi Lokal &amp; Push:</strong> dipakai untuk pengingat harian, jatuh
            tempo utang, peringatan anggaran, serta pengumuman penting aplikasi.
          </li>
        </ul>
      </section>

      <section className="space-y-1.5">
        <h2 className="font-extrabold text-[#1E3A5F]">3. Pemrosesan Scan Struk AI</h2>
        <p>
          Saat fitur <strong>Scan Struk AI</strong> digunakan dalam keadaan online &amp; login, foto
          dikirim terenkripsi (HTTPS) melalui Cloudflare Pages Function menuju penyedia AI Vision
          hanya untuk mengekstrak nominal, nama toko/pengirim, tanggal, dan daftar item. Foto tidak
          disimpan oleh server AI. Saat offline atau mode OCR lokal, pembacaan teks dilakukan 100%
          di perangkat menggunakan Google ML Kit / Tesseract.
        </p>
      </section>

      <section className="space-y-1.5">
        <h2 className="font-extrabold text-[#1E3A5F]">4. Kontrol &amp; Penghapusan Data</h2>
        <p>
          Kamu memegang penuh kendali atas datamu: kamu dapat mengekspor salinan lengkap (.json,
          .csv, .xlsx, .pdf), mengosongkan semua catatan, maupun menghapus akun beserta seluruh data
          cloud Firestore secara permanen langsung dari menu <strong>Akun Saya &rarr; Zona Reset
          &amp; Privasi Data</strong>.
        </p>
      </section>
    </LegalShell>
  );
}

export function TermsOfServicePage() {
  return (
    <LegalShell
      badge="Syarat Penggunaan"
      title="Ketentuan Layanan Catatanku ID"
      updatedAt="14 Desember 2026"
      icon={<FileText className="w-3 h-3" />}
    >
      <section className="space-y-1.5">
        <h2 className="font-extrabold text-[#1E3A5F]">1. Sifat Layanan</h2>
        <p>
          Catatanku ID adalah aplikasi pencatat keuangan pribadi gratis untuk membantumu mengelola
          arus kas harian, anggaran, target tabungan, dan buku kas bersama. Catatanku ID bukan
          layanan perbankan, dompet elektronik resmi, ataupun penasihat investasi berizin; angka di
          dalam aplikasi merupakan catatan pribadimu dan bukan saldo rekening bank nyata.
        </p>
      </section>

      <section className="space-y-1.5">
        <h2 className="font-extrabold text-[#1E3A5F]">2. Penggunaan Fitur AI &amp; Batas Harian</h2>
        <p>
          Fitur Scan Struk AI tunduk pada batas pemakaian wajar harian per akun untuk menjaga
          kestabilan layanan bersama. Pengguna diharapkan memeriksa kembali hasil ekstraksi struk
          atau draf mutasi otomatis sebelum menekan simpan.
        </p>
      </section>

      <section className="space-y-1.5">
        <h2 className="font-extrabold text-[#1E3A5F]">3. Buku Kas Bersama</h2>
        <p>
          Jika kamu membuat atau bergabung ke <strong>Buku Kas Bersama</strong> menggunakan kode
          undangan, setiap anggota yang memiliki kode tersebut dapat melihat dan mencatat transaksi
          di dalam buku bersama tersebut. Bagikan kode hanya kepada keluarga, pasangan, atau rekan
          yang kamu percaya.
        </p>
      </section>

      <section className="space-y-1.5">
        <h2 className="font-extrabold text-[#1E3A5F]">4. Perubahan &amp; Kontak</h2>
        <p>
          Kami dapat memperbarui aplikasi dan ketentuan ini sewaktu-waktu demi meningkatkan
          keamanan dan kenyamanan pengguna. Pertanyaan, laporan bug, atau permintaan bantuan dapat
          dikirim langsung melalui menu <strong>Kirim Saran / Lapor Bug</strong> di dalam aplikasi.
        </p>
      </section>
    </LegalShell>
  );
}
