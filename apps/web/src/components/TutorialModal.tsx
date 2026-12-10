import { useCallback, useEffect, useState } from 'react';
import {
  Bell,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Download,
  Pause,
  Play,
  Plus,
  Sparkles,
  Target,
  TrendingDown,
  TrendingUp,
  Wallet as WalletIcon,
  X,
} from 'lucide-react';
import { CatAvatarSvg } from './PastelIllustrations';

export type TourTab = 'home' | 'reports' | 'wallets' | 'goals';

interface TutorialModalProps {
  activeTab: TourTab;
  onNavigateTab: (tab: TourTab) => void;
  onClose: () => void;
}

interface TourStep {
  id: 'balance' | 'wallets' | 'quick-add' | 'budget' | 'reports' | 'goals-notif';
  tab: TourTab;
  selector: string;
  badge: string;
  title: string;
  desc: string;
  tip: string;
}

const TOUR_STEPS: TourStep[] = [
  {
    id: 'balance',
    tab: 'home',
    selector: '[data-tour="balance-card"]',
    badge: 'Apa itu Total Saldo?',
    title: 'Kenalan dengan "Total Saldo Kamu"',
    desc: 'Ini bukan rekening bank asli ya, melainkan catatan gabungan semua uangmu (BCA + GoPay + Tunai). Setiap catat uang masuk atau jajan, angka ini otomatis berubah biar kamu selalu tau sisa uangmu.',
    tip: 'Pemasukan menambah saldo, pengeluaran mengurangi saldo.',
  },
  {
    id: 'wallets',
    tab: 'wallets',
    selector: '[data-tour="wallets-section"]',
    badge: 'Langkah 1 • Wajib Biar Gak Minus',
    title: 'Isi Saldo Awal Dompetmu Dulu',
    desc: 'Buka tab Dompet lalu tekan "Sesuaikan" pada BCA, GoPay, atau Tunai untuk mengisi uang yang kamu pegang sekarang. Kamu juga bisa tekan "+ Tambah Dompet" untuk ShopeePay atau Dana.',
    tip: 'Kalau lupa isi saldo awal lalu langsung catat jajan, saldo bisa terlihat minus.',
  },
  {
    id: 'quick-add',
    tab: 'home',
    selector: '[data-tour="add-tx-btn"]',
    badge: 'Langkah 2 • Catat < 10 Detik',
    title: 'Tekan Tombol + Setiap Habis Jajan',
    desc: 'Habis beli makan, kopi, skincare, atau dapat transferan? Tekan tombol + ini! Pilih Pengeluaran, Pemasukan, atau Transfer antar dompet, isi nominal, lalu Simpan.',
    tip: 'Pindah uang dari BCA ke GoPay pakai menu Transfer agar tidak dihitung boros.',
  },
  {
    id: 'budget',
    tab: 'home',
    selector: '[data-tour="budget-card"]',
    badge: 'Langkah 3 • Kontrol Belanja',
    title: 'Pasang Batas Anggaran Bulan Ini',
    desc: 'Klik "+ Tambah" di kotak Anggaran Bulan Ini untuk menentukan batas jajan atau makan per bulan. Bar progres otomatis terisi setiap kali kamu mencatat pengeluaran di kategori tersebut.',
    tip: 'Cocok banget biar jajan bulanan tetap aman dan terkontrol!',
  },
  {
    id: 'reports',
    tab: 'reports',
    selector: '[data-tour="reports-section"]',
    badge: 'Langkah 4 • Evaluasi',
    title: 'Lihat Grafik & Ekspor Excel/CSV',
    desc: 'Di tab Laporan, kamu bisa cek total uang masuk vs keluar, lihat grafik kategori pengeluaran terbesar, sampai unduh rekap lengkap dalam format Excel (.xlsx) atau CSV.',
    tip: 'Cek seminggu sekali biar tau uang paling banyak lari ke mana.',
  },
  {
    id: 'goals-notif',
    tab: 'goals',
    selector: '[data-tour="goals-section"]',
    badge: 'Langkah 5 • Nabung & Pengingat',
    title: 'Target Tabungan, Utang & Notifikasi',
    desc: 'Buat target nabung (liburan, belanja impian) dan catat utang/piutang teman supaya tidak lupa. Aktifkan juga pengingat harian lewat ikon Lonceng di kanan atas!',
    tip: 'Kamu bisa putar ulang panduan ini kapan saja lewat tombol "?" di atas.',
  },
];

interface SpotlightRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

const AUTO_ADVANCE_MS = 6500;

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

function StepScreenshotPreview({ stepId }: { stepId: TourStep['id'] }) {
  return (
    <div className="rounded-2xl bg-[#F4FAFF] border border-[#B8E0F6] p-2.5 text-left relative overflow-hidden">
      <div className="flex items-center justify-between mb-2">
        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[#0369A1] bg-white border border-[#B8E0F6] px-2 py-0.5 rounded-full">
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
        <div className="rounded-xl bg-white border border-[#B8E0F6] p-2.5 shadow-xs space-y-2">
          <div>
            <p className="text-[9px] font-bold uppercase tracking-wider text-slate-400">
              Total Saldo Kamu
            </p>
            <p className="text-base font-extrabold text-[#1E3A5F] tabular-nums">Rp 650.000</p>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <div className="rounded-lg bg-[#EBF5FF] px-2 py-1.5 border border-[#B8E0F6]/80">
              <div className="flex items-center justify-between text-[9px] font-semibold text-[#0369A1]">
                <span>Pemasukan</span>
                <TrendingUp className="w-2.5 h-2.5" />
              </div>
              <p className="text-[11px] font-bold text-emerald-600 tabular-nums">+Rp 700.000</p>
            </div>
            <div className="rounded-lg bg-[#FFF0F6] px-2 py-1.5 border border-[#FFB7D5]/80">
              <div className="flex items-center justify-between text-[9px] font-semibold text-[#BE185D]">
                <span>Pengeluaran</span>
                <TrendingDown className="w-2.5 h-2.5" />
              </div>
              <p className="text-[11px] font-bold text-rose-600 tabular-nums">-Rp 50.000</p>
            </div>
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
            <div key={w.name} className={`rounded-xl p-2 border ${w.cls}`}>
              <div className="flex items-center gap-1 text-[9px] font-bold text-[#1E3A5F]">
                <CreditCard className="w-2.5 h-2.5 shrink-0" />
                <span>{w.name}</span>
              </div>
              <p className="text-[10px] font-extrabold text-[#1E3A5F] mt-1 tabular-nums">{w.amount}</p>
              <span className="mt-1.5 inline-block w-full text-center py-0.5 rounded-md bg-white text-[8.5px] font-bold text-pink-500 border border-pink-200">
                Sesuaikan
              </span>
            </div>
          ))}
        </div>
      )}

      {stepId === 'quick-add' && (
        <div className="rounded-xl bg-white border border-[#B8E0F6] p-2.5 space-y-2">
          <div className="grid grid-cols-3 gap-1 text-[9px] font-bold text-center">
            <span className="py-1 rounded-lg bg-[#FFF0F6] border border-[#FFB7D5] text-[#9D174D]">
              Pengeluaran
            </span>
            <span className="py-1 rounded-lg bg-slate-50 text-slate-400">Pemasukan</span>
            <span className="py-1 rounded-lg bg-slate-50 text-slate-400">Transfer</span>
          </div>
          <div className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 border border-slate-200 px-2.5 py-1.5">
            <div>
              <p className="text-[9px] text-slate-400 font-semibold">Jajan • GoPay</p>
              <p className="text-[11px] font-bold text-[#1E3A5F]">Es Matcha Latte</p>
            </div>
            <span className="text-xs font-extrabold text-rose-600 tabular-nums">Rp 25.000</span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1 text-[9px] font-semibold text-slate-500">
              <Plus className="w-3 h-3 text-[#0369A1]" /> Tekan tombol + di bawah
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-pink-300 text-white text-[9.5px] font-bold">
              Simpan
            </span>
          </div>
        </div>
      )}

      {stepId === 'budget' && (
        <div className="rounded-xl bg-white border border-[#B8E0F6] p-2.5 space-y-2">
          {[
            { label: 'Jajan', used: 'Rp 120.000', limit: 'Rp 300.000', pct: 40, bar: 'bg-pink-300' },
            { label: 'Makan', used: 'Rp 250.000', limit: 'Rp 500.000', pct: 50, bar: 'bg-sky-300' },
          ].map((b) => (
            <div key={b.label} className="space-y-1">
              <div className="flex justify-between text-[9.5px] font-bold text-[#1E3A5F]">
                <span>{b.label}</span>
                <span className="text-slate-500 tabular-nums">
                  {b.used} / {b.limit}
                </span>
              </div>
              <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
                <div className={`h-full rounded-full ${b.bar}`} style={{ width: `${b.pct}%` }} />
              </div>
            </div>
          ))}
        </div>
      )}

      {stepId === 'reports' && (
        <div className="rounded-xl bg-white border border-[#B8E0F6] p-2.5 flex items-center gap-3">
          <svg viewBox="0 0 36 36" className="w-12 h-12 -rotate-90 shrink-0" aria-hidden="true">
            <circle cx="18" cy="18" r="15.915" fill="transparent" stroke="#7dd3fc" strokeWidth="5" strokeDasharray="45 55" />
            <circle cx="18" cy="18" r="15.915" fill="transparent" stroke="#f9a8d4" strokeWidth="5" strokeDasharray="35 65" strokeDashoffset="-45" />
            <circle cx="18" cy="18" r="15.915" fill="transparent" stroke="#fde68a" strokeWidth="5" strokeDasharray="20 80" strokeDashoffset="-80" />
          </svg>
          <div className="flex-1 space-y-1 text-[9.5px]">
            <div className="flex justify-between">
              <span className="font-semibold text-slate-600">Makan</span>
              <span className="font-bold text-[#1E3A5F]">45%</span>
            </div>
            <div className="flex justify-between">
              <span className="font-semibold text-slate-600">Jajan</span>
              <span className="font-bold text-[#1E3A5F]">35%</span>
            </div>
            <div className="inline-flex items-center gap-1 mt-0.5 px-2 py-0.5 rounded-full bg-[#FFB7D5]/60 text-[#1E3A5F] font-bold text-[8.5px]">
              <Download className="w-2.5 h-2.5" /> Ekspor Excel / CSV
            </div>
          </div>
        </div>
      )}

      {stepId === 'goals-notif' && (
        <div className="rounded-xl bg-white border border-[#B8E0F6] p-2.5 space-y-2">
          <div className="flex items-center justify-between text-[10px]">
            <span className="inline-flex items-center gap-1 font-bold text-[#1E3A5F]">
              <Target className="w-3 h-3 text-sky-500" /> Wishlist Liburan
            </span>
            <span className="font-extrabold text-[#0369A1] bg-[#EBF5FF] px-1.5 py-0.5 rounded-full">60%</span>
          </div>
          <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
            <div className="h-full bg-sky-300 rounded-full w-3/5" />
          </div>
          <div className="flex items-center justify-between pt-0.5 text-[9px]">
            <span className="inline-flex items-center gap-1 text-pink-600 font-semibold">
              <WalletIcon className="w-2.5 h-2.5" /> Piutang Dina: Rp 50rb
            </span>
            <span className="inline-flex items-center gap-1 text-[#0369A1] font-bold bg-[#EBF5FF] px-1.5 py-0.5 rounded-full">
              <Bell className="w-2.5 h-2.5" /> Pengingat Aktif
            </span>
          </div>
        </div>
      )}
    </div>
  );
}

export function TutorialModal({ activeTab, onNavigateTab, onClose }: TutorialModalProps) {
  const [stepIndex, setStepIndex] = useState(0);
  const [autoPlay, setAutoPlay] = useState(false);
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

  const measureTarget = useCallback(
    (shouldScroll: boolean) => {
      const target = findVisibleTarget(current.selector);
      if (!target) {
        setSpotlight(null);
        return;
      }

      if (shouldScroll) {
        target.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
      }

      const updateRect = () => {
        const rect = target.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) {
          setSpotlight(null);
          return;
        }
        const pad = 8;
        setSpotlight({
          top: Math.max(8, rect.top - pad),
          left: Math.max(8, rect.left - pad),
          width: Math.min(window.innerWidth - 16, rect.width + pad * 2),
          height: rect.height + pad * 2,
        });
      };

      updateRect();
      if (shouldScroll) {
        // Re-measure after smooth scroll finishes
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

  // Optional auto-play timer that advances step automatically
  useEffect(() => {
    if (!autoPlay) return;
    const timer = window.setTimeout(() => {
      if (isLast) {
        setAutoPlay(false);
        onClose();
      } else {
        setStepIndex((s) => s + 1);
      }
    }, AUTO_ADVANCE_MS);
    return () => window.clearTimeout(timer);
  }, [autoPlay, stepIndex, isLast, onClose]);

  function handleNext() {
    if (isLast) {
      onClose();
    } else {
      setStepIndex((s) => s + 1);
    }
  }

  function handlePrev() {
    if (!isFirst) {
      setStepIndex((s) => s - 1);
    }
  }

  // Decide whether to place card at top or bottom so it avoids overlapping the spotlight
  const viewportHeight = typeof window !== 'undefined' ? window.innerHeight : 800;
  const targetCenterY = spotlight ? spotlight.top + spotlight.height / 2 : viewportHeight / 2;
  const placeCardAtTop = spotlight ? targetCenterY > viewportHeight * 0.52 : false;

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
          <span className="absolute -top-3.5 left-4 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-pink-400 text-white text-[10px] font-extrabold shadow-md whitespace-nowrap">
            Bagian ini
          </span>
        </div>
      )}

      {/* Guided Tour Popup Card */}
      <div
        className={`fixed inset-x-0 z-[60] flex justify-center px-3 sm:px-4 pointer-events-none transition-all duration-300 ${
          placeCardAtTop
            ? 'top-4 sm:top-6'
            : 'bottom-4 sm:bottom-6'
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
          className="pointer-events-auto relative bg-white w-full max-w-md max-h-[78vh] overflow-y-auto rounded-3xl p-4 sm:p-5 border-2 border-[#B8E0F6] shadow-2xl animate-[fadeInUp_0.25s_ease-out] select-none space-y-3"
        >
          {/* Top Bar: Step Counter, Auto-Play Toggle & Close */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="text-[11px] font-extrabold text-[#0369A1] bg-[#EBF5FF] border border-[#B8E0F6] px-2.5 py-0.5 rounded-full shrink-0">
                Panduan {stepIndex + 1}/{TOUR_STEPS.length}
              </span>
              <span className="text-[10px] font-bold text-pink-600 bg-[#FFF0F6] px-2 py-0.5 rounded-full truncate">
                {current.badge}
              </span>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setAutoPlay((v) => !v)}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold border transition ${
                  autoPlay
                    ? 'bg-pink-400 text-white border-pink-400'
                    : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-sky-50'
                }`}
                title="Putar panduan otomatis"
              >
                {autoPlay ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                <span>{autoPlay ? 'Jeda' : 'Otomatis'}</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Lewati panduan"
                className="p-1 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 transition"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Mascot + Title & Explanation */}
          <div key={current.id} className="space-y-2.5 animate-[slideSwitch_0.25s_ease-out]">
            <div className="flex items-start gap-2.5">
              <div className="w-10 h-10 rounded-full bg-[#EBF5FF] border-2 border-[#1E3A5F] p-0.5 shrink-0 overflow-hidden mt-0.5">
                <CatAvatarSvg mood="happy" />
              </div>
              <div className="min-w-0">
                <h4 className="font-extrabold text-[#1E3A5F] text-sm sm:text-base leading-snug">
                  {current.title}
                </h4>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">{current.desc}</p>
              </div>
            </div>

            {/* Interactive Mini-Screenshot Visual Preview */}
            <StepScreenshotPreview stepId={current.id} />

            {/* Friendly Tip Strip */}
            <div className="rounded-xl bg-[#FFF9E6] border border-amber-200/80 px-3 py-1.5 text-[11px] font-medium text-amber-900">
              <span className="font-bold">Tips:</span> {current.tip}
            </div>
          </div>

          {/* Step Dots */}
          <div className="flex items-center justify-center gap-1.5 pt-0.5">
            {TOUR_STEPS.map((s, idx) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setStepIndex(idx)}
                aria-label={`Langkah ${idx + 1}`}
                className={`h-2 rounded-full transition-all ${
                  idx === stepIndex ? 'w-6 bg-pink-400' : 'w-2 bg-slate-200 hover:bg-sky-200'
                }`}
              />
            ))}
          </div>

          {/* Navigation Buttons */}
          <div className="flex items-center gap-2">
            {!isFirst ? (
              <button
                type="button"
                onClick={handlePrev}
                className="inline-flex items-center justify-center gap-1 px-3.5 py-2.5 rounded-2xl bg-sky-100 hover:bg-sky-200 text-[#1E3A5F] font-bold text-xs transition shrink-0"
              >
                <ChevronLeft className="w-4 h-4" />
                Kembali
              </button>
            ) : (
              <button
                type="button"
                onClick={onClose}
                className="px-3.5 py-2.5 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-500 font-bold text-xs transition shrink-0"
              >
                Lewati
              </button>
            )}

            <button
              type="button"
              onClick={handleNext}
              className="flex-1 inline-flex items-center justify-center gap-1 py-2.5 px-4 rounded-2xl bg-pink-300 hover:bg-pink-400 active:scale-[0.99] text-white font-bold text-xs transition border-b-2 border-pink-400 shadow-sm"
            >
              <span>{isLast ? 'Selesai & Mulai Catat!' : 'Lanjut'}</span>
              {!isLast && <ChevronRight className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
