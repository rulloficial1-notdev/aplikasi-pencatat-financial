import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  updateDoc,
} from 'firebase/firestore';
import { onAuthStateChanged, signInWithEmailAndPassword, signOut } from 'firebase/auth';
import { adminAuth as auth, adminDb as db } from '../lib/firebase';
import {
  Activity,
  AlertTriangle,
  Bell,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Coffee,
  Database,
  Download,
  Eye,
  EyeOff,
  FileJson,
  FileSpreadsheet,
  Heart,
  Lock,
  LogOut,
  Mail,
  Megaphone,
  Menu,
  MessageSquare,
  Play,
  QrCode,
  RefreshCw,
  Search,
  Send,
  Settings,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Trash2,
  Upload,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import { CatAvatarSvg } from './PastelIllustrations';
import { ConfirmActionModal } from './ConfirmActionModal';
import { ErrorPopupModal, SuccessPopup } from './KawaiiPopups';
import { AdminNotificationManager } from './AdminNotificationManager';
import { CloudflareTurnstileWidget } from './CloudflareTurnstileWidget';
import { formatHariTanggal, formatRupiah } from '../data/initialData';
import { apiClient } from '../lib/apiClient';
import {
  fetchAdminNotificationConfig,
  loadAdminNotificationConfigLocal,
  persistAdminNotificationConfig,
  playAudioDataUrl,
  type AdminNotificationSystemConfig,
  type AdminTemplateSlot,
} from '../lib/adminNotificationConfig';
import { speakNotificationText } from '../lib/notifications';
import {
  fetchSystemControl,
  loadSystemControlLocal,
  logAdminAuditAction,
  normalizeFeedbackMessages,
  replyToUserFeedback,
  saveSystemControlRemote,
  type AnnouncementTone,
  type FeedbackChatMessage,
  type SystemControlConfig,
} from '../lib/systemControl';
import type { Budget, DebtItem, SavingsGoal, Transaction, Wallet } from '../types/finance';

type AdminMenu =
  | 'overview'
  | 'users'
  | 'system_data'
  | 'operations'
  | 'feedback'
  | 'notifications'
  | 'settings';
type SystemDataTab = 'transactions' | 'wallets' | 'goals' | 'debts';

interface AdminUserItem {
  id: string;
  name: string;
  email: string;
  phone: string;
  active: boolean;
  fcmEnabled: boolean;
  tutorialUnderstood: boolean;
  lastActive: string;
  wallets: Wallet[];
  transactions: Transaction[];
  budgets: Budget[];
  goals: SavingsGoal[];
  debts: DebtItem[];
  totalBalance: number;
}

interface AdminFeedbackItem {
  id: string;
  userId: string | null;
  userName: string;
  userEmail: string;
  category: 'saran' | 'bug' | 'pertanyaan' | 'dukungan';
  message: string;
  messages: FeedbackChatMessage[];
  whatsapp?: string;
  amountLabel?: string;
  adminReply?: string;
  repliedAt?: number;
  resolved: boolean;
  date: string;
  createdAt: number;
  updatedAt?: number;
}

interface AdminAuditLogItem {
  id: string;
  action: string;
  detail: string;
  date: string;
  createdAt: number;
}

interface AdminBroadcastItem {
  id: string;
  title: string;
  target: string;
  date: string;
}

interface DownloadStatsState {
  totalClicks: number;
  todayClicks: number;
  webClicks: number;
  qrisDownloads: number;
  lastVersion: string;
  lastDownloadAt: number | null;
  githubTotalApkDownloads: number;
  githubByTag: Array<{ tag: string; count: number }>;
}

interface AdminCachedSnapshot {
  syncedAt: number;
  users: AdminUserItem[];
  feedbacks: AdminFeedbackItem[];
  broadcasts: AdminBroadcastItem[];
  auditLogs: AdminAuditLogItem[];
  downloadStats: DownloadStatsState;
}

const ADMIN_AUTH_SALT = 'catatanku-admin-v2-salt::';
const ADMIN_EMAIL_SHA256 =
  '14574d3c9c75cb2fa3082707bfd08d5128bcdada81f9927342cb36adb5242813';
const ADMIN_LOCK_STORAGE_KEY = 'catatku_admin_lock_v1';
const ADMIN_SNAPSHOT_CACHE_KEY = 'catatku_admin_snapshot_cache_v1';
const ADMIN_CACHE_TTL_MS = 10 * 60 * 1000; // 10 menit — hemat kuota Firestore
const MAX_ADMIN_LOGIN_ATTEMPTS = 5;
const ADMIN_LOCKOUT_MS = 60_000;
const CAPTCHA_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function generateCaptchaCode(length = 6): string {
  const bytes = new Uint8Array(length);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < length; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  let out = '';
  for (let i = 0; i < length; i++) {
    out += CAPTCHA_ALPHABET[bytes[i] % CAPTCHA_ALPHABET.length];
  }
  return out;
}

async function sha256Hex(input: string): Promise<string> {
  const encoded = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', encoded);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function loadAdminLockState(): { attempts: number; lockedUntil: number } {
  try {
    const raw = localStorage.getItem(ADMIN_LOCK_STORAGE_KEY);
    if (!raw) return { attempts: 0, lockedUntil: 0 };
    const parsed = JSON.parse(raw) as { attempts?: number; lockedUntil?: number };
    return {
      attempts: Number(parsed.attempts) || 0,
      lockedUntil: Number(parsed.lockedUntil) || 0,
    };
  } catch {
    return { attempts: 0, lockedUntil: 0 };
  }
}

function loadAdminCache(): AdminCachedSnapshot | null {
  try {
    const raw = localStorage.getItem(ADMIN_SNAPSHOT_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AdminCachedSnapshot;
    if (!parsed || typeof parsed.syncedAt !== 'number') return null;
    return parsed;
  } catch {
    return null;
  }
}

function saveAdminCache(snap: AdminCachedSnapshot): void {
  try {
    localStorage.setItem(ADMIN_SNAPSHOT_CACHE_KEY, JSON.stringify(snap));
  } catch {
    // Ignore storage quota errors
  }
}

function triggerFileDownload(fileName: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

const EMPTY_DOWNLOAD_STATS: DownloadStatsState = {
  totalClicks: 0,
  todayClicks: 0,
  webClicks: 0,
  qrisDownloads: 0,
  lastVersion: '-',
  lastDownloadAt: null,
  githubTotalApkDownloads: 0,
  githubByTag: [],
};

async function compressQrisImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file gambar QRIS.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Format gambar tidak valid. Pilih JPG/PNG/WebP.'));
      img.onload = () => {
        const maxSide = 560;
        let width = img.naturalWidth || img.width;
        let height = img.naturalHeight || img.height;
        if (width > maxSide || height > maxSide) {
          const ratio = Math.min(maxSide / width, maxSide / height);
          width = Math.max(1, Math.round(width * ratio));
          height = Math.max(1, Math.round(height * ratio));
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Browser tidak mendukung pemrosesan gambar.'));
          return;
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
        if (dataUrl.length > 350_000) {
          resolve(canvas.toDataURL('image/jpeg', 0.72));
        } else {
          resolve(dataUrl);
        }
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

export function AdminPortal() {
  const [adminAuthed, setAdminAuthed] = useState(false);
  const [adminAuthChecked, setAdminAuthChecked] = useState(false);

  // Sinkronkan sesi Admin dengan Firebase adminAuth terpisah agar tidak pernah bentrok dengan sesi user biasa
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      const hasSessionFlag = sessionStorage.getItem('catatku_admin_session') === 'active';
      if (!hasSessionFlag || !u?.email) {
        if (hasSessionFlag && !u?.email) {
          sessionStorage.removeItem('catatku_admin_session');
        }
        setAdminAuthed(false);
        setAdminAuthChecked(true);
        return;
      }
      void sha256Hex(`${ADMIN_AUTH_SALT}${u.email.toLowerCase()}`)
        .then((digest) => {
          if (digest === ADMIN_EMAIL_SHA256) {
            setAdminAuthed(true);
          } else {
            sessionStorage.removeItem('catatku_admin_session');
            setAdminAuthed(false);
          }
        })
        .catch(() => setAdminAuthed(false))
        .finally(() => setAdminAuthChecked(true));
    });
    return () => unsub();
  }, []);
  const [menu, setMenu] = useState<AdminMenu>('overview');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // System control (Maintenance, Global Banner, Cloudflare Turnstile Site Key)
  const [sysControl, setSysControl] = useState<SystemControlConfig>(() => loadSystemControlLocal());
  const [savingControl, setSavingControl] = useState(false);

  // Login states
  const [email, setEmail] = useState('');
  const [showEmail, setShowEmail] = useState(false);
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [captchaCode, setCaptchaCode] = useState(() => generateCaptchaCode(6));
  const [captchaInput, setCaptchaInput] = useState('');
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const [turnstileResetCounter, setTurnstileResetCounter] = useState(0);
  const [verifyingLogin, setVerifyingLogin] = useState(false);
  const [lockState, setLockState] = useState(() => loadAdminLockState());
  const [lockSecondsLeft, setLockSecondsLeft] = useState(() => {
    const rem = Math.ceil((loadAdminLockState().lockedUntil - Date.now()) / 1000);
    return rem > 0 ? rem : 0;
  });
  const captchaCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // Load fresh systemControl for Turnstile siteKey on login page
  useEffect(() => {
    fetchSystemControl({ force: true })
      .then((cfg) => setSysControl(cfg))
      .catch(() => {});
  }, []);

  const refreshCaptcha = useCallback(() => {
    setCaptchaCode(generateCaptchaCode(6));
    setCaptchaInput('');
    setTurnstileResetCounter((c) => c + 1);
  }, []);

  useEffect(() => {
    if (adminAuthed) return;
    const canvas = captchaCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    ctx.fillStyle = '#EBF5FF';
    ctx.fillRect(0, 0, w, h);

    const lineColors = ['#7DD3FC', '#F9A8D4', '#94A3B8', '#FCD34D'];
    for (let i = 0; i < 6; i++) {
      ctx.strokeStyle = lineColors[i % lineColors.length];
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(Math.random() * w * 0.25, Math.random() * h);
      ctx.bezierCurveTo(
        Math.random() * w,
        Math.random() * h,
        Math.random() * w,
        Math.random() * h,
        w - Math.random() * w * 0.25,
        Math.random() * h,
      );
      ctx.stroke();
    }

    for (let i = 0; i < 45; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(30,58,95,0.22)' : 'rgba(244,114,182,0.35)';
      ctx.beginPath();
      ctx.arc(Math.random() * w, Math.random() * h, 1.1, 0, Math.PI * 2);
      ctx.fill();
    }

    const stepX = (w - 28) / captchaCode.length;
    for (let i = 0; i < captchaCode.length; i++) {
      const ch = captchaCode[i];
      ctx.save();
      const x = 18 + i * stepX + (Math.random() * 4 - 2);
      const y = h / 2 + 8 + (Math.random() * 6 - 3);
      const angle = (Math.random() - 0.5) * 0.45;
      ctx.translate(x, y);
      ctx.rotate(angle);
      ctx.font = '800 22px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillStyle = i % 2 === 0 ? '#1E3A5F' : '#9D174D';
      ctx.fillText(ch, 0, 0);
      ctx.restore();
    }
  }, [captchaCode, adminAuthed]);

  useEffect(() => {
    if (lockSecondsLeft <= 0) return;
    const timer = window.setInterval(() => {
      const rem = Math.ceil((lockState.lockedUntil - Date.now()) / 1000);
      if (rem <= 0) {
        setLockSecondsLeft(0);
        const reset = { attempts: 0, lockedUntil: 0 };
        setLockState(reset);
        try {
          localStorage.setItem(ADMIN_LOCK_STORAGE_KEY, JSON.stringify(reset));
        } catch {
          // Ignore
        }
      } else {
        setLockSecondsLeft(rem);
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [lockSecondsLeft, lockState.lockedUntil]);

  // Cached real Firestore state (minimizes Firestore reads!)
  const initialCache = useMemo(() => loadAdminCache(), []);
  const [users, setUsers] = useState<AdminUserItem[]>(() => initialCache?.users ?? []);
  const [feedbacks, setFeedbacks] = useState<AdminFeedbackItem[]>(
    () => initialCache?.feedbacks ?? [],
  );
  const [broadcastHistory, setBroadcastHistory] = useState<AdminBroadcastItem[]>(
    () => initialCache?.broadcasts ?? [],
  );
  const [auditLogs, setAuditLogs] = useState<AdminAuditLogItem[]>(
    () => initialCache?.auditLogs ?? [],
  );
  const [downloadStats, setDownloadStats] = useState<DownloadStatsState>(
    () => initialCache?.downloadStats ?? EMPTY_DOWNLOAD_STATS,
  );
  const [lastSyncedAt, setLastSyncedAt] = useState<number>(() => initialCache?.syncedAt ?? 0);
  const [syncingData, setSyncingData] = useState(false);

  // Filters & inspector
  const [searchQuery, setSearchQuery] = useState('');
  const [userFilter, setUserFilter] = useState<'all' | 'active' | 'inactive' | 'fcm' | 'tutorial'>(
    'all',
  );
  const [inspectedUser, setInspectedUser] = useState<AdminUserItem | null>(null);
  const [inspectorTab, setInspectorTab] = useState<'summary' | 'transactions' | 'goals_debts'>(
    'summary',
  );

  // System Data
  const [sysTab, setSysTab] = useState<SystemDataTab>('transactions');
  const [sysSearch, setSysSearch] = useState('');

  // Feedback filter & reply drafts
  const [feedbackFilter, setFeedbackFilter] = useState<'all' | 'dukungan' | 'open' | 'resolved'>('all');
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [sendingReplyId, setSendingReplyId] = useState<string | null>(null);

  // Notifications & Broadcast
  const [dailyReminderEnabled, setDailyReminderEnabled] = useState(true);
  const [budgetAlertEnabled, setBudgetAlertEnabled] = useState(true);
  const [reminderHour, setReminderHour] = useState('20:00');
  const [notifConfig, setNotifConfig] = useState<AdminNotificationSystemConfig>(() =>
    loadAdminNotificationConfigLocal(),
  );
  const [broadcastTemplateSlot, setBroadcastTemplateSlot] = useState<'manual' | AdminTemplateSlot>(
    'manual',
  );
  const [broadcastSoundChoice, setBroadcastSoundChoice] = useState<string>('default');
  const [broadcastTitle, setBroadcastTitle] = useState('');
  const [broadcastBody, setBroadcastBody] = useState('');
  const [broadcastTarget, setBroadcastTarget] = useState<'all' | 'fcm' | 'user'>('all');
  const [selectedBroadcastUserId, setSelectedBroadcastUserId] = useState<string>('');

  // Popups
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmState, setConfirmState] = useState<{
    title: string;
    description: string;
    onConfirm: () => void;
  } | null>(null);

  // Single batched, JSON-cached Admin sync (skips Firestore if cached < 10 min unless forced!)
  const syncAdminSnapshot = useCallback(async (force = false) => {
    const cached = loadAdminCache();
    if (!force && cached && Date.now() - cached.syncedAt < ADMIN_CACHE_TTL_MS) {
      setUsers(cached.users);
      setFeedbacks(cached.feedbacks);
      setBroadcastHistory(cached.broadcasts);
      setAuditLogs(cached.auditLogs);
      setDownloadStats(cached.downloadStats);
      setLastSyncedAt(cached.syncedAt);
      return;
    }

    setSyncingData(true);
    try {
      const todayIso = new Date().toISOString().slice(0, 10);

      const [
        usersSnap,
        financeSnap,
        feedbackSnap,
        broadcastSnap,
        auditSnap,
        downloadDoc,
        latestControl,
      ] = await Promise.all([
        getDocs(collection(db, 'users')).catch(() => null),
        getDocs(collection(db, 'user_finance')).catch(() => null),
        getDocs(collection(db, 'user_feedback')).catch((err) => {
          console.warn('[AdminPortal] gagal memuat user_feedback:', err);
          return null;
        }),
        getDocs(
          query(collection(db, 'admin_broadcasts'), orderBy('createdAt', 'desc'), limit(25)),
        ).catch(() => null),
        getDocs(
          query(collection(db, 'admin_audit_logs'), orderBy('createdAt', 'desc'), limit(30)),
        ).catch(() => null),
        getDoc(doc(db, 'system_stats', 'downloads')).catch(() => null),
        fetchSystemControl({ force: true }).catch(() => loadSystemControlLocal()),
      ]);

      setSysControl(latestControl);

      const financeByUid = new Map<
        string,
        {
          wallets: Wallet[];
          transactions: Transaction[];
          budgets: Budget[];
          goals: SavingsGoal[];
          debts: DebtItem[];
        }
      >();

      if (financeSnap) {
        for (const d of financeSnap.docs) {
          const data = d.data() as Record<string, unknown>;
          financeByUid.set(d.id, {
            wallets: Array.isArray(data.wallets) ? (data.wallets as Wallet[]) : [],
            transactions: Array.isArray(data.transactions)
              ? (data.transactions as Transaction[])
              : [],
            budgets: Array.isArray(data.budgets) ? (data.budgets as Budget[]) : [],
            goals: Array.isArray(data.goals) ? (data.goals as SavingsGoal[]) : [],
            debts: Array.isArray(data.debts) ? (data.debts as DebtItem[]) : [],
          });
        }
      }

      const nextUsers: AdminUserItem[] = usersSnap
        ? usersSnap.docs
            .filter((d) => (d.data() as Record<string, unknown>).role !== 'admin')
            .map((d) => {
            const data = d.data() as Record<string, unknown>;
            const fin = financeByUid.get(d.id);
            const wallets = fin?.wallets ?? (Array.isArray(data.wallets) ? (data.wallets as Wallet[]) : []);
            const transactions =
              fin?.transactions ??
              (Array.isArray(data.transactions) ? (data.transactions as Transaction[]) : []);
            const budgets = fin?.budgets ?? [];
            const goals = fin?.goals ?? [];
            const debts = fin?.debts ?? [];
            const totalBalance = wallets.reduce((sum, w) => sum + (Number(w.balance) || 0), 0);
            return {
              id: d.id,
              name: String(data.name || data.fullName || data.displayName || 'Pengguna'),
              email: String(data.email || '-'),
              phone: String(data.phone || '-'),
              active: data.active !== false && data.status !== 'Nonaktif',
              fcmEnabled: Boolean(data.fcmToken || data.fcmEnabled || data.fcmActive),
              tutorialUnderstood: Boolean(data.tutorialUnderstood),
              lastActive: String(data.lastActive || todayIso),
              wallets,
              transactions,
              budgets,
              goals,
              debts,
              totalBalance,
            };
          })
        : [];

      const nextFeedbacks: AdminFeedbackItem[] = feedbackSnap
        ? feedbackSnap.docs
            .map((d) => {
              const data = d.data() as Record<string, unknown>;
              const cat: AdminFeedbackItem['category'] =
                data.category === 'bug' ||
                data.category === 'pertanyaan' ||
                data.category === 'dukungan'
                  ? data.category
                  : 'saran';
              const messages = normalizeFeedbackMessages(data);
              const lastTs = Math.max(
                Number(data.updatedAt || 0),
                Number(data.repliedAt || 0),
                Number(data.createdAt || 0),
                messages[messages.length - 1]?.createdAt || 0,
              );
              return {
                id: d.id,
                userId: typeof data.userId === 'string' ? data.userId : null,
                userName: String(data.userName || 'Pengguna'),
                userEmail: String(data.userEmail || '-'),
                category: cat,
                message: String(data.message || ''),
                messages,
                whatsapp: typeof data.whatsapp === 'string' ? data.whatsapp : '',
                amountLabel: typeof data.amountLabel === 'string' ? data.amountLabel : '',
                adminReply: typeof data.adminReply === 'string' ? data.adminReply : '',
                repliedAt: typeof data.repliedAt === 'number' ? data.repliedAt : 0,
                resolved: Boolean(data.resolved),
                date: String(data.date || todayIso),
                createdAt: Number(data.createdAt || 0),
                updatedAt: lastTs,
              };
            })
            .sort((a, b) => (b.updatedAt || b.createdAt) - (a.updatedAt || a.createdAt))
        : [];

      const nextBroadcasts: AdminBroadcastItem[] = broadcastSnap
        ? broadcastSnap.docs.map((d) => {
            const data = d.data() as Record<string, unknown>;
            return {
              id: d.id,
              title: String(data.title || ''),
              target: String(data.target || 'Semua User'),
              date: String(data.date || todayIso),
            };
          })
        : [];

      const nextAuditLogs: AdminAuditLogItem[] = auditSnap
        ? auditSnap.docs.map((d) => {
            const data = d.data() as Record<string, unknown>;
            return {
              id: d.id,
              action: String(data.action || 'Aktivitas'),
              detail: String(data.detail || ''),
              date: String(data.date || todayIso),
              createdAt: Number(data.createdAt || 0),
            };
          })
        : [];

      let nextDownloadStats: DownloadStatsState = { ...EMPTY_DOWNLOAD_STATS };
      if (downloadDoc && downloadDoc.exists()) {
        const data = downloadDoc.data() as Record<string, unknown>;
        const daily = (data.daily as Record<string, unknown> | undefined) || {};
        nextDownloadStats = {
          ...nextDownloadStats,
          totalClicks: Number(data.totalClicks ?? 0) || 0,
          todayClicks: Number(daily[todayIso] ?? 0) || 0,
          webClicks: Number(data.webClicks ?? 0) || 0,
          qrisDownloads: Number(data.qrisDownloads ?? 0) || 0,
          lastVersion: typeof data.lastVersion === 'string' ? data.lastVersion : '-',
          lastDownloadAt: typeof data.lastDownloadAt === 'number' ? data.lastDownloadAt : null,
        };
      }

      try {
        const res = await fetch(
          'https://api.github.com/repos/rulloficial1-notdev/aplikasi-pencatat-financial/releases?per_page=10',
          { headers: { Accept: 'application/vnd.github+json' } },
        );
        if (res.ok) {
          const list = (await res.json()) as Array<{
            tag_name?: string;
            assets?: Array<{ name?: string; download_count?: number }>;
          }>;
          let ghTotal = 0;
          const byTag: Array<{ tag: string; count: number }> = [];
          if (Array.isArray(list)) {
            for (const rel of list) {
              const assets = Array.isArray(rel.assets) ? rel.assets : [];
              const apkCount = assets
                .filter((a) => typeof a.name === 'string' && a.name.toLowerCase().endsWith('.apk'))
                .reduce((sum, a) => sum + (Number(a.download_count ?? 0) || 0), 0);
              ghTotal += apkCount;
              if (rel.tag_name) byTag.push({ tag: rel.tag_name, count: apkCount });
            }
          }
          nextDownloadStats = {
            ...nextDownloadStats,
            githubTotalApkDownloads: ghTotal,
            githubByTag: byTag.slice(0, 6),
          };
        }
      } catch {
        // Safe offline fallback
      }

      const now = Date.now();
      const snapshot: AdminCachedSnapshot = {
        syncedAt: now,
        users: nextUsers,
        feedbacks: nextFeedbacks,
        broadcasts: nextBroadcasts,
        auditLogs: nextAuditLogs,
        downloadStats: nextDownloadStats,
      };
      saveAdminCache(snapshot);
      setUsers(nextUsers);
      setFeedbacks(nextFeedbacks);
      setBroadcastHistory(nextBroadcasts);
      setAuditLogs(nextAuditLogs);
      setDownloadStats(nextDownloadStats);
      setLastSyncedAt(now);
    } finally {
      setSyncingData(false);
    }
  }, []);

  useEffect(() => {
    if (!adminAuthed) return;
    void syncAdminSnapshot(true);
    fetchAdminNotificationConfig({ force: true })
      .then((cfg) => setNotifConfig(cfg))
      .catch(() => {});
  }, [adminAuthed, syncAdminSnapshot]);

  // Saat Admin membuka menu Saran, Bug & Dukungan, langsung tarik pesan terbaru otomatis
  useEffect(() => {
    if (!adminAuthed || menu !== 'feedback') return;
    void syncAdminSnapshot(true);
  }, [adminAuthed, menu, syncAdminSnapshot]);

  useEffect(() => {
    if (!adminAuthChecked) return;
    const targetPath = adminAuthed ? '/admin/dashboard' : '/admin/login';
    if (window.location.pathname !== targetPath) {
      window.history.replaceState(null, '', targetPath);
    }
  }, [adminAuthed, adminAuthChecked]);

  function registerFailedAdminAttempt(message: string) {
    const nextAttempts = lockState.attempts + 1;
    const lockedUntil =
      nextAttempts >= MAX_ADMIN_LOGIN_ATTEMPTS ? Date.now() + ADMIN_LOCKOUT_MS : 0;
    const next = { attempts: nextAttempts, lockedUntil };
    setLockState(next);
    try {
      localStorage.setItem(ADMIN_LOCK_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore
    }
    if (lockedUntil > 0) {
      setLockSecondsLeft(Math.ceil(ADMIN_LOCKOUT_MS / 1000));
      setErrorMsg('Terlalu banyak percobaan gagal! Akses login dikunci 60 detik.');
    } else {
      const remaining = MAX_ADMIN_LOGIN_ATTEMPTS - nextAttempts;
      setErrorMsg(`${message} (Sisa percobaan: ${remaining}x)`);
    }
    refreshCaptcha();
  }

  async function handleAdminLogin(e: React.FormEvent) {
    e.preventDefault();
    if (lockSecondsLeft > 0) {
      setErrorMsg(`Login sementara dikunci. Tunggu ${lockSecondsLeft} detik lagi.`);
      return;
    }

    const trimmedEmail = email.trim();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(trimmedEmail)) {
      registerFailedAdminAttempt('Format email admin tidak valid.');
      return;
    }

    if (sysControl.turnstileSiteKey && !turnstileToken) {
      setErrorMsg('Selesaikan verifikasi keamanan Cloudflare Turnstile terlebih dahulu.');
      return;
    }

    if (captchaInput.trim().toUpperCase() !== captchaCode) {
      registerFailedAdminAttempt('Kode CAPTCHA salah. Silakan masukkan kode baru!');
      return;
    }

    setVerifyingLogin(true);
    try {
      const emailDigest = await sha256Hex(`${ADMIN_AUTH_SALT}${trimmedEmail.toLowerCase()}`);
      if (emailDigest !== ADMIN_EMAIL_SHA256) {
        registerFailedAdminAttempt('Email atau kata sandi admin salah.');
        return;
      }

      const cred = await signInWithEmailAndPassword(auth, trimmedEmail, password);
      await cred.user.getIdToken(true);

      const reset = { attempts: 0, lockedUntil: 0 };
      setLockState(reset);
      setLockSecondsLeft(0);
      try {
        localStorage.setItem(ADMIN_LOCK_STORAGE_KEY, JSON.stringify(reset));
      } catch {
        // Ignore
      }
      sessionStorage.setItem('catatku_admin_session', 'active');
      void logAdminAuditAction(
        'Admin Login',
        'Masuk ke Dashboard Admin (Firebase Auth + CAPTCHA terverifikasi)',
      );
      setEmail('');
      setPassword('');
      setCaptchaInput('');
      setTurnstileToken(null);
      setAdminAuthed(true);
      setSuccessMsg('Verifikasi berhasil! Selamat datang di Dashboard Admin.');
    } catch (err: unknown) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code)
          : '';
      if (code === 'auth/too-many-requests') {
        setErrorMsg('Firebase membatasi percobaan login sementara. Tunggu beberapa menit lalu coba lagi.');
        refreshCaptcha();
      } else if (code === 'auth/network-request-failed') {
        setErrorMsg('Gagal terhubung ke server Firebase. Periksa koneksi internet kamu.');
        refreshCaptcha();
      } else {
        registerFailedAdminAttempt('Email atau kata sandi admin salah.');
      }
    } finally {
      setVerifyingLogin(false);
    }
  }

  // Real aggregated datasets across all users (zero dummy data!)
  const allTransactions = useMemo(
    () =>
      users
        .flatMap((u) => u.transactions.map((t) => ({ ...t, userName: u.name, userEmail: u.email })))
        .sort((a, b) => (b.date || '').localeCompare(a.date || '')),
    [users],
  );

  const allWallets = useMemo(
    () => users.flatMap((u) => u.wallets.map((w) => ({ ...w, userName: u.name }))),
    [users],
  );

  const allGoals = useMemo(
    () => users.flatMap((u) => u.goals.map((g) => ({ ...g, userName: u.name }))),
    [users],
  );

  const allDebts = useMemo(
    () => users.flatMap((u) => u.debts.map((d) => ({ ...d, userName: u.name }))),
    [users],
  );

  const topCategories = useMemo(() => {
    const counts: Record<string, number> = {};
    let total = 0;
    for (const tx of allTransactions) {
      if (tx.type !== 'expense') continue;
      const cat = tx.category || 'Lainnya';
      counts[cat] = (counts[cat] || 0) + 1;
      total += 1;
    }
    const palette = ['bg-[#FFB7D5]', 'bg-[#B8E0F6]', 'bg-amber-200', 'bg-emerald-200', 'bg-purple-200'];
    return Object.entries(counts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([name, count], idx) => ({
        name,
        count,
        pct: total > 0 ? Math.round((count / total) * 100) : 0,
        color: palette[idx % palette.length],
      }));
  }, [allTransactions]);

  const totalAggregateBalance = useMemo(
    () => users.reduce((sum, u) => sum + u.totalBalance, 0),
    [users],
  );

  const todayIso = new Date().toISOString().slice(0, 10);
  const activeTodayCount = useMemo(
    () => users.filter((u) => u.lastActive === todayIso).length,
    [users, todayIso],
  );
  const openFeedbackCount = useMemo(
    () => feedbacks.filter((f) => !f.resolved).length,
    [feedbacks],
  );

  const filteredUsers = useMemo(
    () =>
      users.filter((u) => {
        const q = searchQuery.toLowerCase();
        const matchText =
          u.name.toLowerCase().includes(q) ||
          u.email.toLowerCase().includes(q) ||
          u.phone.toLowerCase().includes(q);
        if (!matchText) return false;
        if (userFilter === 'active') return u.active;
        if (userFilter === 'inactive') return !u.active;
        if (userFilter === 'fcm') return u.fcmEnabled;
        if (userFilter === 'tutorial') return u.tutorialUnderstood;
        return true;
      }),
    [users, searchQuery, userFilter],
  );

  const filteredFeedbacks = useMemo(
    () =>
      feedbacks.filter((f) => {
        if (feedbackFilter === 'dukungan') return f.category === 'dukungan';
        if (feedbackFilter === 'open') return !f.resolved;
        if (feedbackFilter === 'resolved') return f.resolved;
        return true;
      }),
    [feedbacks, feedbackFilter],
  );
  const donationFeedbackCount = useMemo(
    () => feedbacks.filter((f) => f.category === 'dukungan').length,
    [feedbacks],
  );

  function handleExportUsersCsv() {
    const header = [
      'UID',
      'Nama',
      'Email',
      'Telepon',
      'Status',
      'Total Saldo',
      'Jumlah Dompet',
      'Jumlah Transaksi',
      'Tutorial Paham',
      'Terakhir Aktif',
    ];
    const rows = users.map((u) => [
      u.id,
      `"${u.name.replace(/"/g, '""')}"`,
      u.email,
      u.phone,
      u.active ? 'Aktif' : 'Nonaktif',
      u.totalBalance,
      u.wallets.length,
      u.transactions.length,
      u.tutorialUnderstood ? 'Ya' : 'Belum',
      u.lastActive,
    ]);
    const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    triggerFileDownload(`catatanku-users-${todayIso}.csv`, csv, 'text/csv;charset=utf-8');
    setSuccessMsg(`Ekspor ${users.length} data user ke CSV berhasil!`);
  }

  function handleExportFullJsonBackup() {
    const payload = {
      exportedAt: new Date().toISOString(),
      totalUsers: users.length,
      totalTransactions: allTransactions.length,
      downloadStats,
      systemControl: sysControl,
      users,
      feedbacks,
    };
    triggerFileDownload(
      `catatanku-backup-${todayIso}.json`,
      JSON.stringify(payload, null, 2),
      'application/json;charset=utf-8',
    );
    void logAdminAuditAction('Ekspor Backup JSON', `Unduh backup (${users.length} user)`);
    setSuccessMsg('Backup JSON seluruh sistem berhasil diunduh!');
  }

  async function handleSaveSystemControl(nextCfg: SystemControlConfig, auditLabel: string) {
    setSavingControl(true);
    try {
      const saved = await saveSystemControlRemote(nextCfg);
      setSysControl(saved);
      void logAdminAuditAction(auditLabel, `Maintenance: ${saved.maintenanceEnabled ? 'ON' : 'OFF'}, Info: ${saved.announcementEnabled ? 'ON' : 'OFF'}`);
      setSuccessMsg(`${auditLabel} berhasil disimpan dan diterapkan ke seluruh user!`);
    } catch {
      setErrorMsg('Gagal menyimpan konfigurasi ke Firestore. Periksa koneksi atau Firestore Rules.');
    } finally {
      setSavingControl(false);
    }
  }

  if (!adminAuthed) {
    return (
      <div className="min-h-screen w-full overflow-x-hidden bg-[#eef7fc] flex items-center justify-center p-4">
        <div className="w-full max-w-sm bg-white rounded-3xl p-6 border-2 border-[#1E3A5F] shadow-xl space-y-4 animate-[fadeInUp_0.3s_ease-out]">
          <div className="flex flex-col items-center text-center">
            <div className="w-16 h-16 rounded-full bg-[#EBF5FF] border-2 border-[#1E3A5F] p-1 mb-2">
              <CatAvatarSvg mood="happy" />
            </div>
            <h1 className="text-xl font-extrabold text-[#1E3A5F]">
              Admin <span className="text-pink-500">Catatanku ID</span>
            </h1>
            <p className="text-xs text-slate-500 mt-1">Akses terbatas dengan verifikasi keamanan ganda</p>
          </div>

          <form onSubmit={handleAdminLogin} autoComplete="off" className="space-y-3">
            <div>
              <label className="block text-xs font-bold text-[#1E3A5F] mb-1">
                Email Admin <span className="text-[10px] font-semibold text-slate-400">(Disembunyikan)</span>
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                <input
                  type={showEmail ? 'text' : 'password'}
                  required
                  autoComplete="off"
                  spellCheck={false}
                  placeholder="Masukkan email rahasia admin"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full pl-10 pr-10 py-2.5 rounded-2xl bg-slate-50 border border-slate-200 text-sm text-[#1E3A5F] focus:outline-none focus:border-sky-300"
                />
                <button
                  type="button"
                  onClick={() => setShowEmail((v) => !v)}
                  aria-label={showEmail ? 'Sembunyikan email' : 'Lihat email sementara'}
                  className="absolute right-3 top-2.5 p-0.5 text-slate-400 hover:text-slate-600"
                >
                  {showEmail ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#1E3A5F] mb-1">Kata Sandi Ketat</label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                <input
                  type={showPass ? 'text' : 'password'}
                  required
                  autoComplete="new-password"
                  placeholder="Masukkan kata sandi admin"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full pl-10 pr-10 py-2.5 rounded-2xl bg-slate-50 border border-slate-200 text-sm text-[#1E3A5F] focus:outline-none focus:border-pink-300"
                />
                <button
                  type="button"
                  onClick={() => setShowPass(!showPass)}
                  aria-label={showPass ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'}
                  className="absolute right-3 top-2.5 p-0.5 text-slate-400 hover:text-slate-600"
                >
                  {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {/* Official Cloudflare Turnstile Widget (aktif otomatis jika Site Key sudah dipasang) */}
            {sysControl.turnstileSiteKey && (
              <CloudflareTurnstileWidget
                siteKey={sysControl.turnstileSiteKey}
                resetTrigger={turnstileResetCounter}
                onTokenChange={setTurnstileToken}
              />
            )}

            {/* Visual Anti-Bot Canvas CAPTCHA */}
            <div className="p-3 rounded-2xl bg-[#F4FAFF] border border-[#B8E0F6] space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-[11px] font-extrabold text-[#1E3A5F] flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#0369A1]" />
                  Verifikasi CAPTCHA
                </label>
                <button
                  type="button"
                  onClick={refreshCaptcha}
                  className="inline-flex items-center gap-1 text-[10.5px] font-bold text-[#0369A1] hover:text-sky-800 transition"
                >
                  <RefreshCw className="w-3 h-3" />
                  Ganti Kode
                </button>
              </div>
              <div className="flex items-center gap-2">
                <canvas
                  ref={captchaCanvasRef}
                  width={168}
                  height={48}
                  aria-label="Gambar kode keamanan CAPTCHA"
                  className="rounded-xl border-2 border-[#1E3A5F]/20 bg-[#EBF5FF] shrink-0 select-none"
                />
                <input
                  type="text"
                  required
                  maxLength={6}
                  autoComplete="off"
                  spellCheck={false}
                  placeholder="6 karakter"
                  value={captchaInput}
                  onChange={(e) => setCaptchaInput(e.target.value.toUpperCase())}
                  className="w-full min-w-0 px-3 py-2.5 rounded-xl bg-white border border-sky-200 text-sm font-extrabold tracking-widest uppercase text-center text-[#1E3A5F] focus:outline-none focus:border-pink-300"
                />
              </div>
            </div>

            {lockSecondsLeft > 0 && (
              <div className="rounded-2xl bg-[#FFF0F6] border border-[#FFB7D5] px-3 py-2 text-center text-[11px] font-bold text-[#9D174D]">
                Akses login sementara dikunci. Coba lagi dalam {lockSecondsLeft} detik.
              </div>
            )}

            <button
              type="submit"
              disabled={verifyingLogin || lockSecondsLeft > 0}
              className="w-full py-3 rounded-2xl bg-pink-300 hover:bg-pink-400 active:scale-[0.99] text-white font-bold text-xs transition border-2 border-[#1E3A5F] shadow-[0_2px_0_#1E3A5F] disabled:opacity-50"
            >
              {verifyingLogin
                ? 'Memverifikasi Keamanan...'
                : lockSecondsLeft > 0
                  ? `Terkunci (${lockSecondsLeft}d)`
                  : 'Masuk ke Dashboard Admin'}
            </button>
          </form>
        </div>

        {errorMsg && <ErrorPopupModal message={errorMsg} onClose={() => setErrorMsg(null)} />}
      </div>
    );
  }

  const navItems: Array<{ id: AdminMenu; label: string; icon: typeof Activity; badge?: number }> = [
    { id: 'overview', label: 'Ringkasan & Download', icon: Activity },
    { id: 'users', label: 'Daftar User & Isi', icon: Users, badge: users.length },
    { id: 'system_data', label: 'Seluruh Isi Sistem', icon: Database },
    { id: 'operations', label: 'Maintenance, Info & QRIS', icon: Wrench },
    { id: 'feedback', label: 'Saran, Bug & Dukungan', icon: MessageSquare, badge: openFeedbackCount },
    { id: 'notifications', label: 'Notifikasi & FCM', icon: Bell },
    { id: 'settings', label: 'Keamanan & Log', icon: Settings },
  ];

  const activeTitle = navItems.find((n) => n.id === menu)?.label || 'Dashboard Admin';

  return (
    <div className="min-h-screen w-full overflow-x-hidden bg-[#eef7fc] text-[#1E3A5F] flex flex-col md:flex-row">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden md:flex md:flex-col md:fixed md:inset-y-0 bg-white border-r-2 border-[#B8E0F6] p-4 justify-between transition-all duration-200 z-30 ${
          sidebarCollapsed ? 'md:w-20' : 'md:w-64'
        }`}
      >
        <div className="space-y-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5 overflow-hidden">
              <div className="w-10 h-10 rounded-full bg-[#EBF5FF] border-2 border-[#1E3A5F] p-0.5 shrink-0">
                <CatAvatarSvg mood="happy" />
              </div>
              {!sidebarCollapsed && (
                <div className="truncate">
                  <p className="font-extrabold text-sm leading-none">Catatanku ID</p>
                  <p className="text-[10px] font-bold text-[#BE185D] mt-1">Super Admin Panel</p>
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
              className="p-1.5 rounded-xl bg-slate-50 hover:bg-sky-50 text-[#1E3A5F]"
              title="Lipat Sidebar"
            >
              {sidebarCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
            </button>
          </div>

          <nav className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = menu === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setMenu(item.id)}
                  className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-2xl text-xs font-bold transition ${
                    active
                      ? 'bg-[#EBF5FF] text-[#1E3A5F] border border-[#B8E0F6]'
                      : 'text-slate-500 hover:bg-slate-50 hover:text-[#1E3A5F]'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Icon className="w-4 h-4 shrink-0" />
                    {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                  </span>
                  {!sidebarCollapsed && typeof item.badge === 'number' && item.badge > 0 && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-[#FFF0F6] text-[#BE185D] border border-[#FFB7D5]">
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {!sidebarCollapsed && (
          <div className="p-3 rounded-2xl bg-[#FFF9E6] border border-amber-200 text-[11px] text-amber-900/90 space-y-1">
            <p className="font-extrabold flex items-center justify-between">
              <span>Mode Hemat Kuota</span>
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
            </p>
            <p className="text-[10px]">
              Cache JSON aktif (10 mnt).
              {lastSyncedAt
                ? ` Sinkron: ${new Date(lastSyncedAt).toLocaleTimeString('id-ID')}`
                : ''}
            </p>
          </div>
        )}
      </aside>

      {/* Main Area */}
      <div className={`flex-1 pb-12 transition-all duration-200 ${sidebarCollapsed ? 'md:pl-20' : 'md:pl-64'}`}>
        {/* Topbar */}
        <header className="sticky top-0 z-20 bg-white/95 backdrop-blur-md border-b-2 border-[#B8E0F6]">
          <div className="max-w-5xl mx-auto px-4 h-16 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
                className="md:hidden p-2 rounded-xl bg-[#EBF5FF] text-[#1E3A5F]"
                aria-label="Menu Admin"
              >
                <Menu className="w-5 h-5" />
              </button>
              <h2 className="font-extrabold text-sm sm:text-base truncate">{activeTitle}</h2>
              {sysControl.maintenanceEnabled && (
                <span className="hidden sm:inline-flex items-center gap-1 text-[10px] font-extrabold bg-amber-100 text-amber-900 border border-amber-300 px-2 py-0.5 rounded-full">
                  <AlertTriangle className="w-3 h-3" />
                  Maintenance ON
                </span>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => void syncAdminSnapshot(true)}
                disabled={syncingData}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#EBF5FF] hover:bg-sky-100 text-[#0369A1] border border-[#B8E0F6] text-xs font-bold transition disabled:opacity-60"
                title="Ambil data terbaru dari Firestore"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${syncingData ? 'animate-spin' : ''}`} />
                <span className="hidden sm:inline">{syncingData ? 'Sinkron...' : 'Sinkronkan'}</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  setConfirmState({
                    title: 'Keluar dari Admin?',
                    description: 'Sesi admin akan diakhiri dan diarahkan ke halaman login.',
                    onConfirm: () => {
                      sessionStorage.removeItem('catatku_admin_session');
                      void signOut(auth).catch(() => {});
                      setAdminAuthed(false);
                      setConfirmState(null);
                    },
                  })
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#FFF0F6] hover:bg-pink-100 text-[#BE185D] border border-[#FFB7D5] text-xs font-bold transition"
              >
                <LogOut className="w-3.5 h-3.5" />
                Logout
              </button>
            </div>
          </div>

          {/* Mobile Drawer Menu */}
          {mobileMenuOpen && (
            <div className="md:hidden border-t border-sky-100 bg-white px-4 py-3 space-y-1.5">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = menu === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setMenu(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-bold ${
                      active ? 'bg-[#EBF5FF] text-[#1E3A5F]' : 'text-slate-500'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon className="w-4 h-4" />
                      <span>{item.label}</span>
                    </span>
                    {typeof item.badge === 'number' && item.badge > 0 && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-[#FFF0F6] text-[#BE185D]">
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </header>

        <main className="max-w-5xl mx-auto px-4 pt-5 space-y-5">
          {/* 1. OVERVIEW */}
          {menu === 'overview' && (
            <div className="space-y-5">
              <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
                <div className="p-4 rounded-3xl bg-white border-2 border-[#B8E0F6]">
                  <p className="text-[11px] font-semibold text-slate-500">Total User</p>
                  <p className="text-2xl font-extrabold mt-1 tabular-nums">{users.length}</p>
                  <p className="text-[10px] text-emerald-600 font-bold mt-0.5">
                    {activeTodayCount} aktif hari ini
                  </p>
                </div>
                <div className="p-4 rounded-3xl bg-white border-2 border-[#FFB7D5]">
                  <p className="text-[11px] font-semibold text-slate-500">Total Transaksi</p>
                  <p className="text-2xl font-extrabold mt-1 tabular-nums">{allTransactions.length}</p>
                  <p className="text-[10px] text-slate-400 font-semibold mt-0.5">Data real Firestore</p>
                </div>
                <div className="p-4 rounded-3xl bg-[#FFF9E6] border-2 border-amber-200">
                  <p className="text-[11px] font-semibold text-slate-500">Total Dompet</p>
                  <p className="text-2xl font-extrabold mt-1 tabular-nums">{allWallets.length}</p>
                  <p className="text-[10px] text-amber-800 font-bold mt-0.5 truncate">
                    {formatRupiah(totalAggregateBalance)}
                  </p>
                </div>
                <div className="p-4 rounded-3xl bg-[#EBF5FF] border-2 border-[#B8E0F6]">
                  <p className="text-[11px] font-semibold text-slate-500">Klik Download APK</p>
                  <p className="text-2xl font-extrabold mt-1 tabular-nums text-[#0369A1]">
                    {downloadStats.totalClicks.toLocaleString('id-ID')}
                  </p>
                  <p className="text-[10px] font-bold text-pink-600 mt-0.5">
                    +{downloadStats.todayClicks} hari ini
                  </p>
                </div>
                <div className="p-4 rounded-3xl bg-[#FFF0F6] border-2 border-[#FFB7D5] col-span-2 lg:col-span-1">
                  <p className="text-[11px] font-semibold text-slate-500">Saran / Bug Baru</p>
                  <p className="text-2xl font-extrabold mt-1 tabular-nums text-[#BE185D]">
                    {openFeedbackCount}
                  </p>
                  <button
                    type="button"
                    onClick={() => setMenu('feedback')}
                    className="text-[10px] font-extrabold text-[#0369A1] hover:underline mt-0.5"
                  >
                    Buka Kotak Saran
                  </button>
                </div>
              </div>

              {/* Statistik Download APK */}
              <div className="bg-white rounded-3xl p-5 border-2 border-[#FFB7D5] shadow-sm space-y-4">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div>
                    <h3 className="font-extrabold text-base flex items-center gap-2 text-[#1E3A5F]">
                      <Download className="w-5 h-5 text-pink-500" />
                      Statistik Download APK (/download)
                    </h3>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Terhubung ke tombol Unduh APK &amp; GitHub Releases (ter-cache hemat kuota)
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void syncAdminSnapshot(true)}
                    disabled={syncingData}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#FFF0F6] hover:bg-pink-100 text-[#9D174D] border border-[#FFB7D5] text-xs font-bold transition disabled:opacity-60"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${syncingData ? 'animate-spin' : ''}`} />
                    {syncingData ? 'Memuat...' : 'Segarkan'}
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="p-3.5 rounded-2xl bg-[#FFF0F6] border border-[#FFB7D5]">
                    <p className="text-[11px] font-bold text-[#9D174D]">Klik Unduh di /download</p>
                    <p className="text-2xl font-extrabold text-[#1E3A5F] mt-1 tabular-nums">
                      {downloadStats.totalClicks.toLocaleString('id-ID')}
                    </p>
                    <p className="text-[10.5px] text-slate-500 mt-0.5">
                      Hari ini: <span className="font-bold text-[#1E3A5F]">{downloadStats.todayClicks}</span> • Terakhir: v{downloadStats.lastVersion}
                    </p>
                  </div>
                  <div className="p-3.5 rounded-2xl bg-[#EBF5FF] border border-[#B8E0F6]">
                    <p className="text-[11px] font-bold text-[#0369A1]">Total Unduhan File GitHub</p>
                    <p className="text-2xl font-extrabold text-[#1E3A5F] mt-1 tabular-nums">
                      {downloadStats.githubTotalApkDownloads.toLocaleString('id-ID')}
                    </p>
                    <p className="text-[10.5px] text-slate-500 mt-0.5">Total seluruh file .apk terunduh</p>
                  </div>
                  <div className="p-3.5 rounded-2xl bg-[#FFF9E6] border border-amber-200">
                    <p className="text-[11px] font-bold text-amber-900 flex items-center gap-1">
                      <Smartphone className="w-3.5 h-3.5" />
                      Web &amp; QRIS Matcha
                    </p>
                    <p className="text-2xl font-extrabold text-[#1E3A5F] mt-1 tabular-nums">
                      {downloadStats.webClicks.toLocaleString('id-ID')}
                    </p>
                    <p className="text-[10.5px] text-slate-500 mt-0.5">
                      Unduh QRIS:{' '}
                      <span className="font-bold text-pink-600">
                        {downloadStats.qrisDownloads.toLocaleString('id-ID')}x
                      </span>
                    </p>
                  </div>
                </div>

                {downloadStats.githubByTag.length > 0 && (
                  <div className="pt-2 border-t border-slate-100">
                    <p className="text-[11px] font-bold text-slate-500 mb-2">
                      Rincian Unduhan APK per Versi (GitHub Release)
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {downloadStats.githubByTag.map((item) => (
                        <span
                          key={item.tag}
                          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-50 border border-sky-100 text-xs font-bold text-[#1E3A5F]"
                        >
                          <span className="text-[#0369A1]">{item.tag}</span>
                          <span className="text-slate-300">•</span>
                          <span className="tabular-nums">{item.count.toLocaleString('id-ID')} unduhan</span>
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Status Sistem & Analitik Kategori Real */}
              <div className="bg-white rounded-3xl p-5 border-2 border-[#B8E0F6] space-y-4">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div>
                    <h3 className="font-extrabold text-base flex items-center gap-2">
                      <ShieldCheck className="w-5 h-5 text-[#0369A1]" />
                      Status Sistem &amp; Analitik Kategori Real
                    </h3>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Terakhir sinkron:{' '}
                      {lastSyncedAt ? new Date(lastSyncedAt).toLocaleString('id-ID') : 'Belum sinkron'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setMenu('operations')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#FFF9E6] hover:bg-amber-100 text-amber-900 border border-amber-200 text-xs font-bold"
                  >
                    <Wrench className="w-3.5 h-3.5" />
                    Atur Maintenance &amp; Info
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div className="flex items-center justify-between p-3 rounded-2xl bg-slate-50 border border-slate-100">
                    <span className="font-semibold">Mode Maintenance</span>
                    <span
                      className={`font-bold ${
                        sysControl.maintenanceEnabled ? 'text-amber-600' : 'text-emerald-600'
                      }`}
                    >
                      {sysControl.maintenanceEnabled ? 'AKTIF' : 'Normal (OFF)'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between p-3 rounded-2xl bg-slate-50 border border-slate-100">
                    <span className="font-semibold">Banner Pengumuman</span>
                    <span
                      className={`font-bold ${
                        sysControl.announcementEnabled ? 'text-[#0369A1]' : 'text-slate-400'
                      }`}
                    >
                      {sysControl.announcementEnabled ? 'Tampil' : 'Nonaktif'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between p-3 rounded-2xl bg-slate-50 border border-slate-100">
                    <span className="font-semibold">Cloudflare Turnstile</span>
                    <span
                      className={`font-bold ${
                        sysControl.turnstileSiteKey ? 'text-emerald-600' : 'text-amber-600'
                      }`}
                    >
                      {sysControl.turnstileSiteKey ? 'Aktif' : 'Belum Diisi'}
                    </span>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 space-y-2">
                  <p className="text-xs font-bold">Analitik Kategori Pengeluaran Terpopuler (Data Real)</p>
                  {topCategories.length === 0 ? (
                    <p className="text-xs text-slate-400 py-2">
                      Belum ada data transaksi pengeluaran dari user.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {topCategories.map((cat) => (
                        <div key={cat.name} className="space-y-1">
                          <div className="flex justify-between text-[11px] font-semibold">
                            <span>
                              {cat.name} ({cat.count}x)
                            </span>
                            <span className="tabular-nums">{cat.pct}%</span>
                          </div>
                          <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
                            <div
                              className={`h-full rounded-full ${cat.color}`}
                              style={{ width: `${cat.pct}%` }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* 2. ALL-IN-ONE USERS & INSPECTOR */}
          {menu === 'users' && (
            <div className="bg-white rounded-3xl p-5 border-2 border-[#B8E0F6] space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="font-extrabold text-base">All-in-One Daftar User &amp; Data</h3>
                  <p className="text-[11px] text-slate-400">
                    Klik &quot;Lihat Semua Isi&quot; untuk memeriksa dompet, transaksi, target &amp; utang user dalam 1 layar
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <div className="relative flex-1 sm:w-56">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      type="text"
                      placeholder="Cari nama, email, HP..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="w-full pl-9 pr-3 py-2 rounded-2xl bg-slate-50 border border-slate-200 text-xs focus:outline-none focus:border-sky-300"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleExportUsersCsv}
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-2xl bg-[#EBF5FF] hover:bg-sky-100 text-[#0369A1] border border-[#B8E0F6] text-xs font-bold shrink-0"
                    title="Ekspor daftar user ke CSV"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5" />
                    CSV
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {[
                  { id: 'all', label: `Semua (${users.length})` },
                  { id: 'active', label: `Aktif (${users.filter((u) => u.active).length})` },
                  { id: 'inactive', label: `Diblokir (${users.filter((u) => !u.active).length})` },
                  { id: 'fcm', label: `FCM Aktif (${users.filter((u) => u.fcmEnabled).length})` },
                  {
                    id: 'tutorial',
                    label: `Paham Tutorial (${users.filter((u) => u.tutorialUnderstood).length})`,
                  },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setUserFilter(f.id as typeof userFilter)}
                    className={`px-3 py-1 rounded-full text-[11px] font-bold border ${
                      userFilter === f.id
                        ? 'bg-[#1E3A5F] text-white border-[#1E3A5F]'
                        : 'bg-slate-50 text-slate-600 border-slate-200'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              {filteredUsers.length === 0 ? (
                <p className="text-xs text-slate-400 text-center py-6">
                  Tidak ada user yang cocok dengan filter/pencarian ini.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {filteredUsers.map((u) => (
                    <div
                      key={u.id}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 p-3.5 rounded-2xl bg-[#F8FCFF] border border-sky-100"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="font-extrabold text-sm text-[#1E3A5F]">{u.name}</p>
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#EBF5FF] text-[#0369A1]">
                            {formatRupiah(u.totalBalance)}
                          </span>
                          {u.tutorialUnderstood && (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                              Tutorial OK
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                          {u.email} • {u.wallets.length} dompet • {u.transactions.length} transaksi • Aktif: {u.lastActive}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setInspectorTab('summary');
                            setInspectedUser(u);
                          }}
                          className="px-3 py-1.5 rounded-full text-xs font-bold bg-white border-2 border-[#B8E0F6] text-[#1E3A5F] hover:bg-[#EBF5FF]"
                        >
                          Lihat Semua Isi
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmState({
                              title: u.active ? `Blokir akun ${u.name}?` : `Aktifkan akun ${u.name}?`,
                              description: u.active
                                ? 'Akun user ini akan ditahan masuk sampai diaktifkan kembali oleh admin.'
                                : 'User akan dapat menggunakan Catatanku ID kembali.',
                              onConfirm: async () => {
                                const nextActive = !u.active;
                                setConfirmState(null);
                                try {
                                  await updateDoc(doc(db, 'users', u.id), {
                                    active: nextActive,
                                    status: nextActive ? 'Aktif' : 'Nonaktif',
                                    updatedAt: Date.now(),
                                  });
                                  setUsers((prev) =>
                                    prev.map((item) =>
                                      item.id === u.id ? { ...item, active: nextActive } : item,
                                    ),
                                  );
                                  void logAdminAuditAction(
                                    nextActive ? 'Aktifkan User' : 'Blokir User',
                                    `${u.name} (${u.email})`,
                                  );
                                  setSuccessMsg(
                                    `Akun ${u.name} berhasil ${nextActive ? 'diaktifkan' : 'diblokir'}!`,
                                  );
                                } catch {
                                  setErrorMsg('Gagal memperbarui status akun di Firestore.');
                                }
                              },
                            })
                          }
                          className={`px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap ${
                            u.active
                              ? 'bg-[#EBF5FF] text-[#0369A1] border border-[#B8E0F6]'
                              : 'bg-[#FFF0F6] text-[#BE185D] border border-[#FFB7D5]'
                          }`}
                        >
                          {u.active ? 'Aktif' : 'Diblokir'}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* 3. SYSTEM DATA (100% REAL) */}
          {menu === 'system_data' && (
            <div className="bg-white rounded-3xl p-5 border-2 border-[#B8E0F6] space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="font-extrabold text-base">Seluruh Isi Sistem (Data Real)</h3>
                  <p className="text-[11px] text-slate-400">
                    Seluruh data dibaca dari cache JSON snapshot (0 read ekstra saat pindah tab)
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    placeholder="Cari nama/judul/kategori..."
                    value={sysSearch}
                    onChange={(e) => setSysSearch(e.target.value)}
                    className="w-full sm:w-56 px-3.5 py-2 rounded-2xl bg-slate-50 border border-slate-200 text-xs focus:outline-none focus:border-sky-300"
                  />
                  <button
                    type="button"
                    onClick={handleExportFullJsonBackup}
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-2xl bg-[#FFF9E6] hover:bg-amber-100 text-amber-900 border border-amber-200 text-xs font-bold shrink-0"
                  >
                    <FileJson className="w-3.5 h-3.5" />
                    Backup JSON
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {[
                  { id: 'transactions', label: `Transaksi (${allTransactions.length})` },
                  { id: 'wallets', label: `Dompet (${allWallets.length})` },
                  { id: 'goals', label: `Target (${allGoals.length})` },
                  { id: 'debts', label: `Utang/Piutang (${allDebts.length})` },
                ].map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setSysTab(st.id as SystemDataTab)}
                    className={`px-3 py-1.5 rounded-full text-xs font-bold border ${
                      sysTab === st.id
                        ? 'bg-[#1E3A5F] text-white border-[#1E3A5F]'
                        : 'bg-slate-50 text-slate-600 border-slate-200'
                    }`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>

              {sysTab === 'transactions' && (
                <div className="space-y-2 max-h-[520px] overflow-y-auto pr-1">
                  {allTransactions.filter((t) => {
                    const q = sysSearch.toLowerCase();
                    return (
                      t.title.toLowerCase().includes(q) ||
                      t.userName.toLowerCase().includes(q) ||
                      t.category.toLowerCase().includes(q)
                    );
                  }).length === 0 ? (
                    <p className="text-xs text-slate-400 text-center py-6">
                      Belum ada catatan transaksi yang cocok.
                    </p>
                  ) : (
                    allTransactions
                      .filter((t) => {
                        const q = sysSearch.toLowerCase();
                        return (
                          t.title.toLowerCase().includes(q) ||
                          t.userName.toLowerCase().includes(q) ||
                          t.category.toLowerCase().includes(q)
                        );
                      })
                      .slice(0, 100)
                      .map((t, idx) => (
                        <div
                          key={`${t.id}-${idx}`}
                          className="flex items-center justify-between gap-2 p-3 rounded-2xl bg-slate-50 border border-sky-100"
                        >
                          <div className="min-w-0">
                            <p className="font-bold text-xs sm:text-sm truncate">{t.title}</p>
                            <p className="text-[11px] text-slate-500 truncate">
                              {t.userName} • {t.category} • {formatHariTanggal(t.date, true)}
                            </p>
                          </div>
                          <span
                            className={`font-bold text-xs sm:text-sm tabular-nums whitespace-nowrap ${
                              t.type === 'income'
                                ? 'text-emerald-600'
                                : t.type === 'transfer'
                                  ? 'text-slate-600'
                                  : 'text-rose-600'
                            }`}
                          >
                            {t.type === 'income' ? '+' : t.type === 'expense' ? '-' : ''}
                            {formatRupiah(t.amount)}
                          </span>
                        </div>
                      ))
                  )}
                </div>
              )}

              {sysTab === 'wallets' && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 max-h-[520px] overflow-y-auto pr-1">
                  {allWallets
                    .filter((w) => {
                      const q = sysSearch.toLowerCase();
                      return w.name.toLowerCase().includes(q) || w.userName.toLowerCase().includes(q);
                    })
                    .map((w, idx) => (
                      <div
                        key={`${w.id}-${idx}`}
                        className="p-3.5 rounded-2xl bg-[#EBF5FF] border border-[#B8E0F6]"
                      >
                        <p className="text-[11px] text-slate-500 truncate">{w.userName}</p>
                        <p className="font-bold text-sm">{w.name}</p>
                        <p className="font-extrabold text-base mt-1 tabular-nums">
                          {formatRupiah(w.balance)}
                        </p>
                      </div>
                    ))}
                </div>
              )}

              {sysTab === 'goals' && (
                <div className="space-y-2 max-h-[520px] overflow-y-auto pr-1">
                  {allGoals.length === 0 ? (
                    <p className="text-xs text-slate-400 text-center py-6">
                      Belum ada target tabungan dari user.
                    </p>
                  ) : (
                    allGoals.map((g, idx) => {
                      const pct = g.target > 0 ? Math.min(100, Math.round((g.current / g.target) * 100)) : 0;
                      return (
                        <div
                          key={`${g.id}-${idx}`}
                          className="p-3 rounded-2xl bg-slate-50 border border-sky-100 space-y-1.5"
                        >
                          <div className="flex items-center justify-between text-xs font-bold">
                            <span>
                              {g.name} <span className="text-slate-400 font-normal">({g.userName})</span>
                            </span>
                            <span className="text-[#0369A1]">{pct}%</span>
                          </div>
                          <div className="w-full h-2 rounded-full bg-slate-200 overflow-hidden">
                            <div className="h-full bg-sky-400 rounded-full" style={{ width: `${pct}%` }} />
                          </div>
                          <p className="text-[11px] text-slate-500 tabular-nums">
                            {formatRupiah(g.current)} / {formatRupiah(g.target)}
                          </p>
                        </div>
                      );
                    })
                  )}
                </div>
              )}

              {sysTab === 'debts' && (
                <div className="space-y-2 max-h-[520px] overflow-y-auto pr-1">
                  {allDebts.length === 0 ? (
                    <p className="text-xs text-slate-400 text-center py-6">
                      Belum ada catatan utang/piutang dari user.
                    </p>
                  ) : (
                    allDebts.map((d, idx) => (
                      <div
                        key={`${d.id}-${idx}`}
                        className="flex items-center justify-between gap-2 p-3 rounded-2xl bg-slate-50 border border-pink-100 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-bold truncate">
                            {d.kind === 'receivable' ? 'Piutang' : 'Utang'}: {d.person}{' '}
                            <span className="text-slate-400 font-normal">({d.userName})</span>
                          </p>
                          <p className="text-[11px] text-slate-500">Jatuh tempo: {d.dueDate}</p>
                        </div>
                        <span
                          className={`px-2.5 py-1 rounded-full font-bold whitespace-nowrap ${
                            d.paid ? 'bg-[#EBF5FF] text-[#0369A1]' : 'bg-[#FFF0F6] text-[#BE185D]'
                          }`}
                        >
                          {d.paid ? 'Lunas' : formatRupiah(d.amount)}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          )}

          {/* 4. MAINTENANCE, GLOBAL ANNOUNCEMENT & DUKUNGAN QRIS */}
          {menu === 'operations' && (
            <div className="space-y-5">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {/* Mode Maintenance Card */}
              <div className="bg-white rounded-3xl p-5 border-2 border-[#1E3A5F] shadow-[0_4px_0_#1E3A5F] space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="w-9 h-9 rounded-2xl bg-[#FFF9E6] border border-amber-300 flex items-center justify-center">
                      <Wrench className="w-4 h-4 text-amber-800" />
                    </span>
                    <div>
                      <h3 className="font-extrabold text-sm">Mode Maintenance Global</h3>
                      <p className="text-[11px] text-slate-400">Tutup sementara akses user saat perbaikan</p>
                    </div>
                  </div>
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <span className="text-xs font-extrabold">
                      {sysControl.maintenanceEnabled ? 'ON' : 'OFF'}
                    </span>
                    <input
                      type="checkbox"
                      checked={sysControl.maintenanceEnabled}
                      onChange={(e) =>
                        setSysControl((prev) => ({
                          ...prev,
                          maintenanceEnabled: e.target.checked,
                        }))
                      }
                      className="w-5 h-5 accent-pink-400"
                    />
                  </label>
                </div>

                <div className="space-y-2.5">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-500 mb-1">Judul Layar Maintenance</label>
                    <input
                      type="text"
                      value={sysControl.maintenanceTitle}
                      onChange={(e) =>
                        setSysControl((prev) => ({ ...prev, maintenanceTitle: e.target.value }))
                      }
                      className="w-full px-3.5 py-2 rounded-2xl bg-slate-50 border border-slate-200 text-xs font-semibold text-[#1E3A5F]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-500 mb-1">Pesan untuk Pengguna</label>
                    <textarea
                      rows={3}
                      value={sysControl.maintenanceMessage}
                      onChange={(e) =>
                        setSysControl((prev) => ({ ...prev, maintenanceMessage: e.target.value }))
                      }
                      className="w-full px-3.5 py-2 rounded-2xl bg-slate-50 border border-slate-200 text-xs text-[#1E3A5F]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-500 mb-1">Estimasi Selesai</label>
                    <input
                      type="text"
                      value={sysControl.maintenanceEta}
                      onChange={(e) =>
                        setSysControl((prev) => ({ ...prev, maintenanceEta: e.target.value }))
                      }
                      className="w-full px-3.5 py-2 rounded-2xl bg-slate-50 border border-slate-200 text-xs font-semibold text-[#1E3A5F]"
                    />
                  </div>
                </div>

                <button
                  type="button"
                  disabled={savingControl}
                  onClick={() =>
                    setConfirmState({
                      title: sysControl.maintenanceEnabled
                        ? 'Aktifkan Mode Maintenance?'
                        : 'Matikan Mode Maintenance?',
                      description: sysControl.maintenanceEnabled
                        ? 'Seluruh pengguna akan melihat layar pemeliharaan sampai dimatikan.'
                        : 'Aplikasi akan kembali normal untuk semua pengguna.',
                      onConfirm: () => {
                        setConfirmState(null);
                        void handleSaveSystemControl(sysControl, 'Update Mode Maintenance');
                      },
                    })
                  }
                  className="w-full py-2.5 rounded-2xl bg-pink-300 hover:bg-pink-400 text-white font-bold text-xs border-2 border-[#1E3A5F] shadow-[0_2px_0_#1E3A5F] disabled:opacity-60"
                >
                  {savingControl ? 'Menyimpan...' : 'Simpan Pengaturan Maintenance'}
                </button>
              </div>

              {/* Banner Info / Pengumuman Global */}
              <div className="bg-white rounded-3xl p-5 border-2 border-[#1E3A5F] shadow-[0_4px_0_#1E3A5F] space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="w-9 h-9 rounded-2xl bg-[#EBF5FF] border border-[#B8E0F6] flex items-center justify-center">
                      <Megaphone className="w-4 h-4 text-[#0369A1]" />
                    </span>
                    <div>
                      <h3 className="font-extrabold text-sm">Banner Info / Pengumuman Global</h3>
                      <p className="text-[11px] text-slate-400">Tampil langsung di atas Beranda semua user</p>
                    </div>
                  </div>
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <span className="text-xs font-extrabold">
                      {sysControl.announcementEnabled ? 'ON' : 'OFF'}
                    </span>
                    <input
                      type="checkbox"
                      checked={sysControl.announcementEnabled}
                      onChange={(e) =>
                        setSysControl((prev) => ({
                          ...prev,
                          announcementEnabled: e.target.checked,
                        }))
                      }
                      className="w-5 h-5 accent-sky-400"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'info', label: 'Info Biru' },
                      { id: 'promo', label: 'Promo Pink' },
                      { id: 'warning', label: 'Peringatan' },
                    ] as Array<{ id: AnnouncementTone; label: string }>
                  ).map((tone) => (
                    <button
                      key={tone.id}
                      type="button"
                      onClick={() =>
                        setSysControl((prev) => ({ ...prev, announcementTone: tone.id }))
                      }
                      className={`py-1.5 rounded-xl text-[11px] font-bold border transition ${
                        sysControl.announcementTone === tone.id
                          ? 'bg-[#1E3A5F] text-white border-[#1E3A5F]'
                          : 'bg-slate-50 text-slate-600 border-slate-200'
                      }`}
                    >
                      {tone.label}
                    </button>
                  ))}
                </div>

                <div className="space-y-2.5">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-500 mb-1">Judul Pengumuman</label>
                    <input
                      type="text"
                      value={sysControl.announcementTitle}
                      onChange={(e) =>
                        setSysControl((prev) => ({ ...prev, announcementTitle: e.target.value }))
                      }
                      className="w-full px-3.5 py-2 rounded-2xl bg-slate-50 border border-slate-200 text-xs font-semibold text-[#1E3A5F]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-500 mb-1">Isi Pengumuman</label>
                    <textarea
                      rows={3}
                      value={sysControl.announcementMessage}
                      onChange={(e) =>
                        setSysControl((prev) => ({ ...prev, announcementMessage: e.target.value }))
                      }
                      className="w-full px-3.5 py-2 rounded-2xl bg-slate-50 border border-slate-200 text-xs text-[#1E3A5F]"
                    />
                  </div>
                </div>

                {/* Live Preview */}
                <div
                  className={`p-3 rounded-2xl border-2 text-xs ${
                    sysControl.announcementTone === 'promo'
                      ? 'bg-[#FFF0F6] border-[#FFB7D5]'
                      : sysControl.announcementTone === 'warning'
                        ? 'bg-[#FFF9E6] border-amber-300'
                        : 'bg-[#EBF5FF] border-[#B8E0F6]'
                  }`}
                >
                  <p className="text-[10px] font-bold uppercase text-slate-400 mb-1">Pratinjau Banner</p>
                  <p className="font-extrabold text-[#1E3A5F]">{sysControl.announcementTitle}</p>
                  <p className="text-slate-600 mt-0.5">{sysControl.announcementMessage}</p>
                </div>

                <button
                  type="button"
                  disabled={savingControl}
                  onClick={() =>
                    void handleSaveSystemControl(sysControl, 'Update Banner Pengumuman Global')
                  }
                  className="w-full py-2.5 rounded-2xl bg-[#EBF5FF] hover:bg-sky-100 text-[#1E3A5F] font-bold text-xs border-2 border-[#1E3A5F] shadow-[0_2px_0_#1E3A5F] disabled:opacity-60"
                >
                  {savingControl ? 'Menyimpan...' : 'Simpan & Terbitkan Pengumuman'}
                </button>
              </div>
            </div>

            {/* Scan Struk AI (Gemini Vision) */}
            <div className="bg-white rounded-3xl p-5 border-2 border-[#1E3A5F] shadow-[0_4px_0_#1E3A5F] space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="w-10 h-10 rounded-2xl bg-[#EBF5FF] border border-[#B8E0F6] flex items-center justify-center">
                    <Sparkles className="w-5 h-5 text-[#0369A1]" />
                  </span>
                  <div>
                    <h3 className="font-extrabold text-sm sm:text-base">Scan Struk AI</h3>
                    <p className="text-[11px] text-slate-400">
                      Foto struk otomatis mengisi nominal, toko, tanggal, kategori &amp; dompet
                    </p>
                  </div>
                </div>
                <label className="inline-flex items-center gap-2 cursor-pointer px-3 py-1.5 rounded-full bg-[#EBF5FF] border border-[#B8E0F6]">
                  <span className="text-xs font-extrabold text-[#0369A1]">
                    {sysControl.aiReceiptScanEnabled ? 'AKTIF (ON)' : 'NONAKTIF (OFF)'}
                  </span>
                  <input
                    type="checkbox"
                    checked={sysControl.aiReceiptScanEnabled}
                    onChange={(e) =>
                      setSysControl((prev) => ({
                        ...prev,
                        aiReceiptScanEnabled: e.target.checked,
                      }))
                    }
                    className="w-4 h-4 accent-sky-400"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
                <div className="md:col-span-5">
                  <label className="block text-[11px] font-bold text-slate-500 mb-1">
                    Batas Scan AI per Akun / Hari
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={200}
                    value={sysControl.aiReceiptDailyLimit}
                    onChange={(e) => {
                      const parsed = Number(e.target.value);
                      setSysControl((prev) => ({
                        ...prev,
                        aiReceiptDailyLimit: Number.isFinite(parsed)
                          ? Math.min(200, Math.max(1, Math.round(parsed)))
                          : prev.aiReceiptDailyLimit,
                      }));
                    }}
                    className="w-full px-3.5 py-2 rounded-2xl bg-slate-50 border border-slate-200 text-xs font-semibold text-[#1E3A5F]"
                  />
                  <p className="text-[10.5px] text-slate-400 mt-1 leading-snug">
                    Kalau jatah habis atau AI dimatikan, pengguna otomatis dialihkan ke pembaca
                    offline (ML Kit di Android).
                  </p>
                </div>
                <div className="md:col-span-7 rounded-2xl bg-[#F4FAFF] border-2 border-dashed border-[#B8E0F6] p-3 space-y-1.5">
                  <p className="text-[10px] font-bold uppercase text-slate-400">Catatan Server</p>
                  <p className="text-[11px] text-slate-600 leading-relaxed">
                    Scan AI memakai <strong>Groq Vision</strong> (<span className="font-mono text-[10px]">qwen/qwen3.8-27b</span>) dengan API key aman tersimpan sebagai secret Cloudflare Pages (<span className="font-mono text-[10px]">GROQ_API_KEY</span>), tidak pernah ikut ke APK atau browser. Setiap permintaan diverifikasi lewat Firebase ID token.
                  </p>
                  <p className="text-[10.5px] text-slate-400">
                    Foto hanya dikirim untuk dibaca dan tidak disimpan di server AI.
                  </p>
                </div>
              </div>

              <button
                type="button"
                disabled={savingControl}
                onClick={() =>
                  void handleSaveSystemControl(sysControl, 'Update Pengaturan Scan Struk AI')
                }
                className="w-full py-2.5 rounded-2xl bg-[#EBF5FF] hover:bg-sky-100 text-[#1E3A5F] font-bold text-xs border-2 border-[#1E3A5F] shadow-[0_2px_0_#1E3A5F] disabled:opacity-60"
              >
                {savingControl ? 'Menyimpan...' : 'Simpan Pengaturan Scan Struk AI'}
              </button>
            </div>

            {/* Dukungan / Traktir Es Matcha Developer (Upload QRIS) */}
            <div className="bg-white rounded-3xl p-5 border-2 border-[#1E3A5F] shadow-[0_4px_0_#1E3A5F] space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="w-10 h-10 rounded-2xl bg-[#FFF0F6] border border-[#FFB7D5] flex items-center justify-center">
                    <QrCode className="w-5 h-5 text-[#DB2777]" />
                  </span>
                  <div>
                    <h3 className="font-extrabold text-sm sm:text-base flex items-center gap-1.5">
                      Dukungan Traktir Matcha (QRIS)
                      <Heart className="w-4 h-4 text-pink-400" />
                    </h3>
                    <p className="text-[11px] text-slate-400">
                      Tampil sopan di menu Akun Saya, Halaman /download, &amp; 1x saat user mencapai 10 transaksi
                    </p>
                  </div>
                </div>
                <label className="inline-flex items-center gap-2 cursor-pointer px-3 py-1.5 rounded-full bg-[#FFF0F6] border border-[#FFB7D5]">
                  <span className="text-xs font-extrabold text-[#9D174D]">
                    {sysControl.donationEnabled ? 'AKTIF (ON)' : 'NONAKTIF (OFF)'}
                  </span>
                  <input
                    type="checkbox"
                    checked={sysControl.donationEnabled}
                    onChange={(e) =>
                      setSysControl((prev) => ({
                        ...prev,
                        donationEnabled: e.target.checked,
                      }))
                    }
                    className="w-4 h-4 accent-pink-400"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
                {/* Upload & Preview Gambar QRIS */}
                <div className="md:col-span-5 p-4 rounded-2xl bg-[#F4FAFF] border-2 border-dashed border-[#B8E0F6] text-center space-y-3">
                  {sysControl.donationQrisImage ? (
                    <div className="space-y-2">
                      <div className="bg-white p-2 rounded-2xl border border-sky-100 inline-block max-w-[210px]">
                        <img
                          src={sysControl.donationQrisImage}
                          alt="Pratinjau QRIS Admin"
                          className="w-full h-auto max-h-52 object-contain rounded-xl"
                        />
                      </div>
                      <p className="text-[10.5px] font-bold text-emerald-700">
                        Gambar QRIS siap ditampilkan!
                      </p>
                    </div>
                  ) : (
                    <div className="py-6 space-y-1.5">
                      <QrCode className="w-10 h-10 text-sky-400 mx-auto" />
                      <p className="text-xs font-bold text-[#1E3A5F]">Belum ada gambar QRIS</p>
                      <p className="text-[11px] text-slate-400">
                        Upload foto/screenshot QRIS kamu (JPG/PNG/WebP), otomatis dikompres hemat kuota!
                      </p>
                    </div>
                  )}

                  <div className="flex items-center justify-center gap-2">
                    <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl bg-[#EBF5FF] hover:bg-sky-100 text-[#0369A1] border border-[#B8E0F6] text-xs font-bold cursor-pointer transition">
                      <Upload className="w-3.5 h-3.5" />
                      <span>{sysControl.donationQrisImage ? 'Ganti QRIS' : 'Upload Gambar QRIS'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          e.target.value = '';
                          if (!file) return;
                          try {
                            const dataUrl = await compressQrisImageToDataUrl(file);
                            setSysControl((prev) => ({
                              ...prev,
                              donationQrisImage: dataUrl,
                              donationEnabled: true,
                            }));
                            setSuccessMsg('Gambar QRIS siap! Klik "Simpan & Terbitkan QRIS" untuk menerapkan.');
                          } catch (err: unknown) {
                            setErrorMsg(
                              err instanceof Error ? err.message : 'Gagal memproses gambar QRIS.',
                            );
                          }
                        }}
                      />
                    </label>
                    {sysControl.donationQrisImage && (
                      <button
                        type="button"
                        onClick={() =>
                          setSysControl((prev) => ({
                            ...prev,
                            donationQrisImage: '',
                            donationEnabled: false,
                          }))
                        }
                        className="inline-flex items-center gap-1 px-3 py-2 rounded-2xl bg-[#FFF0F6] hover:bg-pink-100 text-[#BE185D] border border-[#FFB7D5] text-xs font-bold transition"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Hapus
                      </button>
                    )}
                  </div>
                </div>

                {/* Form Teks Ajakan */}
                <div className="md:col-span-7 space-y-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-500 mb-1">
                      Judul Popup Dukungan
                    </label>
                    <input
                      type="text"
                      value={sysControl.donationTitle}
                      onChange={(e) =>
                        setSysControl((prev) => ({ ...prev, donationTitle: e.target.value }))
                      }
                      placeholder="Misal: Traktir Es Matcha Developer"
                      className="w-full px-3.5 py-2 rounded-2xl bg-slate-50 border border-slate-200 text-xs font-semibold text-[#1E3A5F]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-500 mb-1">
                      Nama Penerima / Merchant QRIS
                    </label>
                    <input
                      type="text"
                      value={sysControl.donationAccountName}
                      onChange={(e) =>
                        setSysControl((prev) => ({ ...prev, donationAccountName: e.target.value }))
                      }
                      placeholder="Misal: Catatanku ID / Nama Tokomu"
                      className="w-full px-3.5 py-2 rounded-2xl bg-slate-50 border border-slate-200 text-xs font-semibold text-[#1E3A5F]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-500 mb-1">
                      Pesan Ramah untuk Pengguna
                    </label>
                    <textarea
                      rows={3}
                      value={sysControl.donationMessage}
                      onChange={(e) =>
                        setSysControl((prev) => ({ ...prev, donationMessage: e.target.value }))
                      }
                      className="w-full px-3.5 py-2 rounded-2xl bg-slate-50 border border-slate-200 text-xs text-[#1E3A5F]"
                    />
                  </div>
                  <div className="flex items-center justify-between px-3 py-2 rounded-2xl bg-[#FFF9E6] border border-amber-200 text-[11px] font-semibold text-amber-900">
                    <span className="inline-flex items-center gap-1.5">
                      <Coffee className="w-3.5 h-3.5" />
                      Total Klik Unduh QRIS:
                    </span>
                    <span className="font-extrabold tabular-nums">
                      {downloadStats.qrisDownloads.toLocaleString('id-ID')}x
                    </span>
                  </div>
                  <button
                    type="button"
                    disabled={savingControl}
                    onClick={() => {
                      if (sysControl.donationEnabled && !sysControl.donationQrisImage) {
                        setErrorMsg('Upload gambar QRIS dulu sebelum mengaktifkan fitur dukungan ya!');
                        return;
                      }
                      void handleSaveSystemControl(sysControl, 'Update QRIS Dukungan Developer');
                    }}
                    className="w-full py-2.5 rounded-2xl bg-pink-300 hover:bg-pink-400 text-white font-bold text-xs border-2 border-[#1E3A5F] shadow-[0_2px_0_#1E3A5F] disabled:opacity-60"
                  >
                    {savingControl ? 'Menyimpan...' : 'Simpan & Terbitkan QRIS'}
                  </button>
                </div>
              </div>
            </div>
            </div>
          )}

          {/* 5. FEEDBACK & BUG INBOX */}
          {menu === 'feedback' && (
            <div className="bg-white rounded-3xl p-5 border-2 border-[#B8E0F6] space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-extrabold text-base">Kotak Saran, Bug &amp; Dukungan Matcha</h3>
                  <p className="text-[11px] text-slate-400">
                    Masukan dari menu Akun Saya &amp; pesan pendukung setelah scan QRIS Traktir Es Matcha
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      { id: 'all', label: `Semua (${feedbacks.length})` },
                      { id: 'dukungan', label: `Dukungan Matcha (${donationFeedbackCount})` },
                      { id: 'open', label: `Baru (${openFeedbackCount})` },
                      { id: 'resolved', label: 'Selesai' },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setFeedbackFilter(tab.id)}
                      className={`px-3 py-1 rounded-full text-[11px] font-bold border ${
                        feedbackFilter === tab.id
                          ? 'bg-[#1E3A5F] text-white border-[#1E3A5F]'
                          : 'bg-slate-50 text-slate-600 border-slate-200'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                  <button
                    type="button"
                    disabled={syncingData}
                    onClick={() => void syncAdminSnapshot(true)}
                    className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-[11px] font-bold border bg-[#EBF5FF] text-[#0369A1] border-[#B8E0F6] hover:bg-sky-100 disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3 h-3 ${syncingData ? 'animate-spin' : ''}`} />
                    Segarkan
                  </button>
                </div>
              </div>

              {filteredFeedbacks.length === 0 ? (
                <p className="text-xs text-slate-400 text-center py-8">
                  Belum ada pesan atau dukungan di kategori ini.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {filteredFeedbacks.map((f) => {
                    const waDigits = (f.whatsapp || '').replace(/\D/g, '');
                    const waNormalized = waDigits.startsWith('0')
                      ? `62${waDigits.slice(1)}`
                      : waDigits.startsWith('62')
                        ? waDigits
                        : waDigits
                          ? `62${waDigits}`
                          : '';
                    const waLink = waNormalized
                      ? `https://wa.me/${waNormalized}?text=${encodeURIComponent(
                          `Halo ${f.userName}, terima kasih banyak ya sudah mendukung Catatanku ID!`,
                        )}`
                      : '';
                    return (
                    <div
                      key={f.id}
                      className={`p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-start justify-between gap-3 ${
                        f.category === 'dukungan'
                          ? 'bg-[#FFF0F6]/70 border-[#FFB7D5]'
                          : 'bg-[#F8FCFF] border-sky-100'
                      }`}
                    >
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span
                            className={`text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full ${
                              f.category === 'dukungan'
                                ? 'bg-pink-200 text-[#9D174D]'
                                : f.category === 'bug'
                                  ? 'bg-rose-100 text-rose-700'
                                  : f.category === 'pertanyaan'
                                    ? 'bg-amber-100 text-amber-800'
                                    : 'bg-[#EBF5FF] text-[#0369A1]'
                            }`}
                          >
                            {f.category === 'dukungan' ? 'Dukungan Matcha' : f.category}
                          </span>
                          {f.amountLabel && (
                            <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-[#FFF9E6] text-amber-900 border border-amber-200">
                              {f.amountLabel}
                            </span>
                          )}
                          <span className="font-bold text-xs text-[#1E3A5F]">{f.userName}</span>
                          {f.userEmail && f.userEmail !== '-' && (
                            <span className="text-[11px] text-slate-400">({f.userEmail})</span>
                          )}
                          <span className="text-[10px] text-slate-400">• {f.date}</span>
                        </div>
                        {f.whatsapp && (
                          <div className="flex items-center gap-2 flex-wrap text-[11px]">
                            <span className="font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                              WA: {f.whatsapp}
                            </span>
                            {waLink && (
                              <a
                                href={waLink}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 font-bold text-[#0369A1] hover:underline"
                              >
                                Balas via WhatsApp
                              </a>
                            )}
                          </div>
                        )}
                        {/* Riwayat Chat 2 Arah (User <-> Admin) */}
                        <div className="mt-2 space-y-1.5 max-h-60 overflow-y-auto p-2.5 rounded-2xl bg-white/90 border border-sky-100">
                          {(f.messages && f.messages.length > 0
                            ? f.messages
                            : [{ sender: 'user' as const, text: f.message, createdAt: f.createdAt }]
                          ).map((msg, idx) => (
                            <div
                              key={`${f.id}-chat-${idx}`}
                              className={`flex flex-col ${
                                msg.sender === 'admin' ? 'items-end' : 'items-start'
                              }`}
                            >
                              <div
                                className={`max-w-[88%] px-3 py-2 rounded-2xl text-xs leading-relaxed ${
                                  msg.sender === 'admin'
                                    ? 'bg-[#EBF5FF] text-[#1E3A5F] border border-[#B8E0F6] rounded-br-sm'
                                    : 'bg-slate-50 text-slate-700 border border-slate-200 rounded-bl-sm'
                                }`}
                              >
                                <p className="text-[9.5px] font-extrabold text-slate-400 mb-0.5">
                                  {msg.sender === 'admin' ? 'Admin' : f.userName}
                                  {msg.createdAt
                                    ? ` • ${new Date(msg.createdAt).toLocaleTimeString('id-ID', {
                                        hour: '2-digit',
                                        minute: '2-digit',
                                      })}`
                                    : ''}
                                </p>
                                <p className="whitespace-pre-wrap break-words">{msg.text}</p>
                              </div>
                            </div>
                          ))}
                        </div>

                        <div className="pt-1.5 flex flex-col sm:flex-row gap-1.5">
                          <input
                            type="text"
                            placeholder="Tulis balasan chat ke user (muncul di Lonceng & notif HP)..."
                            value={replyDrafts[f.id] ?? ''}
                            onChange={(e) =>
                              setReplyDrafts((prev) => ({ ...prev, [f.id]: e.target.value }))
                            }
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                const btn = e.currentTarget.nextElementSibling as HTMLButtonElement | null;
                                btn?.click();
                              }
                            }}
                            className="flex-1 min-w-0 px-3 py-1.5 rounded-xl bg-white border border-sky-200 text-xs text-[#1E3A5F] focus:outline-none focus:border-pink-300"
                          />
                          <button
                            type="button"
                            disabled={sendingReplyId === f.id}
                            onClick={async () => {
                              const draft = (replyDrafts[f.id] || '').trim();
                              if (!draft) {
                                setErrorMsg('Ketik isi balasan dulu sebelum mengirim ya!');
                                return;
                              }
                              setSendingReplyId(f.id);
                              try {
                                const currentThread =
                                  f.messages && f.messages.length > 0
                                    ? f.messages
                                    : [{ sender: 'user' as const, text: f.message, createdAt: f.createdAt }];
                                const res = await replyToUserFeedback(f.id, draft, currentThread);
                                setFeedbacks((prev) =>
                                  prev.map((item) =>
                                    item.id === f.id
                                      ? {
                                          ...item,
                                          adminReply: res.adminReply,
                                          repliedAt: res.repliedAt,
                                          updatedAt: res.repliedAt,
                                          messages: res.messages,
                                          resolved: true,
                                        }
                                      : item,
                                  ),
                                );
                                setReplyDrafts((prev) => ({ ...prev, [f.id]: '' }));
                                void logAdminAuditAction(
                                  'Balas Pesan User',
                                  `Membalas ${f.userName} (${f.category})`,
                                );
                                setSuccessMsg(
                                  `Balasan terkirim! Akan langsung muncul di Kotak Masuk & notif ${f.userName}.`,
                                );
                              } catch {
                                setErrorMsg('Gagal mengirim balasan ke Firestore.');
                              } finally {
                                setSendingReplyId(null);
                              }
                            }}
                            className="inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-xl bg-[#1E3A5F] hover:bg-slate-800 text-white text-[11px] font-bold shrink-0 disabled:opacity-50"
                          >
                            <Send className="w-3 h-3" />
                            {sendingReplyId === f.id ? 'Mengirim...' : 'Kirim Balasan'}
                          </button>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          const nextResolved = !f.resolved;
                          try {
                            await updateDoc(doc(db, 'user_feedback', f.id), {
                              resolved: nextResolved,
                            });
                            setFeedbacks((prev) =>
                              prev.map((item) =>
                                item.id === f.id ? { ...item, resolved: nextResolved } : item,
                              ),
                            );
                            setSuccessMsg(
                              nextResolved ? 'Pesan ditandai selesai!' : 'Pesan dibuka kembali.',
                            );
                          } catch {
                            setErrorMsg('Gagal memperbarui status pesan.');
                          }
                        }}
                        className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-bold shrink-0 ${
                          f.resolved
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-[#FFF0F6] text-[#BE185D] border border-[#FFB7D5]'
                        }`}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {f.resolved ? 'Selesai' : 'Tandai Selesai'}
                      </button>
                    </div>
                  );
                  })}
                </div>
              )}
            </div>
          )}

          {/* 6. NOTIFICATIONS & BROADCAST */}
          {menu === 'notifications' && (
            <div className="space-y-5">
              <AdminNotificationManager
                config={notifConfig}
                onChangeConfig={setNotifConfig}
                onSaveConfig={async (nextCfg) => {
                  const res = await persistAdminNotificationConfig(nextCfg);
                  if (res.savedLocally || res.syncedRemote) {
                    void logAdminAuditAction('Update Config Notifikasi', 'Simpan template & audio notifikasi');
                    setSuccessMsg(
                      res.syncedRemote
                        ? 'Suara & template notifikasi berhasil disimpan dan disinkronkan!'
                        : 'Suara & template notifikasi tersimpan di penyimpanan lokal!',
                    );
                  } else {
                    setErrorMsg('Gagal menyimpan konfigurasi audio. Coba ukuran file yang lebih kecil.');
                  }
                }}
                onApplyTemplateToBroadcast={(title, body, slot) => {
                  setBroadcastTemplateSlot(slot);
                  setBroadcastTitle(title);
                  setBroadcastBody(body);
                  setSuccessMsg(`Template ${slot.toUpperCase()} diterapkan ke form Broadcast.`);
                }}
                onError={(msg) => setErrorMsg(msg)}
                onSuccess={(msg) => setSuccessMsg(msg)}
              />

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <div className="bg-white rounded-3xl p-5 border-2 border-[#1E3A5F] shadow-[0_4px_0_#1E3A5F] space-y-4">
                  <h3 className="font-extrabold text-base">Aturan Notifikasi Sistem</h3>
                  <label className="flex items-center justify-between p-3 rounded-2xl bg-slate-50 border border-slate-100 text-xs font-semibold">
                    <span>Pengingat Catat Harian</span>
                    <input
                      type="checkbox"
                      checked={dailyReminderEnabled}
                      onChange={(e) => setDailyReminderEnabled(e.target.checked)}
                      className="w-4 h-4 accent-pink-400"
                    />
                  </label>
                  <div className="flex items-center justify-between p-3 rounded-2xl bg-slate-50 border border-slate-100 text-xs font-semibold">
                    <span>Jam Pengingat</span>
                    <input
                      type="time"
                      value={reminderHour}
                      onChange={(e) => setReminderHour(e.target.value)}
                      className="px-2 py-1 rounded-xl border border-slate-200 bg-white text-xs"
                    />
                  </div>
                  <label className="flex items-center justify-between p-3 rounded-2xl bg-slate-50 border border-slate-100 text-xs font-semibold">
                    <span>Notifikasi Batas Anggaran &amp; Target</span>
                    <input
                      type="checkbox"
                      checked={budgetAlertEnabled}
                      onChange={(e) => setBudgetAlertEnabled(e.target.checked)}
                      className="w-4 h-4 accent-sky-400"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setConfirmState({
                        title: 'Simpan Pengaturan Notifikasi?',
                        description: `Pengingat harian pukul ${reminderHour} WIB akan diterapkan.`,
                        onConfirm: () => {
                          setConfirmState(null);
                          setSuccessMsg('Pengaturan notifikasi berhasil disimpan!');
                        },
                      })
                    }
                    className="w-full py-2.5 rounded-2xl bg-[#EBF5FF] hover:bg-sky-100 text-[#0369A1] border border-[#B8E0F6] font-bold text-xs"
                  >
                    Simpan Pengaturan
                  </button>
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!broadcastTitle.trim() || !broadcastBody.trim()) {
                      setErrorMsg('Judul dan pesan notifikasi wajib diisi!');
                      return;
                    }
                    const targetUser =
                      broadcastTarget === 'user'
                        ? users.find((u) => u.id === selectedBroadcastUserId) ?? users[0]
                        : null;
                    if (broadcastTarget === 'user' && !targetUser) {
                      setErrorMsg('Pilih user tujuan terlebih dahulu.');
                      return;
                    }
                    const targetLabel =
                      broadcastTarget === 'all'
                        ? 'Semua User'
                        : broadcastTarget === 'fcm'
                          ? 'FCM Aktif'
                          : `User: ${targetUser?.name ?? 'Terpilih'}`;
                    const selectedAudio =
                      broadcastSoundChoice === 'default'
                        ? notifConfig.activeSoundMode === 'custom_audio'
                          ? notifConfig.audios.find((a) => a.id === notifConfig.activeAudioId) ?? null
                          : null
                        : broadcastSoundChoice.startsWith('audio:')
                          ? notifConfig.audios.find(
                              (a) => a.id === broadcastSoundChoice.replace('audio:', ''),
                            ) ?? null
                          : null;
                    const resolvedSoundMode =
                      broadcastSoundChoice === 'default'
                        ? notifConfig.activeSoundMode
                        : broadcastSoundChoice === 'tts'
                          ? 'tts'
                          : broadcastSoundChoice === 'standard'
                            ? 'standard'
                            : 'custom_audio';
                    const resolvedSoundLabel =
                      resolvedSoundMode === 'custom_audio' && selectedAudio
                        ? `Audio: ${selectedAudio.label}`
                        : resolvedSoundMode === 'tts'
                          ? 'Baca Suara (TTS)'
                          : 'Suara Standar';

                    setConfirmState({
                      title:
                        broadcastTarget === 'user'
                          ? `Kirim Notifikasi ke ${targetUser?.name}?`
                          : 'Kirim Notifikasi ke Semua User?',
                      description: `"${broadcastTitle.trim()}" - ${broadcastBody.trim()} (${resolvedSoundLabel})`,
                      onConfirm: () => {
                        const newEntry = {
                          id: 'b-' + Date.now(),
                          title: broadcastTitle.trim(),
                          target: `${targetLabel} (${resolvedSoundLabel})`,
                          date: todayIso,
                        };
                        addDoc(collection(db, 'admin_broadcasts'), {
                          ...newEntry,
                          body: broadcastBody.trim(),
                          targetType: broadcastTarget,
                          targetUserId: targetUser?.id ?? null,
                          templateSlot: broadcastTemplateSlot,
                          soundMode: resolvedSoundMode,
                          audioId: selectedAudio?.id ?? null,
                          audioLabel: selectedAudio?.label ?? null,
                          createdAt: Date.now(),
                        }).catch(() => {});
                        apiClient
                          .adminBroadcastFcm({
                            title: broadcastTitle.trim(),
                            body: broadcastBody.trim(),
                            target: broadcastTarget,
                            targetUserId: targetUser?.id ?? null,
                            templateSlot: broadcastTemplateSlot,
                            soundMode: resolvedSoundMode,
                            audioId: selectedAudio?.id ?? null,
                            audioLabel: selectedAudio?.label ?? null,
                          })
                          .catch(() => {});
                        void logAdminAuditAction('Kirim Broadcast', `${newEntry.title} -> ${targetLabel}`);
                        setBroadcastHistory((prev) => [newEntry, ...prev]);
                        setBroadcastTitle('');
                        setBroadcastBody('');
                        setConfirmState(null);
                        setSuccessMsg('Notifikasi FCM berhasil dikirim!');
                      },
                    });
                  }}
                  className="bg-white rounded-3xl p-5 border-2 border-[#1E3A5F] shadow-[0_4px_0_#1E3A5F] space-y-3.5"
                >
                  <h3 className="font-extrabold text-base">Kirim Broadcast FCM</h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <select
                      value={broadcastTemplateSlot}
                      onChange={(e) => {
                        const slot = e.target.value as 'manual' | AdminTemplateSlot;
                        setBroadcastTemplateSlot(slot);
                        if (slot !== 'manual') {
                          const tpl = notifConfig.templates[slot];
                          if (tpl) {
                            setBroadcastTitle(tpl.title);
                            setBroadcastBody(tpl.body);
                          }
                        }
                      }}
                      className="w-full px-3 py-2 rounded-2xl bg-[#EBF5FF] border-2 border-[#1E3A5F] text-xs font-bold text-[#1E3A5F]"
                    >
                      <option value="manual">Template: Tulis Manual</option>
                      <option value="pagi">Template: Pagi</option>
                      <option value="siang">Template: Siang</option>
                      <option value="sore">Template: Sore</option>
                      <option value="broadcast">Template: Broadcast / Info</option>
                    </select>
                    <div className="flex items-center gap-1.5">
                      <select
                        value={broadcastSoundChoice}
                        onChange={(e) => setBroadcastSoundChoice(e.target.value)}
                        className="w-full px-3 py-2 rounded-2xl bg-[#FFF9E6] border-2 border-[#1E3A5F] text-xs font-bold text-[#1E3A5F]"
                      >
                        <option value="default">
                          Suara: Ikuti Mode Aktif ({notifConfig.activeSoundMode.toUpperCase()})
                        </option>
                        <option value="tts">Suara: Baca Suara (TTS)</option>
                        <option value="standard">Suara: Standar Perangkat</option>
                        {notifConfig.audios.map((aud) => (
                          <option key={aud.id} value={`audio:${aud.id}`}>
                            Audio: {aud.label}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={async () => {
                          const chosenAudio =
                            broadcastSoundChoice === 'default' &&
                            notifConfig.activeSoundMode === 'custom_audio'
                              ? notifConfig.audios.find((a) => a.id === notifConfig.activeAudioId)
                              : broadcastSoundChoice.startsWith('audio:')
                                ? notifConfig.audios.find(
                                    (a) => a.id === broadcastSoundChoice.replace('audio:', ''),
                                  )
                                : null;
                          if (chosenAudio) {
                            await playAudioDataUrl(
                              chosenAudio.dataUrl,
                              1.0,
                              chosenAudio.playbackRate ?? 1.0,
                            );
                          } else {
                            await speakNotificationText(
                              `${broadcastTitle.trim() || 'Catatanku ID'}. ${broadcastBody.trim() || 'Pratinjau suara notifikasi broadcast.'}`,
                              { force: true },
                            );
                          }
                        }}
                        className="p-2 rounded-2xl bg-[#FFB7D5] border-2 border-[#1E3A5F] text-[#1E3A5F] shrink-0"
                        title="Putar pratinjau suara broadcast"
                      >
                        <Play className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <input
                    type="text"
                    required
                    placeholder="Judul Notifikasi (misal: Yuk Catat Hari Ini!)"
                    value={broadcastTitle}
                    onChange={(e) => setBroadcastTitle(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs focus:outline-none focus:border-pink-300"
                  />
                  <textarea
                    required
                    rows={3}
                    placeholder="Isi pesan notifikasi..."
                    value={broadcastBody}
                    onChange={(e) => setBroadcastBody(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs focus:outline-none focus:border-pink-300"
                  />
                  <select
                    value={broadcastTarget}
                    onChange={(e) => setBroadcastTarget(e.target.value as 'all' | 'fcm' | 'user')}
                    className="w-full px-3 py-2.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs font-semibold"
                  >
                    <option value="all">Target: Semua User</option>
                    <option value="fcm">Target: User dengan Token FCM Aktif</option>
                    <option value="user">Target: Pilih User Tertentu</option>
                  </select>
                  {broadcastTarget === 'user' && (
                    <select
                      value={selectedBroadcastUserId || users[0]?.id || ''}
                      onChange={(e) => setSelectedBroadcastUserId(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-2xl bg-[#FFF9E6] border border-[#1E3A5F]/30 text-xs font-semibold text-[#1E3A5F]"
                    >
                      {users.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.name} ({u.email})
                        </option>
                      ))}
                    </select>
                  )}
                  <button
                    type="submit"
                    className="w-full py-2.5 rounded-2xl bg-pink-300 hover:bg-pink-400 text-white font-bold text-xs transition border-b-2 border-pink-400 inline-flex items-center justify-center gap-1.5"
                  >
                    <Send className="w-3.5 h-3.5" />
                    Kirim Broadcast
                  </button>
                </form>
              </div>

              <div className="bg-white rounded-3xl p-5 border-2 border-[#B8E0F6] space-y-3">
                <h4 className="font-extrabold text-sm">Riwayat Broadcast Terkirim</h4>
                {broadcastHistory.length === 0 ? (
                  <p className="text-xs text-slate-400">Belum ada riwayat broadcast.</p>
                ) : (
                  <div className="space-y-2">
                    {broadcastHistory.map((b) => (
                      <div
                        key={b.id}
                        className="flex items-center justify-between p-3 rounded-2xl bg-slate-50 border border-slate-100 text-xs"
                      >
                        <span className="font-bold">{b.title}</span>
                        <span className="text-slate-500 whitespace-nowrap">
                          {b.target} • {formatHariTanggal(b.date, true)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 7. SECURITY, CLOUDFLARE TURNSTILE & AUDIT LOG */}
          {menu === 'settings' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <div className="bg-white rounded-3xl p-5 border-2 border-[#B8E0F6] space-y-4">
                <h3 className="font-extrabold text-base flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5 text-[#0369A1]" />
                  Keamanan Cloudflare Turnstile &amp; Cache
                </h3>

                <div className="p-3.5 rounded-2xl bg-[#FFF9E6] border border-amber-200 space-y-2">
                  <p className="text-xs font-extrabold text-[#1E3A5F]">
                    Aktifkan Cek Keamanan Cloudflare Turnstile di Login Admin
                  </p>
                  <p className="text-[11px] text-slate-600 leading-relaxed">
                    Buka <strong>dash.cloudflare.com → Turnstile → Add Widget</strong>, masukkan domain{' '}
                    <code className="px-1 py-0.5 rounded bg-white border border-amber-200">
                      catatanku-id.pages.dev
                    </code>
                    , lalu tempel <strong>Site Key</strong> di bawah ini:
                  </p>
                  <input
                    type="text"
                    placeholder="Contoh: 0x4AAAAAAA..."
                    value={sysControl.turnstileSiteKey}
                    onChange={(e) =>
                      setSysControl((prev) => ({ ...prev, turnstileSiteKey: e.target.value }))
                    }
                    className="w-full px-3.5 py-2 rounded-2xl bg-white border border-amber-300 text-xs font-mono text-[#1E3A5F]"
                  />
                  <button
                    type="button"
                    disabled={savingControl}
                    onClick={() =>
                      void handleSaveSystemControl(sysControl, 'Update Cloudflare Turnstile Site Key')
                    }
                    className="w-full py-2 rounded-2xl bg-pink-300 hover:bg-pink-400 text-white font-bold text-xs border-2 border-[#1E3A5F] shadow-[0_2px_0_#1E3A5F]"
                  >
                    Simpan Site Key Cloudflare Turnstile
                  </button>
                </div>

                <div className="p-3.5 rounded-2xl bg-[#EBF5FF] border border-[#B8E0F6] space-y-2 text-xs">
                  <p className="font-extrabold text-[#1E3A5F]">Proteksi Hemat Kuota Firestore</p>
                  <ul className="space-y-1 text-[11px] text-slate-600 list-disc pl-4">
                    <li>Snapshot Admin di-cache lokal (JSON) selama 10 menit (pindah tab = 0 read).</li>
                    <li>Config Maintenance/Info memakai static <code>/app-config.json</code> + cache 15 menit.</li>
                    <li>Transaksi user digabung (write coalescing 2,5 detik) + cache baca 5 menit.</li>
                  </ul>
                  <div className="flex gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => void syncAdminSnapshot(true)}
                      className="flex-1 py-2 rounded-xl bg-white border border-[#B8E0F6] text-[#0369A1] font-bold text-xs"
                    >
                      Sinkronkan Ulang
                    </button>
                    <button
                      type="button"
                      onClick={handleExportFullJsonBackup}
                      className="flex-1 py-2 rounded-xl bg-[#1E3A5F] text-white font-bold text-xs"
                    >
                      Unduh Backup JSON
                    </button>
                  </div>
                </div>
              </div>

              <div className="bg-white rounded-3xl p-5 border-2 border-[#B8E0F6] space-y-3">
                <h3 className="font-extrabold text-base">Audit Log Aktivitas Admin</h3>
                {auditLogs.length === 0 ? (
                  <p className="text-xs text-slate-400 py-4">Belum ada log aktivitas tersimpan.</p>
                ) : (
                  <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1">
                    {auditLogs.map((log) => (
                      <div
                        key={log.id}
                        className="p-3 rounded-2xl bg-slate-50 border border-sky-100 text-xs space-y-0.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-extrabold text-[#1E3A5F]">{log.action}</span>
                          <span className="text-[10px] text-slate-400">
                            {log.createdAt
                              ? new Date(log.createdAt).toLocaleString('id-ID')
                              : log.date}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500">{log.detail}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </main>
      </div>

      {/* All-in-One User Inspector Modal */}
      {inspectedUser && !confirmState && !errorMsg && (
        <div
          onClick={() => setInspectedUser(null)}
          className="fixed inset-0 z-50 bg-slate-900/35 flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white w-full max-w-lg max-h-[88vh] flex flex-col overflow-hidden rounded-3xl p-5 border-2 border-[#1E3A5F] shadow-2xl space-y-3 animate-[fadeInUp_0.25s_ease-out]"
          >
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-sky-100 shrink-0">
              <div className="min-w-0">
                <h4 className="font-extrabold text-base truncate">{inspectedUser.name}</h4>
                <p className="text-[11px] text-slate-500 truncate">
                  {inspectedUser.email} • HP: {inspectedUser.phone}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectedUser(null)}
                className="p-1.5 rounded-full bg-slate-100 text-slate-500 shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex gap-1.5 shrink-0">
              {(
                [
                  { id: 'summary', label: `Ringkasan & Dompet (${inspectedUser.wallets.length})` },
                  { id: 'transactions', label: `Transaksi (${inspectedUser.transactions.length})` },
                  {
                    id: 'goals_debts',
                    label: `Target & Utang (${inspectedUser.goals.length + inspectedUser.debts.length})`,
                  },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setInspectorTab(t.id)}
                  className={`px-3 py-1 rounded-full text-[11px] font-bold border ${
                    inspectorTab === t.id
                      ? 'bg-[#1E3A5F] text-white border-[#1E3A5F]'
                      : 'bg-slate-50 text-slate-600 border-slate-200'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto space-y-3 pr-1">
              {inspectorTab === 'summary' && (
                <>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="p-3 rounded-2xl bg-[#EBF5FF] border border-[#B8E0F6]">
                      <p className="text-[10px] font-bold text-[#0369A1]">Total Saldo</p>
                      <p className="text-base font-extrabold tabular-nums">
                        {formatRupiah(inspectedUser.totalBalance)}
                      </p>
                    </div>
                    <div className="p-3 rounded-2xl bg-[#FFF9E6] border border-amber-200">
                      <p className="text-[10px] font-bold text-amber-900">Status Panduan</p>
                      <p className="text-sm font-extrabold">
                        {inspectedUser.tutorialUnderstood ? 'Sudah Mengerti' : 'Belum Centang'}
                      </p>
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <p className="text-xs font-bold text-slate-500">Daftar Dompet</p>
                    {inspectedUser.wallets.length === 0 ? (
                      <p className="text-xs text-slate-400">Belum ada data dompet.</p>
                    ) : (
                      <div className="grid grid-cols-2 gap-2">
                        {inspectedUser.wallets.map((w) => (
                          <div
                            key={w.id}
                            className="p-2.5 rounded-xl bg-slate-50 border border-sky-100 text-xs"
                          >
                            <p className="font-bold">{w.name}</p>
                            <p className="font-extrabold text-[#0369A1] tabular-nums">
                              {formatRupiah(w.balance)}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              )}

              {inspectorTab === 'transactions' && (
                <div className="space-y-1.5">
                  {inspectedUser.transactions.length === 0 ? (
                    <p className="text-xs text-slate-400 text-center py-4">Belum ada transaksi.</p>
                  ) : (
                    inspectedUser.transactions.slice(0, 50).map((tx) => (
                      <div
                        key={tx.id}
                        className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 border border-sky-100 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-bold truncate">{tx.title}</p>
                          <p className="text-[10.5px] text-slate-400">
                            {tx.category} • {tx.date}
                          </p>
                        </div>
                        <span
                          className={`font-extrabold tabular-nums whitespace-nowrap ${
                            tx.type === 'income' ? 'text-emerald-600' : 'text-rose-600'
                          }`}
                        >
                          {tx.type === 'income' ? '+' : '-'}
                          {formatRupiah(tx.amount)}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              )}

              {inspectorTab === 'goals_debts' && (
                <div className="space-y-3 text-xs">
                  <div>
                    <p className="font-bold text-slate-500 mb-1.5">Target Tabungan</p>
                    {inspectedUser.goals.length === 0 ? (
                      <p className="text-slate-400">Belum ada target.</p>
                    ) : (
                      inspectedUser.goals.map((g) => (
                        <div
                          key={g.id}
                          className="p-2.5 rounded-xl bg-[#EBF5FF] border border-[#B8E0F6] mb-1.5 flex justify-between"
                        >
                          <span className="font-bold">{g.name}</span>
                          <span className="tabular-nums">
                            {formatRupiah(g.current)} / {formatRupiah(g.target)}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                  <div>
                    <p className="font-bold text-slate-500 mb-1.5">Utang &amp; Piutang</p>
                    {inspectedUser.debts.length === 0 ? (
                      <p className="text-slate-400">Belum ada utang/piutang.</p>
                    ) : (
                      inspectedUser.debts.map((d) => (
                        <div
                          key={d.id}
                          className="p-2.5 rounded-xl bg-[#FFF0F6] border border-[#FFB7D5] mb-1.5 flex justify-between"
                        >
                          <span className="font-bold">
                            {d.kind === 'receivable' ? 'Piutang' : 'Utang'}: {d.person}
                          </span>
                          <span className="font-extrabold">
                            {d.paid ? 'Lunas' : formatRupiah(d.amount)}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setInspectedUser(null)}
              className="w-full py-2.5 rounded-2xl bg-pink-300 hover:bg-pink-400 text-white font-bold text-xs shrink-0"
            >
              Tutup
            </button>
          </div>
        </div>
      )}

      {confirmState && (
        <ConfirmActionModal
          title={confirmState.title}
          description={confirmState.description}
          onConfirm={confirmState.onConfirm}
          onCancel={() => setConfirmState(null)}
        />
      )}
      {successMsg && <SuccessPopup message={successMsg} onClose={() => setSuccessMsg(null)} />}
      {errorMsg && <ErrorPopupModal message={errorMsg} onClose={() => setErrorMsg(null)} />}
    </div>
  );
}
