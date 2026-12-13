import { useCallback, useEffect, useState } from 'react';
import {
  Bell,
  CalendarClock,
  Check,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Download,
  EyeOff,
  HelpCircle,
  Lock,
  LogOut,
  Pause,
  Pencil,
  Play,
  Plus,
  Search,
  Sparkles,
  Target,
  Trash2,
  TrendingDown,
  TrendingUp,
  User as UserIcon,
  X,
} from 'lucide-react';
import { CatAvatarSvg } from './PastelIllustrations';

export type TourTab = 'home' | 'reports' | 'wallets' | 'goals';

interface TutorialModalProps {
  activeTab: TourTab;
  initialUnderstood?: boolean;
  onNavigateTab: (tab: TourTab) => void;
  onToggleInitialBalanceModal?: (open: boolean) => void;
  onToggleTxModal?: (open: boolean) => void;
  onToggleDebtModal?: (open: boolean) => void;
  onClose: (understood: boolean) => void;
}

interface TourStep {
  id:
    | 'initial-balance'
    | 'how-to-initial-balance'
    | 'balance'
    | 'wallets'
    | 'quick-add'
    | 'how-to-record'
    | 'transactions'
    | 'budget'
    | 'recurring'
    | 'reports'
    | 'goals'
    | 'debts'
    | 'how-to-debt'
    | 'header-menu';
  tab: TourTab;
  selector: string;
  title: string;
  desc: string;
}

const TOUR_STEPS: TourStep[] = [
  {
    id: 'initial-balance',
    tab: 'home',
    selector: '[data-tour="initial-balance-btn"]',
    title: 'Langkah Awal: Isi Saldo Awal Kamu',
    desc: 'Punya uang Rp 100rb di dompet sekarang? Klik tombol ini dulu agar Total Saldo tidak mulai dari Rp 0 dan tiap jajan otomatis memotong uangmu dengan akurat.',
  },
  {
    id: 'how-to-initial-balance',
    tab: 'home',
    selector: '[data-tour="initial-balance-form"]',
    title: 'Cara Mengisi Saldo Awal Dompet',
    desc: 'Begini form saat tombol Isi Saldo Awal ditekan! Ketik uangmu di BCA, GoPay, atau Tunai (bisa tap tombol cepat 50rb–500rb), cek Total Saldo Awal, lalu klik Simpan Saldo.',
  },
  {
    id: 'balance',
    tab: 'home',
    selector: '[data-tour="balance-card"]',
    title: 'Total Saldo, Privasi & Arus Kas',
    desc: 'Total Saldo adalah gabungan catatan dompetmu (bukan rekening bank asli). Tap ikon mata di sebelah judul saldo kapan saja untuk menyembunyikan nominal saat di tempat umum.',
  },
  {
    id: 'wallets',
    tab: 'wallets',
    selector: '[data-tour="wallets-section"]',
    title: 'Kelola Dompet, Transfer & Edit',
    desc: 'Klik "Sesuaikan" untuk ubah saldo, "Transfer" untuk pindah saldo antar dompet, ikon pensil/sampah untuk ubah nama, warna, atau hapus dompet, dan "+ Tambah Dompet" untuk ShopeePay/Dana.',
  },
  {
    id: 'quick-add',
    tab: 'home',
    selector: '[data-tour="add-tx-btn"]',
    title: 'Catat Transaksi & Pintasan 1x Tap',
    desc: 'Habis makan atau dapat transferan? Tekan tombol + untuk catat cepat, atau atur tombol favoritmu di kartu Catat Cepat (1x Tap) lewat tombol "Atur Pintasan".',
  },
  {
    id: 'how-to-record',
    tab: 'home',
    selector: '[data-tour="tx-modal-form"]',
    title: 'Cara Mengisi Catatan Transaksi',
    desc: 'Pilih Pengeluaran/Pemasukan/Transfer, pilih atau "+ Tambah kategori kustom", isi nominal, dompet & catatan opsional, lalu Simpan (berbunyi "ding!" saat tersimpan).',
  },
  {
    id: 'transactions',
    tab: 'home',
    selector: '[data-tour="transactions-card"]',
    title: 'Cari, Filter, Ubah & Hapus Transaksi',
    desc: 'Gunakan kolom cari dan filter jenis/dompet/bulan untuk menemukan catatan. Klik ikon pensil untuk ubah atau sampah untuk hapus (ada tombol Urungkan jika kepencet).',
  },
  {
    id: 'budget',
    tab: 'home',
    selector: '[data-tour="budget-card"]',
    title: 'Anggaran Bulan Ini (Otomatis Per Bulan)',
    desc: 'Klik "+ Tambah" untuk atur batas belanja bulan ini (mendukung kategori kustom). Sistem otomatis menghitung pengeluaran bulan berjalan & memberi tanda saat mencapai 80% atau melebihi batas.',
  },
  {
    id: 'recurring',
    tab: 'home',
    selector: '[data-tour="recurring-section"]',
    title: 'Transaksi Berulang / Rutin Otomatis',
    desc: 'Punya tagihan WiFi, kos, cicilan, atau gaji rutin? Klik "+ Tambah Rutin" agar tercatat otomatis sesuai jadwal (Harian/Mingguan/Bulanan/Tahunan), bisa dijeda atau dicatat 1x kapan saja!',
  },
  {
    id: 'reports',
    tab: 'reports',
    selector: '[data-tour="reports-section"]',
    title: 'Laporan Periode, Rentang Tanggal & Ekspor PDF',
    desc: 'Pilih Bulan Ini, Bulan Lalu, Semua, Pilih Bulan, atau Rentang Tanggal bebas (misal tanggal gajian), lihat grafik Tren 6 Bulan & Donat, ekspor ke CSV/Excel/PDF, atau Backup/Impor JSON.',
  },
  {
    id: 'goals',
    tab: 'goals',
    selector: '[data-tour="goals-section"]',
    title: 'Target Tabungan & Setor dari Dompet',
    desc: 'Klik "+ Tambah Target" untuk wishlist impianmu. Kamu bisa ubah/hapus target dan saat tekan "Setor", pilih apakah saldo dompet ikut terpotong otomatis atau dicatat progres saja.',
  },
  {
    id: 'debts',
    tab: 'goals',
    selector: '[data-tour="debts-section"]',
    title: 'Utang, Piutang, Cicil & Jatuh Tempo',
    desc: 'Utang = kita pinjam, Piutang = orang lain pinjam ke kita. Kamu bisa edit/hapus catatan, klik "Cicil" untuk bayar bertahap, atau tap nominal saat sudah Lunas (ada tanda Jatuh Tempo otomatis).',
  },
  {
    id: 'how-to-debt',
    tab: 'goals',
    selector: '[data-tour="debt-modal-form"]',
    title: 'Cara Mengisi Catatan Utang / Piutang',
    desc: 'Begini form saat "+ Catat Utang / Piutang" ditekan! Pilih Utang atau Piutang, isi nama teman, nominal, tanggal jatuh tempo, dan catatan tambahan lalu Simpan.',
  },
  {
    id: 'header-menu',
    tab: 'home',
    selector: '[data-tour="header-actions"]',
    title: 'Pengingat Alarm, Kunci PIN & Akun Saya',
    desc: 'Ikon "?" untuk panduan, Lonceng untuk Kotak Masuk, pengingat harian, pengingat utang H-1/Hari-H & cek izin Alarm Android, serta Profil untuk Kunci PIN (auto-lock & Lupa PIN) dan Keluar Akun.',
  },
];

interface SpotlightRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

const AUTO_READ_SECONDS = 8;

function findVisibleTarget(selector: string): HTMLElement | null {
  const nodes = Array.from(document.querySelectorAll<HTMLElement>(selector));
  for (const el of nodes) {
    const rect = el.getBoundingClientRect();
    const style = window.getComputedStyle(el);
    if (
      rect.width > 0 &&
      rect.height > 0 &&
      style.display !== 'none' &&
      style.visibility !== 'hidden'
    ) {
      return el;
    }
  }
  return null;
}

function isFixedElement(el: HTMLElement): boolean {
  let curr: HTMLElement | null = el;
  while (curr && curr !== document.body) {
    if (window.getComputedStyle(curr).position === 'fixed') return true;
    curr = curr.parentElement;
  }
  return false;
}

function StepScreenshotPreview({ stepId }: { stepId: TourStep['id'] }) {
  return (
    <div className="rounded-2xl bg-[#F4FAFF] border border-[#B8E0F6] p-2 text-left relative overflow-hidden">
      <div className="flex items-center justify-between mb-1.5">
        <span className="inline-flex items-center gap-1 text-[9.5px] font-bold text-[#0369A1] bg-white border border-[#B8E0F6] px-2 py-0.5 rounded-full">
          <Sparkles className="w-2.5 h-2.5 text-pink-400" />
          Contoh Tampilan (SS)
        </span>
        <span className="flex items-center gap-1">
          <span className="w-1.5 h-1.5 rounded-full bg-pink-300" />
          <span className="w-1.5 h-1.5 rounded-full bg-amber-300" />
          <span className="w-1.5 h-1.5 rounded-full bg-sky-300" />
        </span>
      </div>

      {stepId === 'initial-balance' && (
        <div className="rounded-xl bg-white border border-[#B8E0F6] p-2 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[9.5px] font-extrabold text-[#1E3A5F] truncate">Isi Saldo Awal Kamu</p>
            <p className="text-[8.5px] text-slate-500 truncate">Biar tidak mulai dari Rp 0</p>
          </div>
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#FFF0F6] border border-[#FFB7D5] text-[#1E3A5F] text-[8.5px] font-bold shrink-0">
            <Plus className="w-2.5 h-2.5 text-[#DB2777]" /> Isi Saldo
          </span>
        </div>
      )}

      {stepId === 'how-to-initial-balance' && (
        <div className="rounded-xl bg-white border border-[#B8E0F6] p-2 space-y-1.5">
          <div className="grid grid-cols-3 gap-1 text-[8.5px]">
            <div className="rounded-lg bg-[#EBF5FF] border border-[#B8E0F6] px-1.5 py-1">
              <p className="font-bold text-[#0369A1]">1. Pilih Dompet</p>
              <p className="text-[8px] text-slate-600">BCA / GoPay / Tunai</p>
            </div>
            <div className="rounded-lg bg-[#FFF9E6] border border-amber-200 px-1.5 py-1">
              <p className="font-bold text-amber-900">2. Isi Nominal</p>
              <p className="text-[8px] text-slate-600">Atau tap 100rb</p>
            </div>
            <div className="rounded-lg bg-pink-300 border border-pink-400 px-1.5 py-1 text-white">
              <p className="font-bold">3. Simpan</p>
              <p className="text-[8px] text-white/95">Saldo terisi!</p>
            </div>
          </div>
        </div>
      )}

      {stepId === 'balance' && (
        <div className="rounded-xl bg-white border border-[#B8E0F6] p-2 flex items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-1">
              <p className="text-[8.5px] font-bold uppercase text-slate-400">Total Saldo Kamu</p>
              <span className="inline-flex items-center justify-center p-0.5 rounded-full bg-[#EBF5FF] text-[#0369A1]">
                <EyeOff className="w-2.5 h-2.5" />
              </span>
            </div>
            <p className="text-sm font-extrabold text-[#1E3A5F] tabular-nums">Rp 650.000</p>
          </div>
          <div className="flex flex-col gap-1 text-[9.5px] font-bold tabular-nums">
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#EBF5FF] text-emerald-600">
              <TrendingUp className="w-2.5 h-2.5" /> +Rp 700rb
            </span>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#FFF0F6] text-rose-600">
              <TrendingDown className="w-2.5 h-2.5" /> -Rp 50rb
            </span>
          </div>
        </div>
      )}

      {stepId === 'wallets' && (
        <div className="grid grid-cols-3 gap-1.5">
          {[
            { name: 'BCA', amount: 'Rp 500rb', cls: 'bg-[#EBF5FF] border-[#B8E0F6]' },
            { name: 'GoPay', amount: 'Rp 100rb', cls: 'bg-[#FFF0F6] border-[#FFB7D5]' },
            { name: 'Tunai', amount: 'Rp 50rb', cls: 'bg-[#FFF9E6] border-amber-200' },
          ].map((w) => (
            <div key={w.name} className={`rounded-xl p-1.5 border ${w.cls}`}>
              <div className="flex items-center gap-1 text-[9px] font-bold text-[#1E3A5F]">
                <CreditCard className="w-2.5 h-2.5 shrink-0" />
                <span>{w.name}</span>
              </div>
              <p className="text-[10px] font-extrabold text-[#1E3A5F] mt-0.5 tabular-nums">{w.amount}</p>
              <span className="mt-1 inline-block w-full text-center py-0.5 rounded-md bg-white text-[8px] font-bold text-pink-500 border border-pink-200">
                Sesuaikan
              </span>
            </div>
          ))}
        </div>
      )}

      {stepId === 'quick-add' && (
        <div className="rounded-xl bg-white border border-[#B8E0F6] p-2 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-8 h-8 rounded-xl bg-[#93D5FA] border-2 border-[#1E3A5F] flex items-center justify-center shrink-0">
              <Plus className="w-4 h-4 text-[#1E3A5F]" strokeWidth={2.75} />
            </span>
            <div className="min-w-0">
              <p className="text-[10px] font-extrabold text-[#1E3A5F] truncate">Tombol Catat Cepat (+)</p>
              <p className="text-[8.5px] text-slate-500 truncate">Buka form catat atau pakai 1x Tap</p>
            </div>
          </div>
          <span className="px-2 py-1 rounded-full bg-[#FFF0F6] border border-[#FFB7D5] text-[#9D174D] text-[8.5px] font-bold shrink-0">
            &lt; 10 Detik
          </span>
        </div>
      )}

      {stepId === 'how-to-record' && (
        <div className="rounded-xl bg-white border border-[#B8E0F6] p-2 space-y-1.5">
          <div className="grid grid-cols-2 gap-1.5 text-[9px]">
            <div className="rounded-lg bg-[#FFF0F6] border border-[#FFB7D5] px-2 py-1">
              <span className="font-extrabold text-[#9D174D]">1. Pilih Jenis</span>
              <p className="text-[8px] text-slate-600">Keluar / Masuk / Transfer</p>
            </div>
            <div className="rounded-lg bg-[#EBF5FF] border border-[#B8E0F6] px-2 py-1">
              <span className="font-extrabold text-[#0369A1]">2. Kategori &amp; Nominal</span>
              <p className="text-[8px] text-slate-600">Misal: Jajan • Rp 25.000</p>
            </div>
            <div className="rounded-lg bg-[#FFF9E6] border border-amber-200 px-2 py-1">
              <span className="font-extrabold text-amber-900">3. Dompet &amp; Tanggal</span>
              <p className="text-[8px] text-slate-600">Misal: GoPay • Hari ini</p>
            </div>
            <div className="rounded-lg bg-pink-300 border border-pink-400 px-2 py-1 text-white">
              <span className="font-extrabold">4. Klik Simpan</span>
              <p className="text-[8px] text-white/95">Saldo langsung terhitung!</p>
            </div>
          </div>
        </div>
      )}

      {stepId === 'transactions' && (
        <div className="rounded-xl bg-white border border-[#B8E0F6] p-2 space-y-1">
          <div className="flex items-center gap-1 rounded-lg bg-[#F8FCFF] border border-[#B8E0F6] px-2 py-1 text-[8.5px] text-slate-400">
            <Search className="w-2.5 h-2.5 text-[#0369A1]" />
            <span>Cari catatan • Filter jenis/dompet</span>
          </div>
          <div className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 border border-sky-100 px-2 py-1">
            <div className="min-w-0">
              <p className="text-[10px] font-bold text-[#1E3A5F] truncate">Makan Siang</p>
              <p className="text-[8.5px] text-slate-400 truncate">Makan • Hari ini</p>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <span className="text-[10px] font-extrabold text-rose-600 tabular-nums">-Rp 25rb</span>
              <span className="p-1 rounded-md bg-[#EBF5FF] text-[#0369A1]">
                <Pencil className="w-2.5 h-2.5" />
              </span>
              <span className="p-1 rounded-md bg-[#FFF0F6] text-pink-600">
                <Trash2 className="w-2.5 h-2.5" />
              </span>
            </div>
          </div>
        </div>
      )}

      {stepId === 'budget' && (
        <div className="rounded-xl bg-white border border-[#B8E0F6] p-2 space-y-1.5">
          {[
            { label: 'Jajan', used: '120rb', limit: '300rb', pct: 40, bar: 'bg-pink-300' },
            { label: 'Makan', used: '250rb', limit: '500rb', pct: 50, bar: 'bg-sky-300' },
          ].map((b) => (
            <div key={b.label} className="space-y-0.5">
              <div className="flex justify-between text-[9px] font-bold text-[#1E3A5F]">
                <span>{b.label}</span>
                <span className="text-slate-500 tabular-nums">
                  Rp {b.used} / Rp {b.limit}
                </span>
              </div>
              <div className="w-full h-1.5 rounded-full bg-slate-100 overflow-hidden">
                <div className={`h-full rounded-full ${b.bar}`} style={{ width: `${b.pct}%` }} />
              </div>
            </div>
          ))}
        </div>
      )}

      {stepId === 'recurring' && (
        <div className="rounded-xl bg-white border border-[#B8E0F6] p-2 space-y-1.5">
          <div className="flex items-center justify-between gap-2 rounded-lg bg-[#F8FCFF] border border-[#B8E0F6] px-2 py-1.5">
            <div className="flex items-center gap-1.5 min-w-0">
              <CalendarClock className="w-3.5 h-3.5 text-[#0369A1] shrink-0" />
              <div className="min-w-0">
                <p className="text-[9.5px] font-extrabold text-[#1E3A5F] truncate">WiFi Kos • Bulanan</p>
                <p className="text-[8px] text-slate-400 truncate">Berikutnya: 01 Jan • Otomatis</p>
              </div>
            </div>
            <span className="text-[9.5px] font-extrabold text-rose-600 shrink-0">-Rp 250rb</span>
          </div>
        </div>
      )}

      {stepId === 'reports' && (
        <div className="rounded-xl bg-white border border-[#B8E0F6] p-2 flex items-center gap-2.5">
          <svg viewBox="0 0 36 36" className="w-10 h-10 -rotate-90 shrink-0" aria-hidden="true">
            <circle cx="18" cy="18" r="15.915" fill="transparent" stroke="#7dd3fc" strokeWidth="5.5" strokeDasharray="45 55" />
            <circle cx="18" cy="18" r="15.915" fill="transparent" stroke="#f9a8d4" strokeWidth="5.5" strokeDasharray="35 65" strokeDashoffset="-45" />
            <circle cx="18" cy="18" r="15.915" fill="transparent" stroke="#fde68a" strokeWidth="5.5" strokeDasharray="20 80" strokeDashoffset="-80" />
          </svg>
          <div className="flex-1 flex items-center justify-between gap-2 text-[9px]">
            <div className="space-y-0.5">
              <p className="font-bold text-[#1E3A5F]">Makan 45% • Jajan 35%</p>
              <p className="text-slate-400">Otomatis dari transaksi</p>
            </div>
            <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-[#FFB7D5]/70 text-[#1E3A5F] font-bold text-[8.5px] shrink-0">
              <Download className="w-2.5 h-2.5" /> Excel / CSV
            </span>
          </div>
        </div>
      )}

      {stepId === 'goals' && (
        <div className="rounded-xl bg-white border border-[#B8E0F6] p-2 space-y-1.5">
          <div className="flex items-center justify-between text-[9.5px]">
            <span className="inline-flex items-center gap-1 font-bold text-[#1E3A5F]">
              <Target className="w-3 h-3 text-sky-500" /> Wishlist Liburan
            </span>
            <span className="font-extrabold text-[#0369A1] bg-[#EBF5FF] px-1.5 py-0.5 rounded-full">60%</span>
          </div>
          <div className="w-full h-1.5 rounded-full bg-slate-100 overflow-hidden">
            <div className="h-full bg-sky-300 rounded-full w-3/5" />
          </div>
          <div className="flex items-center justify-between text-[8.5px]">
            <span className="text-slate-500 tabular-nums">Rp 600rb / Rp 1jt</span>
            <span className="px-2 py-0.5 rounded-full bg-pink-300 text-white font-bold">Setor</span>
          </div>
        </div>
      )}

      {stepId === 'debts' && (
        <div className="rounded-xl bg-white border border-[#B8E0F6] p-2 space-y-1.5">
          <div className="flex items-center justify-between gap-2 rounded-lg bg-[#FFF0F6] border border-[#FFB7D5] px-2 py-1 text-[9px]">
            <div className="min-w-0">
              <p className="font-extrabold text-[#9D174D] truncate">Utang: Raka (Kita Pinjam)</p>
              <p className="text-[8px] text-slate-500">Jatuh tempo: 20 Des</p>
            </div>
            <span className="font-extrabold text-[#BE185D] shrink-0 tabular-nums">Rp 50rb</span>
          </div>
          <div className="flex items-center justify-between gap-2 rounded-lg bg-[#EBF5FF] border border-[#B8E0F6] px-2 py-1 text-[9px]">
            <div className="min-w-0">
              <p className="font-extrabold text-[#0369A1] truncate">Piutang: Dina (Teman Pinjam)</p>
              <p className="text-[8px] text-slate-500">Tap nominal saat dibayar</p>
            </div>
            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-white border border-[#B8E0F6] font-extrabold text-[#0369A1] shrink-0">
              <Check className="w-2.5 h-2.5" /> Lunas
            </span>
          </div>
        </div>
      )}

      {stepId === 'how-to-debt' && (
        <div className="rounded-xl bg-white border border-[#B8E0F6] p-2 space-y-1.5">
          <div className="grid grid-cols-2 gap-1.5 text-[9px]">
            <div className="rounded-lg bg-[#FFF0F6] border border-[#FFB7D5] px-2 py-1">
              <span className="font-extrabold text-[#9D174D]">1. Pilih Utang / Piutang</span>
              <p className="text-[8px] text-slate-600">Pinjam vs Dipinjam</p>
            </div>
            <div className="rounded-lg bg-[#EBF5FF] border border-[#B8E0F6] px-2 py-1">
              <span className="font-extrabold text-[#0369A1]">2. Nama &amp; Nominal</span>
              <p className="text-[8px] text-slate-600">Misal: Dina • Rp 50.000</p>
            </div>
            <div className="rounded-lg bg-[#FFF9E6] border border-amber-200 px-2 py-1">
              <span className="font-extrabold text-amber-900">3. Jatuh Tempo</span>
              <p className="text-[8px] text-slate-600">Pilih tanggal bayar</p>
            </div>
            <div className="rounded-lg bg-pink-300 border border-pink-400 px-2 py-1 text-white">
              <span className="font-extrabold">4. Simpan Catatan</span>
              <p className="text-[8px] text-white/95">Tap nominal saat Lunas!</p>
            </div>
          </div>
        </div>
      )}

      {stepId === 'header-menu' && (
        <div className="grid grid-cols-3 gap-1.5">
          <div className="rounded-xl bg-[#FFF9E6] border border-amber-200 p-1.5 text-center">
            <HelpCircle className="w-3.5 h-3.5 text-[#1E3A5F] mx-auto" />
            <p className="text-[8.5px] font-bold text-[#1E3A5F] mt-1">Panduan</p>
          </div>
          <div className="rounded-xl bg-[#EBF5FF] border border-[#B8E0F6] p-1.5 text-center">
            <Bell className="w-3.5 h-3.5 text-[#1E3A5F] mx-auto" />
            <p className="text-[8.5px] font-bold text-[#1E3A5F] mt-1">Pengingat</p>
          </div>
          <div className="rounded-xl bg-[#FFF0F6] border border-[#FFB7D5] p-1.5 text-center">
            <div className="flex items-center justify-center gap-1">
              <UserIcon className="w-3.5 h-3.5 text-[#1E3A5F]" />
              <Lock className="w-3 h-3 text-[#0369A1]" />
              <LogOut className="w-3 h-3 text-[#DB2777]" />
            </div>
            <p className="text-[8.5px] font-bold text-[#1E3A5F] mt-1">Akun, PIN &amp; Keluar</p>
          </div>
        </div>
      )}
    </div>
  );
}

export function TutorialModal({
  activeTab,
  initialUnderstood = false,
  onNavigateTab,
  onToggleInitialBalanceModal,
  onToggleTxModal,
  onToggleDebtModal,
  onClose,
}: TutorialModalProps) {
  const [stepIndex, setStepIndex] = useState(0);
  const [autoPlay, setAutoPlay] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(AUTO_READ_SECONDS);
  const [understood, setUnderstood] = useState(initialUnderstood);
  const [closePromptOpen, setClosePromptOpen] = useState(false);
  const [spotlight, setSpotlight] = useState<SpotlightRect | null>(null);
  const [touchStartX, setTouchStartX] = useState<number | null>(null);

  const current = TOUR_STEPS[stepIndex];
  const isFirst = stepIndex === 0;
  const isLast = stepIndex === TOUR_STEPS.length - 1;

  // Tambahkan ruang scroll sementara di bawah halaman selama tur aktif
  // agar elemen bagian bawah (seperti Transaksi Terbaru & Anggaran) selalu bisa naik ke atas layar
  useEffect(() => {
    const prevPadding = document.body.style.paddingBottom;
    document.body.style.paddingBottom = '55vh';
    return () => {
      document.body.style.paddingBottom = prevPadding;
    };
  }, []);

  // Automatically switch app tab whenever the current step lives on another tab
  useEffect(() => {
    if (activeTab !== current.tab) {
      onNavigateTab(current.tab);
    }
  }, [activeTab, current.tab, onNavigateTab]);

  // Otomatis tekan/buka modal Isi Saldo Awal asli saat masuk Panduan 2
  useEffect(() => {
    if (!onToggleInitialBalanceModal) return;
    if (current.id === 'how-to-initial-balance') {
      onToggleInitialBalanceModal(true);
      return () => {
        onToggleInitialBalanceModal(false);
      };
    }
    onToggleInitialBalanceModal(false);
  }, [current.id, onToggleInitialBalanceModal]);

  // Otomatis tekan/buka modal Catat Transaksi asli saat masuk Panduan 6 (Cara Mengisi Catatan)
  useEffect(() => {
    if (!onToggleTxModal) return;
    if (current.id === 'how-to-record') {
      onToggleTxModal(true);
      return () => {
        onToggleTxModal(false);
      };
    }
    onToggleTxModal(false);
  }, [current.id, onToggleTxModal]);

  // Otomatis tekan/buka modal Catat Utang/Piutang asli saat masuk Panduan 12
  useEffect(() => {
    if (!onToggleDebtModal) return;
    if (current.id === 'how-to-debt') {
      onToggleDebtModal(true);
      return () => {
        onToggleDebtModal(false);
      };
    }
    onToggleDebtModal(false);
  }, [current.id, onToggleDebtModal]);

  // Reset reading pause countdown whenever step changes or autoPlay starts
  useEffect(() => {
    setSecondsLeft(AUTO_READ_SECONDS);
  }, [stepIndex, autoPlay]);

  // Smooth 1-second reading-pause tick when autoPlay is active
  useEffect(() => {
    if (!autoPlay) return;
    if (isLast) {
      const endTimer = window.setTimeout(() => {
        setAutoPlay(false);
      }, AUTO_READ_SECONDS * 1000);
      const tickLast = window.setInterval(() => {
        setSecondsLeft((prev) => (prev > 1 ? prev - 1 : 1));
      }, 1000);
      return () => {
        window.clearTimeout(endTimer);
        window.clearInterval(tickLast);
      };
    }

    const tick = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setStepIndex((s) => Math.min(TOUR_STEPS.length - 1, s + 1));
          return AUTO_READ_SECONDS;
        }
        return prev - 1;
      });
    }, 1000);

    return () => window.clearInterval(tick);
  }, [autoPlay, isLast]);

  const measureTarget = useCallback(
    (shouldScroll: boolean) => {
      const target = findVisibleTarget(current.selector);
      if (!target) {
        setSpotlight(null);
        return;
      }

      const targetIsFixed = isFixedElement(target);

      // Scroll non-fixed elements neatly to the top area right below the 64px header
      // so the bottom tutorial sheet NEVER covers the highlighted element!
      if (shouldScroll && !targetIsFixed) {
        const rectNow = target.getBoundingClientRect();
        const absoluteTop = rectNow.top + window.scrollY;
        const desiredTop = Math.max(0, absoluteTop - 74);
        window.scrollTo({ top: desiredTop, behavior: 'smooth' });
      }

      const updateRect = () => {
        const rect = target.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) {
          setSpotlight(null);
          return;
        }
        const pad = 6;
        const isLiveFormPreview =
          current.id === 'how-to-record' ||
          current.id === 'how-to-initial-balance' ||
          current.id === 'how-to-debt';
        const clampedHeight = isLiveFormPreview
          ? rect.height
          : Math.min(rect.height, window.innerHeight * 0.34);
        setSpotlight({
          top: Math.max(6, rect.top - pad),
          left: Math.max(6, rect.left - pad),
          width: Math.min(window.innerWidth - 12, rect.width + pad * 2),
          height: clampedHeight + pad * 2,
        });
      };

      updateRect();
      if (shouldScroll && !targetIsFixed) {
        window.setTimeout(updateRect, 350);
      }
    },
    [current.id, current.selector],
  );

  // Measure target when step or tab changes
  useEffect(() => {
    const t1 = window.setTimeout(() => measureTarget(true), 120);
    const t2 = window.setTimeout(() => measureTarget(false), 550);

    const handleReposition = () => measureTarget(false);
    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);

    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
    };
  }, [stepIndex, activeTab, measureTarget]);

  function handleClose() {
    if (!understood) {
      setAutoPlay(false);
      setClosePromptOpen(true);
      return;
    }
    onClose(true);
  }

  function handleNext() {
    if (isLast) {
      handleClose();
    } else {
      setStepIndex((s) => s + 1);
    }
  }

  function handlePrev() {
    if (!isFirst) {
      setStepIndex((s) => s - 1);
    }
  }

  // Place card opposite the spotlight; render full without internal scrollbars
  const viewportHeight = typeof window !== 'undefined' ? window.innerHeight : 800;
  const targetCenterY = spotlight ? spotlight.top + spotlight.height / 2 : viewportHeight * 0.25;
  const placeCardAtTop = spotlight ? targetCenterY > viewportHeight * 0.52 : false;

  const autoProgressPct = Math.round(
    ((AUTO_READ_SECONDS - secondsLeft + 1) / AUTO_READ_SECONDS) * 100,
  );

  return (
    <div className="fixed inset-0 z-50 pointer-events-auto">
      {/* Dark Backdrop when no spotlight target is found yet */}
      {!spotlight && <div className="fixed inset-0 bg-slate-900/55 transition-opacity" />}

      {/* Spotlight Cutout Ring highlighting the real UI element */}
      {spotlight && (
        <div
          aria-hidden="true"
          style={{
            top: spotlight.top,
            left: spotlight.left,
            width: spotlight.width,
            height: spotlight.height,
            animation: 'tourPulse 2s ease-in-out infinite',
          }}
          className="fixed rounded-3xl border-[3px] border-[#FFB7D5] pointer-events-none transition-all duration-300 ease-out z-50"
        >
          <span
            className={`absolute left-3 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-pink-400 text-white text-[10px] font-extrabold shadow-md whitespace-nowrap ${
              spotlight.top < 28 ? '-bottom-3' : '-top-3'
            }`}
          >
            Bagian ini
          </span>
        </div>
      )}

      {/* Guided Tour Popup Card: selalu di bawah navbar atas & tampil full tanpa scroll */}
      <div
        className={`fixed inset-x-0 z-[60] flex justify-center px-3 sm:px-4 pointer-events-none transition-all duration-300 ${
          placeCardAtTop ? 'top-[72px] sm:top-[76px]' : 'bottom-3 sm:bottom-5'
        }`}
      >
        <div
          onTouchStart={(e) => setTouchStartX(e.touches[0].clientX)}
          onTouchEnd={(e) => {
            if (touchStartX === null) return;
            const diff = touchStartX - e.changedTouches[0].clientX;
            if (diff > 36 && !isLast) setStepIndex((s) => s + 1);
            if (diff < -36 && !isFirst) setStepIndex((s) => s - 1);
            setTouchStartX(null);
          }}
          className="pointer-events-auto relative bg-white w-full max-w-md max-h-[calc(100vh-88px)] flex flex-col overflow-hidden rounded-3xl p-3 sm:p-4 border-2 border-[#1E3A5F] shadow-2xl animate-[fadeInUp_0.25s_ease-out] select-none"
        >
          {/* Sticky Top Bar */}
          <div className="shrink-0 space-y-2 pb-2.5 mb-2.5 border-b border-sky-100">
            {autoPlay && (
              <div className="w-full h-1.5 rounded-full bg-sky-100 overflow-hidden">
                <div
                  className="h-full bg-pink-400 rounded-full transition-all duration-700 ease-linear"
                  style={{ width: `${Math.min(100, autoProgressPct)}%` }}
                />
              </div>
            )}

            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="inline-flex items-center h-7 px-2.5 rounded-full text-[11px] font-extrabold text-[#1E3A5F] bg-[#EBF5FF] border border-[#B8E0F6] shrink-0">
                  Panduan {stepIndex + 1}/{TOUR_STEPS.length}
                </span>
                {autoPlay && (
                  <span className="inline-flex items-center h-7 px-2.5 rounded-full text-[10px] font-bold text-[#9D174D] bg-[#FFF0F6] border border-[#FFB7D5] whitespace-nowrap">
                    Jeda {secondsLeft}d
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setAutoPlay((v) => !v)}
                  className={`inline-flex items-center gap-1 h-7 px-2.5 rounded-full text-[10.5px] font-bold border transition ${
                    autoPlay
                      ? 'bg-pink-400 text-white border-pink-400'
                      : 'bg-[#FFF0F6] text-[#1E3A5F] border-[#FFB7D5] hover:bg-pink-100'
                  }`}
                  title="Putar panduan otomatis dengan jeda baca"
                >
                  {autoPlay ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                  <span>{autoPlay ? 'Jeda' : 'Otomatis'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleClose}
                  aria-label="Tutup panduan"
                  className="w-7 h-7 rounded-full bg-[#F4FAFF] hover:bg-sky-100 border border-[#B8E0F6] text-[#1E3A5F] flex items-center justify-center transition"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>

          {/* Scrollable Middle Body */}
          <div
            key={current.id}
            className="flex-1 min-h-0 overflow-y-auto space-y-2.5 pr-0.5 animate-[slideSwitch_0.25s_ease-out]"
          >
            <div className="space-y-1.5">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-full bg-[#EBF5FF] border-2 border-[#1E3A5F] p-0.5 shrink-0 overflow-hidden">
                  <CatAvatarSvg mood="happy" />
                </div>
                <h4 className="font-extrabold text-[#1E3A5F] text-sm leading-snug">
                  {current.title}
                </h4>
              </div>
              <p className="text-[11.5px] text-slate-600 leading-relaxed">
                {current.desc}
              </p>
            </div>

            {/* Compact Interactive Mini-Screenshot Visual Preview */}
            <StepScreenshotPreview stepId={current.id} />

            {/* Kawaii Pastel "Sudah Mengerti" Checkbox Card — ditampilkan di langkah terakhir */}
            {isLast && (
              <div className="pt-1 space-y-1.5">
                <p className="text-[10.5px] font-bold text-[#0369A1] text-center">
                  Sudah paham semua caranya? Centang di bawah sebelum selesai ya:
                </p>
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={understood}
                  onClick={() => setUnderstood((prev) => !prev)}
                  className={`w-full flex items-center gap-3 p-3 rounded-2xl border-2 text-left transition active:scale-[0.99] ${
                    understood
                      ? 'bg-[#EBF5FF] border-[#1E3A5F] shadow-[0_3px_0_#1E3A5F]'
                      : 'bg-[#FFF9E6] border-[#1E3A5F]/40 hover:border-[#1E3A5F] hover:bg-[#FFF0F6]/60'
                  }`}
                >
                  <span
                    className={`w-6 h-6 rounded-xl border-2 flex items-center justify-center shrink-0 transition ${
                      understood
                        ? 'bg-pink-400 border-[#1E3A5F] text-white shadow-[0_2px_0_#1E3A5F]'
                        : 'bg-white border-[#1E3A5F]/50 text-transparent'
                    }`}
                  >
                    <Check className="w-4 h-4" strokeWidth={3} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-extrabold text-[#1E3A5F] leading-snug">
                      {understood
                        ? 'Sip! Saya sudah mengerti semuanya'
                        : 'Centang di sini jika sudah mengerti'}
                    </p>
                    <p className="text-[10px] text-slate-500 mt-0.5 leading-snug">
                      {understood
                        ? 'Panduan tidak muncul otomatis lagi (bisa dibuka lewat ikon ? di atas).'
                        : 'Jika belum dicentang, panduan akan tetap muncul di awal saat buka aplikasi.'}
                    </p>
                  </div>
                </button>
              </div>
            )}
          </div>

          {/* Sticky Bottom Footer (Dots & Action Buttons — NEVER clipped) */}
          <div className="shrink-0 space-y-2 pt-2.5 mt-2 border-t border-sky-100">
            <div className="flex items-center justify-center gap-1.5">
              {TOUR_STEPS.map((s, idx) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => {
                    setStepIndex(idx);
                    setSecondsLeft(AUTO_READ_SECONDS);
                  }}
                  aria-label={`Langkah ${idx + 1}`}
                  className={`h-1.5 rounded-full transition-all ${
                    idx === stepIndex ? 'w-5 bg-pink-400' : 'w-1.5 bg-slate-200 hover:bg-sky-200'
                  }`}
                />
              ))}
            </div>

            <div className="flex items-center gap-2">
              {!isFirst ? (
                <button
                  type="button"
                  onClick={handlePrev}
                  className="inline-flex items-center justify-center gap-1 px-3 py-2 rounded-2xl bg-sky-100 hover:bg-sky-200 text-[#1E3A5F] font-bold text-xs transition shrink-0"
                >
                  <ChevronLeft className="w-4 h-4" />
                  Kembali
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleClose}
                  className="px-3 py-2 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-500 font-bold text-xs transition shrink-0"
                >
                  Nanti Dulu
                </button>
              )}

              <button
                type="button"
                onClick={handleNext}
                className="flex-1 inline-flex items-center justify-center gap-1 py-2 px-4 rounded-2xl bg-pink-300 hover:bg-pink-400 active:scale-[0.99] text-white font-bold text-xs transition border-b-2 border-pink-400 shadow-sm"
              >
                <span>
                  {isLast
                    ? understood
                      ? 'Selesai & Mulai Catat!'
                      : 'Tutup (Ingatkan Lagi Nanti)'
                    : 'Lanjut'}
                </span>
                {!isLast && <ChevronRight className="w-4 h-4" />}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Popup Konfirmasi saat klik Tutup sebelum mencentang "Sudah mengerti" */}
      {closePromptOpen && (
        <div
          onClick={() => setClosePromptOpen(false)}
          className="fixed inset-0 z-[70] bg-slate-900/45 flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white w-full max-w-xs rounded-3xl p-5 border-2 border-[#1E3A5F] shadow-2xl text-center space-y-3 animate-[fadeInUp_0.2s_ease-out]"
          >
            <div className="w-12 h-12 mx-auto rounded-full bg-[#EBF5FF] border-2 border-[#1E3A5F] p-1 overflow-hidden">
              <CatAvatarSvg mood="happy" />
            </div>
            <div>
              <h4 className="font-extrabold text-[#1E3A5F] text-base">Sudah mengerti?</h4>
              <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                Jika sudah mengerti, maka centang{' '}
                <span className="font-bold text-[#1E3A5F]">Saya sudah mengerti</span> lalu kamu bisa
                melakukan pencatatan sekarang juga!
              </p>
            </div>
            <div className="space-y-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setUnderstood(true);
                  setClosePromptOpen(false);
                  onClose(true);
                }}
                className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-2xl bg-pink-300 hover:bg-pink-400 active:scale-[0.99] text-white font-bold text-xs border-2 border-[#1E3A5F] shadow-[0_2px_0_#1E3A5F] transition"
              >
                <Check className="w-4 h-4" strokeWidth={3} />
                Centang &amp; Mulai Catat Sekarang
              </button>
              <button
                type="button"
                onClick={() => {
                  setClosePromptOpen(false);
                  onClose(false);
                }}
                className="w-full py-2 rounded-2xl bg-[#EBF5FF] hover:bg-sky-100 text-[#1E3A5F] font-bold text-xs transition"
              >
                Belum, Tutup &amp; Ingatkan Lagi Nanti
              </button>
              <button
                type="button"
                onClick={() => setClosePromptOpen(false)}
                className="w-full py-1 text-[11px] font-semibold text-slate-400 hover:text-slate-600 transition"
              >
                Lanjut Baca Panduan
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
