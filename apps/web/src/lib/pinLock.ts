import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';

const PIN_STORAGE_PREFIX = 'catatku_pin_hash_v1_';
const BIOMETRIC_STORAGE_PREFIX = 'catatku_biometric_enabled_v1_';

export type AppShortcutAction = 'expense' | 'income';

interface CatatankuSecurityPluginInterface {
  isBiometricAvailable(): Promise<{ available: boolean }>;
  authenticateBiometric(options?: {
    title?: string;
    subtitle?: string;
    negativeButtonText?: string;
  }): Promise<{ authenticated: boolean; error?: string }>;
  consumePendingShortcutAction(): Promise<{ action: AppShortcutAction | null }>;
  updateWidgetSummary(options: {
    totalBalanceText: string;
    todaySummaryText: string;
  }): Promise<{ updated: boolean }>;
  recognizeReceiptText(options: { image: string }): Promise<{ text: string }>;
  isBankListenerEnabled(): Promise<{ enabled: boolean }>;
  openBankListenerSettings(): Promise<{ opened: boolean }>;
  consumePendingBankDrafts(): Promise<{ itemsJson: string }>;
  consumeLastCrash(): Promise<{ crashJson: string }>;
  addListener(
    eventName: 'shortcutAction',
    listenerFunc: (data: { action?: AppShortcutAction }) => void,
  ): Promise<PluginListenerHandle>;
}

const CatatankuSecurity = registerPlugin<CatatankuSecurityPluginInterface>('CatatankuSecurity');

function isNativeAndroid(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
}

function getPinStorageKey(userId: string | null): string {
  return `${PIN_STORAGE_PREFIX}${userId || 'guest'}`;
}

function getBiometricStorageKey(userId: string | null): string {
  return `${BIOMETRIC_STORAGE_PREFIX}${userId || 'guest'}`;
}

export async function hashPinCode(pin: string): Promise<string> {
  const clean = pin.trim();
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const encoded = new TextEncoder().encode(`catatku:${clean}`);
    const digest = await crypto.subtle.digest('SHA-256', encoded);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Fallback deterministic hash for non-HTTPS local preview
  let h = 2166136261;
  for (let i = 0; i < clean.length; i++) {
    h ^= clean.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `fnv1a_${(h >>> 0).toString(16)}`;
}

export function hasPinConfigured(userId: string | null): boolean {
  try {
    return Boolean(localStorage.getItem(getPinStorageKey(userId)));
  } catch {
    return false;
  }
}

export async function saveUserPin(userId: string | null, pin: string): Promise<void> {
  const hash = await hashPinCode(pin);
  localStorage.setItem(getPinStorageKey(userId), hash);
}

export function clearUserPin(userId: string | null): void {
  try {
    localStorage.removeItem(getPinStorageKey(userId));
    localStorage.removeItem(getBiometricStorageKey(userId));
  } catch {
    // Ignore
  }
}

export function isBiometricEnabled(userId: string | null): boolean {
  try {
    return localStorage.getItem(getBiometricStorageKey(userId)) === '1';
  } catch {
    return false;
  }
}

export function setBiometricEnabled(userId: string | null, enabled: boolean): void {
  try {
    if (enabled) {
      localStorage.setItem(getBiometricStorageKey(userId), '1');
    } else {
      localStorage.removeItem(getBiometricStorageKey(userId));
    }
  } catch {
    // Ignore
  }
}

export async function isNativeBiometricAvailable(): Promise<boolean> {
  if (!isNativeAndroid()) return false;
  try {
    const res = await CatatankuSecurity.isBiometricAvailable();
    return Boolean(res?.available);
  } catch {
    return false;
  }
}

export async function authenticateWithBiometric(): Promise<{
  authenticated: boolean;
  error?: string;
}> {
  if (!isNativeAndroid()) {
    return { authenticated: false, error: 'Biometrik hanya tersedia di aplikasi Android.' };
  }
  try {
    const res = await CatatankuSecurity.authenticateBiometric({
      title: 'Buka Catatanku ID',
      subtitle: 'Gunakan sidik jari atau wajah untuk membuka catatan keuanganmu',
      negativeButtonText: 'Pakai PIN',
    });
    return {
      authenticated: Boolean(res?.authenticated),
      error: res?.error,
    };
  } catch {
    return { authenticated: false, error: 'Gagal memulai autentikasi biometrik.' };
  }
}

export async function consumePendingShortcutAction(): Promise<AppShortcutAction | null> {
  if (!isNativeAndroid()) return null;
  try {
    const res = await CatatankuSecurity.consumePendingShortcutAction();
    return res?.action === 'expense' || res?.action === 'income' ? res.action : null;
  } catch {
    return null;
  }
}

export async function updateHomeScreenWidget(
  totalBalanceText: string,
  todaySummaryText: string,
): Promise<void> {
  if (!isNativeAndroid()) return;
  try {
    await CatatankuSecurity.updateWidgetSummary({ totalBalanceText, todaySummaryText });
  } catch {
    // Ignore when widget is unavailable
  }
}

/**
 * OCR offline memakai Google ML Kit Text Recognition (model Latin dibundel di APK).
 * Mengembalikan null jika bukan Android native atau plugin belum tersedia.
 */
export async function recognizeReceiptTextNative(base64Jpeg: string): Promise<string | null> {
  if (!isNativeAndroid()) return null;
  try {
    const res = await CatatankuSecurity.recognizeReceiptText({ image: base64Jpeg });
    return typeof res?.text === 'string' ? res.text : null;
  } catch {
    return null;
  }
}

export async function isBankNotificationListenerEnabled(): Promise<boolean> {
  if (!isNativeAndroid()) return false;
  try {
    const res = await CatatankuSecurity.isBankListenerEnabled();
    return Boolean(res?.enabled);
  } catch {
    return false;
  }
}

export async function openBankNotificationListenerSettings(): Promise<void> {
  if (!isNativeAndroid()) return;
  try {
    await CatatankuSecurity.openBankListenerSettings();
  } catch {
    // Ignore
  }
}

export interface NativeBankNotificationItem {
  id: string;
  title: string;
  body: string;
  pkg?: string;
  ts?: number;
}

export async function consumePendingNativeBankNotifications(): Promise<NativeBankNotificationItem[]> {
  if (!isNativeAndroid()) return [];
  try {
    const res = await CatatankuSecurity.consumePendingBankDrafts();
    const parsed = JSON.parse(res?.itemsJson || '[]');
    return Array.isArray(parsed) ? (parsed as NativeBankNotificationItem[]) : [];
  } catch {
    return [];
  }
}

export async function listenAppShortcuts(
  onAction: (action: AppShortcutAction) => void,
): Promise<() => void> {
  if (!isNativeAndroid()) return () => {};
  try {
    const handle = await CatatankuSecurity.addListener('shortcutAction', (data) => {
      if (data?.action === 'expense' || data?.action === 'income') {
        onAction(data.action);
      }
    });
    return () => {
      handle.remove().catch(() => {});
    };
  } catch {
    return () => {};
  }
}

export async function verifyUserPin(userId: string | null, pin: string): Promise<boolean> {
  try {
    const expected = localStorage.getItem(getPinStorageKey(userId));
    if (!expected) return true;
    const actual = await hashPinCode(pin);
    return actual === expected;
  } catch {
    return false;
  }
}

export interface NativeCrashSnapshot {
  message: string;
  stack?: string;
  device?: string;
  ts?: number;
}

export async function consumeNativeCrash(): Promise<NativeCrashSnapshot | null> {
  if (!isNativeAndroid()) return null;
  try {
    const res = await CatatankuSecurity.consumeLastCrash();
    const raw = typeof res?.crashJson === 'string' ? res.crashJson : '';
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed.message !== 'string') return null;
    return {
      message: parsed.message,
      ...(typeof parsed.stack === 'string' ? { stack: parsed.stack } : {}),
      ...(typeof parsed.device === 'string' ? { device: parsed.device } : {}),
      ...(typeof parsed.ts === 'number' ? { ts: parsed.ts } : {}),
    };
  } catch {
    return null;
  }
}
