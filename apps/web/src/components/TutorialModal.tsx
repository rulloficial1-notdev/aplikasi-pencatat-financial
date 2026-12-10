import { useCallback, useEffect, useState } from 'react';
import {
  Bell,
  Check,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Download,
  HelpCircle,
  LogOut,
  Pause,
  Pencil,
  Play,
  Plus,
  Sparkles,
  Target,
  Trash2,
  TrendingDown,
  TrendingUp,
  User as UserIcon,
  Wallet as WalletIcon,
  X,
} from 'lucide-react';
import { CatAvatarSvg } from './PastelIllustrations';

export type TourTab = 'home' | 'reports' | 'wallets' | 'goals';

interface TutorialModalProps {
  activeTab: TourTab;
  initialUnderstood?: boolean;
  onNavigateTab: (tab: TourTab) => void;
  onClose: (understood: boolean) => void;
}

interface TourStep {
  id:
    | 'balance'
    | 'wallets'
    | 'quick-add'
    | 'transactions'
    | 'budget'
    | 'reports'
    | 'goals'
    | 'header-menu';
  tab: TourTab;
  selector: string;
  title: string;
  desc: string;
}

const TOUR_STEPS: TourStep[] = [
  {
    id: 'balance',
    tab: 'home',
    selector: '[data-tour="balance-card"]',
    title: 'Total Saldo, Pemasukan & Pengeluaran',
    desc: 'Total Saldo Kamu adalah gabungan catatan seluruh dompet (bukan rekening bank asli). Setiap catat uang masuk (+) saldo bertambah, setiap jajan (-) saldo berkurang otomatis.',
  },
  {
    id: 'wallets',
    tab: 'wallets',
    selector: '[data-tour="wallets-section"]',
    title: 'Dompet Saya, Saldo Awal & Transfer',
    desc: 'Tekan "Sesuaikan" pada BCA, GoPay, atau Tunai untuk mengisi saldo awal agar tidak minus. Gunakan "Transfer" saat pindah uang antar dompet, atau "+ Tambah Dompet" untuk ShopeePay/Dana.',
  },
  {
    id: 'quick-add',
    tab: 'home',
    selector: '[data-tour="add-tx-btn"]',
    title: 'Catat Cepat (+) & Pintasan 1x Tap',
    desc: 'Habis makan, beli kopi, belanja, atau dapat transferan? Tekan tombol + ini untuk mencatat Pengeluaran, Pemasukan, atau Transfer dalam hitungan detik, atau pakai tombol Catat Cepat 1x Tap di Beranda.',
  },
  {
    id: 'transactions',
    tab: 'home',
    selector: '[data-tour="transactions-card"]',
    title: 'Riwayat Transaksi (Ubah & Hapus)',
    desc: 'Semua catatan muncul di daftar Transaksi Terbaru. Salah ketik nominal? Klik ikon pensil untuk mengubah, atau ikon tempat sampah untuk menghapus (tersedia tombol Urungkan jika tidak sengaja terhapus).',
  },
  {
    id: 'budget',
    tab: 'home',
    selector: '[data-tour="budget-card"]',
    title: 'Anggaran Bulan Ini (Batas Belanja)',
    desc: 'Klik "+ Tambah" untuk memasang batas belanja bulanan per kategori (Makan, Jajan, Transport, Keperluan, Game). Bar progres otomatis terisi setiap kamu mencatat pengeluaran di kategori itu.',
  },
  {
    id: 'reports',
    tab: 'reports',
    selector: '[data-tour="reports-section"]',
    title: 'Laporan Keuangan, Grafik & Ekspor',
    desc: 'Pantau total uang masuk, keluar, dan selisih bersih di tab Laporan. Lihat grafik donat pengeluaran terbesar per kategori, lalu unduh rekap lengkap ke format CSV atau Excel (.xlsx).',
  },
  {
    id: 'goals',
    tab: 'goals',
    selector: '[data-tour="goals-section"]',
    title: 'Target Tabungan & Utang/Piutang',
    desc: 'Buat target nabung (liburan, wishlist, belanja impian) lalu klik "Setor" kapan saja. Catat juga utang atau piutang teman lengkap dengan tanggal jatuh tempo dan tombol tanda Lunas.',
  },
  {
    id: 'header-menu',
    tab: 'home',
    selector: '[data-tour="header-actions"]',
    title: 'Pengingat Harian, Akun & Keluar',
    desc: 'Gunakan 3 tombol kanan atas: ikon "?" untuk putar ulang panduan, Lonceng untuk aktifkan pengingat harian (suara/TTS), dan Profil untuk ubah data, custom nama dompet, serta tombol Keluar Akun.',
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

      {stepId === 'balance' && (
        <div className="rounded-xl bg-white border border-[#B8E0F6] p-2 flex items-center justify-between gap-2">
          <div>
            <p className="text-[8.5px] font-bold uppercase text-slate-400">Total Saldo Kamu</p>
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
        <div className="rounded-xl bg-white border border-[#B8E0F6] p-2 space-y-1.5">
          <div className="grid grid-cols-3 gap-1 text-[8.5px] font-bold text-center">
            <span className="py-0.5 rounded-md bg-[#FFF0F6] border border-[#FFB7D5] text-[#9D174D]">
              Pengeluaran
            </span>
            <span className="py-0.5 rounded-md bg-slate-50 text-slate-400">Pemasukan</span>
            <span className="py-0.5 rounded-md bg-slate-50 text-slate-400">Transfer</span>
          </div>
          <div className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 border border-slate-200 px-2 py-1">
            <div className="min-w-0">
              <p className="text-[8.5px] text-slate-400 font-semibold">Jajan • GoPay</p>
              <p className="text-[10.5px] font-bold text-[#1E3A5F] truncate">Es Matcha Latte</p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <span className="text-[11px] font-extrabold text-rose-600 tabular-nums">Rp 25.000</span>
              <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-md bg-pink-300 text-white text-[9px] font-bold">
                <Plus className="w-2.5 h-2.5" /> Simpan
              </span>
            </div>
          </div>
        </div>
      )}

      {stepId === 'transactions' && (
        <div className="rounded-xl bg-white border border-[#B8E0F6] p-2 space-y-1.5">
          <div className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 border border-sky-100 px-2 py-1">
            <div className="min-w-0">
              <p className="text-[10px] font-bold text-[#1E3A5F] truncate">Makan Siang</p>
              <p className="text-[8.5px] text-slate-400">Makan • Hari ini</p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <span className="text-[10.5px] font-extrabold text-rose-600 tabular-nums">-Rp 25rb</span>
              <span className="p-1 rounded-md bg-[#EBF5FF] text-[#0369A1]">
                <Pencil className="w-2.5 h-2.5" />
              </span>
              <span className="p-1 rounded-md bg-[#FFF0F6] text-pink-600">
                <Trash2 className="w-2.5 h-2.5" />
              </span>
            </div>
          </div>
          <p className="text-[8.5px] font-semibold text-slate-500 text-center">
            Salah hapus? Tenang, muncul tombol Urungkan otomatis.
          </p>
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
            <span className="inline-flex items-center gap-1 text-pink-600 font-semibold">
              <WalletIcon className="w-2.5 h-2.5" /> Piutang Dina: Rp 50rb
            </span>
            <span className="font-bold text-[#0369A1] bg-[#EBF5FF] px-1.5 py-0.5 rounded-full">
              Tandai Lunas
            </span>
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
              <LogOut className="w-3 h-3 text-[#DB2777]" />
            </div>
            <p className="text-[8.5px] font-bold text-[#1E3A5F] mt-1">Akun & Keluar</p>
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
  onClose,
}: TutorialModalProps) {
  const [stepIndex, setStepIndex] = useState(0);
  const [autoPlay, setAutoPlay] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(AUTO_READ_SECONDS);
  const [understood, setUnderstood] = useState(initialUnderstood);
  const [spotlight, setSpotlight] = useState<SpotlightRect | null>(null);
  const [touchStartX, setTouchStartX] = useState<number | null>(null);

  const current = TOUR_STEPS[stepIndex];
  const isFirst = stepIndex === 0;
  const isLast = stepIndex === TOUR_STEPS.length - 1;

  // Automatically switch app tab whenever the current step lives on another tab
  useEffect(() => {
    if (activeTab !== current.tab) {
      onNavigateTab(current.tab);
    }
  }, [activeTab, current.tab, onNavigateTab]);

  // Reset reading pause countdown whenever step changes or autoPlay starts
  useEffect(() => {
    setSecondsLeft(AUTO_READ_SECONDS);
  }, [stepIndex, autoPlay]);

  // Smooth 1-second reading-pause tick when autoPlay is active
  useEffect(() => {
    if (!autoPlay) return;
    if (isLast) {
      // Berhenti lembut di langkah terakhir supaya user sempat centang "Sudah mengerti"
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
        const desiredTop = Math.max(0, absoluteTop - 84);
        window.scrollTo({ top: desiredTop, behavior: 'smooth' });
      }

      const updateRect = () => {
        const rect = target.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) {
          setSpotlight(null);
          return;
        }
        const pad = 6;
        const clampedHeight = Math.min(rect.height, window.innerHeight * 0.42);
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
    [current.selector],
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
    onClose(understood);
  }

  function handleNext() {
    if (isLast) {
      onClose(understood);
    } else {
      setStepIndex((s) => s + 1);
    }
  }

  function handlePrev() {
    if (!isFirst) {
      setStepIndex((s) => s - 1);
    }
  }

  // Place card opposite the spotlight and cap its max-height so it NEVER overlaps the spotlight box
  const viewportHeight = typeof window !== 'undefined' ? window.innerHeight : 800;
  const targetCenterY = spotlight ? spotlight.top + spotlight.height / 2 : viewportHeight * 0.25;
  const placeCardAtTop = spotlight ? targetCenterY > viewportHeight * 0.52 : false;

  const availableHeight = spotlight
    ? placeCardAtTop
      ? Math.max(220, spotlight.top - 90)
      : Math.max(220, viewportHeight - (spotlight.top + spotlight.height) - 24)
    : Math.round(viewportHeight * 0.72);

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

      {/* Compact Guided Tour Popup Card (never overlaps spotlight) */}
      <div
        className={`fixed inset-x-0 z-[60] flex justify-center px-3 sm:px-4 pointer-events-none transition-all duration-300 ${
          placeCardAtTop ? 'top-[72px] sm:top-6' : 'bottom-3 sm:bottom-5'
        }`}
      >
        <div
          style={{ maxHeight: `${availableHeight}px` }}
          onTouchStart={(e) => setTouchStartX(e.touches[0].clientX)}
          onTouchEnd={(e) => {
            if (touchStartX === null) return;
            const diff = touchStartX - e.changedTouches[0].clientX;
            if (diff > 36 && !isLast) setStepIndex((s) => s + 1);
            if (diff < -36 && !isFirst) setStepIndex((s) => s - 1);
            setTouchStartX(null);
          }}
          className="pointer-events-auto relative bg-white w-full max-w-md overflow-y-auto rounded-3xl p-3.5 sm:p-4 border-2 border-[#1E3A5F] shadow-2xl animate-[fadeInUp_0.25s_ease-out] select-none space-y-2.5"
        >
          {/* Smooth Reading-Pause Progress Bar when Auto-Play is running */}
          {autoPlay && (
            <div className="w-full h-1.5 rounded-full bg-sky-100 overflow-hidden">
              <div
                className="h-full bg-pink-400 rounded-full transition-all duration-700 ease-linear"
                style={{ width: `${Math.min(100, autoProgressPct)}%` }}
              />
            </div>
          )}

          {/* Top Bar: Step Counter, Auto-Play with Reading Pause & Close */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="text-[11px] font-extrabold text-[#1E3A5F] bg-[#EBF5FF] border border-[#B8E0F6] px-2.5 py-0.5 rounded-full shrink-0">
                Panduan {stepIndex + 1}/{TOUR_STEPS.length}
              </span>
              {autoPlay && (
                <span className="text-[10px] font-bold text-[#9D174D] bg-[#FFF0F6] border border-[#FFB7D5] px-2 py-0.5 rounded-full whitespace-nowrap">
                  Jeda baca {secondsLeft}d
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setAutoPlay((v) => !v)}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold border transition ${
                  autoPlay
                    ? 'bg-pink-400 text-white border-pink-400'
                    : 'bg-slate-50 text-[#1E3A5F] border-slate-200 hover:bg-sky-50'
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
                className="p-1 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 transition"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Mascot + Title & Explanation */}
          <div key={current.id} className="space-y-2 animate-[slideSwitch_0.25s_ease-out]">
            <div className="flex items-start gap-2.5">
              <div className="w-9 h-9 rounded-full bg-[#EBF5FF] border-2 border-[#1E3A5F] p-0.5 shrink-0 overflow-hidden mt-0.5">
                <CatAvatarSvg mood="happy" />
              </div>
              <div className="min-w-0">
                <h4 className="font-extrabold text-[#1E3A5F] text-sm leading-snug">
                  {current.title}
                </h4>
                <p className="text-[11.5px] text-slate-600 mt-0.5 leading-relaxed">
                  {current.desc}
                </p>
              </div>
            </div>

            {/* Compact Interactive Mini-Screenshot Visual Preview */}
            <StepScreenshotPreview stepId={current.id} />
          </div>

          {/* Checkbox "Saya sudah mengerti" + Dots + Navigation Buttons */}
          <div className="space-y-2 pt-0.5">
            <label
              onClick={() => setUnderstood((prev) => !prev)}
              className={`flex items-center gap-2 px-2.5 py-1.5 rounded-xl border cursor-pointer transition select-none ${
                understood
                  ? 'bg-[#EBF5FF] border-[#7DD3FC] text-[#1E3A5F]'
                  : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-sky-50/50'
              }`}
            >
              <span
                role="checkbox"
                aria-checked={understood}
                className={`w-4 h-4 rounded-md border-2 flex items-center justify-center shrink-0 transition ${
                  understood
                    ? 'bg-pink-400 border-pink-400 text-white'
                    : 'bg-white border-slate-300 text-transparent'
                }`}
              >
                <Check className="w-3 h-3" strokeWidth={3} />
              </span>
              <span className="text-[11px] font-semibold leading-tight">
                Saya sudah mengerti (jangan tampilkan otomatis lagi)
              </span>
            </label>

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
                <span>{isLast ? 'Selesai & Mulai Catat!' : 'Lanjut'}</span>
                {!isLast && <ChevronRight className="w-4 h-4" />}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
