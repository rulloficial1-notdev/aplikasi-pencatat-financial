import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Image as ImageIcon,
  Receipt,
  Scissors,
  Sparkles,
  Wand2,
  X,
} from 'lucide-react';
import { formatHariTanggal, formatNominalInput, formatRupiah, parseNominal } from '../data/initialData';
import { convertForeignToIdr, FOREIGN_CURRENCY_RATES, type ForeignCurrencyCode } from '../lib/financeMath';
import { isNativeCapacitor } from '../lib/notifications';
import { getAiScanUsage, scanReceipt, shrinkImageDataUrl } from '../lib/receiptScanner';
import {
  buildSplitItems,
  guessWalletId,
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
  'Kucing membuka struknya...',
  'Membaca tulisan strukmu...',
  'Menghitung total & pajak...',
  'Mencocokkan kategori...',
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
    <span className="inline-flex items-center gap-0.5 ml-1 px-1.5 py-[1px] rounded-full bg-[#FFF9E6] border border-amber-200 text-[9px] font-bold text-amber-800 align-middle">
      <AlertTriangle className="w-2.5 h-2.5" />
      {text}
    </span>
  );
}

function CatReadingReceiptSvg() {
  return (
    <div className="relative w-[168px] h-[148px] mx-auto select-none">
      <div
        className="absolute inset-x-6 bottom-1 h-20 rounded-full bg-[#FFE4F1] blur-md"
        style={{ animation: 'receiptGlow 1.7s ease-in-out infinite' }}
      />

      {/* Struk kertas */}
      <div className="absolute bottom-0 left-1/2 -translate-x-1/2 w-[80px] h-[96px] rounded-b-xl rounded-t-md bg-white border-2 border-[#1E3A5F] shadow-[0_3px_0_#1E3A5F] px-2 pt-2 overflow-hidden">
        <div className="space-y-[5px]">
          <div className="h-[5px] w-8 mx-auto rounded-full bg-[#1E3A5F]/70" />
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
        className="absolute left-1/2 -translate-x-1/2 top-0"
        style={{ animation: 'catReadBob 2.4s ease-in-out infinite' }}
      >
        <svg width="88" height="72" viewBox="0 0 86 70" aria-hidden="true">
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
          {/* Mata setengah tertutup karena fokus membaca */}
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
          <path
            d="M12 36 l-6 -2 M12 41 l-6 1 M74 36 l6 -2 M74 41 l6 1"
            stroke="#7DD3FC"
            strokeWidth="2"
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
    setCurrency('IDR');
    setForeignTotal(0);
    setRateText('');
    setUsageTick((prev) => prev + 1);
  }, [safeDefaultCategory, defaultWalletId]);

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
    [aiEnabled, categories, dailyLimit, defaultCategory, defaultWalletId, userId, wallets],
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

  if (!open) return null;

  const confidence = result?.confidence || 'medium';
  const confidenceLabel =
    confidence === 'high' ? 'Yakin' : confidence === 'medium' ? 'Cukup yakin' : 'Perlu dicek';
  const confidenceClass =
    confidence === 'high'
      ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
      : confidence === 'medium'
        ? 'bg-[#FFF9E6] border-amber-200 text-amber-800'
        : 'bg-[#FFF0F6] border-[#FFB7D5] text-[#9D174D]';

  const persistAttachment = attachmentImage || scanImage;
  const activeRate = Number(rateText.replace(/[^\d]/g, '')) || 0;
  // Item dari AI/OCR mengikuti mata uang struk; untuk split semuanya harus Rupiah.
  const idrItems: ReceiptItem[] =
    currency === 'IDR'
      ? items
      : items.map((item) => ({ ...item, price: convertForeignToIdr(item.price, activeRate) }));
  const itemsTotal = idrItems.reduce((acc, item) => acc + item.price, 0);
  const splitItems =
    amountValue > 0 && idrItems.length > 0
      ? buildSplitItems({ items: idrItems, total: amountValue })
      : [];
  const canSplit = splitItems.length >= 2 && amountValue > 0;

  const handleSaveSingle = () => {
    if (amountValue <= 0) {
      setErrorText('Nominal belum terisi. Isi nominalnya dulu ya.');
      return;
    }
    onApplySingle(
      {
        txType,
        title: title.trim(),
        amount: amountValue,
        date: date || todayIso(),
        category: txType === 'transfer' ? 'Transfer' : category,
        walletId,
        ...(txType === 'transfer' ? { toWalletId } : {}),
        note: note.trim(),
        receiptImage: persistAttachment,
      },
      'save',
    );
  };

  const handleFillForm = () => {
    if (amountValue <= 0) {
      setErrorText('Nominal belum terisi. Isi nominalnya dulu ya.');
      return;
    }
    onApplySingle(
      {
        txType,
        title: title.trim(),
        amount: amountValue,
        date: date || todayIso(),
        category: txType === 'transfer' ? 'Transfer' : category,
        walletId,
        ...(txType === 'transfer' ? { toWalletId } : {}),
        note: note.trim(),
        receiptImage: persistAttachment,
      },
      'fill',
    );
  };

  const handleSplit = async () => {
    if (!canSplit || !result) return;
    setErrorText('');
    await onApplySplit({
      merchant: title.trim(),
      date: date || todayIso(),
      walletId,
      items: splitItems,
      receiptImage: persistAttachment,
    });
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-slate-900/45 backdrop-blur-[2px] p-3 sm:p-4 overflow-y-auto"
      onClick={() => {
        if (phase !== 'scanning') onClose();
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-md bg-white rounded-3xl border-2 border-[#B8E0F6] shadow-xl p-4 sm:p-5 space-y-3 max-h-[92vh] overflow-y-auto animate-[fadeInUp_0.22s_ease-out]"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="w-10 h-10 rounded-full bg-[#FFF0F6] border-2 border-[#1E3A5F] flex items-center justify-center">
              <Receipt className="w-5 h-5 text-[#DB2777]" />
            </span>
            <div>
              <h4 className="font-extrabold text-[#1E3A5F] text-base leading-tight">Scan Struk AI</h4>
              <p className="text-[11px] text-slate-500 leading-tight">
                Foto struk, form terisi otomatis ✨
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={phase === 'scanning'}
            aria-label="Tutup scan struk"
            className="p-1.5 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 transition disabled:opacity-40"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* ---------------- IDLE ---------------- */}
        {phase === 'idle' && (
          <div className="space-y-3">
            <div className="rounded-2xl bg-[#F8FCFF] border-2 border-dashed border-[#B8E0F6] p-4 text-center space-y-2">
              <CatReadingReceiptSvg />
              <p className="text-xs font-bold text-[#1E3A5F]">
                Kucing siap bantu baca strukmu!
              </p>
              <p className="text-[11px] text-slate-500 leading-relaxed">
                Ambil foto struk belanja, kucing akan membacakan total, nama toko, tanggal, dan
                kategori yang pas.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <label
                className={`flex flex-col items-center gap-1 py-3 rounded-2xl border-2 text-[11px] font-bold transition focus-within:ring-2 focus-within:ring-[#1E3A5F] focus-within:ring-offset-1 ${
                  offlineWebBlocked
                    ? 'bg-slate-50 border-slate-200 text-slate-400 cursor-not-allowed'
                    : 'bg-pink-300 hover:bg-pink-400 text-white border-[#1E3A5F] shadow-[0_2px_0_#1E3A5F] cursor-pointer'
                }`}
              >
                <Camera className="w-4 h-4" />
                Ambil Foto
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
                className={`flex flex-col items-center gap-1 py-3 rounded-2xl border-2 text-[11px] font-bold transition focus-within:ring-2 focus-within:ring-[#1E3A5F] focus-within:ring-offset-1 ${
                  offlineWebBlocked
                    ? 'bg-slate-50 border-slate-200 text-slate-400 cursor-not-allowed'
                    : 'bg-[#EBF5FF] hover:bg-sky-100 text-[#0369A1] border-[#1E3A5F] shadow-[0_2px_0_#1E3A5F] cursor-pointer'
                }`}
              >
                <ImageIcon className="w-4 h-4" />
                Pilih Galeri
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

            {offlineWebBlocked && (
              <p className="text-[11px] font-semibold text-amber-800 bg-[#FFF9E6] border border-amber-200 rounded-xl px-3 py-2 leading-relaxed">
                Kamu sedang offline. Scan offline hanya tersedia di aplikasi Android (model OCR
                sudah terpasang di HP). Catat manual tetap bisa kok 💛
              </p>
            )}

            {userId && aiEnabled && !offlineWebBlocked && (
              <p className="text-[10.5px] font-semibold text-slate-500 text-center">
                Sisa jatah scan AI hari ini: {usage.remaining}× dari {dailyLimit}×
              </p>
            )}
            {!aiEnabled && (
              <p className="text-[10.5px] font-semibold text-slate-500 text-center">
                Scan AI sedang dinonaktifkan admin — tetap bisa pakai pembaca offline.
              </p>
            )}
          </div>
        )}

        {/* ---------------- SCANNING ---------------- */}
        {phase === 'scanning' && (
          <div className="py-4 text-center space-y-3">
            <CatReadingReceiptSvg />
            <p className="text-sm font-extrabold text-[#1E3A5F]">{SCAN_STEPS[progressIdx]}</p>
            <div className="inline-flex items-center gap-1">
              {[0, 1, 2].map((i) => (
                <span
                  key={i}
                  className="w-1.5 h-1.5 rounded-full bg-[#DB2777]"
                  style={{
                    animation: `scanDotBlink 1.1s ${i * 0.16}s ease-in-out infinite`,
                  }}
                />
              ))}
            </div>
            <p className="text-[11px] text-slate-400">Sebentar ya, jangan tutup dulu...</p>
          </div>
        )}

        {/* ---------------- ERROR ---------------- */}
        {phase === 'error' && (
          <div className="space-y-3">
            <div className="rounded-2xl bg-[#FFF0F6] border-2 border-[#FFB7D5] p-4 text-center space-y-1.5">
              <AlertTriangle className="w-7 h-7 text-[#DB2777] mx-auto" />
              <p className="text-xs font-extrabold text-[#9D174D]">Struknya kurang jelas</p>
              <p className="text-[11px] text-[#9D174D]/80 leading-relaxed">{errorText}</p>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={resetAll}
                className="py-2.5 rounded-2xl bg-pink-300 hover:bg-pink-400 text-white font-bold text-xs border-b-2 border-pink-400"
              >
                Coba Foto Ulang
              </button>
              <button
                type="button"
                onClick={onClose}
                className="py-2.5 rounded-2xl bg-[#EBF5FF] hover:bg-sky-100 text-[#0369A1] font-bold text-xs border-2 border-[#B8E0F6]"
              >
                Isi Manual Saja
              </button>
            </div>
          </div>
        )}

        {/* ---------------- PREVIEW ---------------- */}
        {phase === 'preview' && result && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#EBF5FF] border border-[#B8E0F6] text-[10px] font-bold text-[#0369A1]">
                <Sparkles className="w-3 h-3" />
                {result.source === 'ai' ? 'Dibaca AI' : 'Dibaca offline'}
              </span>
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-bold ${confidenceClass}`}
              >
                <CheckCircle2 className="w-3 h-3" />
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
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100 border border-slate-200 text-[10px] font-bold text-slate-600"
                >
                  <ImageIcon className="w-3 h-3" />
                  Lihat Foto
                </button>
              )}
            </div>

            {notice && (
              <p className="text-[10.5px] font-semibold text-amber-900 bg-[#FFF9E6] border border-amber-200 rounded-xl px-3 py-1.5 leading-relaxed">
                {notice}
              </p>
            )}

            {result.warnings.length > 0 && (
              <ul className="space-y-1">
                {result.warnings.map((w) => (
                  <li
                    key={w}
                    className="flex items-start gap-1.5 text-[10.5px] font-semibold text-[#9D174D] bg-[#FFF0F6] border border-[#FFB7D5] rounded-xl px-2.5 py-1.5 leading-relaxed"
                  >
                    <AlertTriangle className="w-3 h-3 mt-0.5 shrink-0" />
                    <span>{w}</span>
                  </li>
                ))}
              </ul>
            )}

            <div className="grid grid-cols-3 gap-1.5">
              {(['expense', 'income', 'transfer'] as const).map((t) => (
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
                  className={`py-1.5 rounded-xl text-[11px] font-bold border transition ${
                    txType === t
                      ? t === 'income'
                        ? 'bg-[#EBF5FF] border-[#0369A1] text-[#0369A1]'
                        : t === 'transfer'
                          ? 'bg-[#FFF9E6] border-amber-400 text-amber-900'
                          : 'bg-[#FFF0F6] border-[#DB2777] text-[#9D174D]'
                      : 'bg-slate-50 border-slate-200 text-slate-500'
                  }`}
                >
                  {t === 'expense' ? 'Pengeluaran' : t === 'income' ? 'Pemasukan' : 'Transfer'}
                </button>
              ))}
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-500 mb-1">
                Keterangan / Nama Toko
                <FieldFlag show={!result.merchant} text="tak terbaca" />
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Misal: Indomaret Sudirman"
                className="w-full px-3.5 py-2 rounded-2xl bg-slate-50 border border-slate-200 text-xs font-semibold text-[#1E3A5F]"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] font-bold text-slate-500 mb-1">
                  Nominal (Rp)
                  <FieldFlag
                    show={
                      itemsTotal > 0 &&
                      amountValue > 0 &&
                      Math.abs(itemsTotal - amountValue) / amountValue > 0.15
                    }
                    text="beda dgn item"
                  />
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-2 text-[11px] font-bold text-slate-400">
                    Rp
                  </span>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={amountText}
                    onChange={(e) => setAmountText(formatNominalInput(e.target.value))}
                    className="w-full pl-8 pr-3 py-2 rounded-2xl bg-slate-50 border border-slate-200 text-xs font-bold text-[#1E3A5F]"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-500 mb-1">
                  Tanggal
                  <FieldFlag show={!result.date} text="dari struk?" />
                </label>
                <input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-2xl bg-slate-50 border border-slate-200 text-[11px] font-semibold text-[#1E3A5F]"
                />
              </div>
            </div>

            {currency !== 'IDR' && (
              <div className="rounded-2xl bg-[#FFF9E6] border-2 border-amber-200 p-2.5 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10.5px] font-extrabold text-amber-900">
                    Struk dalam {currency} → Rupiah
                  </span>
                  <span className="text-[10.5px] font-bold text-amber-900/80">
                    {foreignTotal.toLocaleString('id-ID')} {currency}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="text-[10px] font-bold text-amber-900/80 shrink-0">
                    Kurs Rp
                  </span>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={rateText}
                    onChange={(e) => applyRate(e.target.value)}
                    className="flex-1 px-2 py-1 rounded-lg bg-white border border-amber-200 text-[11px] font-bold text-[#1E3A5F]"
                  />
                  <span className="text-[10px] font-bold text-emerald-700 shrink-0">
                    = {formatRupiah(amountValue)}
                  </span>
                </div>
                <p className="text-[9.5px] text-amber-900/70 leading-snug">
                  Kurs default dipakai biar cepat. Kamu bisa ubah sesuai kurs bank hari ini.
                </p>
              </div>
            )}

            {txType !== 'transfer' && (
              <div>
                <p className="text-[11px] font-bold text-slate-500 mb-1">Kategori</p>
                <div className="flex flex-wrap gap-1.5">
                  {(txType === 'income' ? incomeCategories : categories).map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCategory(cat)}
                      className={`px-2.5 py-1 rounded-full text-[10.5px] font-bold border transition ${
                        category === cat
                          ? 'bg-[#FFF0F6] border-[#1E3A5F] text-[#9D174D]'
                          : 'bg-slate-50 border-slate-200 text-slate-500'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div>
              <p className="text-[11px] font-bold text-slate-500 mb-1">
                {txType === 'transfer' ? 'Dari Dompet' : 'Dompet / Metode'}
              </p>
              <WalletSelect wallets={wallets} value={walletId} onChange={setWalletId} />
              {txType === 'transfer' && (
                <div className="mt-2">
                  <p className="text-[11px] font-bold text-slate-500 mb-1">Ke Dompet Tujuan</p>
                  <WalletSelect wallets={wallets} value={toWalletId} onChange={setToWalletId} />
                </div>
              )}
              {result.paymentMethod && (
                <p className="text-[10px] font-semibold text-slate-400 mt-1">
                  Tertera di struk: {result.paymentMethod}
                </p>
              )}
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-500 mb-1">
                Catatan (ringkasan item)
              </label>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Misal: Nasi Goreng ×2, Es Teh ×1"
                className="w-full px-3.5 py-2 rounded-2xl bg-slate-50 border border-slate-200 text-[11px] text-[#1E3A5F]"
              />
            </div>

            {items.length > 0 && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <p className="text-[11px] font-bold text-slate-500">
                    Item terbaca ({items.length})
                  </p>
                  <p className="text-[10px] font-semibold text-slate-400">
                    {formatRupiah(itemsTotal)}
                  </p>
                </div>
                <div className="rounded-2xl border border-slate-200 divide-y divide-slate-100 max-h-44 overflow-y-auto">
                  {items.map((item, idx) => (
                    <div
                      key={`${item.name}-${idx}`}
                      className="flex items-center gap-1.5 px-2.5 py-1.5"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-[11px] font-bold text-[#1E3A5F] truncate">
                          {item.name}
                          {item.qty > 1 ? ` ×${item.qty}` : ''}
                        </p>
                        <select
                          value={item.category}
                          onChange={(e) => {
                            const next = e.target.value;
                            setItems((prev) =>
                              prev.map((row, i) =>
                                i === idx ? { ...row, category: next } : row,
                              ),
                            );
                          }}
                          className="mt-0.5 px-1.5 py-0.5 rounded-md bg-slate-50 border border-slate-200 text-[9.5px] font-bold text-slate-600"
                        >
                          {categories.map((cat) => (
                            <option key={cat} value={cat}>
                              {cat}
                            </option>
                          ))}
                        </select>
                      </div>
                      <span className="text-[11px] font-extrabold text-[#0369A1] tabular-nums shrink-0">
                        {formatRupiah(idrItems[idx]?.price ?? item.price)}
                      </span>
                      <button
                        type="button"
                        onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
                        aria-label={`Hapus item ${item.name}`}
                        className="p-1 rounded-full bg-[#FFF0F6] text-[#DB2777] border border-[#FFB7D5] shrink-0"
                      >
                        <X className="w-2.5 h-2.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {errorText && (
              <p className="text-[11px] font-bold text-[#9D174D] bg-[#FFF0F6] border border-[#FFB7D5] rounded-xl px-3 py-2">
                {errorText}
              </p>
            )}

            <div className="space-y-2 pt-0.5">
              <button
                type="button"
                disabled={saving}
                onClick={handleSaveSingle}
                className="w-full py-3 rounded-2xl bg-pink-300 hover:bg-pink-400 text-white font-extrabold text-xs border-b-2 border-pink-400 disabled:opacity-60"
              >
                {saving ? 'Menyimpan...' : 'Simpan 1 Transaksi'}
              </button>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleFillForm}
                  className="py-2.5 rounded-2xl bg-[#EBF5FF] hover:bg-sky-100 text-[#0369A1] font-bold text-[11px] border-2 border-[#B8E0F6] disabled:opacity-60"
                >
                  <Wand2 className="w-3 h-3 inline mr-1" />
                  Koreksi di Form
                </button>
                <button
                  type="button"
                  disabled={!canSplit || saving}
                  onClick={() => void handleSplit()}
                  className="py-2.5 rounded-2xl bg-[#FFF9E6] hover:bg-amber-100 text-amber-900 font-bold text-[11px] border-2 border-amber-200 disabled:opacity-40"
                >
                  <Scissors className="w-3 h-3 inline mr-1" />
                  Pecah per Item
                </button>
              </div>
              <p className="text-[9.5px] text-slate-400 text-center leading-snug">
                Tanggal terbaca: {formatHariTanggal(date) || '-'} •{' '}
                {result.source === 'ai'
                  ? 'Foto diproses AI dan tidak disimpan di server.'
                  : 'Dibaca langsung di perangkatmu.'}
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
