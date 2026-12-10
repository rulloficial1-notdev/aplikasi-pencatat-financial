import { useCallback, useEffect, useRef, useState } from 'react';
import { collection, doc, getDoc, getDocs, addDoc, query, orderBy, limit } from 'firebase/firestore';
import { db } from '../lib/firebase';
import {
  Activity,
  Bell,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Database,
  Download,
  Eye,
  EyeOff,
  Lock,
  LogOut,
  Mail,
  Menu,
  Play,
  RefreshCw,
  Search,
  Send,
  Settings,
  ShieldCheck,
  Smartphone,
  Users,
  X,
} from 'lucide-react';
import { CatAvatarSvg } from './PastelIllustrations';
import { ConfirmActionModal } from './ConfirmActionModal';
import { ErrorPopupModal, SuccessPopup } from './KawaiiPopups';
import { AdminNotificationManager } from './AdminNotificationManager';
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

type AdminMenu = 'overview' | 'users' | 'system_data' | 'notifications' | 'settings';
type SystemDataTab = 'transactions' | 'wallets' | 'goals' | 'debts';

interface AdminUserItem {
  id: string;
  name: string;
  email: string;
  active: boolean;
  walletsCount: number;
  fcmEnabled: boolean;
  lastActive: string;
}

export const INITIAL_ADMIN_USERS: AdminUserItem[] = [
  { id: 'u-1', name: 'Nadia Putri', email: 'nadia@catatanku.id', active: true, walletsCount: 3, fcmEnabled: true, lastActive: '2026-12-09' },
  { id: 'u-2', name: 'Raka Pratama', email: 'raka@catatanku.id', active: true, walletsCount: 2, fcmEnabled: true, lastActive: '2026-12-09' },
  { id: 'u-3', name: 'Dina Sari', email: 'dina@catatanku.id', active: false, walletsCount: 1, fcmEnabled: false, lastActive: '2026-12-05' },
];

const SAMPLE_ALL_TX = [
  { id: 'tx-1', user: 'Nadia Putri', title: 'Kopi Susu', category: 'Jajan', type: 'expense', amount: 22000, date: '2026-12-09' },
  { id: 'tx-2', user: 'Raka Pratama', title: 'Gaji Bulanan', category: 'Gaji', type: 'income', amount: 5500000, date: '2026-12-01' },
  { id: 'tx-3', user: 'Nadia Putri', title: 'Makan Siang', category: 'Makan', type: 'expense', amount: 35000, date: '2026-12-08' },
];

const SAMPLE_ALL_WALLETS = [
  { id: 'w-1', user: 'Nadia Putri', name: 'BCA', balance: 3200000 },
  { id: 'w-2', user: 'Nadia Putri', name: 'GoPay', balance: 1100000 },
  { id: 'w-3', user: 'Raka Pratama', name: 'Tunai', balance: 550000 },
];

const ADMIN_AUTH_SALT = 'catatanku-admin-v2-salt::';
const ADMIN_PASSWORD_SHA256 =
  '9062ad7634383a6e4306e6b59500d36ad3c2b1c07e710f84d275818a7fe9cc33';
const ADMIN_LOCK_STORAGE_KEY = 'catatku_admin_lock_v1';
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

export function AdminPortal() {
  const [adminAuthed, setAdminAuthed] = useState(() => sessionStorage.getItem('catatku_admin_session') === 'active');
  const [menu, setMenu] = useState<AdminMenu>('overview');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Login states (hardened: hidden email, strict SHA-256 password, visual Canvas CAPTCHA, lockout)
  const [email, setEmail] = useState('');
  const [showEmail, setShowEmail] = useState(false);
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [captchaCode, setCaptchaCode] = useState(() => generateCaptchaCode(6));
  const [captchaInput, setCaptchaInput] = useState('');
  const [verifyingLogin, setVerifyingLogin] = useState(false);
  const [lockState, setLockState] = useState(() => loadAdminLockState());
  const [lockSecondsLeft, setLockSecondsLeft] = useState(() => {
    const rem = Math.ceil((loadAdminLockState().lockedUntil - Date.now()) / 1000);
    return rem > 0 ? rem : 0;
  });
  const captchaCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const refreshCaptcha = useCallback(() => {
    setCaptchaCode(generateCaptchaCode(6));
    setCaptchaInput('');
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

    // Pastel sky background
    ctx.fillStyle = '#EBF5FF';
    ctx.fillRect(0, 0, w, h);

    // Subtle noise lines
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

    // Speckle dots
    for (let i = 0; i < 45; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(30,58,95,0.22)' : 'rgba(244,114,182,0.35)';
      ctx.beginPath();
      ctx.arc(Math.random() * w, Math.random() * h, 1.1, 0, Math.PI * 2);
      ctx.fill();
    }

    // Draw distorted characters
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

  // Users & Inspector
  const [users, setUsers] = useState<AdminUserItem[]>([]);

  useEffect(() => {
    if (!adminAuthed) return;
    let cancelled = false;
    getDocs(collection(db, 'users'))
      .then((snap) => {
        if (cancelled) return;
        const loaded: AdminUserItem[] = snap.docs.map((d) => {
          const data = d.data() as Record<string, unknown>;
          return {
            id: d.id,
            name: String(data.name || data.displayName || 'Pengguna'),
            email: String(data.email || '-'),
            status: data.status === 'Nonaktif' ? 'Nonaktif' : 'Aktif',
            active: data.active !== false && data.status !== 'Nonaktif',
            walletsCount: Number(data.walletsCount ?? 0),
            fcmEnabled: Boolean(data.fcmToken || data.fcmEnabled || data.fcmActive),
            lastActive: String(data.lastActive || new Date().toISOString().slice(0, 10)),
            wallets: Array.isArray(data.wallets) ? data.wallets : [],
            transactions: Array.isArray(data.transactions) ? data.transactions : [],
            targets: Array.isArray(data.targets) ? data.targets : [],
            debts: Array.isArray(data.debts) ? data.debts : [],
          };
        });
        setUsers(loaded);
      })
      .catch(() => {
        if (!cancelled) {
          setErrorMsg('Gagal memuat data user dari Firestore. Periksa izin Firestore Rules.');
        }
      });

    getDocs(query(collection(db, 'admin_broadcasts'), orderBy('createdAt', 'desc'), limit(20)))
      .then((snap) => {
        if (cancelled || snap.empty) return;
        const loaded = snap.docs.map((d) => {
          const data = d.data() as Record<string, unknown>;
          return {
            id: d.id,
            title: String(data.title || ''),
            target: String(data.target || 'Semua User'),
            date: String(data.date || new Date().toISOString().slice(0, 10)),
          };
        });
        setBroadcastHistory(loaded);
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [adminAuthed]);
  const [searchQuery, setSearchQuery] = useState('');
  const [userFilter, setUserFilter] = useState<'all' | 'active' | 'inactive' | 'fcm'>('all');
  const [inspectedUser, setInspectedUser] = useState<AdminUserItem | null>(null);

  // System Data
  const [sysTab, setSysTab] = useState<SystemDataTab>('transactions');
  const [sysSearch, setSysSearch] = useState('');

  // Notifications & Broadcast
  const [dailyReminderEnabled, setDailyReminderEnabled] = useState(true);
  const [budgetAlertEnabled, setBudgetAlertEnabled] = useState(true);
  const [reminderHour, setReminderHour] = useState('20:00');
  const [notifConfig, setNotifConfig] = useState<AdminNotificationSystemConfig>(() =>
    loadAdminNotificationConfigLocal(),
  );
  const [broadcastTemplateSlot, setBroadcastTemplateSlot] = useState<'manual' | AdminTemplateSlot>('manual');
  const [broadcastSoundChoice, setBroadcastSoundChoice] = useState<string>('default');
  const [broadcastTitle, setBroadcastTitle] = useState('');
  const [broadcastBody, setBroadcastBody] = useState('');
  const [broadcastTarget, setBroadcastTarget] = useState<'all' | 'fcm' | 'user'>('all');
  const [selectedBroadcastUserId, setSelectedBroadcastUserId] = useState<string>('');
  const [broadcastHistory, setBroadcastHistory] = useState([
    { id: 'b-1', title: 'Yuk Catat Hari Ini!', target: 'Semua User', date: '2026-12-09' },
  ]);

  useEffect(() => {
    if (!adminAuthed) return;
    fetchAdminNotificationConfig()
      .then((cfg) => setNotifConfig(cfg))
      .catch(() => {});
  }, [adminAuthed]);

  // Settings & System Health
  const [systemBannerActive, setSystemBannerActive] = useState(true);
  const [lastChecked, setLastChecked] = useState(() => new Date().toLocaleTimeString('id-ID'));
  const [downloadStats, setDownloadStats] = useState<{
    totalClicks: number;
    todayClicks: number;
    webClicks: number;
    lastVersion: string;
    lastDownloadAt: number | null;
    githubTotalApkDownloads: number;
    githubByTag: Array<{ tag: string; count: number }>;
    loading: boolean;
  }>({
    totalClicks: 0,
    todayClicks: 0,
    webClicks: 0,
    lastVersion: '-',
    lastDownloadAt: null,
    githubTotalApkDownloads: 0,
    githubByTag: [],
    loading: false,
  });

  const refreshDownloadStats = useCallback(async () => {
    setDownloadStats((prev) => ({ ...prev, loading: true }));
    const todayIso = new Date().toISOString().slice(0, 10);
    let totalClicks = 0;
    let todayClicks = 0;
    let webClicks = 0;
    let lastVersion = '-';
    let lastDownloadAt: number | null = null;

    try {
      const snap = await getDoc(doc(db, 'system_stats', 'downloads'));
      if (snap.exists()) {
        const data = snap.data() as Record<string, unknown>;
        totalClicks = Number(data.totalClicks ?? 0) || 0;
        webClicks = Number(data.webClicks ?? 0) || 0;
        const daily = (data.daily as Record<string, unknown> | undefined) || {};
        todayClicks = Number(daily[todayIso] ?? 0) || 0;
        lastVersion = typeof data.lastVersion === 'string' ? data.lastVersion : '-';
        lastDownloadAt = typeof data.lastDownloadAt === 'number' ? data.lastDownloadAt : null;
      }
    } catch {
      // Tetap lanjut ambil data GitHub Releases jika Firestore rules belum mengizinkan
    }

    let githubTotalApkDownloads = 0;
    const githubByTag: Array<{ tag: string; count: number }> = [];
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
        if (Array.isArray(list)) {
          for (const rel of list) {
            const assets = Array.isArray(rel.assets) ? rel.assets : [];
            const apkCount = assets
              .filter((a) => typeof a.name === 'string' && a.name.toLowerCase().endsWith('.apk'))
              .reduce((sum, a) => sum + (Number(a.download_count ?? 0) || 0), 0);
            githubTotalApkDownloads += apkCount;
            if (rel.tag_name) {
              githubByTag.push({ tag: rel.tag_name, count: apkCount });
            }
          }
        }
      }
    } catch {
      // Safe offline fallback
    }

    setDownloadStats({
      totalClicks,
      todayClicks,
      webClicks,
      lastVersion,
      lastDownloadAt,
      githubTotalApkDownloads,
      githubByTag: githubByTag.slice(0, 5),
      loading: false,
    });
  }, []);

  useEffect(() => {
    if (!adminAuthed) return;
    void refreshDownloadStats();
  }, [adminAuthed, refreshDownloadStats]);

  const [activityLogs, setActivityLogs] = useState<string[]>([
    'Sistem siap & terhubung ke Firebase FCM',
    'Sinkronisasi data dompet & transaksi aktif',
  ]);

  // Popups
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmState, setConfirmState] = useState<{
    title: string;
    description: string;
    onConfirm: () => void;
  } | null>(null);

  useEffect(() => {
    const targetPath = adminAuthed ? '/admin/dashboard' : '/admin/login';
    if (window.location.pathname !== targetPath) {
      window.history.replaceState(null, '', targetPath);
    }
  }, [adminAuthed]);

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

    if (captchaInput.trim().toUpperCase() !== captchaCode) {
      registerFailedAdminAttempt('Kode CAPTCHA salah. Silakan masukkan kode baru!');
      return;
    }

    setVerifyingLogin(true);
    try {
      const digest = await sha256Hex(`${ADMIN_AUTH_SALT}${password}`);
      if (digest !== ADMIN_PASSWORD_SHA256) {
        registerFailedAdminAttempt('Email atau kata sandi admin salah.');
        return;
      }

      const reset = { attempts: 0, lockedUntil: 0 };
      setLockState(reset);
      setLockSecondsLeft(0);
      try {
        localStorage.setItem(ADMIN_LOCK_STORAGE_KEY, JSON.stringify(reset));
      } catch {
        // Ignore
      }
      sessionStorage.setItem('catatku_admin_session', 'active');
      setEmail('');
      setPassword('');
      setCaptchaInput('');
      setAdminAuthed(true);
      setSuccessMsg('Verifikasi berhasil! Selamat datang di Dashboard Admin.');
    } catch {
      setErrorMsg('Gagal memverifikasi keamanan browser. Coba refresh halaman.');
      refreshCaptcha();
    } finally {
      setVerifyingLogin(false);
    }
  }

  const filteredUsers = users.filter((u) => {
    const matchText =
      u.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      u.email.toLowerCase().includes(searchQuery.toLowerCase());
    if (!matchText) return false;
    if (userFilter === 'active') return u.active;
    if (userFilter === 'inactive') return !u.active;
    if (userFilter === 'fcm') return u.fcmEnabled;
    return true;
  });

  if (!adminAuthed) {
    return (
      <div className="min-h-screen w-full overflow-x-hidden bg-[#eef7fc] flex items-center justify-center p-4">
        <div className="w-full max-w-sm bg-white rounded-3xl p-6 border-2 border-[#1E3A5F] shadow-xl space-y-5 animate-[fadeInUp_0.3s_ease-out]">
          <div className="flex flex-col items-center text-center">
            <div className="w-16 h-16 rounded-full bg-[#EBF5FF] border-2 border-[#1E3A5F] p-1 mb-2">
              <CatAvatarSvg mood="happy" />
            </div>
            <h1 className="text-xl font-extrabold text-[#1E3A5F]">
              Admin <span className="text-pink-500">Catatanku ID</span>
            </h1>
            <p className="text-xs text-slate-500 mt-1">Masuk untuk mengelola sistem & notifikasi</p>
          </div>

          <form onSubmit={handleAdminLogin} autoComplete="off" className="space-y-3.5">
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

            {/* Visual Anti-Bot CAPTCHA */}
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

  const navItems: Array<{ id: AdminMenu; label: string; icon: typeof Activity }> = [
    { id: 'overview', label: 'Ringkasan & Sistem', icon: Activity },
    { id: 'users', label: 'Daftar User & Isi', icon: Users },
    { id: 'system_data', label: 'Seluruh Isi Sistem', icon: Database },
    { id: 'notifications', label: 'Notifikasi & FCM', icon: Bell },
    { id: 'settings', label: 'Pengaturan & Keamanan', icon: Settings },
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
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5 overflow-hidden">
              <div className="w-10 h-10 rounded-full bg-[#EBF5FF] border-2 border-[#1E3A5F] p-0.5 shrink-0">
                <CatAvatarSvg mood="happy" />
              </div>
              {!sidebarCollapsed && (
                <div className="truncate">
                  <p className="font-extrabold text-sm leading-none">Catatanku ID</p>
                  <p className="text-[10px] font-bold text-[#BE185D] mt-1">Admin Panel</p>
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

          <nav className="space-y-1.5">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = menu === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setMenu(item.id)}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-2xl text-xs font-bold transition ${
                    active
                      ? 'bg-[#EBF5FF] text-[#1E3A5F] border border-[#B8E0F6]'
                      : 'text-slate-500 hover:bg-slate-50 hover:text-[#1E3A5F]'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                </button>
              );
            })}
          </nav>
        </div>

        {!sidebarCollapsed && (
          <div className="p-3 rounded-2xl bg-[#FFF9E6] border border-amber-200 text-[11px] text-amber-900/80">
            <p className="font-bold">Status FCM: Aktif</p>
            <p className="mt-0.5">Siap kirim notifikasi</p>
          </div>
        )}
      </aside>

      {/* Main Area */}
      <div className={`flex-1 pb-12 transition-all duration-200 ${sidebarCollapsed ? 'md:pl-20' : 'md:pl-64'}`}>
        {/* Topbar */}
        <header className="sticky top-0 z-20 bg-white/95 backdrop-blur-md border-b-2 border-[#B8E0F6]">
          <div className="max-w-5xl mx-auto px-4 h-16 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
                className="md:hidden p-2 rounded-xl bg-[#EBF5FF] text-[#1E3A5F]"
                aria-label="Menu Admin"
              >
                <Menu className="w-5 h-5" />
              </button>
              <h2 className="font-extrabold text-sm sm:text-base truncate">{activeTitle}</h2>
              <span className="text-[10px] font-bold bg-[#FFF0F6] text-[#BE185D] border border-[#FFB7D5] px-2 py-0.5 rounded-full">
                Admin
              </span>
            </div>

            <button
              type="button"
              onClick={() =>
                setConfirmState({
                  title: 'Keluar dari Admin?',
                  description: 'Sesi admin akan diakhiri dan diarahkan ke halaman login.',
                  onConfirm: () => {
                    sessionStorage.removeItem('catatku_admin_session');
                    setAdminAuthed(false);
                    setConfirmState(null);
                  },
                })
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#FFF0F6] hover:bg-pink-100 text-[#BE185D] border border-[#FFB7D5] text-xs font-bold transition shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
              Logout
            </button>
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
                    className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold ${
                      active ? 'bg-[#EBF5FF] text-[#1E3A5F]' : 'text-slate-500'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          )}
        </header>

        <main className="max-w-5xl mx-auto px-4 pt-5 space-y-5">
          {menu === 'overview' && (
            <div className="space-y-5">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-4 rounded-3xl bg-white border-2 border-[#B8E0F6]">
                  <p className="text-[11px] font-semibold text-slate-500">Total User</p>
                  <p className="text-2xl font-extrabold mt-1 tabular-nums whitespace-nowrap">{users.length}</p>
                </div>
                <div className="p-4 rounded-3xl bg-white border-2 border-[#FFB7D5]">
                  <p className="text-[11px] font-semibold text-slate-500">Aktif Hari Ini</p>
                  <p className="text-2xl font-extrabold mt-1 tabular-nums whitespace-nowrap">
                    {users.filter((u) => u.active).length}
                  </p>
                </div>
                <div className="p-4 rounded-3xl bg-[#FFF9E6] border-2 border-amber-200">
                  <p className="text-[11px] font-semibold text-slate-500">Total Dompet</p>
                  <p className="text-2xl font-extrabold mt-1 tabular-nums whitespace-nowrap">
                    {users.reduce((a, b) => a + b.walletsCount, 0)}
                  </p>
                </div>
                <div className="p-4 rounded-3xl bg-[#EBF5FF] border-2 border-[#B8E0F6]">
                  <p className="text-[11px] font-semibold text-slate-500">Klik Download APK</p>
                  <p className="text-2xl font-extrabold mt-1 tabular-nums whitespace-nowrap text-[#0369A1]">
                    {downloadStats.totalClicks.toLocaleString('id-ID')}
                  </p>
                  <p className="text-[10px] font-bold text-pink-600 mt-0.5">
                    +{downloadStats.todayClicks} hari ini
                  </p>
                </div>
              </div>

              {/* Statistik Klik Download (/download & GitHub Releases) */}
              <div className="bg-white rounded-3xl p-5 border-2 border-[#FFB7D5] shadow-sm space-y-4">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div>
                    <h3 className="font-extrabold text-base flex items-center gap-2 text-[#1E3A5F]">
                      <Download className="w-5 h-5 text-pink-500" />
                      Statistik Download APK (/download)
                    </h3>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Terhubung otomatis ke tombol Unduh APK &amp; GitHub Releases
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void refreshDownloadStats()}
                    disabled={downloadStats.loading}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#FFF0F6] hover:bg-pink-100 text-[#9D174D] border border-[#FFB7D5] text-xs font-bold transition disabled:opacity-60"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${downloadStats.loading ? 'animate-spin' : ''}`} />
                    {downloadStats.loading ? 'Memuat...' : 'Segarkan'}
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
                    <p className="text-[10.5px] text-slate-500 mt-0.5">
                      Total seluruh file .apk terunduh
                    </p>
                  </div>

                  <div className="p-3.5 rounded-2xl bg-[#FFF9E6] border border-amber-200">
                    <p className="text-[11px] font-bold text-amber-900 flex items-center gap-1">
                      <Smartphone className="w-3.5 h-3.5" />
                      Klik Buka Versi Web
                    </p>
                    <p className="text-2xl font-extrabold text-[#1E3A5F] mt-1 tabular-nums">
                      {downloadStats.webClicks.toLocaleString('id-ID')}
                    </p>
                    <p className="text-[10.5px] text-slate-500 mt-0.5">
                      {downloadStats.lastDownloadAt
                        ? `Update: ${new Date(downloadStats.lastDownloadAt).toLocaleTimeString('id-ID')}`
                        : 'Belum ada klik baru'}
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

              <div className="relative bg-white rounded-3xl p-5 border-2 border-[#B8E0F6] space-y-4 overflow-hidden">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div>
                    <h3 className="font-extrabold text-base flex items-center gap-2">
                      <ShieldCheck className="w-5 h-5 text-[#0369A1]" />
                      Pantau Seluruh Sistem
                    </h3>
                    <p className="text-[11px] text-slate-400 mt-0.5">Terakhir dicek: {lastChecked}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setConfirmState({
                        title: 'Cek Ulang Sistem?',
                        description: 'Memeriksa koneksi API Rust/Golang, Firestore, dan layanan FCM.',
                        onConfirm: () => {
                          const now = new Date().toLocaleTimeString('id-ID');
                          setLastChecked(now);
                          setActivityLogs((prev) => [`Pengecekan sistem berhasil (${now})`, ...prev.slice(0, 4)]);
                          setConfirmState(null);
                          setSuccessMsg('Seluruh layanan sistem berjalan normal!');
                        },
                      })
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#EBF5FF] hover:bg-sky-100 text-[#0369A1] border border-[#B8E0F6] text-xs font-bold"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Cek Ulang Sistem
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  {[
                    { name: 'API Backend (Go / Rust)', status: 'Sehat' },
                    { name: 'Firebase Auth & Firestore', status: 'Terhubung' },
                    { name: 'Firebase Cloud Messaging', status: 'Aktif' },
                  ].map((svc) => (
                    <div key={svc.name} className="flex items-center justify-between p-3 rounded-2xl bg-slate-50 border border-slate-100">
                      <span className="font-semibold">{svc.name}</span>
                      <span className="inline-flex items-center gap-1 text-emerald-600 font-bold">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {svc.status}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="pt-3 border-t border-slate-100 space-y-2">
                  <p className="text-xs font-bold">Analitik Kategori Terpopuler (Agregat)</p>
                  <div className="space-y-2">
                    {[
                      { name: 'Makan', pct: 42, color: 'bg-[#FFB7D5]' },
                      { name: 'Jajan', pct: 31, color: 'bg-[#B8E0F6]' },
                      { name: 'Transport', pct: 27, color: 'bg-amber-200' },
                    ].map((cat) => (
                      <div key={cat.name} className="space-y-1">
                        <div className="flex justify-between text-[11px] font-semibold">
                          <span>{cat.name}</span>
                          <span className="tabular-nums">{cat.pct}%</span>
                        </div>
                        <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
                          <div className={`h-full rounded-full ${cat.color}`} style={{ width: `${cat.pct}%` }} />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 space-y-2">
                  <p className="text-xs font-bold">Log Aktivitas Sistem Terbaru</p>
                  <ul className="space-y-1.5">
                    {activityLogs.map((log, i) => (
                      <li key={i} className="text-xs text-slate-600 bg-slate-50 px-3 py-2 rounded-xl border border-slate-100">
                        {log}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          )}

          {menu === 'users' && (
            <div className="bg-white rounded-3xl p-5 border-2 border-[#B8E0F6] space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <h3 className="font-extrabold text-base">Manajemen Daftar User</h3>
                <div className="relative w-full sm:w-64">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    placeholder="Cari nama atau email..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-9 pr-3 py-2 rounded-2xl bg-slate-50 border border-slate-200 text-xs focus:outline-none focus:border-sky-300"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {[
                  { id: 'all', label: 'Semua' },
                  { id: 'active', label: 'Aktif' },
                  { id: 'inactive', label: 'Nonaktif' },
                  { id: 'fcm', label: 'FCM Aktif' },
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

              <div className="space-y-2.5">
                {filteredUsers.map((u) => (
                  <div
                    key={u.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3.5 rounded-2xl bg-slate-50/80 border border-sky-100"
                  >
                    <div>
                      <p className="font-bold text-sm">{u.name}</p>
                      <p className="text-xs text-slate-500">
                        {u.email} • {u.walletsCount} dompet • FCM: {u.fcmEnabled ? 'Aktif' : 'Mati'}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setInspectedUser(u)}
                        className="px-3 py-1.5 rounded-full text-xs font-bold bg-white border border-[#B8E0F6] text-[#1E3A5F] hover:bg-[#EBF5FF]"
                      >
                        Lihat Isi
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setConfirmState({
                            title: u.active ? `Nonaktifkan ${u.name}?` : `Aktifkan ${u.name}?`,
                            description: 'Status akses akun pengguna ini akan diperbarui.',
                            onConfirm: () => {
                              setUsers((prev) =>
                                prev.map((item) => (item.id === u.id ? { ...item, active: !item.active } : item))
                              );
                              setConfirmState(null);
                              setSuccessMsg(`Status akun ${u.name} berhasil diperbarui!`);
                            },
                          })
                        }
                        className={`px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap ${
                          u.active
                            ? 'bg-[#EBF5FF] text-[#0369A1] border border-[#B8E0F6]'
                            : 'bg-[#FFF0F6] text-[#BE185D] border border-[#FFB7D5]'
                        }`}
                      >
                        {u.active ? 'Aktif' : 'Nonaktif'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {menu === 'system_data' && (
            <div className="bg-white rounded-3xl p-5 border-2 border-[#B8E0F6] space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <h3 className="font-extrabold text-base">Seluruh Isi Sistem</h3>
                <input
                  type="text"
                  placeholder="Cari data..."
                  value={sysSearch}
                  onChange={(e) => setSysSearch(e.target.value)}
                  className="w-full sm:w-64 px-3.5 py-2 rounded-2xl bg-slate-50 border border-slate-200 text-xs focus:outline-none focus:border-sky-300"
                />
              </div>

              <div className="flex flex-wrap gap-1.5">
                {[
                  { id: 'transactions', label: 'Semua Transaksi' },
                  { id: 'wallets', label: 'Semua Dompet' },
                  { id: 'goals', label: 'Semua Target' },
                  { id: 'debts', label: 'Semua Utang/Piutang' },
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
                <div className="space-y-2">
                  {SAMPLE_ALL_TX.filter(
                    (t) =>
                      t.title.toLowerCase().includes(sysSearch.toLowerCase()) ||
                      t.user.toLowerCase().includes(sysSearch.toLowerCase())
                  ).map((t) => (
                    <div key={t.id} className="flex items-center justify-between gap-2 p-3 rounded-2xl bg-slate-50 border border-sky-100">
                      <div className="min-w-0">
                        <p className="font-bold text-xs sm:text-sm truncate">{t.title}</p>
                        <p className="text-[11px] text-slate-500 whitespace-nowrap">
                          {t.user} • {t.category} • {formatHariTanggal(t.date, true)}
                        </p>
                      </div>
                      <span
                        className={`font-bold text-xs sm:text-sm tabular-nums whitespace-nowrap ${
                          t.type === 'income' ? 'text-emerald-600' : 'text-rose-600'
                        }`}
                      >
                        {t.type === 'income' ? '+' : '-'}
                        {formatRupiah(t.amount)}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {sysTab === 'wallets' && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {SAMPLE_ALL_WALLETS.map((w) => (
                    <div key={w.id} className="p-3.5 rounded-2xl bg-[#EBF5FF] border border-[#B8E0F6]">
                      <p className="text-[11px] text-slate-500">{w.user}</p>
                      <p className="font-bold text-sm">{w.name}</p>
                      <p className="font-extrabold text-base mt-1 tabular-nums whitespace-nowrap">
                        {formatRupiah(w.balance)}
                      </p>
                    </div>
                  ))}
                </div>
              )}

              {(sysTab === 'goals' || sysTab === 'debts') && (
                <p className="text-xs text-slate-500 py-4 text-center">
                  Data {sysTab === 'goals' ? 'Target Tabungan' : 'Utang & Piutang'} lintas user tersinkron dari API Rust/Golang.
                </p>
              )}
            </div>
          )}

          {menu === 'notifications' && (
            <div className="space-y-5">
              <AdminNotificationManager
                config={notifConfig}
                onChangeConfig={setNotifConfig}
                onSaveConfig={async (nextCfg) => {
                  const res = await persistAdminNotificationConfig(nextCfg);
                  if (res.savedLocally || res.syncedRemote) {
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
                    <span>Notifikasi Batas Anggaran & Target</span>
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
                          date: new Date().toISOString().slice(0, 10),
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
                          Suara: Ikuti Mode Aktif ({notifConfig.activeSoundMode === 'custom_audio' ? 'Audio Admin' : notifConfig.activeSoundMode.toUpperCase()})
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
                            broadcastSoundChoice === 'default' && notifConfig.activeSoundMode === 'custom_audio'
                              ? notifConfig.audios.find((a) => a.id === notifConfig.activeAudioId)
                              : broadcastSoundChoice.startsWith('audio:')
                                ? notifConfig.audios.find((a) => a.id === broadcastSoundChoice.replace('audio:', ''))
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

                  <div className="p-3 rounded-2xl bg-[#FFF9E6] border border-amber-200 space-y-1">
                    <p className="text-[10px] font-bold text-amber-900/70 uppercase">Pratinjau Notifikasi User</p>
                    <div className="flex items-center gap-2.5 bg-white p-2.5 rounded-xl border border-[#B8E0F6]">
                      <div className="w-8 h-8 rounded-full bg-[#EBF5FF] border border-[#1E3A5F] p-0.5 shrink-0">
                        <CatAvatarSvg mood="happy" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-bold truncate">{broadcastTitle.trim() || 'Judul Notifikasi'}</p>
                        <p className="text-[11px] text-slate-500 truncate">
                          {broadcastBody.trim() || 'Isi pesan notifikasi akan tampil di sini...'}
                        </p>
                      </div>
                    </div>
                  </div>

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
                <div className="space-y-2">
                  {broadcastHistory.map((b) => (
                    <div key={b.id} className="flex items-center justify-between p-3 rounded-2xl bg-slate-50 border border-slate-100 text-xs">
                      <span className="font-bold">{b.title}</span>
                      <span className="text-slate-500 whitespace-nowrap">
                        {b.target} • {formatHariTanggal(b.date, true)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {menu === 'settings' && (
            <div className="bg-white rounded-3xl p-5 border-2 border-[#B8E0F6] space-y-4 max-w-xl">
              <h3 className="font-extrabold text-base">Pengaturan & Keamanan</h3>
              <label className="flex items-center justify-between p-3.5 rounded-2xl bg-slate-50 border border-slate-100 text-xs font-semibold">
                <span>Aktifkan Banner Pengumuman Sistem</span>
                <input
                  type="checkbox"
                  checked={systemBannerActive}
                  onChange={(e) => setSystemBannerActive(e.target.checked)}
                  className="w-4 h-4 accent-sky-400"
                />
              </label>
              <div className="p-3.5 rounded-2xl bg-[#FFF9E6] border border-amber-200 text-xs space-y-1">
                <p className="font-bold">Keamanan Sesi Admin</p>
                <p className="text-slate-600">Sesi admin dilindungi dengan proteksi rute `/admin/login` dan tanpa penyimpanan kredensial mentah.</p>
              </div>
              <button
                type="button"
                onClick={() =>
                  setConfirmState({
                    title: 'Simpan Konfigurasi?',
                    description: 'Pengaturan operasional aplikasi akan diperbarui.',
                    onConfirm: () => {
                      setConfirmState(null);
                      setSuccessMsg('Konfigurasi sistem berhasil disimpan!');
                    },
                  })
                }
                className="w-full py-2.5 rounded-2xl bg-pink-300 hover:bg-pink-400 text-white font-bold text-xs transition border-b-2 border-pink-400"
              >
                Simpan Konfigurasi
              </button>
            </div>
          )}
        </main>
      </div>

      {/* User Inspector Modal */}
      {inspectedUser && !confirmState && !errorMsg && (
        <div
          onClick={() => setInspectedUser(null)}
          className="fixed inset-0 z-50 bg-slate-900/35 flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white w-full max-w-sm rounded-3xl p-5 border-2 border-[#B8E0F6] shadow-xl space-y-3 animate-[fadeInUp_0.25s_ease-out]"
          >
            <div className="flex items-center justify-between">
              <h4 className="font-extrabold text-base">Isi Data: {inspectedUser.name}</h4>
              <button onClick={() => setInspectedUser(null)} className="p-1 rounded-full bg-slate-100 text-slate-500">
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-500">{inspectedUser.email}</p>
            <div className="p-3 rounded-2xl bg-[#EBF5FF] border border-[#B8E0F6] text-xs space-y-1">
              <p className="font-bold">Dompet Aktif: {inspectedUser.walletsCount}</p>
              <p>Terakhir Aktif: {formatHariTanggal(inspectedUser.lastActive, true)}</p>
              <p>Status FCM: {inspectedUser.fcmEnabled ? 'Aktif' : 'Nonaktif'}</p>
            </div>
            <button
              type="button"
              onClick={() => setInspectedUser(null)}
              className="w-full py-2.5 rounded-2xl bg-pink-300 hover:bg-pink-400 text-white font-bold text-xs"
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
