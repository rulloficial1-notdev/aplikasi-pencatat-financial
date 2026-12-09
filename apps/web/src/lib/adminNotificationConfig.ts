import { doc, getDoc, setDoc } from 'firebase/firestore';
import { db } from './firebase';
import { apiClient } from './apiClient';

export type AdminSoundMode = 'custom_audio' | 'tts' | 'standard';
export type AdminTemplateSlot = 'pagi' | 'siang' | 'sore' | 'broadcast';

export interface AdminNotificationAudioItem {
  id: string;
  label: string;
  fileName: string;
  mimeType: string;
  dataUrl: string;
  sizeBytes: number;
  uploadedAt: string;
}

export interface AdminNotificationTemplateItem {
  slot: AdminTemplateSlot;
  title: string;
  body: string;
}

export interface AdminNotificationSystemConfig {
  activeSoundMode: AdminSoundMode;
  activeAudioId: string | null;
  audios: AdminNotificationAudioItem[];
  templates: Record<AdminTemplateSlot, AdminNotificationTemplateItem>;
  updatedAt: string;
}

export const ADMIN_NOTIF_CONFIG_STORAGE_KEY = 'catatku_admin_notif_config_v1';
export const MAX_ADMIN_AUDIO_BYTES = 2 * 1024 * 1024; // 2 MB safe cap for local & API sync

export const TEMPLATE_DYNAMIC_VARS = [
  '{nama}',
  '{pengeluaran_hari_ini}',
  '{sisa_saldo}',
  '{piutang}',
] as const;

export const READY_INDONESIAN_TEMPLATES: Record<AdminTemplateSlot, AdminNotificationTemplateItem> = {
  pagi: {
    slot: 'pagi',
    title: 'Catatanku ID - Ringkasan Pagi',
    body: 'Selamat pagi {nama}, pengeluaran hari ini {pengeluaran_hari_ini}, sisa saldo kamu {sisa_saldo}, dan piutang aktif {piutang}. Yuk mulai hari dengan catatan rapi!',
  },
  siang: {
    slot: 'siang',
    title: 'Catatanku ID - Pengingat Siang',
    body: 'Halo {nama}, jangan lupa catat pengeluaran siang ini ya. Pengeluaran hari ini {pengeluaran_hari_ini}, sisa saldo {sisa_saldo}, piutang aktif {piutang}.',
  },
  sore: {
    slot: 'sore',
    title: 'Catatanku ID - Evaluasi Sore',
    body: 'Selamat sore {nama}, total pengeluaran hari ini {pengeluaran_hari_ini} dengan sisa saldo {sisa_saldo} dan piutang aktif {piutang}. Yuk cek target dan anggaranmu.',
  },
  broadcast: {
    slot: 'broadcast',
    title: 'Info Catatanku ID',
    body: 'Halo {nama}, yuk pantau terus sisa saldo {sisa_saldo}, pengeluaran hari ini {pengeluaran_hari_ini}, dan piutang {piutang} di Catatanku ID agar keuangan makin tenang.',
  },
};

export function createDefaultAdminNotificationConfig(): AdminNotificationSystemConfig {
  return {
    activeSoundMode: 'tts',
    activeAudioId: null,
    audios: [],
    templates: {
      pagi: { ...READY_INDONESIAN_TEMPLATES.pagi },
      siang: { ...READY_INDONESIAN_TEMPLATES.siang },
      sore: { ...READY_INDONESIAN_TEMPLATES.sore },
      broadcast: { ...READY_INDONESIAN_TEMPLATES.broadcast },
    },
    updatedAt: new Date().toISOString(),
  };
}

function normalizeConfig(raw: unknown): AdminNotificationSystemConfig {
  const base = createDefaultAdminNotificationConfig();
  if (!raw || typeof raw !== 'object') return base;
  const obj = raw as Partial<AdminNotificationSystemConfig>;

  const validMode: AdminSoundMode =
    obj.activeSoundMode === 'custom_audio' ||
    obj.activeSoundMode === 'standard' ||
    obj.activeSoundMode === 'tts'
      ? obj.activeSoundMode
      : base.activeSoundMode;

  const audios: AdminNotificationAudioItem[] = Array.isArray(obj.audios)
    ? obj.audios.filter(
        (item): item is AdminNotificationAudioItem =>
          Boolean(
            item &&
              typeof item.id === 'string' &&
              typeof item.label === 'string' &&
              typeof item.dataUrl === 'string' &&
              item.dataUrl.startsWith('data:audio/'),
          ),
      )
    : [];

  const activeAudioId =
    typeof obj.activeAudioId === 'string' && audios.some((a) => a.id === obj.activeAudioId)
      ? obj.activeAudioId
      : audios[0]?.id ?? null;

  const rawTemplates = obj.templates && typeof obj.templates === 'object' ? obj.templates : undefined;
  const slots: AdminTemplateSlot[] = ['pagi', 'siang', 'sore', 'broadcast'];
  const templates = { ...base.templates };
  for (const slot of slots) {
    const item = rawTemplates?.[slot];
    if (item && typeof item.title === 'string' && typeof item.body === 'string') {
      templates[slot] = {
        slot,
        title: item.title.trim() || base.templates[slot].title,
        body: item.body.trim() || base.templates[slot].body,
      };
    }
  }

  return {
    activeSoundMode: validMode,
    activeAudioId,
    audios,
    templates,
    updatedAt: typeof obj.updatedAt === 'string' ? obj.updatedAt : base.updatedAt,
  };
}

export function loadAdminNotificationConfigLocal(): AdminNotificationSystemConfig {
  try {
    const raw = localStorage.getItem(ADMIN_NOTIF_CONFIG_STORAGE_KEY);
    if (!raw) return createDefaultAdminNotificationConfig();
    return normalizeConfig(JSON.parse(raw));
  } catch {
    return createDefaultAdminNotificationConfig();
  }
}

export function saveAdminNotificationConfigLocal(config: AdminNotificationSystemConfig): boolean {
  try {
    localStorage.setItem(ADMIN_NOTIF_CONFIG_STORAGE_KEY, JSON.stringify(config));
    return true;
  } catch {
    return false;
  }
}

export async function fetchAdminNotificationConfig(): Promise<AdminNotificationSystemConfig> {
  try {
    const apiConfig = await apiClient.getAdminNotificationConfig().catch(() => null);
    if (apiConfig) {
      const normalized = normalizeConfig(apiConfig);
      saveAdminNotificationConfigLocal(normalized);
      return normalized;
    }
  } catch {
    // Fallback to Firestore / localStorage
  }

  try {
    const snap = await getDoc(doc(db, 'system_config', 'notifications'));
    if (snap.exists()) {
      const normalized = normalizeConfig(snap.data());
      saveAdminNotificationConfigLocal(normalized);
      return normalized;
    }
  } catch {
    // Fallback to localStorage
  }

  return loadAdminNotificationConfigLocal();
}

export async function persistAdminNotificationConfig(
  config: AdminNotificationSystemConfig,
): Promise<{ savedLocally: boolean; syncedRemote: boolean }> {
  const nextConfig: AdminNotificationSystemConfig = {
    ...config,
    updatedAt: new Date().toISOString(),
  };

  const savedLocally = saveAdminNotificationConfigLocal(nextConfig);
  let syncedRemote = false;

  try {
    const apiRes = await apiClient.saveAdminNotificationConfig(nextConfig);
    if (apiRes !== null) {
      syncedRemote = true;
    }
  } catch {
    // Safe fallback if backend endpoint is offline or not yet deployed
  }

  try {
    await setDoc(doc(db, 'system_config', 'notifications'), nextConfig, { merge: true });
    syncedRemote = true;
  } catch {
    // Safe fallback if Firestore rules/network disallow write
  }

  return { savedLocally, syncedRemote };
}

export function renderNotificationTemplate(
  templateText: string,
  vars: {
    nama: string;
    pengeluaran_hari_ini: string;
    sisa_saldo: string;
    piutang: string;
    waktu?: string;
  },
): string {
  try {
    return templateText
      .replace(/\{nama\}/gi, vars.nama)
      .replace(/\{pengeluaran_hari_ini\}/gi, vars.pengeluaran_hari_ini)
      .replace(/\{sisa_saldo\}/gi, vars.sisa_saldo)
      .replace(/\{piutang\}/gi, vars.piutang)
      .replace(/\{waktu\}/gi, vars.waktu ?? 'hari ini');
  } catch {
    return templateText;
  }
}

let activeAudioElement: HTMLAudioElement | null = null;

export function stopCustomAudioPlayback(): void {
  try {
    if (activeAudioElement) {
      activeAudioElement.pause();
      activeAudioElement.currentTime = 0;
      activeAudioElement = null;
    }
  } catch {
    activeAudioElement = null;
  }
}

export async function playAudioDataUrl(dataUrl: string, volume = 1.0): Promise<boolean> {
  if (!dataUrl || !dataUrl.startsWith('data:audio/')) return false;
  try {
    stopCustomAudioPlayback();
    const audio = new Audio(dataUrl);
    audio.volume = Math.max(0.1, Math.min(1.0, volume));
    activeAudioElement = audio;
    audio.onended = () => {
      if (activeAudioElement === audio) {
        activeAudioElement = null;
      }
    };
    await audio.play();
    return true;
  } catch {
    activeAudioElement = null;
    return false;
  }
}
