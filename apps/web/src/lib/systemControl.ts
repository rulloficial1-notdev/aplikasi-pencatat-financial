import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { adminDb, db } from './firebase';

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
  aiReceiptScanEnabled: boolean;
  aiReceiptDailyLimit: number;
  updatedAt: number;
}

export const SYSTEM_CONTROL_STORAGE_KEY = 'catatku_system_control_v1';
const SYSTEM_CONTROL_FETCHED_AT_KEY = 'catatku_system_control_fetched_at_v1';
const SYSTEM_CONTROL_CACHE_TTL_MS = 15 * 1000; // 15 detik burst-dedup; update real-time tetap jalan via onSnapshot

const ENV_TURNSTILE_SITE_KEY =
  (import.meta.env.VITE_TURNSTILE_SITE_KEY as string | undefined)?.trim() || '';

export function createDefaultSystemControl(): SystemControlConfig {
  return {
    maintenanceEnabled: false,
    maintenanceTitle: 'Tunggu sebentar ya, lagi dipoles biar makin gemes & ngebut!',
    maintenanceMessage:
      'Kucing Catatanku lagi sibuk ngencengin baut server biar nanti pas kamu nyatet jajan makin sat-set tanpa lemot. Minum air putih dulu gih, bentar lagi balik kok!',
    maintenanceEta: 'Bentar banget, sekitar 15 menitan',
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
    aiReceiptScanEnabled: true,
    aiReceiptDailyLimit: 20,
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
    aiReceiptScanEnabled: obj.aiReceiptScanEnabled !== false,
    aiReceiptDailyLimit:
      typeof obj.aiReceiptDailyLimit === 'number' && Number.isFinite(obj.aiReceiptDailyLimit)
        ? Math.min(200, Math.max(1, Math.round(obj.aiReceiptDailyLimit)))
        : base.aiReceiptDailyLimit,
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

async function fetchStaticAppConfig(): Promise<SystemControlConfig | null> {
  try {
    const res = await fetch(`/app-config.json?t=${Date.now()}`, { cache: 'no-store' });
    if (res.ok) {
      return normalizeSystemControl(await res.json());
    }
  } catch {
    // Abaikan jika offline / native
  }
  return null;
}

function pickNewerConfig(
  remoteCfg: SystemControlConfig,
  staticCfg: SystemControlConfig | null,
): SystemControlConfig {
  return staticCfg && staticCfg.updatedAt > remoteCfg.updatedAt ? staticCfg : remoteCfg;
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
  const staticCfg = await fetchStaticAppConfig();

  // 2. Cek override dinamis dari Admin (Firestore system_config/app_control, selalu bypass cache memori SDK)
  const controlRef = doc(db, 'system_config', 'app_control');
  try {
    const snap = await getDocFromServer(controlRef).catch(() => getDoc(controlRef));
    if (snap.exists()) {
      const remoteCfg = normalizeSystemControl(snap.data());
      const winner = pickNewerConfig(remoteCfg, staticCfg);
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

export function subscribeSystemControl(
  onUpdate: (config: SystemControlConfig) => void,
): () => void {
  const controlRef = doc(db, 'system_config', 'app_control');
  return onSnapshot(
    controlRef,
    (snap) => {
      if (snap.exists()) {
        const remoteCfg = normalizeSystemControl(snap.data());
        saveSystemControlLocal(remoteCfg);
        onUpdate(remoteCfg);
        return;
      }
      void fetchStaticAppConfig().then((staticCfg) => {
        if (staticCfg) {
          saveSystemControlLocal(staticCfg);
          onUpdate(staticCfg);
        }
      });
    },
    () => {
      // Jika listener gagal sementara (offline), fallback ke fetch biasa
      void fetchSystemControl({ force: true })
        .then((cfg) => onUpdate(cfg))
        .catch(() => {});
    },
  );
}

export async function saveSystemControlRemote(
  config: Omit<SystemControlConfig, 'updatedAt'>,
): Promise<SystemControlConfig> {
  const next: SystemControlConfig = {
    ...normalizeSystemControl(config),
    updatedAt: Date.now(),
  };
  saveSystemControlLocal(next);
  await setDoc(doc(adminDb, 'system_config', 'app_control'), next, { merge: true });
  return next;
}

export async function logAdminAuditAction(action: string, detail: string): Promise<void> {
  try {
    await addDoc(collection(adminDb, 'admin_audit_logs'), {
      action,
      detail,
      createdAt: Date.now(),
      date: new Date().toISOString().slice(0, 10),
    });
  } catch {
    // Ignore non-critical audit log errors
  }
}

export interface FeedbackChatMessage {
  sender: 'user' | 'admin';
  text: string;
  createdAt: number;
}

export function normalizeFeedbackMessages(data: Record<string, unknown>): FeedbackChatMessage[] {
  if (Array.isArray(data.messages) && data.messages.length > 0) {
    return data.messages
      .map((m) => {
        const obj = m as Partial<FeedbackChatMessage>;
        return {
          sender: (obj.sender === 'admin' ? 'admin' : 'user') as 'user' | 'admin',
          text: typeof obj.text === 'string' ? obj.text : '',
          createdAt: typeof obj.createdAt === 'number' ? obj.createdAt : 0,
        };
      })
      .filter((m) => m.text.trim().length > 0);
  }
  const list: FeedbackChatMessage[] = [];
  const baseMsg = typeof data.message === 'string' ? data.message.trim() : '';
  if (baseMsg) {
    list.push({
      sender: 'user',
      text: baseMsg,
      createdAt: Number(data.createdAt || 0),
    });
  }
  const reply = typeof data.adminReply === 'string' ? data.adminReply.trim() : '';
  if (reply) {
    list.push({
      sender: 'admin',
      text: reply,
      createdAt: Number(data.repliedAt || data.createdAt || 0),
    });
  }
  return list;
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
  const now = Date.now();
  const cleanMsg = payload.message.trim();
  await addDoc(collection(db, 'user_feedback'), {
    ...payload,
    message: cleanMsg,
    whatsapp: payload.whatsapp?.trim() || '',
    amountLabel: payload.amountLabel?.trim() || '',
    messages: [{ sender: 'user', text: cleanMsg, createdAt: now }],
    lastSender: 'user',
    resolved: false,
    createdAt: now,
    updatedAt: now,
    date: new Date().toISOString().slice(0, 10),
  });
}

export async function replyToUserFeedback(
  feedbackId: string,
  replyText: string,
  existingMessages: FeedbackChatMessage[] = [],
): Promise<{ adminReply: string; repliedAt: number; messages: FeedbackChatMessage[] }> {
  const clean = replyText.trim();
  const repliedAt = Date.now();
  const nextMessages: FeedbackChatMessage[] = [
    ...existingMessages,
    { sender: 'admin', text: clean, createdAt: repliedAt },
  ];
  await updateDoc(doc(adminDb, 'user_feedback', feedbackId), {
    adminReply: clean,
    repliedAt,
    updatedAt: repliedAt,
    lastSender: 'admin',
    messages: nextMessages,
    resolved: true,
  });
  return { adminReply: clean, repliedAt, messages: nextMessages };
}

export async function sendUserFollowUpReply(
  feedbackId: string,
  replyText: string,
  existingMessages: FeedbackChatMessage[],
): Promise<{ messages: FeedbackChatMessage[]; updatedAt: number }> {
  const clean = replyText.trim();
  const now = Date.now();
  const nextMessages: FeedbackChatMessage[] = [
    ...existingMessages,
    { sender: 'user', text: clean, createdAt: now },
  ];
  await updateDoc(doc(db, 'user_feedback', feedbackId), {
    messages: nextMessages,
    lastSender: 'user',
    resolved: false,
    updatedAt: now,
  });
  return { messages: nextMessages, updatedAt: now };
}

export interface UserInboxItem {
  id: string;
  feedbackId?: string;
  kind: 'admin_reply' | 'broadcast';
  category?: 'saran' | 'bug' | 'pertanyaan' | 'dukungan';
  title: string;
  body: string;
  originalMessage?: string;
  messages?: FeedbackChatMessage[];
  lastSender?: 'user' | 'admin';
  date: string;
  createdAt: number;
}

const USER_INBOX_CACHE_PREFIX = 'catatku_user_inbox_v1_';
const USER_INBOX_LAST_READ_PREFIX = 'catatku_user_inbox_read_v1_';
const USER_INBOX_LAST_NOTIFIED_PREFIX = 'catatku_user_inbox_notified_v1_';
const USER_INBOX_CACHE_TTL_MS = 15 * 1000; // 15 detik — langsung segar saat klik Lonceng

interface CachedUserInbox {
  fetchedAt: number;
  items: UserInboxItem[];
}

export function loadUserInboxLocal(userId: string | null): UserInboxItem[] {
  try {
    const raw = localStorage.getItem(`${USER_INBOX_CACHE_PREFIX}${userId || 'guest'}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as CachedUserInbox;
    return Array.isArray(parsed?.items) ? parsed.items : [];
  } catch {
    return [];
  }
}

export function markInboxReadNow(userId: string | null): void {
  try {
    localStorage.setItem(`${USER_INBOX_LAST_READ_PREFIX}${userId || 'guest'}`, String(Date.now()));
  } catch {
    // Ignore
  }
}

export function getLastNotifiedInboxAt(userId: string | null): number {
  try {
    return Number(
      localStorage.getItem(`${USER_INBOX_LAST_NOTIFIED_PREFIX}${userId || 'guest'}`) || '0',
    );
  } catch {
    return 0;
  }
}

export function markInboxNotifiedAt(userId: string | null, timestamp: number): void {
  try {
    localStorage.setItem(
      `${USER_INBOX_LAST_NOTIFIED_PREFIX}${userId || 'guest'}`,
      String(timestamp),
    );
  } catch {
    // Ignore
  }
}

export function getUnreadInboxCount(items: UserInboxItem[], userId: string | null): number {
  try {
    const lastRead = Number(
      localStorage.getItem(`${USER_INBOX_LAST_READ_PREFIX}${userId || 'guest'}`) || '0',
    );
    return items.filter((item) => item.createdAt > lastRead).length;
  } catch {
    return 0;
  }
}

export async function fetchUserInbox(
  userId: string | null,
  options?: { force?: boolean },
): Promise<UserInboxItem[]> {
  const cacheKey = `${USER_INBOX_CACHE_PREFIX}${userId || 'guest'}`;
  if (!options?.force) {
    try {
      const raw = localStorage.getItem(cacheKey);
      if (raw) {
        const parsed = JSON.parse(raw) as CachedUserInbox;
        if (
          parsed &&
          typeof parsed.fetchedAt === 'number' &&
          Date.now() - parsed.fetchedAt < USER_INBOX_CACHE_TTL_MS &&
          Array.isArray(parsed.items)
        ) {
          return parsed.items;
        }
      }
    } catch {
      // Ignore cache read error
    }
  }

  const [feedbackSnap, broadcastSnap] = await Promise.all([
    userId
      ? getDocs(query(collection(db, 'user_feedback'), where('userId', '==', userId))).catch(
          () => null,
        )
      : Promise.resolve(null),
    getDocs(query(collection(db, 'admin_broadcasts'), orderBy('createdAt', 'desc'), limit(10))).catch(
      () => null,
    ),
  ]);

  const items: UserInboxItem[] = [];

  if (feedbackSnap) {
    for (const d of feedbackSnap.docs) {
      const data = d.data() as Record<string, unknown>;
      const messages = normalizeFeedbackMessages(data);
      const reply = typeof data.adminReply === 'string' ? data.adminReply.trim() : '';
      if (!reply && messages.length === 0) continue;
      const cat =
        data.category === 'bug' || data.category === 'pertanyaan' || data.category === 'dukungan'
          ? data.category
          : 'saran';
      const titleMap: Record<typeof cat, string> = {
        saran: 'Obrolan Saran dengan Admin',
        bug: 'Obrolan Laporan Bug',
        pertanyaan: 'Obrolan Pertanyaan',
        dukungan: 'Obrolan Dukungan Matcha',
      };
      const lastAdminMsg = [...messages].reverse().find((m) => m.sender === 'admin');
      const lastMsg = messages[messages.length - 1];
      const lastSender = lastMsg?.sender || (reply ? 'admin' : 'user');
      // createdAt untuk badge/notif memakai waktu balasan Admin terbaru (biar pesan user sendiri tidak memicu notif ke diri sendiri!)
      const notifyTimestamp = lastAdminMsg?.createdAt || Number(data.repliedAt || 0);
      items.push({
        id: `reply-${d.id}`,
        feedbackId: d.id,
        kind: 'admin_reply',
        category: cat,
        title: titleMap[cat],
        body: lastAdminMsg?.text || reply || lastMsg?.text || '',
        originalMessage: typeof data.message === 'string' ? data.message : '',
        messages,
        lastSender,
        date: typeof data.date === 'string' ? data.date : '',
        createdAt: notifyTimestamp,
      });
    }
  }

  if (broadcastSnap) {
    for (const d of broadcastSnap.docs) {
      const data = d.data() as Record<string, unknown>;
      const targetUserId = typeof data.targetUserId === 'string' ? data.targetUserId : null;
      if (targetUserId && targetUserId !== userId) continue;
      const title = typeof data.title === 'string' && data.title.trim() ? data.title.trim() : 'Info dari Admin';
      const body = typeof data.body === 'string' ? data.body.trim() : '';
      if (!body && !title) continue;
      items.push({
        id: `bc-${d.id}`,
        kind: 'broadcast',
        title,
        body: body || title,
        date: typeof data.date === 'string' ? data.date : '',
        createdAt: Number(data.createdAt || 0),
      });
    }
  }

  const latestTs = (item: UserInboxItem) => {
    const lastMsgTs = item.messages?.[item.messages.length - 1]?.createdAt || 0;
    return Math.max(item.createdAt, lastMsgTs);
  };
  items.sort((a, b) => latestTs(b) - latestTs(a));

  try {
    const payload: CachedUserInbox = { fetchedAt: Date.now(), items };
    localStorage.setItem(cacheKey, JSON.stringify(payload));
  } catch {
    // Ignore storage quota
  }

  return items;
}
