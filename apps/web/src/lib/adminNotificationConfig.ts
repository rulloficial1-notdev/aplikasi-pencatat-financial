import { doc, getDoc, getDocFromServer, setDoc } from 'firebase/firestore';
import { adminDb, db } from './firebase';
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
  playbackRate?: number;
  presetTag?: string;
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
  slotAudioMap: Record<AdminTemplateSlot, string | null>;
  templates: Record<AdminTemplateSlot, AdminNotificationTemplateItem>;
  updatedAt: string;
}

export const ADMIN_NOTIF_CONFIG_STORAGE_KEY = 'catatku_admin_notif_config_v1';
export const MAX_ADMIN_AUDIO_BYTES = 2 * 1024 * 1024; // 2 MB safe cap for local & API sync
export const BUNDLED_CUSTOM_SOUND_URL = '/sounds/sound-notifikasi.mp3';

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

export function generateAudioVariationsFromBase(
  base: {
    label: string;
    fileName: string;
    mimeType: string;
    dataUrl: string;
    sizeBytes: number;
  },
  idPrefix = `var-${Date.now()}`,
): {
  items: AdminNotificationAudioItem[];
  slotMap: Record<AdminTemplateSlot, string>;
} {
  const cleanLabel = base.label.trim() || 'Suara Notifikasi';
  const today = new Date().toISOString().slice(0, 10);

  const original: AdminNotificationAudioItem = {
    id: `${idPrefix}-orig`,
    label: `${cleanLabel} - Original`,
    fileName: base.fileName,
    mimeType: base.mimeType,
    dataUrl: base.dataUrl,
    sizeBytes: base.sizeBytes,
    uploadedAt: today,
    playbackRate: 1.0,
    presetTag: 'Original 1.0x',
  };

  const pagi: AdminNotificationAudioItem = {
    id: `${idPrefix}-pagi`,
    label: `${cleanLabel} - Pagi Ceria`,
    fileName: base.fileName,
    mimeType: base.mimeType,
    dataUrl: base.dataUrl,
    sizeBytes: base.sizeBytes,
    uploadedAt: today,
    playbackRate: 1.1,
    presetTag: 'Pagi 1.1x',
  };

  const siang: AdminNotificationAudioItem = {
    id: `${idPrefix}-siang`,
    label: `${cleanLabel} - Siang Cepat`,
    fileName: base.fileName,
    mimeType: base.mimeType,
    dataUrl: base.dataUrl,
    sizeBytes: base.sizeBytes,
    uploadedAt: today,
    playbackRate: 1.2,
    presetTag: 'Siang 1.2x',
  };

  const sore: AdminNotificationAudioItem = {
    id: `${idPrefix}-sore`,
    label: `${cleanLabel} - Sore Lembut`,
    fileName: base.fileName,
    mimeType: base.mimeType,
    dataUrl: base.dataUrl,
    sizeBytes: base.sizeBytes,
    uploadedAt: today,
    playbackRate: 0.9,
    presetTag: 'Sore 0.9x',
  };

  return {
    items: [original, pagi, siang, sore],
    slotMap: {
      pagi: pagi.id,
      siang: siang.id,
      sore: sore.id,
      broadcast: original.id,
    },
  };
}

function createBundledDefaultAudios() {
  return generateAudioVariationsFromBase(
    {
      label: 'Suara Catatanku',
      fileName: 'sound-notifikasi.mp3',
      mimeType: 'audio/mpeg',
      dataUrl: BUNDLED_CUSTOM_SOUND_URL,
      sizeBytes: 268548,
    },
    'bundled-default',
  );
}

export function createDefaultAdminNotificationConfig(): AdminNotificationSystemConfig {
  const bundled = createBundledDefaultAudios();
  return {
    activeSoundMode: 'custom_audio',
    activeAudioId: bundled.items[0].id,
    audios: bundled.items,
    slotAudioMap: bundled.slotMap,
    templates: {
      pagi: { ...READY_INDONESIAN_TEMPLATES.pagi },
      siang: { ...READY_INDONESIAN_TEMPLATES.siang },
      sore: { ...READY_INDONESIAN_TEMPLATES.sore },
      broadcast: { ...READY_INDONESIAN_TEMPLATES.broadcast },
    },
    updatedAt: new Date().toISOString(),
  };
}

function isValidAudioSource(src: string): boolean {
  return src.startsWith('data:audio/') || src.startsWith('/sounds/');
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

  const parsedAudios: AdminNotificationAudioItem[] = Array.isArray(obj.audios)
    ? obj.audios
        .filter(
          (item): item is AdminNotificationAudioItem =>
            Boolean(
              item &&
                typeof item.id === 'string' &&
                typeof item.label === 'string' &&
                typeof item.dataUrl === 'string' &&
                isValidAudioSource(item.dataUrl),
            ),
        )
        .map((item) => ({
          ...item,
          playbackRate:
            typeof item.playbackRate === 'number' && Number.isFinite(item.playbackRate)
              ? Math.max(0.7, Math.min(1.5, item.playbackRate))
              : 1.0,
        }))
    : [];

  const audios = parsedAudios.length > 0 ? parsedAudios : base.audios;

  const activeAudioId =
    typeof obj.activeAudioId === 'string' && audios.some((a) => a.id === obj.activeAudioId)
      ? obj.activeAudioId
      : audios[0]?.id ?? null;

  const slots: AdminTemplateSlot[] = ['pagi', 'siang', 'sore', 'broadcast'];
  const rawSlotMap =
    obj.slotAudioMap && typeof obj.slotAudioMap === 'object' ? obj.slotAudioMap : undefined;
  const slotAudioMap: Record<AdminTemplateSlot, string | null> = { ...base.slotAudioMap };
  for (const slot of slots) {
    const mappedId = rawSlotMap?.[slot];
    if (typeof mappedId === 'string' && audios.some((a) => a.id === mappedId)) {
      slotAudioMap[slot] = mappedId;
    } else if (slotAudioMap[slot] && !audios.some((a) => a.id === slotAudioMap[slot])) {
      slotAudioMap[slot] = activeAudioId;
    }
  }

  const rawTemplates = obj.templates && typeof obj.templates === 'object' ? obj.templates : undefined;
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
    slotAudioMap,
    templates,
    updatedAt: typeof obj.updatedAt === 'string' ? obj.updatedAt : base.updatedAt,
  };
}

export function getAudioForSlot(
  config: AdminNotificationSystemConfig,
  slot: AdminTemplateSlot,
): AdminNotificationAudioItem | null {
  try {
    const mappedId = config.slotAudioMap?.[slot];
    if (mappedId) {
      const found = config.audios.find((a) => a.id === mappedId);
      if (found) return found;
    }
    if (config.activeAudioId) {
      const active = config.audios.find((a) => a.id === config.activeAudioId);
      if (active) return active;
    }
    return config.audios[0] ?? null;
  } catch {
    return null;
  }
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

const ADMIN_NOTIF_FETCHED_AT_KEY = 'catatku_admin_notif_fetched_at_v1';
const ADMIN_NOTIF_CACHE_TTL_MS = 5 * 60 * 1000; // 5 menit

export async function fetchAdminNotificationConfig(options?: {
  force?: boolean;
}): Promise<AdminNotificationSystemConfig> {
  if (!options?.force) {
    try {
      const lastFetched = Number(localStorage.getItem(ADMIN_NOTIF_FETCHED_AT_KEY) || '0');
      const hasCached = Boolean(localStorage.getItem(ADMIN_NOTIF_CONFIG_STORAGE_KEY));
      if (hasCached && lastFetched > 0 && Date.now() - lastFetched < ADMIN_NOTIF_CACHE_TTL_MS) {
        return loadAdminNotificationConfigLocal();
      }
    } catch {
      // Ignore storage access errors
    }
  }

  try {
    const apiConfig = await apiClient.getAdminNotificationConfig().catch(() => null);
    if (apiConfig) {
      const normalized = normalizeConfig(apiConfig);
      saveAdminNotificationConfigLocal(normalized);
      try {
        localStorage.setItem(ADMIN_NOTIF_FETCHED_AT_KEY, String(Date.now()));
      } catch {
        // Ignore
      }
      return normalized;
    }
  } catch {
    // Fallback to Firestore / localStorage
  }

  try {
    const notifRef = doc(db, 'system_config', 'notifications');
    const snap = await getDocFromServer(notifRef).catch(() => getDoc(notifRef));
    if (snap.exists()) {
      const normalized = normalizeConfig(snap.data());
      saveAdminNotificationConfigLocal(normalized);
      try {
        localStorage.setItem(ADMIN_NOTIF_FETCHED_AT_KEY, String(Date.now()));
      } catch {
        // Ignore
      }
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
    await setDoc(doc(adminDb, 'system_config', 'notifications'), nextConfig, { merge: true });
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

export async function playAudioDataUrl(
  audioSrc: string,
  volume = 1.0,
  playbackRate = 1.0,
): Promise<boolean> {
  if (!audioSrc || !isValidAudioSource(audioSrc)) return false;
  try {
    stopCustomAudioPlayback();
    const audio = new Audio(audioSrc);
    audio.volume = Math.max(0.1, Math.min(1.0, volume));
    audio.playbackRate = Math.max(0.7, Math.min(1.5, playbackRate));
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
