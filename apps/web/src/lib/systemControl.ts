import { addDoc, collection, doc, getDoc, setDoc } from 'firebase/firestore';
import { db } from './firebase';

export type AnnouncementTone = 'info' | 'promo' | 'warning';

export interface SystemControlConfig {
  maintenanceEnabled: boolean;
  maintenanceTitle: string;
  maintenanceMessage: string;
  maintenanceEta: string;
  announcementEnabled: boolean;
  announcementTone: AnnouncementTone;
  announcementTitle: string;
  announcementMessage: string;
  turnstileSiteKey: string;
  donationEnabled: boolean;
  donationTitle: string;
  donationMessage: string;
  donationAccountName: string;
  donationQrisImage: string;
  updatedAt: number;
}

export const SYSTEM_CONTROL_STORAGE_KEY = 'catatku_system_control_v1';
const SYSTEM_CONTROL_FETCHED_AT_KEY = 'catatku_system_control_fetched_at_v1';
const SYSTEM_CONTROL_CACHE_TTL_MS = 30 * 60 * 1000; // 30 menit — ultra hemat kuota read Firestore (sinkron instan antar tab tetap aktif)

const ENV_TURNSTILE_SITE_KEY =
  (import.meta.env.VITE_TURNSTILE_SITE_KEY as string | undefined)?.trim() || '';

export function createDefaultSystemControl(): SystemControlConfig {
  return {
    maintenanceEnabled: false,
    maintenanceTitle: 'Sedang Pemeliharaan Sebentar',
    maintenanceMessage:
      'Catatanku ID sedang diperbarui agar makin cepat, aman, dan nyaman dipakai. Coba buka lagi beberapa menit lagi ya!',
    maintenanceEta: 'Estimasi selesai: 15 menit',
    announcementEnabled: false,
    announcementTone: 'info',
    announcementTitle: 'Info Terbaru Catatanku ID',
    announcementMessage:
      'Terima kasih sudah menggunakan Catatanku ID! Jangan lupa catat pengeluaranmu hari ini ya.',
    turnstileSiteKey: ENV_TURNSTILE_SITE_KEY,
    donationEnabled: false,
    donationTitle: 'Traktir Es Matcha Developer',
    donationMessage:
      'Catatanku ID 100% gratis tanpa iklan. Kalau aplikasi ini membantu keuanganmu makin rapi, yuk dukung servernya tetap aktif dengan traktir es matcha seikhlasnya!',
    donationAccountName: 'Catatanku ID',
    donationQrisImage: '',
    updatedAt: 0,
  };
}

function normalizeSystemControl(raw: unknown): SystemControlConfig {
  const base = createDefaultSystemControl();
  if (!raw || typeof raw !== 'object') return base;
  const obj = raw as Partial<SystemControlConfig>;
  const tone: AnnouncementTone =
    obj.announcementTone === 'promo' || obj.announcementTone === 'warning'
      ? obj.announcementTone
      : 'info';
  return {
    maintenanceEnabled: Boolean(obj.maintenanceEnabled),
    maintenanceTitle:
      typeof obj.maintenanceTitle === 'string' && obj.maintenanceTitle.trim()
        ? obj.maintenanceTitle.trim()
        : base.maintenanceTitle,
    maintenanceMessage:
      typeof obj.maintenanceMessage === 'string' && obj.maintenanceMessage.trim()
        ? obj.maintenanceMessage.trim()
        : base.maintenanceMessage,
    maintenanceEta:
      typeof obj.maintenanceEta === 'string' && obj.maintenanceEta.trim()
        ? obj.maintenanceEta.trim()
        : base.maintenanceEta,
    announcementEnabled: Boolean(obj.announcementEnabled),
    announcementTone: tone,
    announcementTitle:
      typeof obj.announcementTitle === 'string' && obj.announcementTitle.trim()
        ? obj.announcementTitle.trim()
        : base.announcementTitle,
    announcementMessage:
      typeof obj.announcementMessage === 'string' && obj.announcementMessage.trim()
        ? obj.announcementMessage.trim()
        : base.announcementMessage,
    turnstileSiteKey:
      typeof obj.turnstileSiteKey === 'string' && obj.turnstileSiteKey.trim()
        ? obj.turnstileSiteKey.trim()
        : ENV_TURNSTILE_SITE_KEY,
    donationEnabled: Boolean(obj.donationEnabled),
    donationTitle:
      typeof obj.donationTitle === 'string' && obj.donationTitle.trim()
        ? obj.donationTitle.trim()
        : base.donationTitle,
    donationMessage:
      typeof obj.donationMessage === 'string' && obj.donationMessage.trim()
        ? obj.donationMessage.trim()
        : base.donationMessage,
    donationAccountName:
      typeof obj.donationAccountName === 'string' && obj.donationAccountName.trim()
        ? obj.donationAccountName.trim()
        : base.donationAccountName,
    donationQrisImage:
      typeof obj.donationQrisImage === 'string' ? obj.donationQrisImage.trim() : '',
    updatedAt: typeof obj.updatedAt === 'number' && Number.isFinite(obj.updatedAt) ? obj.updatedAt : 0,
  };
}

export function loadSystemControlLocal(): SystemControlConfig {
  try {
    const raw = localStorage.getItem(SYSTEM_CONTROL_STORAGE_KEY);
    if (!raw) return createDefaultSystemControl();
    return normalizeSystemControl(JSON.parse(raw));
  } catch {
    return createDefaultSystemControl();
  }
}

export function saveSystemControlLocal(config: SystemControlConfig): void {
  try {
    localStorage.setItem(SYSTEM_CONTROL_STORAGE_KEY, JSON.stringify(config));
    localStorage.setItem(SYSTEM_CONTROL_FETCHED_AT_KEY, String(Date.now()));
  } catch {
    // Ignore quota errors
  }
}

export async function fetchSystemControl(options?: {
  force?: boolean;
}): Promise<SystemControlConfig> {
  if (!options?.force) {
    try {
      const lastFetched = Number(localStorage.getItem(SYSTEM_CONTROL_FETCHED_AT_KEY) || '0');
      const hasCached = Boolean(localStorage.getItem(SYSTEM_CONTROL_STORAGE_KEY));
      if (hasCached && lastFetched > 0 && Date.now() - lastFetched < SYSTEM_CONTROL_CACHE_TTL_MS) {
        return loadSystemControlLocal();
      }
    } catch {
      // Ignore
    }
  }

  // 1. Cek file statis /app-config.json dari CDN Cloudflare Pages (0 kuota Firestore)
  let staticCfg: SystemControlConfig | null = null;
  try {
    const res = await fetch('/app-config.json', { cache: 'no-store' });
    if (res.ok) {
      staticCfg = normalizeSystemControl(await res.json());
    }
  } catch {
    // Abaikan jika offline / native
  }

  // 2. Cek override dinamis dari Admin (Firestore system_config/app_control, dicache 15 menit)
  try {
    const snap = await getDoc(doc(db, 'system_config', 'app_control'));
    if (snap.exists()) {
      const remoteCfg = normalizeSystemControl(snap.data());
      const winner =
        staticCfg && staticCfg.updatedAt > remoteCfg.updatedAt ? staticCfg : remoteCfg;
      saveSystemControlLocal(winner);
      return winner;
    }
  } catch {
    // Fallback ke static JSON / localStorage
  }

  if (staticCfg) {
    saveSystemControlLocal(staticCfg);
    return staticCfg;
  }

  return loadSystemControlLocal();
}

export async function saveSystemControlRemote(
  config: Omit<SystemControlConfig, 'updatedAt'>,
): Promise<SystemControlConfig> {
  const next: SystemControlConfig = {
    ...normalizeSystemControl(config),
    updatedAt: Date.now(),
  };
  saveSystemControlLocal(next);
  await setDoc(doc(db, 'system_config', 'app_control'), next, { merge: true });
  return next;
}

export async function logAdminAuditAction(action: string, detail: string): Promise<void> {
  try {
    await addDoc(collection(db, 'admin_audit_logs'), {
      action,
      detail,
      createdAt: Date.now(),
      date: new Date().toISOString().slice(0, 10),
    });
  } catch {
    // Ignore non-critical audit log errors
  }
}

export async function submitUserFeedback(payload: {
  userId: string | null;
  userName: string;
  userEmail: string;
  category: 'saran' | 'bug' | 'pertanyaan' | 'dukungan';
  message: string;
  whatsapp?: string;
  amountLabel?: string;
}): Promise<void> {
  await addDoc(collection(db, 'user_feedback'), {
    ...payload,
    whatsapp: payload.whatsapp?.trim() || '',
    amountLabel: payload.amountLabel?.trim() || '',
    resolved: false,
    createdAt: Date.now(),
    date: new Date().toISOString().slice(0, 10),
  });
}
