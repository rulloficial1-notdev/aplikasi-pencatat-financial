import { Capacitor, registerPlugin } from '@capacitor/core';
import { LocalNotifications, type LocalNotificationSchema } from '@capacitor/local-notifications';
import { PushNotifications } from '@capacitor/push-notifications';
import { getToken, onMessage } from 'firebase/messaging';
import { getFirebaseMessaging } from './firebase';
import {
  BUNDLED_CUSTOM_SOUND_URL,
  fetchAdminNotificationConfig,
  getAudioForSlot,
  loadAdminNotificationConfigLocal,
  playAudioDataUrl,
  renderNotificationTemplate,
  type AdminTemplateSlot,
} from './adminNotificationConfig';
import {
  getDebtRemainingAmount,
  resolveNotificationRoute,
  type NotificationRouteTarget,
} from './financeMath';
import type { DebtItem, RecurringRule } from '../types/finance';

export { resolveNotificationRoute, type NotificationRouteTarget };

export type NotificationSoundMode = 'custom_audio' | 'tts' | 'standard';
export type ReminderPeriod = 'pagi' | 'siang' | 'sore' | 'tes';
export type ActivityNotificationKind =
  | 'transaction'
  | 'wallet'
  | 'budget'
  | 'goal'
  | 'debt'
  | 'recurring'
  | 'export'
  | 'security'
  | 'inbox';

export interface NotificationPreferences {
  soundMode: NotificationSoundMode;
  ttsEnabled: boolean;
  ttsRate: number;
  ttsVolume: number;
  activityNotificationsEnabled: boolean;
  morningEnabled: boolean;
  morningTime: string;
  afternoonEnabled: boolean;
  afternoonTime: string;
  eveningEnabled: boolean;
  eveningTime: string;
  includeExpense: boolean;
  includeBalance: boolean;
  includeDebts: boolean;
  includeGoals: boolean;
  greetingTemplate: string;
}

export interface FinancialSummarySnapshot {
  userName: string;
  todayExpense: number;
  todayIncome: number;
  totalExpense: number;
  totalIncome: number;
  totalBalance: number;
  activeDebtTotal: number;
  activeReceivableTotal: number;
  overdueDebtCount: number;
  budgetUsedPercent: number;
  activeGoalCount: number;
}

export const NOTIFICATION_PREFS_STORAGE_KEY = 'catatku_notif_prefs_v3';
const LEGACY_NOTIFICATION_PREFS_STORAGE_KEY = 'catatku_notif_prefs_v2';

export const CHANNEL_CUSTOM_AUDIO = 'catatanku_custom_audio_v1';
export const CHANNEL_DING_SOUND = 'catatanku_ding_sound_v1';
export const CHANNEL_TTS_SILENT = 'catatanku_tts_silent';
export const CHANNEL_STANDARD_SOUND = 'catatanku_standard_sound';
export const CHANNEL_PUSH_SILENT = 'catatanku_push_silent';
export const NOTIFICATION_SMALL_ICON = 'ic_stat_catatanku';
export const NOTIFICATION_ICON_COLOR = '#1E3A5F';

const LEGACY_NOTIF_IDS = [101, 102];
export const MORNING_NOTIF_ID = 201;
export const AFTERNOON_NOTIF_ID = 202;
export const EVENING_NOTIF_ID = 203;
export const TEST_NOTIF_ID = 901;

export const DEFAULT_NOTIFICATION_PREFS: NotificationPreferences = {
  soundMode: 'custom_audio',
  ttsEnabled: false,
  ttsRate: 1.0,
  ttsVolume: 1.0,
  activityNotificationsEnabled: true,
  morningEnabled: true,
  morningTime: '07:00',
  afternoonEnabled: true,
  afternoonTime: '12:30',
  eveningEnabled: true,
  eveningTime: '17:30',
  includeExpense: true,
  includeBalance: true,
  includeDebts: true,
  includeGoals: true,
  greetingTemplate: 'Halo {nama}, ini ringkasan keuangan {waktu} kamu.',
};

export interface AndroidNotificationDiagnostics {
  native: boolean;
  sdkInt: number;
  notificationsEnabled: boolean;
  canScheduleExactAlarms: boolean;
  ignoringBatteryOptimizations: boolean;
}

interface CatatankuTtsPluginInterface {
  speak(options: {
    text: string;
    rate?: number;
    volume?: number;
    lang?: string;
  }): Promise<{ spoken: boolean }>;
  stop(): Promise<{ stopped: boolean }>;
  ensureNotificationChannels(): Promise<{ ok: boolean }>;
  getNotificationDiagnostics(): Promise<{
    sdkInt: number;
    notificationsEnabled: boolean;
    canScheduleExactAlarms: boolean;
    ignoringBatteryOptimizations: boolean;
  }>;
  openExactAlarmSettings(): Promise<{ opened: boolean }>;
  openBatteryOptimizationSettings(): Promise<{ opened: boolean }>;
}

const CatatankuTts = registerPlugin<CatatankuTtsPluginInterface>('CatatankuTts');

let lastSpokenSignature = '';
let lastSpokenAt = 0;
let lastDeliveredSignature = '';
let lastDeliveredAt = 0;
let lastTestNotifSentAt = 0;
let isSendingTestNotif = false;
let activeWebRouteHandler: ((route: NotificationRouteTarget) => void) | null = null;

export function isNativeCapacitor(): boolean {
  return (
    Capacitor.isNativePlatform() ||
    Capacitor.getPlatform() === 'android' ||
    Capacitor.getPlatform() === 'ios'
  );
}

export function loadNotificationPreferences(): NotificationPreferences {
  try {
    const raw =
      localStorage.getItem(NOTIFICATION_PREFS_STORAGE_KEY) ??
      localStorage.getItem(LEGACY_NOTIFICATION_PREFS_STORAGE_KEY);
    const isLegacyMigration = !localStorage.getItem(NOTIFICATION_PREFS_STORAGE_KEY) && Boolean(raw);
    if (!raw) return { ...DEFAULT_NOTIFICATION_PREFS };
    const parsed = JSON.parse(raw) as Partial<NotificationPreferences>;
    const resolvedMode: NotificationSoundMode =
      parsed.soundMode === 'standard' ||
      parsed.soundMode === 'tts' ||
      parsed.soundMode === 'custom_audio'
        ? parsed.soundMode
        : DEFAULT_NOTIFICATION_PREFS.soundMode;
    // Migrasi dari v2: matikan TTS otomatis kecuali user memang memilih mode 'tts'
    const resolvedTtsEnabled = isLegacyMigration
      ? resolvedMode === 'tts'
      : typeof parsed.ttsEnabled === 'boolean'
        ? parsed.ttsEnabled
        : resolvedMode === 'tts';
    return {
      ...DEFAULT_NOTIFICATION_PREFS,
      ...parsed,
      soundMode: resolvedMode,
      ttsEnabled: resolvedTtsEnabled,
      activityNotificationsEnabled:
        typeof parsed.activityNotificationsEnabled === 'boolean'
          ? parsed.activityNotificationsEnabled
          : DEFAULT_NOTIFICATION_PREFS.activityNotificationsEnabled,
      ttsRate:
        typeof parsed.ttsRate === 'number' && Number.isFinite(parsed.ttsRate)
          ? Math.max(0.7, Math.min(1.4, parsed.ttsRate))
          : DEFAULT_NOTIFICATION_PREFS.ttsRate,
      ttsVolume:
        typeof parsed.ttsVolume === 'number' && Number.isFinite(parsed.ttsVolume)
          ? Math.max(0.2, Math.min(1.0, parsed.ttsVolume))
          : DEFAULT_NOTIFICATION_PREFS.ttsVolume,
      greetingTemplate:
        typeof parsed.greetingTemplate === 'string' && parsed.greetingTemplate.trim()
          ? parsed.greetingTemplate
          : DEFAULT_NOTIFICATION_PREFS.greetingTemplate,
    };
  } catch {
    return { ...DEFAULT_NOTIFICATION_PREFS };
  }
}

export function saveNotificationPreferences(prefs: NotificationPreferences): void {
  try {
    localStorage.setItem(NOTIFICATION_PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota errors
  }
}

function formatRupiahCompact(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `Rp ${safe.toLocaleString('id-ID')}`;
}

function normalizeTextForIndonesianTts(text: string): string {
  return text
    .replace(/Rp\s*([0-9.,]+)/gi, (_match, num: string) => `${num.replace(/\./g, '')} rupiah`)
    .replace(/\s*[-—•]\s*/g, ', ')
    .replace(/\n+/g, '. ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function buildNotificationContent(
  period: ReminderPeriod,
  snapshot: FinancialSummarySnapshot,
  prefs: NotificationPreferences,
): {
  title: string;
  body: string;
  largeBody: string;
  summaryText: string;
  speechText: string;
} {
  const name = snapshot.userName.trim() || 'Kak';
  const periodLabel =
    period === 'pagi'
      ? 'pagi'
      : period === 'siang'
        ? 'siang'
        : period === 'sore'
          ? 'sore'
          : 'hari ini';
  const periodTitle =
    period === 'pagi'
      ? 'Ringkasan Pagi'
      : period === 'siang'
        ? 'Ringkasan Siang'
        : period === 'sore'
          ? 'Ringkasan Sore'
          : 'Ringkasan Keuangan';

  const expenseValue = snapshot.todayExpense > 0 ? snapshot.todayExpense : snapshot.totalExpense;
  const expenseFormatted = formatRupiahCompact(expenseValue);
  const balanceFormatted = formatRupiahCompact(snapshot.totalBalance);
  const receivableFormatted = formatRupiahCompact(snapshot.activeReceivableTotal);

  let adminTitle: string | null = null;
  let adminRenderedBody: string | null = null;
  try {
    const adminCfg = loadAdminNotificationConfigLocal();
    const slot: AdminTemplateSlot = period === 'tes' ? 'broadcast' : period;
    const tpl = adminCfg.templates?.[slot];
    if (tpl?.title) {
      adminTitle = tpl.title;
    }
    if (tpl?.body) {
      adminRenderedBody = renderNotificationTemplate(tpl.body, {
        nama: name,
        pengeluaran_hari_ini: expenseFormatted,
        sisa_saldo: balanceFormatted,
        piutang: receivableFormatted,
        waktu: periodLabel,
      });
    }
  } catch {
    // Safe fallback to local defaults
  }

  const hasCustomUserGreeting =
    prefs.greetingTemplate.trim() &&
    prefs.greetingTemplate.trim() !== DEFAULT_NOTIFICATION_PREFS.greetingTemplate;
  const template = prefs.greetingTemplate.trim() || DEFAULT_NOTIFICATION_PREFS.greetingTemplate;
  const greeting = hasCustomUserGreeting
    ? template.replace(/\{nama\}/gi, name).replace(/\{waktu\}/gi, periodLabel)
    : adminRenderedBody || template.replace(/\{nama\}/gi, name).replace(/\{waktu\}/gi, periodLabel);

  const shortParts: string[] = [];
  const detailLines: string[] = [greeting];

  if (prefs.includeExpense) {
    const expenseLabel = snapshot.todayExpense > 0 ? 'pengeluaran hari ini' : 'total pengeluaran';
    shortParts.push(`${expenseLabel} ${expenseFormatted}`);
    detailLines.push(`Pengeluaran: ${expenseFormatted}`);
  }

  if (prefs.includeBalance) {
    shortParts.push(`sisa saldo ${balanceFormatted}`);
    detailLines.push(
      `Pemasukan: ${formatRupiahCompact(snapshot.totalIncome)} | Sisa saldo: ${balanceFormatted}`,
    );
  }

  if (prefs.includeDebts) {
    shortParts.push(`piutang ${receivableFormatted}`);
    const debtSuffix =
      snapshot.overdueDebtCount > 0 ? ` (${snapshot.overdueDebtCount} perlu perhatian)` : '';
    detailLines.push(
      `Utang aktif: ${formatRupiahCompact(snapshot.activeDebtTotal)} | Piutang aktif: ${receivableFormatted}${debtSuffix}`,
    );
  }

  if (prefs.includeGoals) {
    detailLines.push(
      `Anggaran terpakai: ${Math.round(snapshot.budgetUsedPercent)}% | Target aktif: ${snapshot.activeGoalCount} target`,
    );
  }

  if (shortParts.length === 0) {
    shortParts.push(`sisa saldo ${balanceFormatted}`);
  }

  const title = adminTitle || `Catatanku ID - ${periodTitle}`;
  const body = `Halo ${name}, ${shortParts.join(', ')}.`;
  const largeBody = detailLines.join('\n');
  const summaryText = `${periodTitle} Catatanku ID`;
  const speechText = `${title}. ${body}`;

  return { title, body, largeBody, summaryText, speechText };
}

export async function syncAdminNotificationConfig(): Promise<void> {
  try {
    await fetchAdminNotificationConfig();
  } catch {
    // Never crash user app if remote config is unreachable
  }
}

export const BUNDLED_DING_SOUND_URL = '/sounds/ding-notifikasi.mp3';

async function playConfiguredNotificationAudio(
  speechText: string,
  prefs: NotificationPreferences,
  slot: AdminTemplateSlot = 'broadcast',
  options?: { skipBundledNativeSound?: boolean },
): Promise<void> {
  // Non-reminder notifications (broadcast / inbox / other alerts) use the crisp ding sound
  if (slot === 'broadcast') {
    if (options?.skipBundledNativeSound) {
      return;
    }
    try {
      await playAudioDataUrl(BUNDLED_DING_SOUND_URL, prefs.ttsVolume, 1.0);
    } catch {
      // Ignore audio errors
    }
    return;
  }

  if (prefs.soundMode === 'custom_audio') {
    try {
      const adminCfg = loadAdminNotificationConfigLocal();
      const slotAudio = getAudioForSlot(adminCfg, slot);
      // On native Android, CHANNEL_CUSTOM_AUDIO already plays bundled sound_notifikasi.mp3,
      // so only play via Web Audio when an explicit custom admin audio clip exists (or on web).
      if (options?.skipBundledNativeSound && !slotAudio?.dataUrl) {
        return;
      }
      const src = slotAudio?.dataUrl || BUNDLED_CUSTOM_SOUND_URL;
      const rate = slotAudio?.playbackRate ?? 1.0;
      await playAudioDataUrl(src, prefs.ttsVolume, rate);
    } catch {
      // Jangan fallback ke TTS jika user tidak memilih mode TTS
    }
    return;
  }

  if (prefs.soundMode === 'tts' && prefs.ttsEnabled) {
    await speakNotificationText(speechText, {
      rate: prefs.ttsRate,
      volume: prefs.ttsVolume,
      lang: 'id-ID',
    });
  }
}

export async function ensureAndroidChannels(): Promise<void> {
  if (!isNativeCapacitor()) return;

  // Prefer native Android channel creation so TTS channel uses setSound(null, null) cleanly
  // and CHANNEL_CUSTOM_AUDIO binds res/raw/sound_notifikasi.mp3 without being overwritten.
  try {
    const res = await CatatankuTts.ensureNotificationChannels();
    if (res?.ok) return;
  } catch {
    // Fall back to Capacitor plugin channel creation below
  }

  try {
    await LocalNotifications.createChannel({
      id: CHANNEL_CUSTOM_AUDIO,
      name: 'Suara Custom Catatanku ID',
      description: 'Notifikasi Catatanku ID dengan suara custom sound_notifikasi.mp3',
      importance: 4,
      sound: 'sound_notifikasi.mp3',
      vibration: true,
    });
  } catch {
    // Ignore if unsupported
  }

  try {
    await LocalNotifications.createChannel({
      id: CHANNEL_DING_SOUND,
      name: 'Notifikasi Transaksi & Pesan',
      description: 'Suara ding untuk notifikasi transaksi dan pesan masuk Catatanku ID',
      importance: 4,
      sound: 'ding_notifikasi.mp3',
      vibration: true,
    });
  } catch {
    // Ignore if unsupported
  }

  try {
    await LocalNotifications.createChannel({
      id: CHANNEL_TTS_SILENT,
      name: 'Pengingat Suara Bacaan (TTS)',
      description: 'Notifikasi pengingat tanpa bunyi ting bawaan agar dibacakan oleh suara TTS',
      importance: 4,
      vibration: true,
    });
  } catch {
    // Ignore if unsupported
  }

  try {
    await LocalNotifications.createChannel({
      id: CHANNEL_STANDARD_SOUND,
      name: 'Pengingat Suara Standar',
      description: 'Notifikasi pengingat Catatanku ID dengan suara notifikasi standar',
      importance: 4,
      sound: 'default',
      vibration: true,
    });
  } catch {
    // Ignore if unsupported
  }

  try {
    await PushNotifications.createChannel({
      id: CHANNEL_PUSH_SILENT,
      name: 'Notifikasi Push (Mode TTS)',
      description: 'Notifikasi push Catatanku ID tanpa bunyi ting bawaan',
      importance: 4,
      vibration: true,
    });
  } catch {
    // Ignore if unsupported
  }
}

export async function stopNotificationSpeech(): Promise<void> {
  if (isNativeCapacitor()) {
    await CatatankuTts.stop().catch(() => {});
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore web speech cancel errors
    }
  }
}

export async function speakNotificationText(
  text: string,
  options?: { rate?: number; volume?: number; lang?: string; force?: boolean },
): Promise<boolean> {
  const cleanText = normalizeTextForIndonesianTts(text);
  if (!cleanText) return false;

  const now = Date.now();
  if (!options?.force && cleanText === lastSpokenSignature && now - lastSpokenAt < 4000) {
    return false;
  }
  lastSpokenSignature = cleanText;
  lastSpokenAt = now;

  const rate = Math.max(0.7, Math.min(1.4, options?.rate ?? 1.0));
  const volume = Math.max(0.2, Math.min(1.0, options?.volume ?? 1.0));
  const lang = options?.lang || 'id-ID';

  if (isNativeCapacitor()) {
    try {
      const res = await CatatankuTts.speak({ text: cleanText, rate, volume, lang });
      if (res?.spoken) return true;
    } catch {
      // Fallback to Web Speech API below
    }
  }

  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(cleanText);
      utterance.lang = lang;
      utterance.rate = rate;
      utterance.volume = volume;
      const voices = window.speechSynthesis.getVoices();
      const idVoice = voices.find((v) => v.lang.toLowerCase().startsWith('id'));
      if (idVoice) {
        utterance.voice = idVoice;
      }
      window.speechSynthesis.speak(utterance);
      return true;
    } catch {
      return false;
    }
  }

  return false;
}

function parseTime(timeStr: string, fallbackHour: number, fallbackMinute: number) {
  const [hStr, mStr] = (timeStr || '').split(':');
  const hour = Number.parseInt(hStr || '', 10);
  const minute = Number.parseInt(mStr || '', 10);
  return {
    hour: Number.isFinite(hour) && hour >= 0 && hour <= 23 ? hour : fallbackHour,
    minute: Number.isFinite(minute) && minute >= 0 && minute <= 59 ? minute : fallbackMinute,
  };
}

export async function scheduleDailyLocalNotifications(
  snapshotOrUserName: FinancialSummarySnapshot | string,
  prefsOrMorningTime?: NotificationPreferences | string,
  promptPermission = false,
): Promise<boolean> {
  if (!isNativeCapacitor()) return false;

  const prefs: NotificationPreferences =
    typeof prefsOrMorningTime === 'object' && prefsOrMorningTime !== null
      ? prefsOrMorningTime
      : {
          ...loadNotificationPreferences(),
          morningTime:
            typeof prefsOrMorningTime === 'string'
              ? prefsOrMorningTime
              : loadNotificationPreferences().morningTime,
        };

  const snapshot: FinancialSummarySnapshot =
    typeof snapshotOrUserName === 'string'
      ? {
          userName: snapshotOrUserName,
          todayExpense: 0,
          todayIncome: 0,
          totalExpense: 0,
          totalIncome: 0,
          totalBalance: 0,
          activeDebtTotal: 0,
          activeReceivableTotal: 0,
          overdueDebtCount: 0,
          budgetUsedPercent: 0,
          activeGoalCount: 0,
        }
      : snapshotOrUserName;

  try {
    await ensureAndroidChannels();

    const perm = promptPermission
      ? await LocalNotifications.requestPermissions()
      : await LocalNotifications.checkPermissions();
    if (perm.display !== 'granted') return false;

    await LocalNotifications.cancel({
      notifications: [
        ...LEGACY_NOTIF_IDS.map((id) => ({ id })),
        { id: MORNING_NOTIF_ID },
        { id: AFTERNOON_NOTIF_ID },
        { id: EVENING_NOTIF_ID },
      ],
    }).catch(() => {});

    const channelId =
      prefs.soundMode === 'custom_audio'
        ? CHANNEL_CUSTOM_AUDIO
        : prefs.soundMode === 'tts'
          ? CHANNEL_TTS_SILENT
          : CHANNEL_STANDARD_SOUND;

    const notificationsToSchedule: LocalNotificationSchema[] = [];

    const slots: Array<{
      enabled: boolean;
      id: number;
      period: ReminderPeriod;
      time: string;
      defaultHour: number;
      defaultMinute: number;
    }> = [
      {
        enabled: prefs.morningEnabled,
        id: MORNING_NOTIF_ID,
        period: 'pagi',
        time: prefs.morningTime,
        defaultHour: 7,
        defaultMinute: 0,
      },
      {
        enabled: prefs.afternoonEnabled,
        id: AFTERNOON_NOTIF_ID,
        period: 'siang',
        time: prefs.afternoonTime,
        defaultHour: 12,
        defaultMinute: 30,
      },
      {
        enabled: prefs.eveningEnabled,
        id: EVENING_NOTIF_ID,
        period: 'sore',
        time: prefs.eveningTime,
        defaultHour: 17,
        defaultMinute: 30,
      },
    ];

    for (const slot of slots) {
      if (!slot.enabled) continue;
      const { hour, minute } = parseTime(slot.time, slot.defaultHour, slot.defaultMinute);
      const content = buildNotificationContent(slot.period, snapshot, prefs);
      const item: LocalNotificationSchema = {
        id: slot.id,
        title: content.title,
        body: content.body,
        largeBody: content.largeBody,
        summaryText: content.summaryText,
        smallIcon: NOTIFICATION_SMALL_ICON,
        iconColor: NOTIFICATION_ICON_COLOR,
        channelId,
        extra: {
          period: slot.period,
          speechText: content.speechText,
          soundMode: prefs.soundMode,
          routeTarget: 'add_transaction' satisfies NotificationRouteTarget,
        },
        schedule: { on: { hour, minute }, repeats: true, allowWhileIdle: true },
      };
      if (prefs.soundMode === 'custom_audio') {
        item.sound = 'sound_notifikasi.mp3';
      } else if (prefs.soundMode === 'standard') {
        item.sound = 'default';
      }
      notificationsToSchedule.push(item);
    }

    if (notificationsToSchedule.length > 0) {
      await LocalNotifications.schedule({ notifications: notificationsToSchedule });
    }
    return true;
  } catch {
    return false;
  }
}

export async function sendTestNotification(
  title: string,
  body: string,
  options?: {
    largeBody?: string;
    summaryText?: string;
    speechText?: string;
    prefs?: NotificationPreferences;
  },
): Promise<boolean> {
  if (isSendingTestNotif) return false;
  isSendingTestNotif = true;

  const prefs = options?.prefs ?? loadNotificationPreferences();
  const largeBody = options?.largeBody || body;
  const summaryText = options?.summaryText || 'Tes Ringkasan Catatanku ID';
  const speechText = options?.speechText || `${title}. ${largeBody}`;
  const useSilentChannel = prefs.soundMode === 'tts';
  const shouldPlayForegroundAudio =
    prefs.soundMode === 'custom_audio' || (prefs.soundMode === 'tts' && prefs.ttsEnabled);
  const targetChannelId =
    prefs.soundMode === 'custom_audio'
      ? CHANNEL_CUSTOM_AUDIO
      : prefs.soundMode === 'tts'
        ? CHANNEL_TTS_SILENT
        : CHANNEL_STANDARD_SOUND;

  try {
    if (isNativeCapacitor()) {
      await ensureAndroidChannels();
      const perm = await LocalNotifications.requestPermissions();
      if (perm.display !== 'granted') return false;

      // Cancel previous test notification ID so repeated taps never stack/overlap
      await LocalNotifications.cancel({ notifications: [{ id: TEST_NOTIF_ID }] }).catch(() => {});

      const signature = `${title}|${largeBody}`;
      lastDeliveredSignature = signature;
      lastDeliveredAt = Date.now();
      lastTestNotifSentAt = Date.now();

      const notif: LocalNotificationSchema = {
        id: TEST_NOTIF_ID,
        title,
        body,
        largeBody,
        summaryText,
        smallIcon: NOTIFICATION_SMALL_ICON,
        iconColor: NOTIFICATION_ICON_COLOR,
        channelId: targetChannelId,
        extra: {
          period: 'tes',
          speechText,
          soundMode: prefs.soundMode,
          routeTarget: 'home' satisfies NotificationRouteTarget,
        },
        schedule: { at: new Date(Date.now() + 1000), allowWhileIdle: true },
      };
      if (prefs.soundMode === 'custom_audio') {
        notif.sound = 'sound_notifikasi.mp3';
      } else if (prefs.soundMode === 'standard') {
        notif.sound = 'default';
      }

      await LocalNotifications.schedule({ notifications: [notif] });

      // For custom_audio on native Android, the notification channel itself plays sound_notifikasi.mp3,
      // so we only trigger JS TTS when in TTS mode (avoids double audio playback).
      if (prefs.soundMode === 'tts' && prefs.ttsEnabled) {
        await playConfiguredNotificationAudio(speechText, prefs, 'pagi');
      }
      return true;
    }

    let shownWebNotif = false;
    if ('Notification' in window) {
      if (Notification.permission === 'default') {
        await Notification.requestPermission().catch(() => {});
      }
      if (Notification.permission === 'granted') {
        new Notification(title, {
          body: largeBody,
          icon: '/app-icon.svg',
          tag: 'catatanku-test-notif',
          silent: useSilentChannel || prefs.soundMode === 'custom_audio',
        });
        shownWebNotif = true;
      }
    }

    if (shouldPlayForegroundAudio) {
      await playConfiguredNotificationAudio(speechText, prefs, 'pagi');
    }

    return shownWebNotif || shouldPlayForegroundAudio;
  } catch {
    return false;
  } finally {
    setTimeout(() => {
      isSendingTestNotif = false;
    }, 800);
  }
}

function registerNativePushToken(): Promise<string | null> {
  return new Promise((resolve) => {
    let settled = false;
    let regHandle: { remove: () => Promise<void> } | null = null;
    let errHandle: { remove: () => Promise<void> } | null = null;

    const cleanup = () => {
      regHandle?.remove().catch(() => {});
      errHandle?.remove().catch(() => {});
      regHandle = null;
      errHandle = null;
    };

    const finish = (token: string | null) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(token);
    };

    const timer = setTimeout(() => finish(null), 2500);

    PushNotifications.addListener('registration', (token) => {
      clearTimeout(timer);
      finish(token.value || null);
    })
      .then((h) => {
        regHandle = h;
      })
      .catch(() => {});

    PushNotifications.addListener('registrationError', () => {
      clearTimeout(timer);
      finish(null);
    })
      .then((h) => {
        errHandle = h;
      })
      .catch(() => {});

    PushNotifications.register().catch(() => {
      clearTimeout(timer);
      finish(null);
    });
  });
}

export async function requestNotificationPermission(options?: {
  skipPushRegistration?: boolean;
}): Promise<{
  granted: boolean;
  token: string | null;
  error?: string;
}> {
  if (isNativeCapacitor()) {
    await ensureAndroidChannels();
    const localPerm = await LocalNotifications.requestPermissions().catch(() => ({
      display: 'denied' as const,
    }));

    if (options?.skipPushRegistration) {
      if (localPerm.display !== 'granted') {
        return {
          granted: false,
          token: null,
          error: 'Izin notifikasi belum diaktifkan. Aktifkan izin Notifikasi di Pengaturan Aplikasi Android.',
        };
      }
      return { granted: true, token: null };
    }

    const pushPerm = await PushNotifications.requestPermissions().catch(() => ({
      receive: 'denied' as const,
    }));

    const granted = localPerm.display === 'granted' || pushPerm.receive === 'granted';
    if (!granted) {
      return {
        granted: false,
        token: null,
        error: 'Izin notifikasi belum diaktifkan. Aktifkan izin Notifikasi di Pengaturan Aplikasi Android.',
      };
    }

    const token = pushPerm.receive === 'granted' ? await registerNativePushToken() : null;
    return { granted: true, token };
  }

  if (!('Notification' in window)) {
    return { granted: false, token: null, error: 'Browser ini tidak mendukung notifikasi.' };
  }

  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    return { granted: false, token: null, error: 'Izin notifikasi belum diaktifkan di browser.' };
  }

  try {
    const messaging = await getFirebaseMessaging();
    if (!messaging) {
      return { granted: true, token: null };
    }
    const token = await getToken(messaging).catch(() => null);
    return { granted: true, token };
  } catch {
    return { granted: true, token: null };
  }
}

export async function listenForegroundMessages(
  onPayload: (title: string, body: string) => void,
  getPrefs: () => NotificationPreferences = loadNotificationPreferences,
  onRouteNavigate?: (route: NotificationRouteTarget) => void,
): Promise<() => void> {
  if (onRouteNavigate) {
    activeWebRouteHandler = onRouteNavigate;
  }

  // Handle initial route if opened from Web SW notification click (/?notifRoute=...)
  if (typeof window !== 'undefined' && onRouteNavigate) {
    try {
      const url = new URL(window.location.href);
      const rawRoute = url.searchParams.get('notifRoute');
      if (rawRoute) {
        const resolved = resolveNotificationRoute({ routeTarget: rawRoute });
        url.searchParams.delete('notifRoute');
        window.history.replaceState({}, '', url.pathname + url.search + url.hash);
        window.setTimeout(() => onRouteNavigate(resolved), 120);
      }
    } catch {
      // Ignore malformed URL
    }
  }

  const handleIncoming = (
    title: string,
    body: string,
    speechOverride?: string,
    slot: AdminTemplateSlot = 'broadcast',
  ) => {
    const signature = `${title}|${body}`;
    const now = Date.now();
    const isDuplicate = signature === lastDeliveredSignature && now - lastDeliveredAt < 4000;
    lastDeliveredSignature = signature;
    lastDeliveredAt = now;

    if (isDuplicate) return;

    onPayload(title, body);

    const prefs = getPrefs();
    const textToRead = speechOverride || `${title}. ${body}`;
    void playConfiguredNotificationAudio(textToRead, prefs, slot, {
      skipBundledNativeSound: isNativeCapacitor(),
    });
  };

  if (isNativeCapacitor()) {
    const pushHandle = await PushNotifications.addListener('pushNotificationReceived', (notification) => {
      const title = notification.title || 'Catatanku ID';
      const body = notification.body || 'Pengingat harian mencatat keuangan!';
      handleIncoming(title, body);
    }).catch(() => null);

    const pushTapHandle = await PushNotifications.addListener(
      'pushNotificationActionPerformed',
      (action) => {
        const notification = action.notification;
        const route = resolveNotificationRoute({
          routeTarget: notification.data?.routeTarget,
          title: notification.title,
          body: notification.body,
        });
        onRouteNavigate?.(route);
      },
    ).catch(() => null);

    const localHandle = await LocalNotifications.addListener('localNotificationReceived', (notification) => {
      // Skip duplicate foreground toast/audio right after sendTestNotification()
      if (notification.id === TEST_NOTIF_ID && Date.now() - lastTestNotifSentAt < 6000) {
        return;
      }
      const title = notification.title || 'Catatanku ID';
      const body = notification.largeBody || notification.body || 'Pengingat harian mencatat keuangan!';
      const extraSpeech =
        notification.extra && typeof notification.extra.speechText === 'string'
          ? notification.extra.speechText
          : undefined;
      const periodRaw = notification.extra?.period;
      const slot: AdminTemplateSlot =
        periodRaw === 'pagi' || periodRaw === 'siang' || periodRaw === 'sore'
          ? periodRaw
          : 'broadcast';
      handleIncoming(title, body, extraSpeech, slot);
    }).catch(() => null);

    const localTapHandle = await LocalNotifications.addListener(
      'localNotificationActionPerformed',
      (action) => {
        const notification = action.notification;
        const prefs = getPrefs();
        if (prefs.soundMode === 'tts' && prefs.ttsEnabled) {
          const extraSpeech =
            notification.extra && typeof notification.extra.speechText === 'string'
              ? notification.extra.speechText
              : `${notification.title || 'Catatanku ID'}. ${notification.body || ''}`;
          void speakNotificationText(extraSpeech, {
            rate: prefs.ttsRate,
            volume: prefs.ttsVolume,
            lang: 'id-ID',
          });
        }
        const route = resolveNotificationRoute({
          routeTarget: notification.extra?.routeTarget,
          id: notification.id,
          title: notification.title,
          body: notification.largeBody || notification.body,
        });
        onRouteNavigate?.(route);
      },
    ).catch(() => null);

    return () => {
      if (activeWebRouteHandler === onRouteNavigate) activeWebRouteHandler = null;
      pushHandle?.remove().catch(() => {});
      pushTapHandle?.remove().catch(() => {});
      localHandle?.remove().catch(() => {});
      localTapHandle?.remove().catch(() => {});
    };
  }

  let swMessageHandler: ((event: MessageEvent) => void) | null = null;
  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator && onRouteNavigate) {
    swMessageHandler = (event: MessageEvent) => {
      const data = event.data as { type?: string; routeTarget?: unknown } | null;
      if (data?.type === 'catatanku-notif-route') {
        onRouteNavigate(resolveNotificationRoute({ routeTarget: data.routeTarget }));
      }
    };
    navigator.serviceWorker.addEventListener('message', swMessageHandler);
  }

  const messaging = await getFirebaseMessaging();
  const unsubFcm = messaging
    ? onMessage(messaging, (payload) => {
        const title = payload.notification?.title || 'Catatanku ID';
        const body = payload.notification?.body || 'Pengingat harian mencatat keuangan!';
        handleIncoming(title, body);
      })
    : () => {};

  return () => {
    if (activeWebRouteHandler === onRouteNavigate) activeWebRouteHandler = null;
    if (swMessageHandler && typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      navigator.serviceWorker.removeEventListener('message', swMessageHandler);
    }
    unsubFcm();
  };
}

const ACTIVITY_ID_BASE: Record<ActivityNotificationKind, number> = {
  transaction: 3000,
  wallet: 3500,
  budget: 4000,
  goal: 4500,
  debt: 5000,
  recurring: 5500,
  export: 6000,
  security: 6500,
  inbox: 9000,
};

const ACTIVITY_ROUTE_TARGET: Record<ActivityNotificationKind, NotificationRouteTarget> = {
  transaction: 'transactions',
  wallet: 'wallets',
  budget: 'budget',
  goal: 'goals',
  debt: 'debts',
  recurring: 'recurring',
  export: 'reports',
  security: 'security',
  inbox: 'inbox',
};

let activitySeqCounter = 0;

async function scheduleDingDeviceNotification(
  title: string,
  body: string,
  options?: {
    kind?: ActivityNotificationKind;
    summaryText?: string;
    playWebFallbackAudio?: boolean;
  },
): Promise<{ nativeScheduled: boolean }> {
  const cleanTitle = title.trim() || 'Catatanku ID';
  const cleanBody = body.trim() || 'Ada aktivitas baru di Catatanku ID.';
  const kind = options?.kind ?? 'transaction';
  const routeTarget = ACTIVITY_ROUTE_TARGET[kind];

  if (isNativeCapacitor()) {
    try {
      const perm = await LocalNotifications.checkPermissions();
      if (perm.display !== 'granted') {
        return { nativeScheduled: false };
      }
      await ensureAndroidChannels();
      activitySeqCounter = (activitySeqCounter + 1) % 450;
      const notifId = ACTIVITY_ID_BASE[kind] + activitySeqCounter;
      await LocalNotifications.schedule({
        notifications: [
          {
            id: notifId,
            title: cleanTitle,
            body: cleanBody,
            largeBody: cleanBody,
            summaryText: options?.summaryText || 'Aktivitas Catatanku ID',
            channelId: CHANNEL_DING_SOUND,
            sound: 'ding_notifikasi.mp3',
            smallIcon: NOTIFICATION_SMALL_ICON,
            iconColor: NOTIFICATION_ICON_COLOR,
            extra: { kind, routeTarget },
            schedule: { at: new Date(Date.now() + 200), allowWhileIdle: true },
          },
        ],
      });
      return { nativeScheduled: true };
    } catch {
      return { nativeScheduled: false };
    }
  }

  if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
    try {
      const webNotif = new Notification(cleanTitle, {
        body: cleanBody,
        icon: '/app-icon.svg',
        tag: `catatanku-${kind}-${Date.now()}`,
        data: { routeTarget },
        silent: true,
      });
      webNotif.onclick = () => {
        try {
          window.focus();
          webNotif.close();
          activeWebRouteHandler?.(routeTarget);
        } catch {
          // Ignore focus errors
        }
      };
    } catch {
      // Abaikan jika browser memblokir Notification constructor
    }
  }
  if (options?.playWebFallbackAudio) {
    await playAudioDataUrl(BUNDLED_DING_SOUND_URL, 0.9, 1.0);
  }
  return { nativeScheduled: false };
}

export async function triggerActivityDeviceNotification(
  title: string,
  body: string,
  options?: {
    kind?: ActivityNotificationKind;
    summaryText?: string;
    enabled?: boolean;
  },
): Promise<{ nativeScheduled: boolean }> {
  if (options?.enabled === false) {
    return { nativeScheduled: false };
  }
  return scheduleDingDeviceNotification(title, body, {
    kind: options?.kind ?? 'transaction',
    summaryText: options?.summaryText,
    playWebFallbackAudio: false,
  });
}

export async function triggerInboxDeviceNotification(title: string, body: string): Promise<void> {
  await scheduleDingDeviceNotification(
    title.trim() || 'Catatanku ID',
    body.trim() || 'Ada pesan baru di Kotak Masuk kamu.',
    {
      kind: 'inbox',
      summaryText: 'Kotak Masuk Catatanku ID',
      playWebFallbackAudio: true,
    },
  );
}

const EVENT_ALARM_IDS_STORAGE_KEY = 'catatku_scheduled_event_alarm_ids_v1';
const DEBT_ALARM_ID_BASE = 7000;
const RECURRING_ALARM_ID_BASE = 7500;

function parseLocalDateAtTime(dateIso: string, hour: number, minute: number, dayOffset = 0): Date | null {
  const match = dateIso.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (!year || !month || !day) return null;
  const dt = new Date(year, month - 1, day + dayOffset, hour, minute, 0, 0);
  if (Number.isNaN(dt.getTime())) return null;
  return dt;
}

function loadPreviouslyScheduledEventIds(): number[] {
  try {
    const raw = localStorage.getItem(EVENT_ALARM_IDS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((id): id is number => typeof id === 'number' && Number.isInteger(id));
  } catch {
    return [];
  }
}

function saveScheduledEventIds(ids: number[]): void {
  try {
    localStorage.setItem(EVENT_ALARM_IDS_STORAGE_KEY, JSON.stringify(ids));
  } catch {
    // Ignore
  }
}

export async function scheduleFinancialEventAlarms(
  debts: DebtItem[],
  recurring: RecurringRule[],
  options?: { enabled?: boolean },
): Promise<number> {
  if (!isNativeCapacitor()) return 0;

  try {
    const prevIds = loadPreviouslyScheduledEventIds();
    const fallbackRangeIds: number[] = [];
    for (let i = 0; i < 40; i++) {
      fallbackRangeIds.push(DEBT_ALARM_ID_BASE + i, RECURRING_ALARM_ID_BASE + i);
    }
    const cancelSet = Array.from(new Set([...prevIds, ...fallbackRangeIds]));
    await LocalNotifications.cancel({
      notifications: cancelSet.map((id) => ({ id })),
    }).catch(() => {});

    if (options?.enabled === false) {
      saveScheduledEventIds([]);
      return 0;
    }

    const perm = await LocalNotifications.checkPermissions();
    if (perm.display !== 'granted') {
      saveScheduledEventIds([]);
      return 0;
    }

    await ensureAndroidChannels();

    const nowMs = Date.now();
    const minTriggerMs = nowMs + 60_000;
    const maxHorizonMs = nowMs + 45 * 24 * 60 * 60 * 1000;

    interface CandidateAlarm {
      kind: 'debt' | 'recurring';
      at: Date;
      title: string;
      body: string;
      summaryText: string;
    }

    const candidates: CandidateAlarm[] = [];

    for (const debt of debts) {
      if (debt.paid) continue;
      const rem = getDebtRemainingAmount(debt);
      if (rem <= 0) continue;
      const kindLabel = debt.kind === 'debt' ? 'Utang' : 'Piutang';

      const hMinusOne = parseLocalDateAtTime(debt.dueDate, 9, 0, -1);
      if (hMinusOne && hMinusOne.getTime() > minTriggerMs && hMinusOne.getTime() <= maxHorizonMs) {
        candidates.push({
          kind: 'debt',
          at: hMinusOne,
          title: `Besok Jatuh Tempo ${kindLabel}`,
          body: `${debt.person} • Sisa ${formatRupiahCompact(rem)} jatuh tempo besok (${debt.dueDate}).`,
          summaryText: 'Pengingat Utang/Piutang',
        });
      }

      const dueDay = parseLocalDateAtTime(debt.dueDate, 8, 0, 0);
      if (dueDay && dueDay.getTime() > minTriggerMs && dueDay.getTime() <= maxHorizonMs) {
        candidates.push({
          kind: 'debt',
          at: dueDay,
          title: `Hari Ini Jatuh Tempo ${kindLabel}`,
          body: `${debt.person} • Sisa ${formatRupiahCompact(rem)} jatuh tempo hari ini!`,
          summaryText: 'Jatuh Tempo Hari Ini',
        });
      }
    }

    for (const rule of recurring) {
      if (!rule.active) continue;
      const runAt = parseLocalDateAtTime(rule.nextRunDate, 8, 5, 0);
      if (runAt && runAt.getTime() > minTriggerMs && runAt.getTime() <= maxHorizonMs) {
        const typeLabel = rule.type === 'income' ? 'Pemasukan' : 'Pengeluaran';
        candidates.push({
          kind: 'recurring',
          at: runAt,
          title: `Jadwal Transaksi Rutin: ${rule.title}`,
          body: `${typeLabel} ${formatRupiahCompact(rule.amount)} (${rule.category}) terjadwal hari ini.`,
          summaryText: 'Transaksi Rutin Catatanku ID',
        });
      }
    }

    candidates.sort((a, b) => a.at.getTime() - b.at.getTime());

    let debtSeq = 0;
    let recSeq = 0;
    const notificationsToSchedule: LocalNotificationSchema[] = [];
    const scheduledIds: number[] = [];

    for (const item of candidates) {
      if (notificationsToSchedule.length >= 40) break;
      const id =
        item.kind === 'debt'
          ? DEBT_ALARM_ID_BASE + debtSeq++
          : RECURRING_ALARM_ID_BASE + recSeq++;
      scheduledIds.push(id);
      notificationsToSchedule.push({
        id,
        title: item.title,
        body: item.body,
        largeBody: item.body,
        summaryText: item.summaryText,
        channelId: CHANNEL_DING_SOUND,
        sound: 'ding_notifikasi.mp3',
        smallIcon: NOTIFICATION_SMALL_ICON,
        iconColor: NOTIFICATION_ICON_COLOR,
        extra: {
          kind: item.kind,
          routeTarget: (item.kind === 'debt' ? 'debts' : 'recurring') satisfies NotificationRouteTarget,
        },
        schedule: {
          at: item.at,
          allowWhileIdle: true,
        },
      });
    }

    if (notificationsToSchedule.length > 0) {
      await LocalNotifications.schedule({ notifications: notificationsToSchedule });
    }
    saveScheduledEventIds(scheduledIds);
    return scheduledIds.length;
  } catch {
    return 0;
  }
}

export async function getAndroidNotificationDiagnostics(): Promise<AndroidNotificationDiagnostics> {
  if (!isNativeCapacitor()) {
    return {
      native: false,
      sdkInt: 0,
      notificationsEnabled:
        typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted',
      canScheduleExactAlarms: true,
      ignoringBatteryOptimizations: true,
    };
  }
  try {
    const res = await CatatankuTts.getNotificationDiagnostics();
    return {
      native: true,
      sdkInt: typeof res?.sdkInt === 'number' ? res.sdkInt : 33,
      notificationsEnabled: Boolean(res?.notificationsEnabled),
      canScheduleExactAlarms: res?.canScheduleExactAlarms !== false,
      ignoringBatteryOptimizations: res?.ignoringBatteryOptimizations !== false,
    };
  } catch {
    return {
      native: true,
      sdkInt: 0,
      notificationsEnabled: true,
      canScheduleExactAlarms: true,
      ignoringBatteryOptimizations: true,
    };
  }
}

export async function openAndroidExactAlarmSettings(): Promise<boolean> {
  if (!isNativeCapacitor()) return false;
  try {
    const res = await CatatankuTts.openExactAlarmSettings();
    return Boolean(res?.opened);
  } catch {
    return false;
  }
}

export async function openAndroidBatterySettings(): Promise<boolean> {
  if (!isNativeCapacitor()) return false;
  try {
    const res = await CatatankuTts.openBatteryOptimizationSettings();
    return Boolean(res?.opened);
  } catch {
    return false;
  }
}
