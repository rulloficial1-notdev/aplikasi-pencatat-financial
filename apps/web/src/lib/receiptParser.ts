/**
 * Parser & normalizer struk (murni, tanpa DOM) untuk fitur Scan Struk AI Catatanku ID.
 * - normalizeAiReceipt: merapikan JSON dari Gemini agar aman dipakai form.
 * - parseReceiptText: heuristik untuk teks mentah OCR offline (ML Kit / Tesseract).
 * - guessWalletId / buildSplitItems: utilitas bersama.
 */

import type { TransactionType } from '../types/finance';

export type ReceiptConfidence = 'high' | 'medium' | 'low';
export type ReceiptSource = 'ai' | 'ocr';

export interface ReceiptItem {
  name: string;
  qty: number;
  price: number;
  category: string;
}

export interface ReceiptScanResult {
  source: ReceiptSource;
  isReceipt: boolean;
  txType: TransactionType;
  merchant: string;
  date: string; // YYYY-MM-DD atau ''
  currency: string; // IDR, USD, ...
  total: number;
  subtotal: number;
  tax: number;
  serviceCharge: number;
  discount: number;
  paymentMethod: string;
  category: string;
  items: ReceiptItem[];
  confidence: ReceiptConfidence;
  warnings: string[];
}

const SUPPORTED_CURRENCIES = new Set(['IDR', 'USD', 'SGD', 'MYR', 'JPY', 'EUR']);

const CATEGORY_KEYWORDS: { category: string; words: RegExp }[] = [
  {
    category: 'Transport',
    words:
      /(pertamina|shell|spbu|bp akr|vivo energy|parkir|tol|e-?toll|gojek|go-?ride|grab|maxim|krl|commuter|mrt|lrt|transjakarta|kai|tiket kereta|bensin|pertalite|pertamax)/i,
  },
  {
    category: 'Makan',
    words:
      /(resto|restoran|rumah makan|warung|warteg|kfc|mcd|mcdonald|burger|pizza|hokben|solaria|bakso|soto|sate|padang|nasi|ayam|mie|bakmi|richeese|ramen|sushi|steak|geprek|seafood|kantin|food)/i,
  },
  {
    category: 'Jajan',
    words:
      /(kopi|coffee|cafe|kafe|starbucks|janji jiwa|kenangan|fore|chatime|mixue|boba|tea|teh|es krim|ice cream|roti|bakery|donut|dunkin|jco|martabak|snack|cemilan)/i,
  },
  {
    category: 'Game',
    words: /(steam|playstation|psn|xbox|nintendo|top ?up|diamond|garena|mobile legends|codashop|unipin|voucher game)/i,
  },
  {
    category: 'Keperluan',
    words:
      /(indomaret|alfamart|alfamidi|lawson|family ?mart|circle ?k|superindo|hypermart|transmart|carrefour|giant|lotte|hero|guardian|watsons|apotek|kimia farma|century|ace hardware|informa|ikea|miniso|tokopedia|shopee|lazada|listrik|pln|pdam|pulsa|token|laundry)/i,
  },
];

export function matchCategoryKeyword(text: string, allowed: string[]): string | null {
  const hit = CATEGORY_KEYWORDS.find((c) => c.words.test(text));
  return hit && allowed.includes(hit.category) ? hit.category : null;
}

export function guessCategoryFromText(text: string, allowed: string[], fallback: string): string {
  return (
    matchCategoryKeyword(text, allowed) ?? (allowed.includes(fallback) ? fallback : allowed[0] || fallback)
  );
}

function toFiniteNumber(value: unknown): number {
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  if (typeof value === 'string') {
    const n = parseIndonesianAmount(value);
    return n ?? 0;
  }
  return 0;
}

function cleanText(value: unknown, max = 80): string {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, max) : '';
}

function isValidIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

/**
 * Mengubah teks nominal Indonesia/internasional ke angka:
 * "Rp 25.000" -> 25000, "25.000,50" -> 25000.5, "1,250.75" -> 1250.75, "45000" -> 45000.
 */
export function parseIndonesianAmount(raw: string): number | null {
  let s = raw.replace(/rp\.?|idr/gi, '').replace(/\s+/g, '').replace(/[^\d.,-]/g, '');
  if (!s || !/\d/.test(s)) return null;
  const negative = s.startsWith('-');
  s = s.replace(/-/g, '');
  const lastDot = s.lastIndexOf('.');
  const lastComma = s.lastIndexOf(',');
  if (lastDot >= 0 && lastComma >= 0) {
    // Pemisah desimal = yang paling belakang
    if (lastComma > lastDot) s = s.replace(/\./g, '').replace(',', '.');
    else s = s.replace(/,/g, '');
  } else if (lastComma >= 0) {
    const decimals = s.length - lastComma - 1;
    s = decimals === 3 || (s.match(/,/g) || []).length > 1 ? s.replace(/,/g, '') : s.replace(',', '.');
  } else if (lastDot >= 0) {
    const decimals = s.length - lastDot - 1;
    if (decimals === 3 || (s.match(/\./g) || []).length > 1) s = s.replace(/\./g, '');
  }
  const n = Number(s);
  if (!Number.isFinite(n)) return null;
  return negative ? -n : n;
}

export function normalizeAiReceipt(
  raw: unknown,
  allowedCategories: string[],
  fallbackCategory: string,
  today: string,
): ReceiptScanResult {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const warnings = Array.isArray(obj.warnings)
    ? obj.warnings.map((w) => cleanText(w, 120)).filter(Boolean).slice(0, 5)
    : [];
  const merchant = cleanText(obj.merchant, 60);
  const pickCategory = (value: unknown, context: string, brand = ''): string => {
    const c = cleanText(value, 40);
    const exact = allowedCategories.find((a) => a.toLowerCase() === c.toLowerCase());
    if (exact) return exact;
    return (
      matchCategoryKeyword(brand, allowedCategories) ??
      guessCategoryFromText(`${c} ${context}`, allowedCategories, fallbackCategory)
    );
  };

  const items: ReceiptItem[] = Array.isArray(obj.items)
    ? obj.items
        .map((it) => {
          const row = it && typeof it === 'object' ? (it as Record<string, unknown>) : {};
          const name = cleanText(row.name, 50);
          const price = Math.round(Math.abs(toFiniteNumber(row.price)));
          const qty = Math.max(1, Math.round(toFiniteNumber(row.qty) || 1));
          return { name, qty, price, category: pickCategory(row.category, `${name} ${merchant}`) };
        })
        .filter((it) => it.name && it.price > 0)
        .slice(0, 80)
    : [];

  let total = Math.round(Math.abs(toFiniteNumber(obj.total)));
  const itemsSum = items.reduce((a, c) => a + c.price, 0);
  let totalInferred = false;
  if (total <= 0 && itemsSum > 0) {
    total = itemsSum;
    totalInferred = true;
    warnings.push('Total tidak terbaca, dihitung dari jumlah item.');
  }

  let date = cleanText(obj.date, 10);
  if (!isValidIsoDate(date)) date = '';
  if (date && date > today) {
    warnings.push('Tanggal di struk melebihi hari ini, mohon dicek.');
  }

  const currencyRaw = cleanText(obj.currency, 5).toUpperCase();
  const currency = SUPPORTED_CURRENCIES.has(currencyRaw) ? currencyRaw : 'IDR';

  const conf = obj.confidence;
  let confidence: ReceiptConfidence = conf === 'high' || conf === 'medium' || conf === 'low' ? conf : 'medium';
  if (total <= 0 || totalInferred) confidence = 'low';

  const rawTxType = cleanText(obj.txType, 20).toLowerCase();
  const txType: TransactionType =
    rawTxType === 'income' || rawTxType === 'transfer' ? rawTxType : 'expense';

  return {
    source: 'ai',
    isReceipt: obj.isReceipt !== false,
    txType,
    merchant,
    date,
    currency,
    total,
    subtotal: Math.round(Math.abs(toFiniteNumber(obj.subtotal))),
    tax: Math.round(Math.abs(toFiniteNumber(obj.tax))),
    serviceCharge: Math.round(Math.abs(toFiniteNumber(obj.serviceCharge))),
    discount: Math.round(Math.abs(toFiniteNumber(obj.discount))),
    paymentMethod: cleanText(obj.paymentMethod, 40),
    category: pickCategory(
      obj.category,
      `${merchant} ${items.map((i) => i.name).join(' ')}`,
      merchant,
    ),
    items,
    confidence,
    warnings,
  };
}

const TOTAL_KEYWORDS =
  /(grand\s*total|total\s*bayar|total\s*belanja|total\s*pembayaran|total\s*tagihan|jumlah\s*bayar|jumlah\s*tagihan|total\s*harga|tagihan|amount\s*due|net\s*total|\btotal\b|\bjumlah\b)/i;
const NON_TOTAL_KEYWORDS =
  /(sub\s*-?\s*total|total\s*item|total\s*qty|jml\s*item|kembali|kembalian|change|tunai|cash|bayar\s*tunai|diskon|disc|hemat|ppn|pajak|tax|service|dpp|poin|point)/i;
const AMOUNT_RE = /(?:rp\.?\s*)?-?\d{1,3}(?:[.,]\d{3})+(?:[.,]\d{1,2})?|(?:rp\.?\s*)?-?\d{4,9}(?:[.,]\d{1,2})?/gi;

function extractAmounts(line: string): number[] {
  const out: number[] = [];
  for (const m of line.match(AMOUNT_RE) || []) {
    const n = parseIndonesianAmount(m);
    if (n !== null && n > 0 && n < 1_000_000_000) out.push(Math.round(n));
  }
  return out;
}

function parseDateFromText(text: string, today: string): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const iso = /(20\d{2})[-/.](\d{1,2})[-/.](\d{1,2})/.exec(text);
  if (iso) {
    const v = `${iso[1]}-${pad(Number(iso[2]))}-${pad(Number(iso[3]))}`;
    if (isValidIsoDate(v)) return v;
  }
  const dmy = /\b(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})\b/.exec(text);
  if (dmy) {
    let year = Number(dmy[3]);
    if (year < 100) year += 2000;
    const v = `${year}-${pad(Number(dmy[2]))}-${pad(Number(dmy[1]))}`;
    if (isValidIsoDate(v) && v <= today) return v;
  }
  const months: Record<string, number> = {
    jan: 1, feb: 2, mar: 3, apr: 4, mei: 5, may: 5, jun: 6, jul: 7, agu: 8, agt: 8, aug: 8,
    sep: 9, okt: 10, oct: 10, nov: 11, des: 12, dec: 12,
  };
  const named = /\b(\d{1,2})\s*([a-z]{3})[a-z]*\.?\s*(20\d{2})\b/i.exec(text);
  if (named) {
    const mon = months[named[2].toLowerCase()];
    if (mon) {
      const v = `${named[3]}-${pad(mon)}-${pad(Number(named[1]))}`;
      if (isValidIsoDate(v)) return v;
    }
  }
  return '';
}

const PAYMENT_PATTERNS: { label: string; re: RegExp }[] = [
  { label: 'QRIS', re: /qris/i },
  { label: 'GoPay', re: /go-?pay/i },
  { label: 'OVO', re: /\bovo\b/i },
  { label: 'DANA', re: /\bdana\b/i },
  { label: 'ShopeePay', re: /shopee\s*pay/i },
  { label: 'LinkAja', re: /link\s*aja/i },
  { label: 'Kartu Kredit', re: /(credit|kredit|visa|master\s*card)/i },
  { label: 'Debit BCA', re: /(debit|flazz).{0,12}bca|bca.{0,12}debit/i },
  { label: 'Debit', re: /\b(debit|edc)\b/i },
  { label: 'Tunai', re: /\b(tunai|cash)\b/i },
];

export function parseReceiptText(
  text: string,
  allowedCategories: string[],
  fallbackCategory: string,
  today: string,
): ReceiptScanResult {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter(Boolean);
  const warnings: string[] = [];

  let total = 0;
  // 1) Cari baris kata kunci total (dari bawah, karena total biasanya di akhir).
  for (let i = lines.length - 1; i >= 0 && total === 0; i--) {
    const line = lines[i];
    if (!TOTAL_KEYWORDS.test(line) || NON_TOTAL_KEYWORDS.test(line)) continue;
    const amounts = extractAmounts(line);
    const nextAmounts = amounts.length === 0 && lines[i + 1] ? extractAmounts(lines[i + 1]) : [];
    const pick = amounts.length ? amounts[amounts.length - 1] : nextAmounts[nextAmounts.length - 1];
    if (pick) total = pick;
  }
  // 2) Cadangan: angka terbesar yang bukan baris tunai/kembalian.
  if (total === 0) {
    const candidates = lines
      .filter((l) => !/(kembali|change|tunai|cash|telp|phone|npwp|no\.?\s*rek)/i.test(l))
      .flatMap(extractAmounts);
    if (candidates.length) {
      total = Math.max(...candidates);
      warnings.push('Kata "Total" tidak ditemukan, nominal diambil dari angka terbesar.');
    }
  }

  const merchant =
    lines
      .slice(0, 5)
      .find((l) => /[a-z]{3,}/i.test(l) && !/(struk|receipt|nota|invoice|jl\.|jalan|telp|npwp|\d{5,})/i.test(l))
      ?.slice(0, 60) || '';

  const date = parseDateFromText(text, today);
  const paymentMethod = PAYMENT_PATTERNS.find((p) => p.re.test(text))?.label || '';
  const isIncomeScreen =
    /(dana masuk|uang masuk|transfer masuk|nominal diterima|saldo masuk|qris masuk|gaji|payroll)/i.test(
      text,
    );
  const txType: TransactionType = isIncomeScreen ? 'income' : 'expense';
  // Nama toko lebih kuat sebagai penanda jenis belanja daripada kata per item
  // (mis. "INDOMARET" tetap Keperluan walau ada "Indomie" di daftar belanja).
  const category =
    txType === 'income'
      ? allowedCategories.includes('Gaji') && /(gaji|payroll)/i.test(text)
        ? 'Gaji'
        : allowedCategories.includes('Lainnya')
          ? 'Lainnya'
          : fallbackCategory
      : matchCategoryKeyword(merchant, allowedCategories) ??
        guessCategoryFromText(text, allowedCategories, fallbackCategory);

  const items: ReceiptItem[] = [];
  for (const line of lines) {
    if (TOTAL_KEYWORDS.test(line) || NON_TOTAL_KEYWORDS.test(line)) continue;
    const m = /^(?:(\d{1,3})\s*[xX@]?\s+)?([A-Za-z][A-Za-z0-9 .&'/-]{2,40}?)\s+(?:\d{1,3}\s*[xX@]\s*[\d.,]+\s+)?((?:rp\.?\s*)?\d{1,3}(?:[.,]\d{3})+|\d{4,7})$/i.exec(line);
    if (!m) continue;
    const price = parseIndonesianAmount(m[3]);
    if (!price || price <= 0 || (total > 0 && price > total)) continue;
    const name = m[2].trim();
    items.push({
      name,
      qty: m[1] ? Number(m[1]) : 1,
      price: Math.round(price),
      category: guessCategoryFromText(`${name} ${merchant}`, allowedCategories, category),
    });
    if (items.length >= 80) break;
  }

  if (!date) warnings.push('Tanggal tidak terbaca, memakai tanggal hari ini.');
  const looksLikeReceipt = total > 0 && lines.length >= 3;
  const confidence: ReceiptConfidence = !looksLikeReceipt ? 'low' : warnings.length ? 'low' : 'medium';

  return {
    source: 'ocr',
    isReceipt: looksLikeReceipt,
    txType,
    merchant,
    date,
    currency: 'IDR',
    total,
    subtotal: 0,
    tax: 0,
    serviceCharge: 0,
    discount: 0,
    paymentMethod,
    category,
    items,
    confidence,
    warnings,
  };
}

/** Menebak dompet dari metode bayar (mis. "QRIS GoPay" -> dompet bernama GoPay). */
export function guessWalletId(
  paymentMethod: string,
  wallets: { id: string; name: string }[],
): string | null {
  const pm = paymentMethod.toLowerCase();
  if (!pm) return null;
  const direct = wallets.find((w) => {
    const name = w.name.toLowerCase().trim();
    return name.length >= 3 && (pm.includes(name) || name.includes(pm));
  });
  if (direct) return direct.id;
  const tokens = pm.split(/[^a-z0-9]+/).filter((t) => t.length >= 3 && t !== 'debit' && t !== 'kartu');
  const tokenHit = wallets.find((w) => tokens.some((t) => w.name.toLowerCase().includes(t)));
  if (tokenHit) return tokenHit.id;
  if (/(tunai|cash)/.test(pm)) {
    const cash = wallets.find((w) => /(tunai|cash|dompet|uang)/i.test(w.name));
    if (cash) return cash.id;
  }
  return null;
}

/**
 * Memecah struk menjadi transaksi per item. Selisih pajak/service/diskon dibagi
 * proporsional supaya jumlah semua transaksi tetap sama persis dengan total struk.
 */
export function buildSplitItems(result: Pick<ReceiptScanResult, 'items' | 'total'>): ReceiptItem[] {
  const items = result.items.filter((i) => i.price > 0);
  if (items.length === 0 || result.total <= 0) return [];
  const sum = items.reduce((a, c) => a + c.price, 0);
  const ratio = result.total / sum;
  const out = items.map((i) => ({ ...i, price: Math.max(1, Math.round(i.price * ratio)) }));
  const diff = result.total - out.reduce((a, c) => a + c.price, 0);
  if (diff !== 0) {
    const biggest = out.reduce((best, cur, idx) => (cur.price > out[best].price ? idx : best), 0);
    out[biggest] = { ...out[biggest], price: Math.max(1, out[biggest].price + diff) };
  }
  return out;
}

/**
 * Menyiapkan item terpilih menjadi transaksi terpisah.
 * Selisih total struk vs jumlah item (pajak, service, diskon, pembulatan) dibagi
 * proporsional ke SELURUH item, bukan hanya yang dipilih — jadi mencentang atau
 * melepas satu item tidak menggelembungkan harga item lain.
 */
export function prepareReceiptItems(
  items: ReceiptItem[],
  total: number,
  selectedIdx?: number[],
): ReceiptItem[] {
  if (items.length === 0 || total <= 0) return [];
  const isPicked = (idx: number) => !selectedIdx || selectedIdx.includes(idx);
  const picked = items
    .map((item, idx) => ({ item, idx }))
    .filter(({ item, idx }) => item.price > 0 && isPicked(idx));
  if (picked.length === 0) return [];

  const allSum = items.reduce((acc, item) => acc + Math.max(0, Math.round(item.price)), 0);
  const extra = total - allSum;

  const out = picked.map(({ item }) => {
    const base = Math.max(0, Math.round(item.price));
    const share = allSum > 0 ? Math.round((extra * base) / allSum) : 0;
    return { ...item, price: Math.max(1, base + share) };
  });

  const diff = total - out.reduce((acc, item) => acc + item.price, 0);
  if (diff !== 0) {
    const biggest = out.reduce((best, cur, idx) => (cur.price > out[best].price ? idx : best), 0);
    out[biggest] = { ...out[biggest], price: Math.max(1, out[biggest].price + diff) };
  }
  return out;
}

/** Ringkasan seberapa cocok jumlah item dengan total struk (untuk info di UI). */
export interface ReceiptCoverage {
  itemsTotal: number;
  total: number;
  diff: number;
  matches: boolean;
  ratio: number;
}

export function receiptItemCoverage(
  items: { price: number }[],
  total: number,
): ReceiptCoverage {
  const itemsTotal = items.reduce(
    (acc, item) => acc + (Number.isFinite(item.price) ? Math.max(0, Math.round(item.price)) : 0),
    0,
  );
  const safeTotal = Number.isFinite(total) ? Math.max(0, Math.round(total)) : 0;
  const diff = safeTotal - itemsTotal;
  // Toleransi 15%: cukup untuk PPN 11% + service charge tanpa menandai bacaan
  // yang benar-benar meleset sebagai "cocok".
  const tolerance = Math.max(1000, Math.round(safeTotal * 0.15));
  return {
    itemsTotal,
    total: safeTotal,
    diff,
    matches: safeTotal > 0 && Math.abs(diff) <= tolerance,
    ratio: safeTotal > 0 ? itemsTotal / safeTotal : 0,
  };
}

export function summarizeReceiptItems(items: ReceiptItem[], max = 6): string {
  if (items.length === 0) return '';
  const head = items.slice(0, max).map((i) => (i.qty > 1 ? `${i.name} ×${i.qty}` : i.name));
  const rest = items.length - max;
  return rest > 0 ? `${head.join(', ')} +${rest} lainnya` : head.join(', ');
}
