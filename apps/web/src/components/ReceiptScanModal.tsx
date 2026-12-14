import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  Check,
  CheckCircle2,
  Image as ImageIcon,
  Plus,
  Receipt,
  Sparkles,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';
import { formatHariTanggal, formatNominalInput, formatRupiah, parseNominal } from '../data/initialData';
import {
  convertForeignToIdr,
  FOREIGN_CURRENCY_RATES,
  type ForeignCurrencyCode,
} from '../lib/financeMath';
import { isNativeCapacitor } from '../lib/notifications';
import { getAiScanUsage, scanReceipt, shrinkImageDataUrl } from '../lib/receiptScanner';
import {
  guessWalletId,
  prepareReceiptItems,
  receiptItemCoverage,
  summarizeReceiptItems,
  type ReceiptItem,
  type ReceiptScanResult,
} from '../lib/receiptParser';
import type { TransactionType, Wallet } from '../types/finance';
import { WalletSelect } from './WalletSelect';

export interface ReceiptScanSingleDraft {
  txType: TransactionType;
  title: string;
  amount: number;
  date: string;
  category: string;
  walletId: string;
  toWalletId?: string;
  note: string;
  receiptImage: string;
}

export interface ReceiptScanSplitDraft {
  merchant: string;
  date: string;
  walletId: string;
  items: ReceiptItem[];
  receiptImage: string;
}

interface ReceiptScanModalProps {
  open: boolean;
  onClose: () => void;
  categories: string[];
  incomeCategories?: string[];
  wallets: Wallet[];
  defaultWalletId: string;
  defaultCategory: string;
  userId: string | null;
  aiEnabled: boolean;
  dailyLimit: number;
  saving: boolean;
  onApplySingle: (draft: ReceiptScanSingleDraft, mode: 'fill' | 'save') => void;
  onApplySplit: (draft: ReceiptScanSplitDraft) => Promise<void>;
}

type Phase = 'idle' | 'scanning' | 'preview' | 'error';

const MIN_SCAN_MS = 1900;
const MAX_ATTACHMENT_CHARS = 250_000;
const SCAN_STEPS = [
  'Membuka struknya...',
  'Membaca baris per baris...',
  'Menghitung total & pajak...',
  'Mencocokkan kategori tiap item...',
  'Merapikan hasil bacaan...',
];

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

function isSupportedForeignCurrency(code: string): code is ForeignCurrencyCode {
  return code in FOREIGN_CURRENCY_RATES;
}

/** Penanda kecil untuk kolom yang bacaannya belum pasti. */
function FieldFlag({ show, text }: { show: boolean; text: string }) {
  if (!show) return null;
  return (
    <span className="ml-1 inline-flex items-center gap-0.5 rounded-full bg-[#FFF9E6] px-1.5 py-[1px] align-middle text-[9px] font-bold text-amber-800">
      <AlertTriangle className="h-2.5 w-2.5" />
      {text}
    </span>
  );
}

/** Judul grup bergaya iOS Settings. */
function SectionTitle({ children, aside }: { children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <div className="mb-1.5 flex items-end justify-between gap-2 px-5">
      <h5 className="text-[11px] font-semibold uppercase tracking-[0.07em] text-slate-400">
        {children}
      </h5>
      {aside}
    </div>
  );
}

/** Kartu inset-grouped bergaya iOS: satu blok putih, garis pemisah rambut. */
function IosCard({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-4 divide-y divide-[#EDEDF2] overflow-hidden rounded-[14px] border border-[#E3E3EA] bg-white">
      {children}
    </div>
  );
}

function CatReadingReceiptSvg() {
  return (
    <div className="relative mx-auto h-[132px] w-[152px] select-none">
      <div
        className="absolute inset-x-6 bottom-1 h-16 rounded-full bg-[#FFE4F1] blur-md"
        style={{ animation: 'receiptGlow 1.7s ease-in-out infinite' }}
      />

      {/* Struk kertas */}
      <div className="absolute bottom-0 left-1/2 h-[86px] w-[72px] -translate-x-1/2 overflow-hidden rounded-b-xl rounded-t-md border-2 border-[#1E3A5F] bg-white px-2 pt-2 shadow-[0_3px_0_#1E3A5F]">
        <div className="space-y-[5px]">
          <div className="mx-auto h-[5px] w-8 rounded-full bg-[#1E3A5F]/70" />
          {[10, 8, 9, 7, 10, 8, 9].map((w, i) => (
            <div
              key={i}
              className="h-[3px] rounded-full bg-sky-200"
              style={{ width: `${w * 6}%` }}
            />
          ))}
        </div>
        <div
          className="absolute left-0 right-0 top-2 h-[3px] bg-[#FF7FB8] shadow-[0_0_12px_3px_rgba(255,127,184,0.85)]"
          style={{ animation: 'scanBeamSweep 1.6s ease-in-out infinite' }}
        />
      </div>

      {/* Kucing membaca */}
      <div
        className="absolute left-1/2 top-0 -translate-x-1/2"
        style={{ animation: 'catReadBob 2.4s ease-in-out infinite' }}
      >
        <svg width="80" height="66" viewBox="0 0 86 70" aria-hidden="true">
          <path
            d="M18 21 L13 4 L32 13 Z"
            fill="#FFFFFF"
            stroke="#1E3A5F"
            strokeWidth="3"
            strokeLinejoin="round"
          />
          <path
            d="M68 21 L73 4 L54 13 Z"
            fill="#FFFFFF"
            stroke="#1E3A5F"
            strokeWidth="3"
            strokeLinejoin="round"
          />
          <path d="M19.5 17.5 L16.5 8.5 L27 14 Z" fill="#FBCFE8" />
          <path d="M66.5 17.5 L69.5 8.5 L59 14 Z" fill="#FBCFE8" />
          <ellipse
            cx="43"
            cy="37"
            rx="27"
            ry="22"
            fill="#FFFFFF"
            stroke="#1E3A5F"
            strokeWidth="3"
          />
          <ellipse cx="24" cy="42" rx="4.6" ry="3" fill="#FBCFE8" opacity="0.9" />
          <ellipse cx="62" cy="42" rx="4.6" ry="3" fill="#FBCFE8" opacity="0.9" />
          <path
            d="M31.5 34 q4 4 8 0"
            stroke="#1E3A5F"
            strokeWidth="2.8"
            fill="none"
            strokeLinecap="round"
          />
          <path
            d="M46.5 34 q4 4 8 0"
            stroke="#1E3A5F"
            strokeWidth="2.8"
            fill="none"
            strokeLinecap="round"
          />
          <path d="M43 40.5 l2.6 2.2 -2.6 2.2 -2.6 -2.2 Z" fill="#F9A8D4" />
          <path
            d="M39.5 45 q3.5 3 7 0"
            stroke="#1E3A5F"
            strokeWidth="2.2"
            fill="none"
            strokeLinecap="round"
          />
        </svg>
      </div>
    </div>
  );
}

export function ReceiptScanModal({
  open,
  onClose,
  categories,
  incomeCategories = ['Gaji', 'Bonus', 'Freelance', 'Hadiah', 'Lainnya'],
  wallets,
  defaultWalletId,
  defaultCategory,
  userId,
  aiEnabled,
  dailyLimit,
  saving,
  onApplySingle,
  onApplySplit,
}: ReceiptScanModalProps) {
  const safeDefaultCategory = categories.includes(defaultCategory)
    ? defaultCategory
    : categories[0] || defaultCategory;

  const [phase, setPhase] = useState<Phase>('idle');
  const [errorText, setErrorText] = useState('');
  const [progressIdx, setProgressIdx] = useState(0);
  const [notice, setNotice] = useState('');
  const [result, setResult] = useState<ReceiptScanResult | null>(null);

  const [scanImage, setScanImage] = useState('');
  const [attachmentImage, setAttachmentImage] = useState('');

  const [txType, setTxType] = useState<TransactionType>('expense');
  const [title, setTitle] = useState('');
  const [amountText, setAmountText] = useState('');
  const [date, setDate] = useState(() => todayIso());
  const [category, setCategory] = useState(safeDefaultCategory);
  const [walletId, setWalletId] = useState(defaultWalletId);
  const [toWalletId, setToWalletId] = useState(wallets[1]?.id || defaultWalletId);
  const [note, setNote] = useState('');
  const [items, setItems] = useState<ReceiptItem[]>([]);
  const [excluded, setExcluded] = useState<number[]>([]);
  const [currency, setCurrency] = useState<string>('IDR');
  const [foreignTotal, setForeignTotal] = useState(0);
  const [rateText, setRateText] = useState('');
  const [usageTick, setUsageTick] = useState(0);

  const runIdRef = useRef(0);
  const online = typeof navigator === 'undefined' || navigator.onLine !== false;
  const nativeApp = isNativeCapacitor();
  const offlineWebBlocked = !online && !nativeApp;

  const usage = useMemo(
    () => getAiScanUsage(userId, dailyLimit),
    [userId, dailyLimit, usageTick],
  );

  const resetAll = useCallback(() => {
    setPhase('idle');
    setErrorText('');
    setProgressIdx(0);
    setNotice('');
    setResult(null);
    setScanImage('');
    setAttachmentImage('');
    setTxType('expense');
    setTitle('');
    setAmountText('');
    setDate(todayIso());
    setCategory(safeDefaultCategory);
    setWalletId(defaultWalletId);
    setToWalletId(wallets[1]?.id || defaultWalletId);
    setNote('');
    setItems([]);
    setExcluded([]);
    setCurrency('IDR');
    setForeignTotal(0);
    setRateText('');
    setUsageTick((prev) => prev + 1);
  }, [safeDefaultCategory, defaultWalletId, wallets]);

  useEffect(() => {
    if (open) {
      resetAll();
    } else {
      runIdRef.current += 1;
    }
    // Sengaja hanya bergantung pada status buka/tutup: default form tidak boleh
    // me-reset pratinjau ketika data dompet/kategori diperbarui di latar.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (phase !== 'scanning') return;
    const timer = window.setInterval(() => {
      setProgressIdx((prev) => (prev + 1) % SCAN_STEPS.length);
    }, 1150);
    return () => window.clearInterval(timer);
  }, [phase]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && phase !== 'scanning') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, phase, onClose]);

  const amountValue = parseNominal(amountText);

  const handleFile = useCallback(
    async (file: File) => {
      const runId = runIdRef.current + 1;
      runIdRef.current = runId;
      setPhase('scanning');
      setErrorText('');
      setProgressIdx(0);
      setNotice('');
      const startedAt = Date.now();

      try {
        const outcome = await scanReceipt({
          file,
          categories: Array.from(new Set([...categories, ...incomeCategories])),
          fallbackCategory: safeDefaultCategory,
          walletNames: wallets.map((w) => w.name),
          userId,
          aiEnabled,
          dailyLimit,
        });
        const elapsed = Date.now() - startedAt;
        if (elapsed < MIN_SCAN_MS) await wait(MIN_SCAN_MS - elapsed);
        if (runIdRef.current !== runId) return;

        const scanned = outcome.result;
        if (!scanned.isReceipt) {
          setPhase('error');
          setErrorText(
            'Sepertinya foto ini bukan struk atau nota. Coba foto bagian nominal & daftar belanjanya ya.',
          );
          return;
        }
        if (scanned.total <= 0 && scanned.items.length === 0) {
          setPhase('error');
          setErrorText(
            'Nominalnya belum terbaca. Coba foto ulang dengan cahaya lebih terang, atau isi manual ya.',
          );
          return;
        }

        const scannedCurrency = isSupportedForeignCurrency(scanned.currency)
          ? scanned.currency
          : 'IDR';
        const rate = isSupportedForeignCurrency(scannedCurrency)
          ? FOREIGN_CURRENCY_RATES[scannedCurrency].defaultRate
          : 0;
        const rupiahTotal =
          scannedCurrency === 'IDR'
            ? scanned.total
            : convertForeignToIdr(scanned.total, rate);

        const itemNote = summarizeReceiptItems(scanned.items);
        const fxNote =
          scannedCurrency === 'IDR'
            ? ''
            : `${scanned.total} ${scannedCurrency} @ Rp ${rate.toLocaleString('id-ID')}`;

        setResult(scanned);
        setScanImage(outcome.scanImage);
        setNotice(outcome.notice);
        setTxType(scanned.txType);
        setTitle(
          scanned.merchant ||
            itemNote ||
            (scanned.txType === 'income'
              ? 'Dana Masuk'
              : scanned.txType === 'transfer'
                ? 'Transfer Saldo'
                : 'Belanja'),
        );
        setAmountText(formatNominalInput(String(rupiahTotal)));
        setDate(scanned.date || todayIso());
        const nextCat =
          scanned.txType === 'income'
            ? incomeCategories.includes(scanned.category)
              ? scanned.category
              : incomeCategories[incomeCategories.length - 1] || 'Lainnya'
            : scanned.txType === 'transfer'
              ? 'Transfer'
              : scanned.category || safeDefaultCategory;
        setCategory(nextCat);
        const guessedWallet = guessWalletId(scanned.paymentMethod, wallets) || defaultWalletId;
        setWalletId(guessedWallet);
        setToWalletId(wallets.find((w) => w.id !== guessedWallet)?.id || defaultWalletId);
        setNote([itemNote, fxNote].filter(Boolean).join(' • '));
        setItems(scanned.items);
        setExcluded([]);
        setCurrency(scannedCurrency);
        setForeignTotal(scannedCurrency === 'IDR' ? 0 : scanned.total);
        setRateText(scannedCurrency === 'IDR' ? '' : String(rate));
        setPhase('preview');
        setUsageTick((prev) => prev + 1);

        void shrinkImageDataUrl(outcome.scanImage, 900, 0.62)
          .then(async (small) => {
            const capped =
              small.length <= MAX_ATTACHMENT_CHARS
                ? small
                : await shrinkImageDataUrl(outcome.scanImage, 640, 0.5);
            if (runIdRef.current === runId) setAttachmentImage(capped);
          })
          .catch(() => {
            if (runIdRef.current === runId) setAttachmentImage(outcome.scanImage);
          });
      } catch (err: unknown) {
        if (runIdRef.current !== runId) return;
        const elapsed = Date.now() - startedAt;
        if (elapsed < MIN_SCAN_MS) await wait(MIN_SCAN_MS - elapsed);
        if (runIdRef.current !== runId) return;
        setPhase('error');
        setErrorText(
          err instanceof Error
            ? err.message
            : 'Struknya belum bisa dibaca. Coba foto ulang ya.',
        );
      }
    },
    [
      aiEnabled,
      categories,
      dailyLimit,
      incomeCategories,
      safeDefaultCategory,
      defaultWalletId,
      userId,
      wallets,
    ],
  );

  const applyRate = useCallback(
    (raw: string) => {
      setRateText(raw);
      const rate = Number(raw.replace(/[^\d]/g, ''));
      if (!rate || foreignTotal <= 0) return;
      setAmountText(formatNominalInput(String(convertForeignToIdr(foreignTotal, rate))));
    },
    [foreignTotal],
  );

  const toggleItem = useCallback((idx: number) => {
    setExcluded((prev) =>
      prev.includes(idx) ? prev.filter((i) => i !== idx) : [...prev, idx],
    );
  }, []);

  const updateItem = useCallback((idx: number, patch: Partial<ReceiptItem>) => {
    setItems((prev) => prev.map((item, i) => (i === idx ? { ...item, ...patch } : item)));
  }, []);

  const removeItem = useCallback((idx: number) => {
    setItems((prev) => prev.filter((_, i) => i !== idx));
    setExcluded((prev) => prev.filter((i) => i !== idx).map((i) => (i > idx ? i - 1 : i)));
  }, []);

  const addItem = useCallback(() => {
    setItems((prev) => [
      ...prev,
      { name: '', qty: 1, price: 0, category: categories[0] || safeDefaultCategory },
    ]);
  }, [categories, safeDefaultCategory]);

  if (!open) return null;

  const confidence = result?.confidence || 'medium';
  const confidenceLabel =
    confidence === 'high' ? 'Yakin' : confidence === 'medium' ? 'Cukup yakin' : 'Perlu dicek';
  const confidenceClass =
    confidence === 'high'
      ? 'bg-emerald-50 text-emerald-700'
      : confidence === 'medium'
        ? 'bg-amber-50 text-amber-800'
        : 'bg-[#FFF0F6] text-[#9D174D]';

  const persistAttachment = attachmentImage || scanImage;
  const activeRate = Number(rateText.replace(/[^\d]/g, '')) || 0;
  // Item dari AI/OCR mengikuti mata uang struk; untuk split semuanya harus Rupiah.
  const idrItems: ReceiptItem[] =
    currency === 'IDR'
      ? items
      : items.map((item) => ({ ...item, price: convertForeignToIdr(item.price, activeRate) }));

  const selectedIdx = idrItems.map((_, idx) => idx).filter((idx) => !excluded.includes(idx));
  const selectedItems = selectedIdx.map((idx) => idrItems[idx]);
  const selectedTotal = selectedItems.reduce((acc, item) => acc + item.price, 0);
  const coverage = receiptItemCoverage(idrItems, amountValue);
  const splitItems =
    amountValue > 0 && selectedItems.length > 0
      ? prepareReceiptItems(idrItems, amountValue, selectedIdx)
      : [];
  // Pecah per item hanya untuk pengeluaran: pemasukan/transfer tetap 1 transaksi.
  const canMulti = txType === 'expense' && splitItems.length >= 2 && amountValue > 0;
  const itemCount = splitItems.length;

  const draftBase = {
    txType,
    title: title.trim(),
    amount: amountValue,
    date: date || todayIso(),
    category: txType === 'transfer' ? 'Transfer' : category,
    walletId,
    ...(txType === 'transfer' ? { toWalletId } : {}),
    note: note.trim(),
    receiptImage: persistAttachment,
  };

  const handleSaveSingle = () => {
    if (amountValue <= 0) {
      setErrorText('Nominal belum terisi. Isi nominalnya dulu ya.');
      return;
    }
    onApplySingle(draftBase, 'save');
  };

  const handleFillForm = () => {
    if (amountValue <= 0) {
      setErrorText('Nominal belum terisi. Isi nominalnya dulu ya.');
      return;
    }
    onApplySingle(draftBase, 'fill');
  };

  const handleSplit = async () => {
    if (!canMulti || !result) return;
    setErrorText('');
    await onApplySplit({
      merchant: title.trim(),
      date: date || todayIso(),
      walletId,
      items: splitItems,
      receiptImage: persistAttachment,
    });
  };

  const headerSubtitle =
    phase === 'preview' && result
      ? itemCount >= 2
        ? `${itemCount} item terpilih dari ${items.length} baris • siap jadi ${itemCount} transaksi`
        : `${items.length} baris terbaca • 1 transaksi`
      : 'Foto struk, semua item terisi otomatis';

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end justify-center bg-slate-900/45 backdrop-blur-[3px] sm:items-center sm:p-4"
      onClick={() => {
        if (phase !== 'scanning') onClose();
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[94vh] w-full flex-col overflow-hidden rounded-t-[28px] bg-white shadow-[0_-8px_40px_rgba(15,23,42,0.25)] sm:max-h-[88vh] sm:max-w-lg sm:rounded-[28px] sm:shadow-2xl"
      >
        {/* ---------------- HEADER ---------------- */}
        <div className="shrink-0 border-b border-[#EFEFF4] px-5 pb-3 pt-2.5">
          <div className="mx-auto mb-2.5 h-1.5 w-9 rounded-full bg-[#D8D8DE] sm:hidden" />
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h4 className="flex items-center gap-1.5 text-[21px] font-extrabold leading-tight tracking-[-0.02em] text-[#1E3A5F]">
                Scan Struk
                <span className="rounded-full bg-[#FFF0F6] px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wide text-[#DB2777]">
                  AI
                </span>
              </h4>
              <p className="mt-0.5 truncate text-[12px] font-medium leading-tight text-slate-500">
                {headerSubtitle}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              disabled={phase === 'scanning'}
              aria-label="Tutup scan struk"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#F2F2F7] text-slate-500 transition active:scale-95 disabled:opacity-40"
            >
              <X className="h-4 w-4" strokeWidth={2.5} />
            </button>
          </div>
        </div>

        {/* ---------------- BODY ---------------- */}
        <div className="flex-1 overflow-y-auto overscroll-contain bg-[#F2F2F7]">
          {/* ---------- IDLE ---------- */}
          {phase === 'idle' && (
            <div className="space-y-4 px-4 pb-5 pt-4">
              <div className="rounded-[18px] border border-[#E3E3EA] bg-white px-4 pb-4 pt-3 text-center">
                <CatReadingReceiptSvg />
                <p className="mt-1 text-[14px] font-bold text-[#1E3A5F]">
                  Kucing siap baca strukmu
                </p>
                <p className="mx-auto mt-1 max-w-[19rem] text-[12px] leading-relaxed text-slate-500">
                  Semua baris belanja dibaca satu per satu, lalu otomatis jadi transaksi terpisah
                  per item.
                </p>
              </div>

              <div className="space-y-2">
                <label
                  className={`flex h-12 items-center justify-center gap-2 rounded-[14px] text-[15px] font-semibold transition active:scale-[0.99] ${
                    offlineWebBlocked
                      ? 'cursor-not-allowed bg-[#E9E9EE] text-slate-400'
                      : 'cursor-pointer bg-[#F472B6] text-white shadow-[0_1px_2px_rgba(219,39,119,0.35)] hover:bg-[#EC4899]'
                  }`}
                >
                  <Camera className="h-4.5 w-4.5" strokeWidth={2.25} />
                  Ambil Foto Struk
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    className="sr-only"
                    disabled={offlineWebBlocked}
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (file) void handleFile(file);
                    }}
                  />
                </label>
                <label
                  className={`flex h-12 items-center justify-center gap-2 rounded-[14px] text-[15px] font-semibold transition active:scale-[0.99] ${
                    offlineWebBlocked
                      ? 'cursor-not-allowed bg-[#E9E9EE] text-slate-400'
                      : 'cursor-pointer bg-white text-[#0369A1] shadow-[0_1px_2px_rgba(15,23,42,0.08)] hover:bg-[#F8FCFF]'
                  }`}
                >
                  <ImageIcon className="h-4.5 w-4.5" strokeWidth={2.25} />
                  Pilih dari Galeri
                  <input
                    type="file"
                    accept="image/*"
                    className="sr-only"
                    disabled={offlineWebBlocked}
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (file) void handleFile(file);
                    }}
                  />
                </label>
              </div>

              <div className="rounded-[14px] border border-[#E3E3EA] bg-white px-4 py-3">
                <p className="text-[11px] font-semibold uppercase tracking-[0.07em] text-slate-400">
                  Yang dibaca otomatis
                </p>
                <ul className="mt-1.5 space-y-1">
                  {[
                    'Setiap item belanja + jumlahnya',
                    'Total, pajak, service, dan diskon',
                    'Nama toko, tanggal, dan metode bayar',
                    'Kategori tiap item',
                  ].map((row) => (
                    <li key={row} className="flex items-start gap-2 text-[12.5px] text-slate-600">
                      <Check
                        className="mt-[2px] h-3.5 w-3.5 shrink-0 text-emerald-500"
                        strokeWidth={3}
                      />
                      {row}
                    </li>
                  ))}
                </ul>
              </div>

              {offlineWebBlocked && (
                <p className="rounded-[14px] bg-[#FFF9E6] px-3.5 py-2.5 text-[12px] font-medium leading-relaxed text-amber-900">
                  Kamu sedang offline. Scan offline hanya tersedia di aplikasi Android (model OCR
                  sudah terpasang di HP). Catat manual tetap bisa kok.
                </p>
              )}

              <div className="space-y-1 text-center">
                {userId && aiEnabled && !offlineWebBlocked && (
                  <p className="text-[11.5px] font-medium text-slate-500">
                    Sisa jatah scan AI hari ini: {usage.remaining}× dari {dailyLimit}×
                  </p>
                )}
                {!aiEnabled && (
                  <p className="text-[11.5px] font-medium text-slate-500">
                    Scan AI dinonaktifkan admin — tetap bisa pakai pembaca offline.
                  </p>
                )}
                <p className="text-[11px] text-slate-400">
                  Foto tidak disimpan di server.
                </p>
              </div>
            </div>
          )}

          {/* ---------- SCANNING ---------- */}
          {phase === 'scanning' && (
            <div className="px-4 py-10 text-center">
              <CatReadingReceiptSvg />
              <p className="mt-2 text-[15px] font-bold text-[#1E3A5F]">
                {SCAN_STEPS[progressIdx]}
              </p>
              <div className="mt-2 inline-flex items-center gap-1">
                {[0, 1, 2].map((i) => (
                  <span
                    key={i}
                    className="h-1.5 w-1.5 rounded-full bg-[#DB2777]"
                    style={{ animation: `scanDotBlink 1.1s ${i * 0.16}s ease-in-out infinite` }}
                  />
                ))}
              </div>
              <p className="mt-3 text-[12px] text-slate-400">Sebentar ya, jangan ditutup...</p>
            </div>
          )}

          {/* ---------- ERROR ---------- */}
          {phase === 'error' && (
            <div className="space-y-3 px-4 py-5">
              <div className="rounded-[18px] border border-[#E3E3EA] bg-white px-4 py-5 text-center">
                <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-[#FFF0F6]">
                  <AlertTriangle className="h-5 w-5 text-[#DB2777]" />
                </div>
                <p className="mt-2.5 text-[14px] font-bold text-[#1E3A5F]">Struknya kurang jelas</p>
                <p className="mx-auto mt-1 max-w-[20rem] text-[12.5px] leading-relaxed text-slate-500">
                  {errorText}
                </p>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={resetAll}
                  className="h-11 rounded-[14px] bg-[#F472B6] text-[14px] font-semibold text-white shadow-[0_1px_2px_rgba(219,39,119,0.35)] transition active:scale-[0.99]"
                >
                  Foto Ulang
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="h-11 rounded-[14px] bg-white text-[14px] font-semibold text-[#0369A1] shadow-[0_1px_2px_rgba(15,23,42,0.08)] transition active:scale-[0.99]"
                >
                  Isi Manual
                </button>
              </div>
            </div>
          )}

          {/* ---------- PREVIEW ---------- */}
          {phase === 'preview' && result && (
            <div className="pb-4">
              {/* Hero nominal */}
              <div className="px-5 pb-3 pt-4">
                <p className="text-[11px] font-semibold uppercase tracking-[0.07em] text-slate-400">
                  Total struk
                </p>
                <div className="mt-1 flex items-baseline gap-1.5">
                  <span className="pb-1.5 text-[15px] font-bold text-slate-400">Rp</span>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={amountText}
                    onChange={(e) => setAmountText(formatNominalInput(e.target.value))}
                    aria-label="Total struk"
                    className="w-full border-0 bg-transparent p-0 text-[34px] font-extrabold leading-none tracking-[-0.03em] text-[#1E3A5F] tabular-nums outline-none placeholder:text-slate-300"
                    placeholder="0"
                  />
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center gap-1 rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-[#0369A1] shadow-[0_1px_2px_rgba(15,23,42,0.06)]">
                    <Sparkles className="h-3 w-3" />
                    {result.source === 'ai' ? 'Dibaca AI' : 'Dibaca offline'}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${confidenceClass}`}
                  >
                    <CheckCircle2 className="h-3 w-3" />
                    {confidenceLabel}
                  </span>
                  {scanImage && (
                    <button
                      type="button"
                      onClick={() => {
                        const win = window.open();
                        if (win) {
                          win.document.write(
                            `<title>Foto Struk</title><img src="${scanImage}" style="max-width:100%" alt="Foto struk" />`,
                          );
                        }
                      }}
                      className="inline-flex items-center gap-1 rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-slate-600 shadow-[0_1px_2px_rgba(15,23,42,0.06)]"
                    >
                      <ImageIcon className="h-3 w-3" />
                      Lihat Foto
                    </button>
                  )}
                </div>
              </div>

              {/* Segmented control */}
              <div className="mx-4 flex rounded-[10px] bg-[#E9E9EF] p-[3px]">
                {(['expense', 'income', 'transfer'] as const).map((t) => {
                  const active = txType === t;
                  return (
                    <button
                      key={t}
                      type="button"
                      onClick={() => {
                        setTxType(t);
                        if (t === 'income' && !incomeCategories.includes(category)) {
                          setCategory(incomeCategories[incomeCategories.length - 1] || 'Lainnya');
                        } else if (t === 'expense' && !categories.includes(category)) {
                          setCategory(safeDefaultCategory);
                        }
                      }}
                      className={`h-8 flex-1 rounded-[8px] text-[12.5px] transition ${
                        active
                          ? 'bg-white font-bold text-[#1E3A5F] shadow-[0_1px_3px_rgba(15,23,42,0.14)]'
                          : 'font-semibold text-slate-500'
                      }`}
                    >
                      {t === 'expense' ? 'Keluar' : t === 'income' ? 'Masuk' : 'Transfer'}
                    </button>
                  );
                })}
              </div>

              {notice && (
                <p className="mx-4 mt-3 rounded-[12px] bg-[#FFF9E6] px-3.5 py-2 text-[11.5px] font-medium leading-relaxed text-amber-900">
                  {notice}
                </p>
              )}

              {result.warnings.length > 0 && (
                <ul className="mx-4 mt-3 space-y-1.5">
                  {result.warnings.map((w) => (
                    <li
                      key={w}
                      className="flex items-start gap-1.5 rounded-[12px] bg-[#FFF0F6] px-3 py-2 text-[11.5px] font-medium leading-relaxed text-[#9D174D]"
                    >
                      <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
                      <span>{w}</span>
                    </li>
                  ))}
                </ul>
              )}

              {/* Detail transaksi */}
              <section className="mt-4">
                <SectionTitle>Detail</SectionTitle>
                <IosCard>
                  <div className="flex items-center gap-3 px-4 py-2.5">
                    <span className="w-[70px] shrink-0 text-[13px] text-slate-500">
                      Nama
                      <FieldFlag show={!result.merchant} text="?" />
                    </span>
                    <input
                      type="text"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="Indomaret Sudirman"
                      className="min-w-0 flex-1 border-0 bg-transparent p-0 text-right text-[13.5px] font-semibold text-[#1E3A5F] outline-none placeholder:font-normal placeholder:text-slate-300"
                    />
                  </div>

                  {txType !== 'transfer' && (
                    <div className="px-4 py-2.5">
                      <div className="flex items-center justify-between gap-3">
                        <span className="shrink-0 text-[13px] text-slate-500">Kategori</span>
                        <span className="truncate text-[13.5px] font-semibold text-[#1E3A5F]">
                          {category}
                        </span>
                      </div>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {(txType === 'income' ? incomeCategories : categories).map((cat) => (
                          <button
                            key={cat}
                            type="button"
                            onClick={() => setCategory(cat)}
                            className={`rounded-full px-2.5 py-1 text-[11.5px] font-semibold transition ${
                              category === cat
                                ? 'bg-[#1E3A5F] text-white'
                                : 'bg-[#F2F2F7] text-slate-600'
                            }`}
                          >
                            {cat}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="flex items-center gap-3 px-4 py-2.5">
                    <span className="w-[70px] shrink-0 text-[13px] text-slate-500">
                      Tanggal
                      <FieldFlag show={!result.date} text="?" />
                    </span>
                    <div className="min-w-0 flex-1 text-right">
                      <input
                        type="date"
                        value={date}
                        onChange={(e) => setDate(e.target.value)}
                        className="w-full border-0 bg-transparent p-0 text-right text-[13.5px] font-semibold text-[#1E3A5F] outline-none"
                      />
                    </div>
                  </div>

                  <div className="px-4 py-2.5">
                    <div className="flex items-center justify-between gap-3">
                      <span className="shrink-0 text-[13px] text-slate-500">
                        {txType === 'transfer' ? 'Dari dompet' : 'Dompet'}
                      </span>
                      <span className="truncate text-[13.5px] font-semibold text-[#1E3A5F]">
                        {wallets.find((w) => w.id === walletId)?.name || 'Pilih dompet'}
                      </span>
                    </div>
                    <div className="mt-2">
                      <WalletSelect wallets={wallets} value={walletId} onChange={setWalletId} />
                    </div>
                    {result.paymentMethod && (
                      <p className="mt-1.5 text-[11px] text-slate-400">
                        Tertera di struk: {result.paymentMethod}
                      </p>
                    )}
                  </div>

                  {txType === 'transfer' && (
                    <div className="px-4 py-2.5">
                      <div className="flex items-center justify-between gap-3">
                        <span className="shrink-0 text-[13px] text-slate-500">Ke dompet</span>
                      </div>
                      <div className="mt-2">
                        <WalletSelect wallets={wallets} value={toWalletId} onChange={setToWalletId} />
                      </div>
                    </div>
                  )}
                </IosCard>
              </section>

              {/* Kurs asing */}
              {currency !== 'IDR' && (
                <section className="mt-4">
                  <SectionTitle>Kurs {currency}</SectionTitle>
                  <IosCard>
                    <div className="flex items-center gap-3 px-4 py-2.5">
                      <span className="shrink-0 text-[13px] text-slate-500">Total di struk</span>
                      <span className="flex-1 text-right text-[13.5px] font-semibold text-[#1E3A5F] tabular-nums">
                        {foreignTotal.toLocaleString('id-ID')} {currency}
                      </span>
                    </div>
                    <div className="flex items-center gap-3 px-4 py-2.5">
                      <span className="shrink-0 text-[13px] text-slate-500">Kurs per 1 {currency}</span>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={rateText}
                        onChange={(e) => applyRate(e.target.value)}
                        className="min-w-0 flex-1 border-0 bg-transparent p-0 text-right text-[13.5px] font-semibold text-[#1E3A5F] tabular-nums outline-none"
                      />
                    </div>
                    <p className="px-4 pb-2.5 text-[11px] leading-snug text-slate-400">
                      Kurs default dipakai biar cepat. Ubah sesuai kurs bank hari ini bila perlu.
                    </p>
                  </IosCard>
                </section>
              )}

              {/* Item */}
              <section className="mt-4">
                <SectionTitle
                  aside={
                    <button
                      type="button"
                      onClick={addItem}
                      className="inline-flex items-center gap-0.5 text-[11.5px] font-semibold text-[#0369A1]"
                    >
                      <Plus className="h-3 w-3" strokeWidth={3} />
                      Tambah
                    </button>
                  }
                >
                  Item terbaca · {items.length}
                </SectionTitle>

                {items.length === 0 ? (
                  <div className="mx-4 rounded-[14px] border border-[#E3E3EA] bg-white px-4 py-4 text-center">
                    <p className="text-[12.5px] font-medium leading-relaxed text-slate-500">
                      Daftar item tidak terbaca di struk ini. Kamu bisa tambah manual, atau simpan
                      sebagai satu transaksi.
                    </p>
                    <button
                      type="button"
                      onClick={addItem}
                      className="mt-2 inline-flex items-center gap-1 rounded-full bg-[#EBF5FF] px-3 py-1.5 text-[12px] font-semibold text-[#0369A1]"
                    >
                      <Plus className="h-3.5 w-3.5" strokeWidth={3} />
                      Tambah item
                    </button>
                  </div>
                ) : (
                  <div className="mx-4 divide-y divide-[#EDEDF2] overflow-hidden rounded-[14px] border border-[#E3E3EA] bg-white">
                    {items.map((item, idx) => {
                      const on = !excluded.includes(idx);
                      return (
                        <div
                          key={`${item.name}-${idx}`}
                          className={`flex items-start gap-2.5 px-3 py-2.5 transition ${
                            on ? '' : 'opacity-45'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => toggleItem(idx)}
                            role="checkbox"
                            aria-checked={on}
                            aria-label={`Sertakan ${item.name || 'item'}`}
                            className={`mt-0.5 flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full border-2 transition active:scale-90 ${
                              on
                                ? 'border-[#F472B6] bg-[#F472B6] text-white'
                                : 'border-[#CFCFD6] bg-white text-transparent'
                            }`}
                          >
                            <Check className="h-3 w-3" strokeWidth={3.5} />
                          </button>

                          <div className="min-w-0 flex-1">
                            <input
                              type="text"
                              value={item.name}
                              onChange={(e) => updateItem(idx, { name: e.target.value })}
                              placeholder="Nama item"
                              className="w-full border-0 bg-transparent p-0 text-[13px] font-semibold text-[#1E3A5F] outline-none placeholder:font-normal placeholder:text-slate-300"
                            />
                            <div className="mt-1 flex items-center gap-1.5">
                              <span className="rounded-md bg-[#F2F2F7] px-1.5 py-0.5 text-[10px] font-bold text-slate-500">
                                ×{item.qty}
                              </span>
                              <select
                                value={item.category}
                                onChange={(e) => updateItem(idx, { category: e.target.value })}
                                aria-label={`Kategori ${item.name || 'item'}`}
                                className="max-w-[7.5rem] rounded-md border-0 bg-[#F2F2F7] px-1.5 py-0.5 text-[10px] font-bold text-slate-600 outline-none"
                              >
                                {categories.map((cat) => (
                                  <option key={cat} value={cat}>
                                    {cat}
                                  </option>
                                ))}
                              </select>
                            </div>
                          </div>

                          <div className="flex shrink-0 items-center gap-1">
                            <span className="text-[11px] font-bold text-slate-400">Rp</span>
                            <input
                              type="text"
                              inputMode="numeric"
                              value={
                                currency === 'IDR'
                                  ? formatNominalInput(String(item.price))
                                  : String(item.price)
                              }
                              onChange={(e) =>
                                updateItem(idx, {
                                  price:
                                    currency === 'IDR'
                                      ? parseNominal(e.target.value)
                                      : Number(e.target.value.replace(/[^\d]/g, '')) || 0,
                                })
                              }
                              aria-label={`Harga ${item.name || 'item'}`}
                              className="w-[4.5rem] border-0 bg-transparent p-0 text-right text-[13px] font-bold text-[#1E3A5F] tabular-nums outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => removeItem(idx)}
                              aria-label={`Hapus item ${item.name || idx + 1}`}
                              className="flex h-7 w-7 items-center justify-center rounded-full text-slate-300 transition hover:bg-[#FFF0F6] hover:text-[#DB2777] active:scale-90"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {items.length > 0 && (
                  <div className="mx-4 mt-2 flex items-center justify-between px-1">
                    <p className="text-[11px] font-medium text-slate-400">
                      {selectedIdx.length} dari {items.length} item dipilih
                    </p>
                    {coverage.itemsTotal > 0 && (
                      <p
                        className={`text-[11px] font-semibold ${
                          coverage.matches ? 'text-emerald-600' : 'text-amber-700'
                        }`}
                      >
                        {coverage.matches
                          ? 'Cocok dengan total'
                          : `Selisih ${formatRupiah(Math.abs(coverage.diff))}`}
                      </p>
                    )}
                  </div>
                )}
              </section>

              {/* Ringkasan */}
              {items.length > 0 && (
                <section className="mt-4">
                  <SectionTitle>Ringkasan</SectionTitle>
                  <IosCard>
                    <div className="flex items-center justify-between px-4 py-2.5">
                      <span className="text-[13px] text-slate-500">Jumlah item dipilih</span>
                      <span className="text-[13.5px] font-semibold text-[#1E3A5F] tabular-nums">
                        {formatRupiah(selectedTotal)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between px-4 py-2.5">
                      <span className="text-[13px] text-slate-500">
                        {coverage.diff >= 0 ? 'Pajak / service / selisih' : 'Diskon / selisih'}
                      </span>
                      <span
                        className={`text-[13.5px] font-semibold tabular-nums ${
                          coverage.diff >= 0 ? 'text-slate-500' : 'text-emerald-600'
                        }`}
                      >
                        {coverage.diff >= 0 ? '+' : '−'}
                        {formatRupiah(Math.abs(coverage.diff))}
                      </span>
                    </div>
                    <div className="flex items-center justify-between bg-[#FAFAFC] px-4 py-2.5">
                      <span className="text-[13px] font-semibold text-[#1E3A5F]">Total struk</span>
                      <span className="text-[14px] font-extrabold text-[#1E3A5F] tabular-nums">
                        {formatRupiah(amountValue)}
                      </span>
                    </div>
                  </IosCard>
                </section>
              )}

              {/* Catatan */}
              <section className="mt-4">
                <SectionTitle>Catatan</SectionTitle>
                <IosCard>
                  <div className="px-4 py-2.5">
                    <input
                      type="text"
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      placeholder="Misal: Nasi Goreng ×2, Es Teh ×1"
                      className="w-full border-0 bg-transparent p-0 text-[13px] text-[#1E3A5F] outline-none placeholder:text-slate-300"
                    />
                  </div>
                </IosCard>
              </section>

              <p className="mt-3 px-5 text-center text-[10.5px] leading-snug text-slate-400">
                Tanggal terbaca: {formatHariTanggal(date) || '-'} •{' '}
                {result.source === 'ai'
                  ? 'Foto diproses AI dan tidak disimpan di server.'
                  : 'Dibaca langsung di perangkatmu.'}
              </p>
            </div>
          )}
        </div>

        {/* ---------------- FOOTER (preview) ---------------- */}
        {phase === 'preview' && (
          <div className="shrink-0 border-t border-[#EFEFF4] bg-white/95 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 backdrop-blur">
            {errorText && (
              <p className="mb-2 rounded-[12px] bg-[#FFF0F6] px-3 py-2 text-[11.5px] font-semibold text-[#9D174D]">
                {errorText}
              </p>
            )}

            <button
              type="button"
              disabled={saving || (canMulti ? itemCount < 2 : amountValue <= 0)}
              onClick={() => {
                if (canMulti) {
                  void handleSplit();
                } else {
                  handleSaveSingle();
                }
              }}
              className="flex h-12 w-full items-center justify-center gap-1.5 rounded-[14px] bg-[#F472B6] text-[15px] font-bold text-white shadow-[0_1px_2px_rgba(219,39,119,0.35)] transition active:scale-[0.99] disabled:opacity-50"
            >
              {saving
                ? 'Menyimpan...'
                : canMulti
                  ? `Simpan ${itemCount} Transaksi`
                  : 'Simpan 1 Transaksi'}
            </button>

            <div className="mt-2 grid grid-cols-2 gap-2">
              {canMulti ? (
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleSaveSingle}
                  className="h-10 rounded-[12px] bg-[#F2F2F7] text-[12.5px] font-semibold text-[#1E3A5F] transition active:scale-[0.99] disabled:opacity-50"
                >
                  Gabung 1 Transaksi
                </button>
              ) : (
                <button
                  type="button"
                  disabled={saving}
                  onClick={resetAll}
                  className="h-10 rounded-[12px] bg-[#F2F2F7] text-[12.5px] font-semibold text-[#1E3A5F] transition active:scale-[0.99] disabled:opacity-50"
                >
                  Scan Ulang
                </button>
              )}
              <button
                type="button"
                disabled={saving}
                onClick={handleFillForm}
                className="inline-flex h-10 items-center justify-center gap-1 rounded-[12px] bg-[#EBF5FF] text-[12.5px] font-semibold text-[#0369A1] transition active:scale-[0.99] disabled:opacity-50"
              >
                <Wand2 className="h-3.5 w-3.5" />
                Koreksi di Form
              </button>
            </div>

            {canMulti && (
              <p className="mt-2 flex items-center justify-center gap-1 text-[10.5px] font-medium text-slate-400">
                <Receipt className="h-3 w-3" />
                Tiap item jadi satu transaksi, total tetap {formatRupiah(amountValue)}
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
