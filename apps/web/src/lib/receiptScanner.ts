/**
 * Klien Scan Struk Catatanku ID.
 * Alur: AI (Gemini via Cloudflare Pages Function) saat online & login ->
 *       cadangan OCR offline (ML Kit di Android, Tesseract.js di web).
 */
import { auth } from './firebase';
import { isNativeCapacitor } from './notifications';
import { recognizeReceiptTextNative } from './pinLock';
import {
  normalizeAiReceipt,
  parseReceiptText,
  type ReceiptScanResult,
} from './receiptParser';

const PRODUCTION_ORIGIN = 'https://catatanku-id-52v.pages.dev';
const DAILY_LIMIT_PREFIX = 'catatku_ai_scan_count_v1_';
const AI_TIMEOUT_MS = 25_000;

function getScanApiUrl(): string {
  const override = (import.meta.env.VITE_SCAN_API_BASE as string | undefined)?.trim();
  if (override) return `${override.replace(/\/$/, '')}/api/scan-receipt`;
  if (typeof window === 'undefined') return `${PRODUCTION_ORIGIN}/api/scan-receipt`;
  const host = window.location.hostname;
  const sameOrigin = !isNativeCapacitor() && host !== 'localhost' && host !== '127.0.0.1';
  return sameOrigin ? '/api/scan-receipt' : `${PRODUCTION_ORIGIN}/api/scan-receipt`;
}

/** Memperkecil gambar (data URL) ke batas sisi terpanjang tertentu, hasil JPEG. */
export function shrinkImageDataUrl(dataUrl: string, maxSide: number, quality: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onerror = () => reject(new Error('Format gambar tidak valid.'));
    img.onload = () => {
      const scale = Math.min(1, maxSide / Math.max(img.width, img.height, 1));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Perangkat tidak mendukung pemrosesan gambar.'));
        return;
      }
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL('image/jpeg', quality));
    };
    img.src = dataUrl;
  });
}

export function compressImageFile(file: File, maxSide: number, quality: number): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error('File yang dipilih bukan gambar.'));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca foto struk.'));
    reader.onload = () => {
      shrinkImageDataUrl(String(reader.result || ''), maxSide, quality).then(resolve, reject);
    };
    reader.readAsDataURL(file);
  });
}

function todayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

export function getAiScanUsage(userId: string | null, limit: number): { used: number; remaining: number } {
  if (!userId) return { used: 0, remaining: 0 };
  let used = 0;
  try {
    used = Number(localStorage.getItem(`${DAILY_LIMIT_PREFIX}${userId}_${todayKey()}`) || 0) || 0;
  } catch {
    used = 0;
  }
  return { used, remaining: Math.max(0, limit - used) };
}

function bumpAiScanUsage(userId: string): void {
  try {
    const key = `${DAILY_LIMIT_PREFIX}${userId}_${todayKey()}`;
    localStorage.setItem(key, String((Number(localStorage.getItem(key) || 0) || 0) + 1));
  } catch {
    // Abaikan jika storage penuh / diblokir.
  }
}

export class ReceiptScanError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}

async function scanWithAi(
  dataUrl: string,
  categories: string[],
  walletNames: string[],
): Promise<unknown> {
  const user = auth.currentUser;
  if (!user) throw new ReceiptScanError('UNAUTHENTICATED', 'Masuk akun untuk memakai scan AI.');
  const idToken = await user.getIdToken();
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), AI_TIMEOUT_MS);
  try {
    const res = await fetch(getScanApiUrl(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
      body: JSON.stringify({ image: dataUrl, categories, wallets: walletNames, today: todayKey() }),
      signal: controller.signal,
    });
    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      result?: unknown;
      error?: string;
      message?: string;
    };
    if (!res.ok || !data.ok) {
      throw new ReceiptScanError(data.error || `HTTP_${res.status}`, data.message || 'Scan AI gagal.');
    }
    return data.result;
  } catch (err) {
    if (err instanceof ReceiptScanError) throw err;
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new ReceiptScanError('AI_TIMEOUT', 'AI terlalu lama merespons.');
    }
    throw new ReceiptScanError('AI_UNREACHABLE', 'Server AI tidak bisa dihubungi.');
  } finally {
    window.clearTimeout(timer);
  }
}

async function runOfflineOcr(dataUrl: string): Promise<string> {
  const nativeText = await recognizeReceiptTextNative(dataUrl);
  if (nativeText !== null) return nativeText;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new ReceiptScanError(
      'OCR_UNAVAILABLE',
      'Scan offline di versi web butuh internet untuk memuat mesin OCR. Coba lagi saat online atau pakai aplikasi Android.',
    );
  }
  const { createWorker } = await import('tesseract.js');
  let worker: Awaited<ReturnType<typeof createWorker>>;
  try {
    worker = await createWorker(['ind', 'eng']);
  } catch {
    throw new ReceiptScanError(
      'OCR_UNAVAILABLE',
      'Mesin pembaca offline gagal dimuat. Coba lagi saat internet stabil, atau isi manual ya.',
    );
  }
  try {
    const { data } = await worker.recognize(dataUrl);
    return data.text || '';
  } finally {
    await worker.terminate();
  }
}

export interface ScanReceiptOptions {
  file: File;
  categories: string[];
  fallbackCategory: string;
  walletNames: string[];
  userId: string | null;
  aiEnabled: boolean;
  dailyLimit: number;
}

export interface ScanReceiptOutcome {
  result: ReceiptScanResult;
  scanImage: string;
  notice: string;
}

export async function scanReceipt(opts: ScanReceiptOptions): Promise<ScanReceiptOutcome> {
  const scanImage = await compressImageFile(opts.file, 1400, 0.82);
  const today = todayKey();
  const online = typeof navigator === 'undefined' || navigator.onLine !== false;
  const usage = getAiScanUsage(opts.userId, opts.dailyLimit);

  let aiSkipReason = '';
  if (!opts.aiEnabled) aiSkipReason = 'Scan AI sedang dinonaktifkan admin, memakai pembaca offline.';
  else if (!opts.userId) aiSkipReason = 'Mode tamu memakai pembaca offline. Masuk akun untuk scan AI yang lebih akurat.';
  else if (!online) aiSkipReason = 'Kamu sedang offline, memakai pembaca offline.';
  else if (usage.remaining <= 0) aiSkipReason = `Jatah scan AI hari ini (${opts.dailyLimit}x) sudah habis, memakai pembaca offline.`;

  if (!aiSkipReason && opts.userId) {
    try {
      const raw = await scanWithAi(scanImage, opts.categories, opts.walletNames);
      bumpAiScanUsage(opts.userId);
      const result = normalizeAiReceipt(raw, opts.categories, opts.fallbackCategory, today);
      return { result, scanImage, notice: '' };
    } catch (err) {
      const code = err instanceof ReceiptScanError ? err.code : '';
      aiSkipReason =
        code === 'AI_NOT_CONFIGURED'
          ? 'Scan AI belum diaktifkan di server, memakai pembaca offline.'
          : `${err instanceof Error ? err.message : 'Scan AI gagal.'} Memakai pembaca offline.`;
    }
  }

  const text = await runOfflineOcr(scanImage);
  if (!text.trim()) {
    throw new ReceiptScanError('OCR_EMPTY', 'Tidak ada tulisan yang terbaca. Coba foto ulang dengan cahaya terang.');
  }
  const result = parseReceiptText(text, opts.categories, opts.fallbackCategory, today);
  return { result, scanImage, notice: aiSkipReason };
}
