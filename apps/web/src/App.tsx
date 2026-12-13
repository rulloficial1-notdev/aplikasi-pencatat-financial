import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  Award,
  Bell,
  Briefcase,
  Calculator,
  Camera,
  Check,
  ChevronDown,
  Coffee,
  Download,
  Eye,
  EyeOff,
  Fingerprint,
  Flame,
  HelpCircle,
  Home,
  Image as ImageIcon,
  Lock,
  Megaphone,
  MessageSquarePlus,
  Moon,
  Palette,
  Pencil,
  PieChart,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  Sparkles,
  Sun,
  Tag,
  Target,
  Trash2,
  User as UserIcon,
  Users,
  Utensils,
  Volume2,
  VolumeX,
  Wallet as WalletIcon,
  Wrench,
  X,
  Bike,
  CheckCircle2,
  Gamepad2,
  LogOut,
  ShoppingBag,
  TrendingUp,
  TrendingDown,
} from 'lucide-react';
import { deleteUser, onAuthStateChanged, signOut, type User } from 'firebase/auth';
import { doc, getDoc, onSnapshot, setDoc } from 'firebase/firestore';
import { db } from './lib/firebase';
import { auth } from './lib/firebase';
import {
  isSoundMuted,
  playCuteClickSound,
  playDingSound,
  setSoundMuted as persistSoundMuted,
} from './lib/sound';
import {
  buildNotificationContent,
  isNativeCapacitor,
  listenForegroundMessages,
  loadNotificationPreferences,
  requestNotificationPermission,
  saveNotificationPreferences,
  scheduleDailyLocalNotifications,
  scheduleFinancialEventAlarms,
  sendTestNotification,
  syncAdminNotificationConfig,
  triggerActivityDeviceNotification,
  triggerInboxDeviceNotification,
  type ActivityNotificationKind,
  type FinancialSummarySnapshot,
  type NotificationPreferences,
  type NotificationRouteTarget,
} from './lib/notifications';
import { NotificationSettingsModal } from './components/NotificationSettingsModal';
import { apiClient } from './lib/apiClient';
import { createWalletApi, updateWalletBalanceApi } from './lib/walletApi';
import {
  applyTransactionToWallets,
  createEmptyFinanceSnapshot,
  flushPendingFinanceWrite,
  hydrateFinanceSnapshot,
  loadLocalFinanceSnapshot,
  persistFinanceSnapshot,
  subscribeFinanceSnapshot,
  wipeUserAccountCloudData,
} from './lib/financeSync';
import {
  advanceRecurringDate,
  applyPartialDebtPayment,
  computeMonthlyBudgetSpend,
  computeSplitBill,
  computeStreakAndBadges,
  computeUnlockedBalance,
  convertForeignToIdr,
  evaluateQuickCalculator,
  filterTransactions,
  FOREIGN_CURRENCY_RATES,
  getCurrentMonthKey,
  maskMoneyDisplay,
  parseBankNotificationText,
  processDueRecurringRules,
  validateBackupPayload,
  validateBudgetUsage,
  type ForeignCurrencyCode,
  type ParsedBankDraft,
} from './lib/financeMath';
import {
  clearUserPin,
  consumePendingNativeBankNotifications,
  consumePendingShortcutAction,
  hasPinConfigured,
  isBankNotificationListenerEnabled,
  isBiometricEnabled,
  isNativeBiometricAvailable,
  listenAppShortcuts,
  openBankNotificationListenerSettings,
  saveUserPin,
  setBiometricEnabled,
  updateHomeScreenWidget,
} from './lib/pinLock';
import {
  addSharedBookEntry,
  createSharedBook,
  getSavedSharedBookId,
  joinSharedBookByCode,
  removeSharedBookEntry,
  setSavedSharedBookId,
  subscribeSharedBook,
  type SharedBookDoc,
} from './lib/sharedBook';
import { exportTransactionsFile, type ExportFormat } from './lib/exportFiles';
import { parseCsvTransactions } from './lib/exportBuilders';
import {
  fetchSystemControl,
  fetchUserInbox,
  getLastNotifiedInboxAt,
  getUnreadInboxCount,
  loadSystemControlLocal,
  markInboxNotifiedAt,
  submitUserFeedback,
  subscribeSystemControl,
  SYSTEM_CONTROL_STORAGE_KEY,
  type SystemControlConfig,
} from './lib/systemControl';
import { AuthScreen } from './components/AuthScreen';
import {
  CatAvatarSvg,
  CatCoinMascotSvg,
  CatMaintenanceSvg,
  CatQuestionNotebookSvg,
  SleepingWalletSvg,
} from './components/PastelIllustrations';
import { TutorialModal } from './components/TutorialModal';
import { ConfirmActionModal } from './components/ConfirmActionModal';
import { ErrorPopupModal, SuccessPopup } from './components/KawaiiPopups';
import { DashboardSkeleton } from './components/DashboardSkeleton';
import { WelcomeUserModal } from './components/WelcomeUserModal';
import { UpdateCheckerModal } from './components/UpdateCheckerModal';
import { DonationQrisModal } from './components/DonationQrisModal';
import { WalletSelect } from './components/WalletSelect';
import {
  ReceiptScanModal,
  type ReceiptScanSingleDraft,
  type ReceiptScanSplitDraft,
} from './components/ReceiptScanModal';
import { ReportsTab } from './components/ReportsTab';
import { WalletsTab } from './components/WalletsTab';
import { GoalsTab } from './components/GoalsTab';
import { PinLockScreen } from './components/PinLockScreen';
import { installGlobalErrorReporters, reportAppError } from './lib/errorReporter';
import { consumeNativeCrash } from './lib/pinLock';
import { RecurringSection } from './components/RecurringSection';
import { SharedBookModal } from './components/SharedBookModal';
import {
  formatHariTanggal,
  formatNominalInput,
  formatRupiah,
  INITIAL_BUDGETS,
  INITIAL_GOALS,
  INITIAL_WALLETS,
  parseNominal,
  QUICK_TEMPLATES,
} from './data/initialData';
import type {
  CustomCategoriesConfig,
  DebtItem,
  QuickTemplate,
  RecurringRule,
  SavingsGoal,
  ThemeAccentPalette,
  Transaction,
  TransactionType,
  Wallet,
} from './types/finance';

const AdminPortal = lazy(() =>
  import('./components/AdminPortal').then((m) => ({ default: m.AdminPortal })),
);
const DownloadPage = lazy(() =>
  import('./components/DownloadPage').then((m) => ({ default: m.DownloadPage })),
);
const RemotionLoadingScreen = lazy(() =>
  import('./components/RemotionLoadingScreen').then((m) => ({ default: m.RemotionLoadingScreen })),
);

function RouteLoadingFallback() {
  return (
    <div className="min-h-screen w-full bg-[#eef7fc] flex items-center justify-center p-6">
      <div className="rounded-3xl bg-white px-6 py-5 border-2 border-[#B8E0F6] shadow-sm text-center space-y-2">
        <div className="w-8 h-8 mx-auto rounded-full border-4 border-[#B8E0F6] border-t-pink-300 animate-spin" />
        <p className="text-xs font-bold text-[#1E3A5F]">Memuat Catatanku ID...</p>
      </div>
    </div>
  );
}

type Tab = 'home' | 'reports' | 'wallets' | 'goals';

export function App() {
  if (window.location.pathname.startsWith('/admin')) {
    return (
      <Suspense fallback={<RouteLoadingFallback />}>
        <AdminPortal />
      </Suspense>
    );
  }
  if (window.location.pathname.startsWith('/download')) {
    return (
      <Suspense fallback={<RouteLoadingFallback />}>
        <DownloadPage />
      </Suspense>
    );
  }

  const [user, setUser] = useState<User | null>(null);
  const [guestMode, setGuestMode] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [enteringApp, setEnteringApp] = useState(false);
  const [systemControl, setSystemControl] = useState<SystemControlConfig>(() =>
    loadSystemControlLocal(),
  );
  const [showAnnouncement, setShowAnnouncement] = useState(true);
  const [accountBlocked, setAccountBlocked] = useState(false);
  const [feedbackModalOpen, setFeedbackModalOpen] = useState(false);
  const [feedbackCategory, setFeedbackCategory] = useState<'saran' | 'bug' | 'pertanyaan'>('saran');
  const [feedbackText, setFeedbackText] = useState('');
  const [sendingFeedback, setSendingFeedback] = useState(false);
  const [donationModalOpen, setDonationModalOpen] = useState(false);
  const [donationMilestoneMode, setDonationMilestoneMode] = useState(false);
  const [checkingMaintenance, setCheckingMaintenance] = useState(false);
  const [maintenanceRetryNote, setMaintenanceRetryNote] = useState<string | null>(null);
  const [unreadInboxCount, setUnreadInboxCount] = useState(0);
  const [inboxToast, setInboxToast] = useState<{ title: string; body: string } | null>(null);
  const lastInboxCheckRef = useRef(0);

  const lastSystemSyncRef = useRef(0);

  useEffect(() => {
    const applyConfig = (cfg: SystemControlConfig) => {
      setSystemControl((prev) => {
        if (
          cfg.announcementEnabled &&
          (!prev.announcementEnabled ||
            cfg.announcementTitle !== prev.announcementTitle ||
            cfg.announcementMessage !== prev.announcementMessage ||
            cfg.announcementTone !== prev.announcementTone)
        ) {
          setShowAnnouncement(true);
        }
        return cfg;
      });
    };

    const unsubControl = subscribeSystemControl((cfg) => {
      lastSystemSyncRef.current = Date.now();
      applyConfig(cfg);
    });

    const refreshControlOnResume = (force = false) => {
      const now = Date.now();
      if (!force && now - lastSystemSyncRef.current < 15 * 1000) return;
      lastSystemSyncRef.current = now;
      fetchSystemControl({ force: true })
        .then((cfg) => applyConfig(cfg))
        .catch(() => {});
    };

    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        refreshControlOnResume(false);
      }
    };
    const onOnline = () => refreshControlOnResume(true);
    const onStorage = (e: StorageEvent) => {
      if (e.key === SYSTEM_CONTROL_STORAGE_KEY) {
        applyConfig(loadSystemControlLocal());
      }
    };

    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('online', onOnline);
    window.addEventListener('storage', onStorage);
    return () => {
      unsubControl();
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  // Cek otomatis balasan Admin & pengumuman baru -> munculkan badge di Lonceng, banner di aplikasi, & notif HP/browser
  useEffect(() => {
    if (!authReady || (!user && !guestMode)) return;
    const uid = user?.uid ?? null;

    const checkInboxForAlerts = async (forceCheck = false) => {
      const now = Date.now();
      if (!forceCheck && now - lastInboxCheckRef.current < 2 * 60 * 1000) return;
      lastInboxCheckRef.current = now;

      try {
        const items = await fetchUserInbox(uid, { force: true });
        setUnreadInboxCount(getUnreadInboxCount(items, uid));

        const lastNotified = getLastNotifiedInboxAt(uid);
        const newest = items.find((item) => item.createdAt > lastNotified && item.createdAt > 0);
        if (newest) {
          markInboxNotifiedAt(uid, newest.createdAt);
          setInboxToast({ title: newest.title, body: newest.body });
          void triggerInboxDeviceNotification(newest.title, newest.body);
        }
      } catch {
        // Abaikan jika offline
      }
    };

    void checkInboxForAlerts(true);

    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        void checkInboxForAlerts(false);
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [authReady, user, guestMode]);

  useEffect(() => {
    if (!inboxToast) return;
    const t = setTimeout(() => setInboxToast(null), 6500);
    return () => clearTimeout(t);
  }, [inboxToast]);

  useEffect(() => {
    if (!user) {
      setAccountBlocked(false);
      return;
    }
    const statusCacheKey = `catatku_user_status_checked_${user.uid}`;
    try {
      const cached = JSON.parse(localStorage.getItem(statusCacheKey) || 'null') as {
        blocked?: boolean;
      } | null;
      if (cached && typeof cached.blocked === 'boolean') {
        setAccountBlocked(cached.blocked);
      }
    } catch {
      // Ignore cache read error
    }

    const unsubStatus = onSnapshot(
      doc(db, 'users', user.uid),
      (snap) => {
        const data = snap.exists() ? (snap.data() as Record<string, unknown>) : {};
        const isBlocked = data.active === false || data.status === 'Nonaktif';
        setAccountBlocked(isBlocked);
        const prefs = data.uiPreferences as Record<string, unknown> | undefined;
        if (prefs && typeof prefs === 'object') {
          if (typeof prefs.darkMode === 'boolean') setDarkMode(prefs.darkMode);
          if (
            prefs.themeAccent === 'sky' ||
            prefs.themeAccent === 'sakura' ||
            prefs.themeAccent === 'matcha' ||
            prefs.themeAccent === 'lavender'
          ) {
            setThemeAccent(prefs.themeAccent);
          }
          if (typeof prefs.soundMuted === 'boolean') {
            setSoundMuted(prefs.soundMuted);
            persistSoundMuted(prefs.soundMuted);
          }
        }
        uiPrefsHydratedRef.current = true;
        try {
          localStorage.setItem(
            statusCacheKey,
            JSON.stringify({ blocked: isBlocked, checkedAt: Date.now() }),
          );
        } catch {
          // Ignore
        }
      },
      () => {
        // Abaikan jika offline; status terakhir dari localStorage tetap dipertahankan
      },
    );

    return () => unsubStatus();
  }, [user]);

  useEffect(() => {
    let authLoaded = false;
    let minTimeElapsed = false;

    const timer = setTimeout(() => {
      minTimeElapsed = true;
      if (authLoaded) setAuthReady(true);
    }, 3000);

    const unsub = onAuthStateChanged(auth, (u) => {
      setUser((prev) => {
        if (!prev && u && authLoaded) {
          setEnteringApp(true);
          setTimeout(() => setEnteringApp(false), 2500);
        }
        return u;
      });
      if (u) {
        const todayIso = new Date().toISOString().slice(0, 10);
        const lastActiveKey = `catatku_last_active_day_${u.uid}`;
        let alreadySyncedToday = false;
        try {
          alreadySyncedToday = localStorage.getItem(lastActiveKey) === todayIso;
        } catch {
          alreadySyncedToday = false;
        }
        if (!alreadySyncedToday) {
          setDoc(
            doc(db, 'users', u.uid),
            {
              name: u.displayName || u.email?.split('@')[0] || 'Pengguna',
              email: u.email || '-',
              active: true,
              lastActive: todayIso,
              updatedAt: Date.now(),
            },
            { merge: true }
          )
            .then(() => {
              try {
                localStorage.setItem(lastActiveKey, todayIso);
              } catch {
                // Ignore
              }
            })
            .catch(() => {});
        }
      }
      authLoaded = true;
      if (minTimeElapsed) setAuthReady(true);
    });

    return () => {
      clearTimeout(timer);
      unsub();
    };
  }, []);

  const [tab, setTab] = useState<Tab>('home');
  const [tabLoading, setTabLoading] = useState(false);

  function switchTab(next: Tab) {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    if (next === tab) return;
    setTab(next);
    setTabLoading(true);
    setTimeout(() => setTabLoading(false), 550);
  }

  const navigateTabForTour = useCallback((next: Tab) => {
    setTabLoading(false);
    setTab(next);
  }, []);
  const [wallets, setWallets] = useState<Wallet[]>(() => createEmptyFinanceSnapshot().wallets);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [debts, setDebts] = useState<DebtItem[]>([]);
  const [goals, setGoals] = useState<typeof INITIAL_GOALS>([]);
  const [budgets, setBudgets] = useState<typeof INITIAL_BUDGETS>([]);
  const [recurring, setRecurring] = useState<RecurringRule[]>([]);
  const [customCategories, setCustomCategories] = useState<CustomCategoriesConfig>({
    expense: [],
    income: [],
  });
  const [quickTemplates, setQuickTemplates] = useState<QuickTemplate[]>(() => QUICK_TEMPLATES);
  const [deletedIds, setDeletedIds] = useState<Record<string, number>>({});
  const [editingTxId, setEditingTxId] = useState<string | null>(null);
  const [isSavingRecord, setIsSavingRecord] = useState(false);

  const mutationSeqRef = useRef(0);
  const financeRef = useRef({
    wallets,
    transactions,
    budgets,
    goals,
    debts,
    recurring,
    customCategories,
    quickTemplates,
    deletedIds,
  });
  financeRef.current = {
    wallets,
    transactions,
    budgets,
    goals,
    debts,
    recurring,
    customCategories,
    quickTemplates,
    deletedIds,
  };

  useEffect(() => {
    if (!authReady || (!user && !guestMode)) return;
    let cancelled = false;
    const startSeq = mutationSeqRef.current;
    const activeUid = user ? user.uid : null;

    const applySnapshot = (
      snapshot: ReturnType<typeof createEmptyFinanceSnapshot>,
      runDueRecurring = false,
    ) => {
      const rules = Array.isArray(snapshot.recurring) ? snapshot.recurring : [];
      if (runDueRecurring && rules.length > 0) {
        const todayIso = new Date().toISOString().slice(0, 10);
        const processed = processDueRecurringRules(
          { wallets: snapshot.wallets, transactions: snapshot.transactions, recurring: rules },
          todayIso,
        );
        if (processed.generatedCount > 0) {
          const nextState = {
            ...snapshot,
            wallets: processed.wallets,
            transactions: processed.transactions,
            recurring: processed.recurring,
          };
          setWallets(nextState.wallets);
          setTransactions(nextState.transactions);
          setBudgets(nextState.budgets);
          setGoals(nextState.goals);
          setDebts(nextState.debts);
          setRecurring(nextState.recurring);
          void persistFinanceSnapshot(activeUid, {
            wallets: nextState.wallets,
            transactions: nextState.transactions,
            budgets: nextState.budgets,
            goals: nextState.goals,
            debts: nextState.debts,
            recurring: nextState.recurring,
          }).catch(() => {});
          notifyActivityChange(
            `${processed.generatedCount} transaksi rutin otomatis dicatat!`,
            'Transaksi Rutin Tercatat',
            `${processed.generatedCount} transaksi berulang otomatis dicatat ke dompetmu.`,
            'recurring',
          );
          return;
        }
      }

      setWallets(snapshot.wallets);
      setTransactions(snapshot.transactions);
      setBudgets(snapshot.budgets);
      setGoals(snapshot.goals);
      setDebts(snapshot.debts);
      setRecurring(rules);
      if (snapshot.customCategories) {
        setCustomCategories(snapshot.customCategories);
      }
      if (Array.isArray(snapshot.quickTemplates) && snapshot.quickTemplates.length > 0) {
        setQuickTemplates(snapshot.quickTemplates);
      }
      if (snapshot.deletedIds) {
        setDeletedIds(snapshot.deletedIds);
      }
      if (snapshot.wallets.length > 0) {
        setTxWalletId((prev) =>
          snapshot.wallets.some((w) => w.id === prev) ? prev : snapshot.wallets[0].id,
        );
        setTxToWalletId((prev) =>
          snapshot.wallets.some((w) => w.id === prev)
            ? prev
            : (snapshot.wallets[1]?.id ?? snapshot.wallets[0].id),
        );
      }
    };

    hydrateFinanceSnapshot(activeUid)
      .then(({ snapshot, warning }) => {
        if (cancelled) return;
        // Guard against stale async hydration overwriting newer mutations
        if (mutationSeqRef.current !== startSeq) return;
        applySnapshot(snapshot, true);
        if (warning) {
          setErrorNotif(warning);
        }
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (mutationSeqRef.current === startSeq) {
          applySnapshot(loadLocalFinanceSnapshot(activeUid), true);
        }
        setErrorNotif(
          err instanceof Error ? err.message : 'Gagal memuat data pencatatan dari server.',
        );
      });

    const unsubFinance = subscribeFinanceSnapshot(activeUid, (remote) => {
      if (!cancelled) applySnapshot(remote, false);
    });

    return () => {
      cancelled = true;
      unsubFinance();
    };
  }, [authReady, user, guestMode]);

  async function commitFinanceChange(
    next: {
      wallets: Wallet[];
      transactions: Transaction[];
      budgets: typeof INITIAL_BUDGETS;
      goals: typeof INITIAL_GOALS;
      debts: DebtItem[];
      recurring?: RecurringRule[];
      customCategories?: CustomCategoriesConfig;
      quickTemplates?: QuickTemplate[];
      deletedIds?: Record<string, number>;
    },
    apiOperation?: () => Promise<unknown>,
  ) {
    setIsSavingRecord(true);
    mutationSeqRef.current += 1;
    const payload = {
      ...next,
      recurring: next.recurring ?? financeRef.current.recurring,
      customCategories: next.customCategories ?? financeRef.current.customCategories,
      quickTemplates: next.quickTemplates ?? financeRef.current.quickTemplates,
      deletedIds: next.deletedIds ?? financeRef.current.deletedIds,
    };
    try {
      const saved = await persistFinanceSnapshot(user ? user.uid : null, payload, apiOperation);
      setWallets(saved.wallets);
      setTransactions(saved.transactions);
      setBudgets(saved.budgets);
      setGoals(saved.goals);
      setDebts(saved.debts);
      setRecurring(Array.isArray(saved.recurring) ? saved.recurring : []);
      if (saved.customCategories) setCustomCategories(saved.customCategories);
      if (Array.isArray(saved.quickTemplates) && saved.quickTemplates.length > 0) {
        setQuickTemplates(saved.quickTemplates);
      }
      if (saved.deletedIds) setDeletedIds(saved.deletedIds);
      return saved;
    } finally {
      setIsSavingRecord(false);
    }
  }

  const [showBanner, setShowBanner] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [receiptScanOpen, setReceiptScanOpen] = useState(false);
  const [logoutModalOpen, setLogoutModalOpen] = useState(false);
  const [notifModalOpen, setNotifModalOpen] = useState(false);
  const [notifPrefs, setNotifPrefs] = useState<NotificationPreferences>(() =>
    loadNotificationPreferences(),
  );
  const notifPrefsRef = useRef<NotificationPreferences>(notifPrefs);
  useEffect(() => {
    notifPrefsRef.current = notifPrefs;
    saveNotificationPreferences(notifPrefs);
  }, [notifPrefs]);
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [addWalletOpen, setAddWalletOpen] = useState(false);
  const [newWalletName, setNewWalletName] = useState('');
  const [newWalletBalance, setNewWalletBalance] = useState('0');
  const [debtModalOpen, setDebtModalOpen] = useState(false);
  const [debtKind, setDebtKind] = useState<'debt' | 'receivable'>('debt');
  const [debtPerson, setDebtPerson] = useState('');
  const [debtAmount, setDebtAmount] = useState('');
  const [debtDueDate, setDebtDueDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [debtWalletId, setDebtWalletId] = useState('');
  const [debtNote, setDebtNote] = useState('');
  const [profileName, setProfileName] = useState('');
  const [profilePhone, setProfilePhone] = useState('');
  const [hideBalances, setHideBalances] = useState<boolean>(() => {
    try {
      return localStorage.getItem('catatku_hide_balances_v1') === 'true';
    } catch {
      return false;
    }
  });
  const [pinLocked, setPinLocked] = useState<boolean>(false);
  const [pinConfigured, setPinConfigured] = useState<boolean>(false);
  const pinLockedRef = useRef<boolean>(false);
  const [pendingNotifRoute, setPendingNotifRoute] = useState<NotificationRouteTarget | null>(null);
  const navigateNotifRouteRef = useRef<(route: NotificationRouteTarget) => void>(() => {});
  const [pinDraft, setPinDraft] = useState('');
  const [biometricAvailable, setBiometricAvailable] = useState(false);
  const [biometricEnabled, setBiometricEnabledState] = useState(false);
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem('catatku_theme_v1') === 'dark';
    } catch {
      return false;
    }
  });
  const [previewReceiptUrl, setPreviewReceiptUrl] = useState<string | null>(null);

  useEffect(() => {
    document.documentElement.classList.toggle('theme-dark', darkMode);
    try {
      localStorage.setItem('catatku_theme_v1', darkMode ? 'dark' : 'light');
    } catch {
      // Ignore
    }
  }, [darkMode]);

  const [themeAccent, setThemeAccent] = useState<ThemeAccentPalette>(() => {
    try {
      const saved = localStorage.getItem('catatku_accent_v1');
      if (saved === 'sakura' || saved === 'matcha' || saved === 'lavender') return saved;
    } catch {
      // Ignore
    }
    return 'sky';
  });
  useEffect(() => {
    document.documentElement.setAttribute('data-accent', themeAccent);
    try {
      localStorage.setItem('catatku_accent_v1', themeAccent);
    } catch {
      // Ignore
    }
  }, [themeAccent]);
  const [soundMuted, setSoundMuted] = useState<boolean>(() => isSoundMuted());
  const uiPrefsHydratedRef = useRef(false);

  useEffect(() => {
    uiPrefsHydratedRef.current = false;
  }, [user?.uid]);

  useEffect(() => {
    if (!user || !uiPrefsHydratedRef.current) return;
    void setDoc(
      doc(db, 'users', user.uid),
      { uiPreferences: { darkMode, themeAccent, soundMuted, updatedAt: Date.now() } },
      { merge: true },
    ).catch(() => {
      // Abaikan jika offline / belum izin
    });
  }, [user, darkMode, themeAccent, soundMuted]);

  useEffect(() => installGlobalErrorReporters(() => user?.uid ?? null), [user?.uid]);

  useEffect(() => {
    void (async () => {
      const crash = await consumeNativeCrash();
      if (!crash) return;
      await reportAppError({
        source: 'android_crash',
        message: crash.message,
        stack: [crash.stack, crash.device ? `Device: ${crash.device}` : '']
          .filter(Boolean)
          .join('\n'),
        userId: user?.uid ?? null,
      });
    })();
  }, [user?.uid]);
  const [streakExpanded, setStreakExpanded] = useState(false);
  const [sharedBookOpen, setSharedBookOpen] = useState(false);
  const [sharedBookId, setSharedBookId] = useState<string>('');
  const [sharedBookDoc, setSharedBookDoc] = useState<SharedBookDoc | null>(null);
  const [bankDrafts, setBankDrafts] = useState<ParsedBankDraft[]>([]);
  const [bankListenerEnabled, setBankListenerEnabled] = useState(false);

  useEffect(() => {
    if (!authReady || !user) {
      setSharedBookId('');
      setSharedBookDoc(null);
      return;
    }
    setSharedBookId(getSavedSharedBookId(user.uid));
  }, [authReady, user]);

  useEffect(() => {
    if (!sharedBookId || !user) {
      setSharedBookDoc(null);
      return;
    }
    return subscribeSharedBook(sharedBookId, (docData) => {
      setSharedBookDoc(docData);
    });
  }, [sharedBookId, user]);

  useEffect(() => {
    if (!isNativeCapacitor() || (!user && !guestMode)) return;
    const syncBankNotifications = async () => {
      const enabled = await isBankNotificationListenerEnabled();
      setBankListenerEnabled(enabled);
      const rawItems = await consumePendingNativeBankNotifications();
      if (rawItems.length === 0) return;
      const parsed = rawItems.flatMap<ParsedBankDraft>((item) => {
        const d = parseBankNotificationText(item.title, item.body);
        return d ? [{ ...d, id: item.id }] : [];
      });
      if (parsed.length > 0) {
        setBankDrafts((prev) => [...parsed, ...prev].slice(0, 12));
      }
    };
    void syncBankNotifications();
    const onResume = () => {
      if (document.visibilityState === 'visible') {
        void syncBankNotifications();
      }
    };
    document.addEventListener('visibilitychange', onResume);
    return () => document.removeEventListener('visibilitychange', onResume);
  }, [user, guestMode]);

  useEffect(() => {
    isNativeBiometricAvailable().then((avail) => setBiometricAvailable(avail));
  }, []);

  // Scoped profile + PIN lock per user
  useEffect(() => {
    if (!authReady || (!user && !guestMode)) return;
    const uid = user ? user.uid : 'guest';
    const profileKey = `catatku_profile_${uid}`;
    let localName = '';
    let localPhone = '';
    try {
      const scoped = JSON.parse(localStorage.getItem(profileKey) || 'null') as {
        fullName?: string;
        phone?: string;
      } | null;
      const legacy = JSON.parse(localStorage.getItem('catatku_profile') || 'null') as {
        fullName?: string;
        phone?: string;
      } | null;
      localName = scoped?.fullName || (!user ? legacy?.fullName || '' : '');
      localPhone = scoped?.phone || (!user ? legacy?.phone || '' : '');
    } catch {
      // Ignore
    }
    setProfileName(localName);
    setProfilePhone(localPhone);

    const hasPin = hasPinConfigured(user?.uid ?? null);
    setPinConfigured(hasPin);
    setPinLocked(hasPin);
    setBiometricEnabledState(isBiometricEnabled(user?.uid ?? null));

    if (user) {
      getDoc(doc(db, 'users', user.uid))
        .then((snap) => {
          if (!snap.exists()) return;
          const data = snap.data() as Record<string, unknown>;
          const remoteName =
            typeof data.fullName === 'string' && data.fullName.trim()
              ? data.fullName.trim()
              : typeof data.name === 'string'
                ? data.name.trim()
                : '';
          const remotePhone = typeof data.phone === 'string' ? data.phone.trim() : '';
          if (remoteName) setProfileName((prev) => prev || remoteName);
          if (remotePhone) setProfilePhone((prev) => prev || remotePhone);
          try {
            localStorage.setItem(
              profileKey,
              JSON.stringify({
                fullName: remoteName || localName,
                phone: remotePhone || localPhone,
                email: user.email || '',
              }),
            );
          } catch {
            // Ignore
          }
        })
        .catch(() => {});
    }
  }, [authReady, user, guestMode]);

  const [goalModalOpen, setGoalModalOpen] = useState(false);
  const [editingGoalTarget, setEditingGoalTarget] = useState<SavingsGoal | null>(null);
  const [newGoalName, setNewGoalName] = useState('');
  const [newGoalTarget, setNewGoalTarget] = useState('');
  const [newGoalCurrent, setNewGoalCurrent] = useState('0');
  const [editingWalletTarget, setEditingWalletTarget] = useState<Wallet | null>(null);
  const [editWalletName, setEditWalletName] = useState('');
  const [editWalletAccent, setEditWalletAccent] = useState<'sky' | 'pink' | 'slate'>('sky');
  const [adjustWalletTarget, setAdjustWalletTarget] = useState<Wallet | null>(null);
  const [adjustWalletAmount, setAdjustWalletAmount] = useState('');
  const [budgetModalOpen, setBudgetModalOpen] = useState(false);
  const [newBudgetCategory, setNewBudgetCategory] = useState('Makan');
  const [newBudgetLimit, setNewBudgetLimit] = useState('');
  const [depositGoalTarget, setDepositGoalTarget] = useState<SavingsGoal | null>(null);
  const [depositGoalAmount, setDepositGoalAmount] = useState('100.000');
  const [depositFromWalletId, setDepositFromWalletId] = useState('');
  const [editingDebtTarget, setEditingDebtTarget] = useState<DebtItem | null>(null);
  const [partialDebtTarget, setPartialDebtTarget] = useState<DebtItem | null>(null);
  const [partialDebtAmount, setPartialDebtAmount] = useState('');
  const [newCategoryInput, setNewCategoryInput] = useState('');
  const [quickTplModalOpen, setQuickTplModalOpen] = useState(false);
  const [newQuickTitle, setNewQuickTitle] = useState('');
  const [newQuickAmount, setNewQuickAmount] = useState('');
  const [newQuickCategory, setNewQuickCategory] = useState('Jajan');
  const [newQuickIcon, setNewQuickIcon] = useState<'coffee' | 'bike' | 'utensils'>('coffee');
  const [newQuickType, setNewQuickType] = useState<'expense' | 'income'>('expense');
  const [editingQuickTplId, setEditingQuickTplId] = useState<string | null>(null);
  const [txSearchQuery, setTxSearchQuery] = useState('');
  const [txFilterType, setTxFilterType] = useState<TransactionType | 'all'>('all');
  const [txFilterWallet, setTxFilterWallet] = useState<string>('all');
  const [txFilterMonth, setTxFilterMonth] = useState<string>('all');
  const [txTagFilter, setTxTagFilter] = useState<string>('all');
  const [txSortMode, setTxSortMode] = useState<'newest' | 'highest' | 'lowest'>('newest');
  const [txSelectMode, setTxSelectMode] = useState(false);
  const [selectedTxIds, setSelectedTxIds] = useState<string[]>([]);
  const [txVisibleCount, setTxVisibleCount] = useState(15);
  const [txToolPanel, setTxToolPanel] = useState<'none' | 'calc' | 'fx' | 'split'>('none');
  const [calcExpr, setCalcExpr] = useState('');
  const [fxCurrency, setFxCurrency] = useState<ForeignCurrencyCode>('USD');
  const [fxAmount, setFxAmount] = useState('');
  const [fxRate, setFxRate] = useState(String(FOREIGN_CURRENCY_RATES.USD.defaultRate));
  const [splitEnabled, setSplitEnabled] = useState(false);
  const [splitPeople, setSplitPeople] = useState('2');
  const [splitPersonName, setSplitPersonName] = useState('');

  useEffect(() => {
    if (!authReady || (!user && !guestMode)) return;
    const uidKey = user ? user.uid : 'guest';
    try {
      const catRaw = localStorage.getItem(`catatku_custom_categories_v1_${uidKey}`);
      if (catRaw) {
        const parsed = JSON.parse(catRaw) as Partial<CustomCategoriesConfig>;
        setCustomCategories({
          expense: Array.isArray(parsed.expense) ? parsed.expense : [],
          income: Array.isArray(parsed.income) ? parsed.income : [],
        });
      } else {
        setCustomCategories({ expense: [], income: [] });
      }
    } catch {
      setCustomCategories({ expense: [], income: [] });
    }
    try {
      const tplRaw = localStorage.getItem(`catatku_quick_templates_v1_${uidKey}`);
      if (tplRaw) {
        const parsed = JSON.parse(tplRaw) as QuickTemplate[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          setQuickTemplates(parsed);
        } else {
          setQuickTemplates(QUICK_TEMPLATES);
        }
      } else {
        setQuickTemplates(QUICK_TEMPLATES);
      }
    } catch {
      setQuickTemplates(QUICK_TEMPLATES);
    }
  }, [authReady, user, guestMode]);

  function persistCustomCategories(next: CustomCategoriesConfig) {
    setCustomCategories(next);
    const uidKey = user ? user.uid : 'guest';
    try {
      localStorage.setItem(`catatku_custom_categories_v1_${uidKey}`, JSON.stringify(next));
    } catch {
      // Ignore
    }
    if (user || guestMode) {
      void commitFinanceChange({
        ...financeRef.current,
        customCategories: next,
      }).catch(() => {});
    }
  }

  function persistQuickTemplates(next: QuickTemplate[]) {
    setQuickTemplates(next);
    const uidKey = user ? user.uid : 'guest';
    try {
      localStorage.setItem(`catatku_quick_templates_v1_${uidKey}`, JSON.stringify(next));
    } catch {
      // Ignore
    }
    if (user || guestMode) {
      void commitFinanceChange({
        ...financeRef.current,
        quickTemplates: next,
      }).catch(() => {});
    }
  }

  function toggleHideBalances() {
    setHideBalances((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('catatku_hide_balances_v1', String(next));
      } catch {
        // Ignore
      }
      return next;
    });
  }
  const [initialBalanceOpen, setInitialBalanceOpen] = useState(false);
  const [initialBalanceDraft, setInitialBalanceDraft] = useState<Record<string, string>>({});
  const [tutorialOpen, setTutorialOpen] = useState(false);
  const [welcomeOpen, setWelcomeOpen] = useState(false);
  const [isNewRegisteredUser, setIsNewRegisteredUser] = useState(false);
  const [hasUnderstoodTutorial, setHasUnderstoodTutorial] = useState(false);
  const [tourPreviewTxModal, setTourPreviewTxModal] = useState(false);
  const [tourPreviewInitialBalance, setTourPreviewInitialBalance] = useState(false);
  const [tourPreviewDebtModal, setTourPreviewDebtModal] = useState(false);

  const handleToggleDebtModalForTour = useCallback((open: boolean) => {
    if (open) {
      setTourPreviewDebtModal(true);
      setDebtKind('receivable');
      setDebtPerson('Dina');
      setDebtAmount('50.000');
      setDebtNote('Patungan makan siang');
      setDebtModalOpen(true);
    } else {
      setTourPreviewDebtModal(false);
      setDebtModalOpen(false);
      setDebtPerson('');
      setDebtAmount('');
      setDebtNote('');
    }
  }, []);

  const handleToggleInitialBalanceForTour = useCallback((open: boolean) => {
    if (open) {
      setTourPreviewInitialBalance(true);
      const draft: Record<string, string> = {};
      for (const w of financeRef.current.wallets) {
        const isTunai = w.name.toLowerCase().includes('tunai') || w.id === 'w-tunai';
        draft[w.id] = w.balance > 0 ? formatNominalInput(String(w.balance)) : isTunai ? '100.000' : '';
      }
      setInitialBalanceDraft(draft);
      setInitialBalanceOpen(true);
    } else {
      setTourPreviewInitialBalance(false);
      setInitialBalanceOpen(false);
    }
  }, []);

  const handleToggleTxModalForTour = useCallback((open: boolean) => {
    if (open) {
      setTourPreviewTxModal(true);
      setEditingTxId(null);
      setTxType('expense');
      setTxCategory('Jajan');
      setTxAmount('25.000');
      setTxTitle('Es Matcha Latte');
      setModalOpen(true);
    } else {
      setTourPreviewTxModal(false);
      setModalOpen(false);
      setTxTitle('');
      setTxAmount('');
      setTxCategory('Makan');
    }
  }, []);

    // Milestone ramah 1x saja: saat user sudah rajin mencatat >= 10 transaksi & QRIS aktif
    useEffect(() => {
      if (
        !authReady ||
        enteringApp ||
        (!user && !guestMode) ||
        welcomeOpen ||
        tutorialOpen ||
        modalOpen ||
        !systemControl.donationEnabled ||
        !systemControl.donationQrisImage
      ) {
        return;
      }
      if (transactions.length < 10) return;
      const milestoneKey = 'catatku_matcha_milestone_shown_v1';
      try {
        if (localStorage.getItem(milestoneKey) === 'true') return;
        localStorage.setItem(milestoneKey, 'true');
      } catch {
        return;
      }
      const timer = window.setTimeout(() => {
        setDonationMilestoneMode(true);
        setDonationModalOpen(true);
      }, 900);
      return () => window.clearTimeout(timer);
    }, [
      authReady,
      enteringApp,
      user,
      guestMode,
      welcomeOpen,
      tutorialOpen,
      modalOpen,
      transactions.length,
      systemControl.donationEnabled,
      systemControl.donationQrisImage,
    ]);

  useEffect(() => {
    if (!authReady || enteringApp || (!user && !guestMode)) return;
    const userKey = user ? user.uid : 'guest';
    const understoodKey = `catatku_tutorial_understood_v2_${userKey}`;
    const freshRegUid = localStorage.getItem('catatku_fresh_register_uid');
    const isFreshRegistration = Boolean(user && freshRegUid === user.uid);
    const understood = localStorage.getItem(understoodKey) === 'true';

    setHasUnderstoodTutorial(understood);

    // Selalu tampilkan panduan di awal terus-menerus sampai user centang "Saya sudah mengerti"
    if (isFreshRegistration || !understood) {
      setIsNewRegisteredUser(isFreshRegistration || !understood);
      setWelcomeOpen(true);
    }
  }, [authReady, enteringApp, user, guestMode]);

  function saveTutorialUnderstood(understood: boolean) {
    const userKey = user ? user.uid : 'guest';
    const understoodKey = `catatku_tutorial_understood_v2_${userKey}`;
    setHasUnderstoodTutorial(understood);
    if (understood) {
      localStorage.setItem(understoodKey, 'true');
      localStorage.removeItem('catatku_fresh_register_uid');
      if (user) {
        setDoc(
          doc(db, 'users', user.uid),
          { tutorialUnderstood: true, updatedAt: Date.now() },
          { merge: true },
        ).catch(() => {});
      }
    } else {
      localStorage.removeItem(understoodKey);
    }
  }

  function openInitialBalanceModal() {
    closeAllFormModals();
    const draft: Record<string, string> = {};
    for (const w of financeRef.current.wallets) {
      draft[w.id] = w.balance > 0 ? formatNominalInput(String(w.balance)) : '';
    }
    setInitialBalanceDraft(draft);
    setInitialBalanceOpen(true);
  }

  function startInteractiveTour() {
    closeAllFormModals();
    setWelcomeOpen(false);
    setTabLoading(false);
    setTab('home');
    setTutorialOpen(true);
  }
  const [confirmAction, setConfirmAction] = useState<{
    title: string;
    description: string;
    confirmLabel?: string;
    onConfirm: () => void;
  } | null>(null);
  const [saveNotif, setSaveNotif] = useState<string | null>(null);
  const [playPopupDing, setPlayPopupDing] = useState(true);
  const [errorNotif, setErrorNotif] = useState<string | null>(null);
  const [undoTx, setUndoTx] = useState<Transaction | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const isRefreshingRef = useRef(false);
  const [pullDistance, setPullDistance] = useState(0);

  const notifyActivityChange = useCallback(
    (
      toastMsg: string,
      deviceTitle?: string,
      deviceBody?: string,
      kind: ActivityNotificationKind = 'transaction',
    ) => {
      const willTryNative =
        isNativeCapacitor() && notifPrefsRef.current.activityNotificationsEnabled;
      setPlayPopupDing(!willTryNative);
      setSaveNotif(toastMsg);
      if (deviceTitle && deviceBody) {
        void triggerActivityDeviceNotification(deviceTitle, deviceBody, {
          kind,
          enabled: notifPrefsRef.current.activityNotificationsEnabled,
        }).then(({ nativeScheduled }) => {
          if (willTryNative && !nativeScheduled) {
            playDingSound();
          }
        });
      }
    },
    [],
  );

  const handleRefreshApp = useCallback(async () => {
    if (isRefreshingRef.current) return;
    isRefreshingRef.current = true;
    setIsRefreshing(true);
    const activeUid = user ? user.uid : null;
    try {
      await flushPendingFinanceWrite().catch(() => {});
      const [sysRes, financeRes, inboxRes] = await Promise.allSettled([
        fetchSystemControl({ force: true }),
        hydrateFinanceSnapshot(activeUid, { force: true }),
        fetchUserInbox(activeUid, { force: true }),
        syncAdminNotificationConfig(),
      ]);

      if (sysRes.status === 'fulfilled') {
        setSystemControl(sysRes.value);
      }
      if (inboxRes.status === 'fulfilled') {
        setUnreadInboxCount(getUnreadInboxCount(inboxRes.value, activeUid));
      }
      if (financeRes.status === 'fulfilled') {
        const { snapshot, warning } = financeRes.value;
        const rules = Array.isArray(snapshot.recurring) ? snapshot.recurring : [];
        const todayIso = new Date().toISOString().slice(0, 10);
        const processed =
          rules.length > 0
            ? processDueRecurringRules(
                { wallets: snapshot.wallets, transactions: snapshot.transactions, recurring: rules },
                todayIso,
              )
            : { ...snapshot, recurring: rules, generatedCount: 0 };

        setWallets(processed.wallets);
        setTransactions(processed.transactions);
        setBudgets(snapshot.budgets);
        setGoals(snapshot.goals);
        setDebts(snapshot.debts);
        setRecurring(processed.recurring);

        if (processed.generatedCount > 0) {
          void persistFinanceSnapshot(activeUid, {
            wallets: processed.wallets,
            transactions: processed.transactions,
            budgets: snapshot.budgets,
            goals: snapshot.goals,
            debts: snapshot.debts,
            recurring: processed.recurring,
          }).catch(() => {});
        }
        if (warning) {
          setErrorNotif(warning);
        } else {
          setPlayPopupDing(false);
          setSaveNotif('Data & info aplikasi berhasil disegarkan!');
        }
      } else {
        setPlayPopupDing(false);
        setSaveNotif('Data & info aplikasi berhasil disegarkan!');
      }
    } catch {
      setErrorNotif('Gagal menyegarkan data. Periksa koneksi internet kamu.');
    } finally {
      isRefreshingRef.current = false;
      setIsRefreshing(false);
      setPullDistance(0);
    }
  }, [user]);

  useEffect(() => {
    if (
      (!user && !guestMode) ||
      (pinLocked && pinConfigured) ||
      tutorialOpen ||
      modalOpen ||
      notifModalOpen ||
      profileModalOpen
    ) {
      return;
    }

    let startY: number | null = null;
    let currentPull = 0;

    const onTouchStart = (e: TouchEvent) => {
      if (window.scrollY <= 2 && e.touches.length === 1 && !isRefreshingRef.current) {
        startY = e.touches[0].clientY;
        currentPull = 0;
      } else {
        startY = null;
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      if (startY === null || isRefreshingRef.current) return;
      if (window.scrollY > 2) {
        startY = null;
        currentPull = 0;
        setPullDistance(0);
        return;
      }
      const dy = e.touches[0].clientY - startY;
      if (dy > 10) {
        currentPull = Math.min(76, Math.round((dy - 10) * 0.45));
        setPullDistance(currentPull);
      } else if (dy < -4) {
        startY = null;
        currentPull = 0;
        setPullDistance(0);
      }
    };

    const onTouchEnd = () => {
      if (startY === null) return;
      startY = null;
      if (currentPull >= 52 && !isRefreshingRef.current) {
        setPullDistance(48);
        void handleRefreshApp();
      } else {
        setPullDistance(0);
      }
      currentPull = 0;
    };

    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: true });
    window.addEventListener('touchend', onTouchEnd);
    return () => {
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', onTouchEnd);
    };
  }, [
    user,
    guestMode,
    pinLocked,
    pinConfigured,
    tutorialOpen,
    modalOpen,
    notifModalOpen,
    profileModalOpen,
    handleRefreshApp,
  ]);

  // Pengingat 1x sehari di luar aplikasi jika ada utang/piutang jatuh tempo
  useEffect(() => {
    if (!authReady || (!user && !guestMode)) return;
    const todayIso = new Date().toISOString().slice(0, 10);
    const overdue = debts.filter((d) => !d.paid && d.dueDate && d.dueDate <= todayIso);
    if (overdue.length === 0) return;
    const key = `catatku_overdue_notified_day_v1_${user?.uid ?? 'guest'}`;
    try {
      if (localStorage.getItem(key) === todayIso) return;
      localStorage.setItem(key, todayIso);
    } catch {
      return;
    }
    void triggerActivityDeviceNotification(
      'Pengingat Utang / Piutang Jatuh Tempo',
      `Ada ${overdue.length} catatan utang/piutang yang jatuh tempo. Cek tab Target & Utang ya!`,
      { kind: 'debt', enabled: notifPrefsRef.current.activityNotificationsEnabled },
    );
  }, [authReady, user, guestMode, debts]);

  useEffect(() => {
    pinLockedRef.current = pinLocked && pinConfigured;
  }, [pinLocked, pinConfigured]);

  useEffect(() => {
    if (!user && !guestMode) return;
    let cleanup: (() => void) | undefined;
    listenForegroundMessages(
      (title, body) => {
        setSaveNotif(`${title}: ${body}`);
      },
      () => notifPrefsRef.current,
      (route) => {
        if (pinLockedRef.current) {
          setPendingNotifRoute(route);
        } else {
          navigateNotifRouteRef.current(route);
        }
      },
    )
      .then((unsub) => {
        cleanup = unsub;
      })
      .catch(() => {});

    return () => {
      cleanup?.();
    };
  }, [user, guestMode]);

  useEffect(() => {
    if (!pendingNotifRoute || (pinLocked && pinConfigured)) return;
    const targetRoute = pendingNotifRoute;
    setPendingNotifRoute(null);
    const timer = window.setTimeout(() => {
      navigateNotifRouteRef.current(targetRoute);
    }, 80);
    return () => window.clearTimeout(timer);
  }, [pendingNotifRoute, pinLocked, pinConfigured]);

  useEffect(() => {
    const handleGlobalClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('button, a, select')) {
        playCuteClickSound();
      }
    };
    window.addEventListener('click', handleGlobalClick);
    return () => window.removeEventListener('click', handleGlobalClick);
  }, []);

  // Form states
  const [txType, setTxType] = useState<TransactionType>('expense');
  const [txTitle, setTxTitle] = useState('');
  const [txAmount, setTxAmount] = useState('');
  const [txCategory, setTxCategory] = useState('Makan');
  const [txDate, setTxDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [txNote, setTxNote] = useState('');
  const [txTags, setTxTags] = useState<string[]>([]);
  const [txTagInput, setTxTagInput] = useState('');
  const [txReceiptImage, setTxReceiptImage] = useState('');
  const [txWalletId, setTxWalletId] = useState(INITIAL_WALLETS[0].id);
  const [txToWalletId, setTxToWalletId] = useState(INITIAL_WALLETS[1].id);

  const currentMonthKey = getCurrentMonthKey();
  const filteredTransactions = useMemo(() => {
    const base = filterTransactions(transactions, {
      query: txSearchQuery,
      type: txFilterType,
      walletId: txFilterWallet,
      monthKey: txFilterMonth,
      tag: txTagFilter,
    });
    if (txSortMode === 'highest') {
      return [...base].sort((a, b) => b.amount - a.amount);
    }
    if (txSortMode === 'lowest') {
      return [...base].sort((a, b) => a.amount - b.amount);
    }
    return base;
  }, [transactions, txSearchQuery, txFilterType, txFilterWallet, txFilterMonth, txTagFilter, txSortMode]);

  const totalBalance = wallets.reduce((acc, w) => acc + w.balance, 0);
  const { unlockedBalance, lockedBalance, hasLocked: hasLockedWallets } = useMemo(
    () => computeUnlockedBalance(wallets),
    [wallets],
  );
  const streakSummary = useMemo(
    () => computeStreakAndBadges(transactions, budgets, goals),
    [transactions, budgets, goals],
  );
  const allTxTags = useMemo(() => {
    const set = new Set<string>();
    for (const t of transactions) {
      for (const tg of t.tags || []) {
        if (tg.trim()) set.add(tg.trim());
      }
    }
    return Array.from(set);
  }, [transactions]);
  const totalIncome = transactions
    .filter((t) => t.type === 'income')
    .reduce((acc, t) => acc + t.amount, 0);
  const totalExpense = transactions
    .filter((t) => t.type === 'expense')
    .reduce((acc, t) => acc + t.amount, 0);

  const financialSnapshot = useMemo<FinancialSummarySnapshot>(() => {
    const todayIso = new Date().toISOString().slice(0, 10);
    const todayExpense = transactions
      .filter((t) => t.type === 'expense' && t.date === todayIso)
      .reduce((acc, t) => acc + t.amount, 0);
    const todayIncome = transactions
      .filter((t) => t.type === 'income' && t.date === todayIso)
      .reduce((acc, t) => acc + t.amount, 0);
    const activeDebtTotal = debts
      .filter((d) => d.kind === 'debt' && !d.paid)
      .reduce((acc, d) => acc + d.amount, 0);
    const activeReceivableTotal = debts
      .filter((d) => d.kind === 'receivable' && !d.paid)
      .reduce((acc, d) => acc + d.amount, 0);
    const overdueDebtCount = debts.filter((d) => !d.paid && d.dueDate && d.dueDate <= todayIso).length;
    const totalBudgetLimit = budgets.reduce((acc, b) => acc + (b.limit || 0), 0);
    const currentMonthExpense = transactions
      .filter((t) => t.type === 'expense' && t.date.startsWith(currentMonthKey))
      .reduce((acc, t) => acc + t.amount, 0);
    const budgetUsedPercent =
      totalBudgetLimit > 0 ? Math.min(999, (currentMonthExpense / totalBudgetLimit) * 100) : 0;

    return {
      userName: profileName || user?.displayName || 'Kak',
      todayExpense,
      todayIncome,
      totalExpense,
      totalIncome,
      totalBalance,
      activeDebtTotal,
      activeReceivableTotal,
      overdueDebtCount,
      budgetUsedPercent,
      activeGoalCount: goals.length,
    };
  }, [profileName, user, transactions, totalBalance, totalIncome, totalExpense, debts, budgets, goals]);

  useEffect(() => {
    if (!user && !guestMode) return;
    void syncAdminNotificationConfig();
    requestNotificationPermission()
      .then((res) => {
        if (res.granted && res.token) {
          const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Jakarta';
          return apiClient
            .registerFcmToken({
              token: res.token,
              timezone,
              reminderTime: notifPrefsRef.current.morningTime,
              userName: financialSnapshot.userName,
            })
            .catch(() => {});
        }
      })
      .catch(() => {});
  }, [user, guestMode]);

  useEffect(() => {
    if (!user && !guestMode) return;
    void scheduleDailyLocalNotifications(financialSnapshot, notifPrefs, false);
  }, [user, guestMode, financialSnapshot, notifPrefs]);

  useEffect(() => {
    if (!user && !guestMode) return;
    const balText = hideBalances ? 'Rp ••••••' : formatRupiah(financialSnapshot.totalBalance);
    const summaryText = hideBalances
      ? 'Mode privasi aktif'
      : `Hari ini: +${formatRupiah(financialSnapshot.todayIncome)}  |  -${formatRupiah(financialSnapshot.todayExpense)}`;
    void updateHomeScreenWidget(balText, summaryText);
  }, [user, guestMode, financialSnapshot, hideBalances]);

  useEffect(() => {
    const onChecked = (ev: Event) => {
      const detail = (ev as CustomEvent<{ upToDate?: boolean; versionName?: string }>).detail;
      if (detail?.upToDate) {
        setPlayPopupDing(false);
        setSaveNotif(`Catatanku ID v${detail.versionName || '2.0.13'} sudah versi terbaru!`);
      }
    };
    window.addEventListener('catatanku-update-checked', onChecked);
    return () => window.removeEventListener('catatanku-update-checked', onChecked);
  }, []);

  useEffect(() => {
    if (!user && !guestMode) return;
    void scheduleFinancialEventAlarms(debts, recurring, {
      enabled: notifPrefs.activityNotificationsEnabled,
    });
  }, [user, guestMode, debts, recurring, notifPrefs.activityNotificationsEnabled]);

  useEffect(() => {
    if (!pinConfigured || (!user && !guestMode)) return;
    let hiddenAt: number | null = null;
    const AUTO_LOCK_MS = 45_000;
    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        hiddenAt = Date.now();
      } else if (document.visibilityState === 'visible' && hiddenAt !== null) {
        const elapsed = Date.now() - hiddenAt;
        hiddenAt = null;
        if (elapsed >= AUTO_LOCK_MS) {
          setPinLocked(true);
        }
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [pinConfigured, user, guestMode]);

  useEffect(() => {
    if (!user && !guestMode) return;
    const triggerShortcutModal = (action: 'expense' | 'income') => {
      closeAllFormModals();
      setEditingTxId(null);
      setTxType(action);
      setTxTitle('');
      setTxAmount('');
      setTxNote('');
      setTxTags([]);
      setTxTagInput('');
      setTxReceiptImage('');
      setTxCategory(action === 'income' ? 'Gaji' : 'Makan');
      setTxDate(new Date().toISOString().slice(0, 10));
      setTab('home');
      setModalOpen(true);
    };

    void consumePendingShortcutAction().then((action) => {
      if (action) triggerShortcutModal(action);
    });

    let cleanup: (() => void) | undefined;
    void listenAppShortcuts((action) => triggerShortcutModal(action)).then((fn) => {
      cleanup = fn;
    });
    return () => {
      cleanup?.();
    };
  }, [user, guestMode]);

  function notifyBudgetAlertIfCrossed(
    tx: Transaction,
    prevTransactions: Transaction[],
    nextTransactions: Transaction[],
    budgetsList: typeof INITIAL_BUDGETS,
  ) {
    if (tx.type !== 'expense' || !tx.date.startsWith(currentMonthKey)) return;
    const budget = budgetsList.find((b) => b.category === tx.category);
    if (!budget || budget.limit <= 0) return;
    const prevSpent = computeMonthlyBudgetSpend(prevTransactions, tx.category, currentMonthKey);
    const nextSpent = computeMonthlyBudgetSpend(nextTransactions, tx.category, currentMonthKey);
    if (prevSpent <= budget.limit && nextSpent > budget.limit) {
      void triggerActivityDeviceNotification(
        `Anggaran ${tx.category} Melebihi Batas!`,
        `Pengeluaran ${tx.category} bulan ini ${formatRupiah(nextSpent)} (batas ${formatRupiah(budget.limit)}).`,
        { kind: 'budget', enabled: notifPrefsRef.current.activityNotificationsEnabled },
      );
    } else if (prevSpent < budget.limit * 0.8 && nextSpent >= budget.limit * 0.8) {
      const pct = Math.round((nextSpent / budget.limit) * 100);
      void triggerActivityDeviceNotification(
        `Anggaran ${tx.category} Terpakai ${pct}%`,
        `Pengeluaran ${tx.category} sudah ${formatRupiah(nextSpent)} dari batas ${formatRupiah(budget.limit)}.`,
        { kind: 'budget', enabled: notifPrefsRef.current.activityNotificationsEnabled },
      );
    }
  }

  async function addTransaction(newTx: Omit<Transaction, 'id' | 'date'> & { date?: string }) {
    const tx: Transaction = {
      ...newTx,
      id: 't-' + Date.now(),
      date: newTx.date || new Date().toISOString().slice(0, 10),
    };
    const current = financeRef.current;
    const nextWallets = applyTransactionToWallets(current.wallets, tx, false);
    const nextTransactions = [tx, ...current.transactions];
    await commitFinanceChange(
      {
        ...current,
        wallets: nextWallets,
        transactions: nextTransactions,
      },
      () => apiClient.createTransaction(tx),
    );
    const walletName = nextWallets.find((w) => w.id === tx.walletId)?.name || 'Dompet';
    const nextTotal = nextWallets.reduce((acc, w) => acc + w.balance, 0);
    const typeLabel =
      tx.type === 'income' ? 'Pemasukan' : tx.type === 'transfer' ? 'Transfer' : 'Pengeluaran';
    const sign = tx.type === 'income' ? '+' : tx.type === 'expense' ? '-' : '';
    notifyActivityChange(
      'Transaksi berhasil disimpan!',
      `${typeLabel} Tercatat: ${tx.title}`,
      `${sign}${formatRupiah(tx.amount)} (${walletName}) • Sisa saldo total: ${formatRupiah(nextTotal)}`,
      'transaction',
    );
    notifyBudgetAlertIfCrossed(tx, current.transactions, nextTransactions, current.budgets);
  }

  /** Menyimpan beberapa transaksi sekaligus dalam satu commit (hasil "Pecah per Item"). */
  async function addTransactionsBatch(
    newTxs: (Omit<Transaction, 'id' | 'date'> & { date?: string })[],
  ) {
    if (newTxs.length === 0) return;
    const stamp = Date.now();
    const txs: Transaction[] = newTxs.map((tx, idx) => ({
      ...tx,
      id: `t-${stamp}-${idx}`,
      date: tx.date || new Date().toISOString().slice(0, 10),
    }));
    const current = financeRef.current;
    let nextWallets = current.wallets;
    for (const tx of txs) {
      nextWallets = applyTransactionToWallets(nextWallets, tx, false);
    }
    const nextTransactions = [...txs, ...current.transactions];
    await commitFinanceChange({
      ...current,
      wallets: nextWallets,
      transactions: nextTransactions,
    });
    const total = txs.reduce((acc, tx) => acc + tx.amount, 0);
    const nextTotal = nextWallets.reduce((acc, w) => acc + w.balance, 0);
    notifyActivityChange(
      `${txs.length} transaksi hasil pecah struk tersimpan!`,
      `Pecah Struk: ${txs.length} transaksi`,
      `Total ${formatRupiah(total)} tercatat • Sisa saldo total: ${formatRupiah(nextTotal)}`,
      'transaction',
    );
    for (const tx of txs) {
      notifyBudgetAlertIfCrossed(tx, current.transactions, nextTransactions, current.budgets);
    }
  }

  function handleReceiptScanSingle(draft: ReceiptScanSingleDraft, mode: 'fill' | 'save') {
    setReceiptScanOpen(false);
    setEditingTxId(null);

    if (mode === 'fill') {
      setTxType('expense');
      setTxTitle(draft.title || draft.category);
      setTxAmount(formatNominalInput(String(draft.amount)));
      setTxCategory(draft.category);
      setTxDate(draft.date);
      setTxNote(draft.note);
      setTxReceiptImage(draft.receiptImage);
      setTxWalletId(draft.walletId);
      setTxToolPanel('none');
      setSplitEnabled(false);
      setModalOpen(true);
      setSaveNotif('Hasil scan sudah terisi. Cek dulu, lalu tekan Simpan Transaksi ✨');
      return;
    }

    void (async () => {
      try {
        await addTransaction({
          title: draft.title || draft.category,
          amount: draft.amount,
          type: 'expense',
          category: draft.category,
          walletId: draft.walletId,
          date: draft.date,
          ...(draft.note ? { note: draft.note } : {}),
          ...(draft.receiptImage ? { receiptImage: draft.receiptImage } : {}),
        });
        setTxTitle('');
        setTxAmount('');
        setTxNote('');
        setTxReceiptImage('');
        setTxToolPanel('none');
        setSplitEnabled(false);
        setModalOpen(false);
      } catch (err: unknown) {
        setErrorNotif(
          err instanceof Error ? err.message : 'Gagal menyimpan hasil scan struk ke server.',
        );
      }
    })();
  }

  async function handleReceiptScanSplit(draft: ReceiptScanSplitDraft) {
    try {
      await addTransactionsBatch(
        draft.items.map((item, idx) => ({
          title: item.name.slice(0, 60) || draft.merchant || 'Item Struk',
          amount: item.price,
          type: 'expense' as const,
          category: item.category,
          walletId: draft.walletId,
          date: draft.date,
          note: draft.merchant ? `Pecah struk: ${draft.merchant}` : 'Pecah struk',
          ...(idx === 0 && draft.receiptImage ? { receiptImage: draft.receiptImage } : {}),
        })),
      );
      setReceiptScanOpen(false);
      setModalOpen(false);
    } catch (err: unknown) {
      setErrorNotif(err instanceof Error ? err.message : 'Gagal memecah struk menjadi transaksi.');
    }
  }

  async function updateTransaction(txId: string, updatedFields: Omit<Transaction, 'id'>) {
    const current = financeRef.current;
    const oldTx = current.transactions.find((t) => t.id === txId);
    if (!oldTx) {
      throw new Error('Transaksi yang akan diubah tidak ditemukan.');
    }
    const nextTx: Transaction = { ...updatedFields, id: txId };
    const revertedWallets = applyTransactionToWallets(current.wallets, oldTx, true);
    const nextWallets = applyTransactionToWallets(revertedWallets, nextTx, false);
    const nextTransactions = current.transactions.map((t) => (t.id === txId ? nextTx : t));
    await commitFinanceChange(
      {
        ...current,
        wallets: nextWallets,
        transactions: nextTransactions,
      },
      () => apiClient.updateTransaction(txId, nextTx),
    );
    const walletName = nextWallets.find((w) => w.id === nextTx.walletId)?.name || 'Dompet';
    notifyActivityChange(
      'Perubahan transaksi berhasil disimpan!',
      `Transaksi Diperbarui: ${nextTx.title}`,
      `Nominal menjadi ${formatRupiah(nextTx.amount)} (${walletName}).`,
      'transaction',
    );
    notifyBudgetAlertIfCrossed(nextTx, current.transactions, nextTransactions, current.budgets);
  }

  function handleOpenEditTx(tx: Transaction) {
    setEditingTxId(tx.id);
    setTxType(tx.type);
    setTxTitle(tx.title);
    setTxAmount(formatNominalInput(String(tx.amount)));
    setTxCategory(tx.category);
    setTxDate(tx.date);
    setTxNote(tx.note || '');
    setTxTags(Array.isArray(tx.tags) ? tx.tags : []);
    setTxTagInput('');
    setTxReceiptImage(tx.receiptImage || '');
    setTxToolPanel('none');
    setSplitEnabled(false);
    setTxWalletId(tx.walletId);
    if (tx.toWalletId) {
      setTxToWalletId(tx.toWalletId);
    }
    setModalOpen(true);
  }

  async function compressReceiptFile(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Gagal membaca foto struk.'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('Format gambar tidak valid.'));
        img.onload = () => {
          const maxSide = 540;
          const scale = Math.min(1, maxSide / Math.max(img.width, img.height, 1));
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(img.width * scale));
          canvas.height = Math.max(1, Math.round(img.height * scale));
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            reject(new Error('Browser tidak mendukung kompresi gambar.'));
            return;
          }
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL('image/jpeg', 0.58));
        };
        img.src = String(reader.result || '');
      };
      reader.readAsDataURL(file);
    });
  }

  function handleQuickAdd(tpl: QuickTemplate) {
    setConfirmAction({
      title: 'Catat transaksi cepat ini sekarang?',
      description: `${tpl.title} — ${formatRupiah(tpl.amount)} (${tpl.category})`,
      confirmLabel: 'Setujui',
      onConfirm: async () => {
        setConfirmAction(null);
        try {
          await addTransaction({
            title: tpl.title,
            amount: tpl.amount,
            type: tpl.type === 'income' ? 'income' : 'expense',
            category: tpl.category,
            walletId: wallets[1]?.id ?? wallets[0].id,
          });
        } catch (err: unknown) {
          setErrorNotif(err instanceof Error ? err.message : 'Gagal menyimpan transaksi.');
        }
      },
    });
  }

  async function handleSubmitModal(e: React.FormEvent) {
    e.preventDefault();
    if (tourPreviewTxModal) return;
    const amount = parseNominal(txAmount);
    if (!amount || amount <= 0) {
      setErrorNotif('Masukkan nominal transaksi yang valid ya!');
      return;
    }

    if (txType === 'transfer' && (!txToWalletId || txWalletId === txToWalletId)) {
      setErrorNotif('Pilih dompet tujuan transfer yang berbeda dari dompet asal ya!');
      return;
    }

    const payload: Omit<Transaction, 'id'> = {
      title: txTitle.trim() || (txType === 'transfer' ? 'Transfer Saldo' : txCategory),
      amount,
      type: txType,
      category: txType === 'transfer' ? 'Transfer' : txCategory,
      walletId: txWalletId,
      ...(txType === 'transfer' && txToWalletId ? { toWalletId: txToWalletId } : {}),
      date: txDate,
      ...(txNote.trim() ? { note: txNote.trim() } : {}),
      ...(txTags.length > 0 ? { tags: txTags } : {}),
      ...(txReceiptImage ? { receiptImage: txReceiptImage } : {}),
    };

    if (txReceiptImage && txReceiptImage.length > 260_000) {
      setErrorNotif('Ukuran foto struk terlalu besar. Pilih gambar lain yang lebih ringan.');
      return;
    }

    try {
      if (editingTxId) {
        await updateTransaction(editingTxId, payload);
      } else if (splitEnabled && txType === 'expense') {
        const people = Math.max(2, parseInt(splitPeople, 10) || 2);
        const splitRes = computeSplitBill(amount, people);
        const friendName = splitPersonName.trim() || `Patungan (${people - 1} orang)`;
        const dueDt = new Date();
        dueDt.setDate(dueDt.getDate() + 7);
        const dueIso = dueDt.toISOString().slice(0, 10);

        const current = financeRef.current;
        const tx: Transaction = {
          ...payload,
          id: 't-' + Date.now(),
          note: payload.note
            ? `${payload.note} • Patungan ${people} org`
            : `Patungan ${people} org (bagianmu ${formatRupiah(splitRes.sharePerPerson)})`,
        };
        const receivableDebt: DebtItem = {
          id: 'd-split-' + Date.now(),
          person: friendName,
          amount: splitRes.receivableTotal,
          kind: 'receivable',
          paid: false,
          dueDate: dueIso,
          note: `Patungan: ${payload.title} (${formatRupiah(amount)} ÷ ${people})`,
          walletId: payload.walletId,
        };
        const nextWallets = applyTransactionToWallets(current.wallets, tx, false);
        const nextTransactions = [tx, ...current.transactions];
        await commitFinanceChange({
          ...current,
          wallets: nextWallets,
          transactions: nextTransactions,
          debts: [receivableDebt, ...current.debts],
        });
        notifyActivityChange(
          `Catat & Piutang patungan ${formatRupiah(splitRes.receivableTotal)} dibuat!`,
          `Patungan Tersimpan: ${tx.title}`,
          `Keluar ${formatRupiah(amount)} + Piutang ${friendName} ${formatRupiah(splitRes.receivableTotal)}.`,
          'transaction',
        );
      } else {
        await addTransaction(payload);
      }
      setEditingTxId(null);
      setTxTitle('');
      setTxAmount('');
      setTxNote('');
      setTxTags([]);
      setTxTagInput('');
      setTxReceiptImage('');
      setTxToolPanel('none');
      setSplitEnabled(false);
      setSplitPersonName('');
      setCalcExpr('');
      setFxAmount('');
      setModalOpen(false);
    } catch (err: unknown) {
      setErrorNotif(err instanceof Error ? err.message : 'Gagal menyimpan transaksi ke server.');
    }
  }

  async function handleDeleteTx(tx: Transaction) {
    const current = financeRef.current;
    const nextWallets = applyTransactionToWallets(current.wallets, tx, true);
    const nextTransactions = current.transactions.filter((item) => item.id !== tx.id);
    const nextDeleted = { ...(current.deletedIds || {}), [tx.id]: Date.now() };
    try {
      await commitFinanceChange(
        {
          ...current,
          wallets: nextWallets,
          transactions: nextTransactions,
          deletedIds: nextDeleted,
        },
        () => apiClient.deleteTransaction(tx.id),
      );
      const willTryNative =
        isNativeCapacitor() && notifPrefsRef.current.activityNotificationsEnabled;
      setPlayPopupDing(!willTryNative);
      setUndoTx(tx);
      void triggerActivityDeviceNotification(
        `Transaksi Dihapus: ${tx.title}`,
        `Nominal ${formatRupiah(tx.amount)} dihapus dan saldo dompet disesuaikan.`,
        { kind: 'transaction', enabled: notifPrefsRef.current.activityNotificationsEnabled },
      ).then(({ nativeScheduled }) => {
        if (willTryNative && !nativeScheduled) playDingSound();
      });
    } catch (err: unknown) {
      setErrorNotif(err instanceof Error ? err.message : 'Gagal menghapus transaksi dari server.');
    }
  }

  async function handleBatchDeleteTx(ids: string[]) {
    if (ids.length === 0) return;
    const idSet = new Set(ids);
    const current = financeRef.current;
    const toRemove = current.transactions.filter((t) => idSet.has(t.id));
    if (toRemove.length === 0) return;
    let nextWallets = current.wallets;
    for (const tx of toRemove) {
      nextWallets = applyTransactionToWallets(nextWallets, tx, true);
    }
    const now = Date.now();
    const nextDeleted = { ...(current.deletedIds || {}) };
    for (const id of ids) {
      nextDeleted[id] = now;
    }
    const nextTransactions = current.transactions.filter((t) => !idSet.has(t.id));
    try {
      await commitFinanceChange({
        ...current,
        wallets: nextWallets,
        transactions: nextTransactions,
        deletedIds: nextDeleted,
      });
      setSelectedTxIds([]);
      setTxSelectMode(false);
      notifyActivityChange(
        `${toRemove.length} transaksi terpilih berhasil dihapus!`,
        'Hapus Massal Transaksi',
        `${toRemove.length} catatan dihapus dan saldo dompet disesuaikan.`,
        'transaction',
      );
    } catch (err: unknown) {
      setErrorNotif(err instanceof Error ? err.message : 'Gagal menghapus beberapa transaksi.');
    }
  }

  async function handleUndoDelete() {
    if (!undoTx) return;
    const restoreTx = undoTx;
    const current = financeRef.current;
    const nextWallets = applyTransactionToWallets(current.wallets, restoreTx, false);
    const nextTransactions = [restoreTx, ...current.transactions];
    const nextDeleted = { ...(current.deletedIds || {}) };
    delete nextDeleted[restoreTx.id];
    try {
      await commitFinanceChange(
        {
          ...current,
          wallets: nextWallets,
          transactions: nextTransactions,
          deletedIds: nextDeleted,
        },
        () => apiClient.createTransaction(restoreTx),
      );
      setUndoTx(null);
      notifyActivityChange(
        'Transaksi berhasil dipulihkan!',
        `Transaksi Dipulihkan: ${restoreTx.title}`,
        `${formatRupiah(restoreTx.amount)} dikembalikan ke catatanmu.`,
        'transaction',
      );
    } catch (err: unknown) {
      setErrorNotif(err instanceof Error ? err.message : 'Gagal memulihkan transaksi.');
    }
  }

  async function handleExportFile(
    format: ExportFormat,
    targetTransactions = transactions,
    periodLabel?: string,
  ) {
    const res = await exportTransactionsFile(targetTransactions, wallets, format, { periodLabel });
    if (res.ok) {
      const label =
        format === 'xlsx' ? 'Excel (.xlsx)' : format === 'pdf' ? 'PDF (.pdf)' : 'CSV (.csv)';
      const loc = res.displayPath || res.fileName;
      notifyActivityChange(
        `Laporan ${label} tersimpan di ${loc}`,
        `Ekspor ${label} Selesai`,
        `${targetTransactions.length} catatan tersimpan di ${loc}.`,
        'export',
      );
    } else {
      setErrorNotif(res.error || 'Gagal mengekspor laporan.');
    }
  }

  function handleExportBackupJson() {
    const payload = {
      app: 'Catatanku ID',
      exportedAt: new Date().toISOString(),
      data: financeRef.current,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const fileName = `catatanku-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    notifyActivityChange(
      'Cadangan data (.json) berhasil diunduh!',
      'Backup Data JSON Selesai',
      `File ${fileName} berhasil diunduh.`,
      'export',
    );
  }

  async function handleImportBackupJson(file: File) {
    try {
      const text = await file.text();
      const parsed = validateBackupPayload(JSON.parse(text));
      if (!parsed) {
        setErrorNotif('Format file backup JSON tidak valid atau kosong.');
        return;
      }
      setConfirmAction({
        title: 'Pulihkan data dari backup JSON?',
        description: `${parsed.wallets.length} dompet & ${parsed.transactions.length} transaksi akan menggantikan data saat ini.`,
        confirmLabel: 'Pulihkan',
        onConfirm: async () => {
          setConfirmAction(null);
          try {
            await commitFinanceChange(parsed);
            notifyActivityChange(
              'Data berhasil dipulihkan dari file backup JSON!',
              'Pulihkan Backup Selesai',
              `${parsed.wallets.length} dompet & ${parsed.transactions.length} transaksi berhasil dipulihkan.`,
              'export',
            );
          } catch (err: unknown) {
            setErrorNotif(err instanceof Error ? err.message : 'Gagal memulihkan data.');
          }
        },
      });
    } catch {
      setErrorNotif('Gagal membaca file JSON. Pastikan file tidak rusak.');
    }
  }

  async function handleImportCsvFile(file: File) {
    try {
      const text = await file.text();
      const current = financeRef.current;
      const parsed = parseCsvTransactions(
        text,
        current.wallets,
        current.wallets[0]?.id || INITIAL_WALLETS[0].id,
      );
      if (parsed.transactions.length === 0) {
        setErrorNotif('Tidak ada baris transaksi valid yang bisa diimpor dari file CSV ini.');
        return;
      }
      setConfirmAction({
        title: `Impor ${parsed.transactions.length} transaksi dari CSV?`,
        description:
          parsed.skippedRows > 0
            ? `${parsed.transactions.length} transaksi valid akan ditambahkan & saldo dompet diperbarui (${parsed.skippedRows} baris dilewati).`
            : `${parsed.transactions.length} transaksi akan ditambahkan ke catatanmu dan memperbarui saldo dompet.`,
        confirmLabel: 'Impor Sekarang',
        onConfirm: async () => {
          setConfirmAction(null);
          try {
            const latest = financeRef.current;
            let nextWallets = latest.wallets;
            for (const tx of parsed.transactions) {
              nextWallets = applyTransactionToWallets(nextWallets, tx, false);
            }
            const nextTransactions = [...parsed.transactions, ...latest.transactions].sort((a, b) =>
              (b.date || '').localeCompare(a.date || ''),
            );
            await commitFinanceChange({
              ...latest,
              wallets: nextWallets,
              transactions: nextTransactions,
            });
            notifyActivityChange(
              `${parsed.transactions.length} transaksi dari CSV berhasil diimpor!`,
              'Impor CSV Selesai',
              `${parsed.transactions.length} catatan ditambahkan ke aplikasi.`,
              'export',
            );
          } catch (err: unknown) {
            setErrorNotif(err instanceof Error ? err.message : 'Gagal mengimpor file CSV.');
          }
        },
      });
    } catch {
      setErrorNotif('Gagal membaca file CSV. Pastikan format teks valid.');
    }
  }

  function closeAllFormModals() {
    setModalOpen(false);
    setGoalModalOpen(false);
    setEditingGoalTarget(null);
    setDebtModalOpen(false);
    setEditingDebtTarget(null);
    setPartialDebtTarget(null);
    setAddWalletOpen(false);
    setEditingWalletTarget(null);
    setAdjustWalletTarget(null);
    setBudgetModalOpen(false);
    setDepositGoalTarget(null);
    setInitialBalanceOpen(false);
    setQuickTplModalOpen(false);
    setFeedbackModalOpen(false);
    setDonationModalOpen(false);
    setProfileModalOpen(false);
    setNotifModalOpen(false);
    setLogoutModalOpen(false);
  }

  navigateNotifRouteRef.current = (route: NotificationRouteTarget) => {
    closeAllFormModals();
    setTabLoading(false);

    const scrollToSelector = (selector: string) => {
      window.setTimeout(() => {
        const el = document.querySelector<HTMLElement>(selector);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      }, 140);
    };

    switch (route) {
      case 'add_transaction':
        setTab('home');
        setEditingTxId(null);
        setTxType('expense');
        setTxTitle('');
        setTxAmount('');
        setTxNote('');
        setTxReceiptImage('');
        setTxCategory('Makan');
        setTxDate(new Date().toISOString().slice(0, 10));
        setModalOpen(true);
        return;
      case 'transactions':
        setTab('home');
        scrollToSelector('[data-tour="transactions-card"]');
        return;
      case 'budget':
        setTab('home');
        scrollToSelector('[data-tour="budget-card"]');
        return;
      case 'recurring':
        setTab('home');
        scrollToSelector('[data-tour="recurring-section"]');
        return;
      case 'wallets':
        setTab('wallets');
        return;
      case 'goals':
        setTab('goals');
        scrollToSelector('[data-tour="goals-section"]');
        return;
      case 'debts':
        setTab('goals');
        scrollToSelector('[data-tour="debts-section"]');
        return;
      case 'reports':
        setTab('reports');
        return;
      case 'security':
        setProfileModalOpen(true);
        return;
      case 'inbox':
        setNotifModalOpen(true);
        return;
      case 'home':
      default:
        setTab('home');
        return;
    }
  };

  function handleRequestPushNotification() {
    closeAllFormModals();
    setNotifModalOpen(true);
  }

  async function handleEnablePush() {
    const activePrefs = notifPrefs;
    saveNotificationPreferences(activePrefs);
    // Tutup modal pengaturan segera agar tidak bertumpuk dengan popup hasil/error
    setNotifModalOpen(false);

    const permRes = await requestNotificationPermission({ skipPushRegistration: true });
    if (!permRes.granted) {
      setErrorNotif(permRes.error || 'Izin notifikasi belum aktif.');
      return;
    }

    const scheduled = await scheduleDailyLocalNotifications(financialSnapshot, activePrefs, false);
    if (scheduled || !('Notification' in window)) {
      setSaveNotif('Pengaturan notifikasi pagi, siang, sore & suara aktif!');
    } else {
      setSaveNotif('Pengaturan notifikasi & suara berhasil disimpan!');
    }

    // Daftarkan token push FCM di latar belakang tanpa memblokir UI
    requestNotificationPermission({ skipPushRegistration: false })
      .then((pushRes) => {
        if (pushRes.granted && pushRes.token) {
          const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Jakarta';
          return apiClient
            .registerFcmToken({
              token: pushRes.token,
              timezone,
              reminderTime: activePrefs.morningTime,
              userName: financialSnapshot.userName,
            })
            .catch(() => {});
        }
      })
      .catch(() => {});
  }

  function handleRequestTestNotification() {
    const activePrefs = notifPrefs;
    saveNotificationPreferences(activePrefs);
    // Tutup modal pengaturan notifikasi dulu supaya tidak bertumpuk dengan popup konfirmasi
    setNotifModalOpen(false);
    const content = buildNotificationContent('tes', financialSnapshot, activePrefs);
    setConfirmAction({
      title: 'Kirim Tes Notif Sekarang?',
      description: content.largeBody,
      confirmLabel: 'Setujui',
      onConfirm: async () => {
        setConfirmAction(null);
        const res = await requestNotificationPermission({ skipPushRegistration: true });
        if (res.granted) {
          const sent = await sendTestNotification(content.title, content.body, {
            largeBody: content.largeBody,
            summaryText: content.summaryText,
            speechText: content.speechText,
            prefs: activePrefs,
          });
          if (sent) {
            setSaveNotif(
              activePrefs.soundMode === 'tts'
                ? 'Tes notifikasi dikirim dengan suara bacaan (TTS)!'
                : 'Tes notifikasi berhasil dikirim!',
            );
          } else {
            setErrorNotif('Gagal mengirim tes notifikasi. Coba aktifkan izin notifikasi di pengaturan HP.');
          }
        } else {
          setErrorNotif(res.error || 'Izin notifikasi belum aktif.');
        }
      },
    });
  }

  function renderCategoryIcon(category: string, type: TransactionType) {
    if (type === 'transfer') return <ArrowLeftRight className="w-4 h-4" />;
    if (type === 'income') return <Briefcase className="w-4 h-4" />;
    if (category === 'Minuman' || category === 'Jajan') return <Coffee className="w-4 h-4" />;
    if (category === 'Transportasi' || category === 'Transport') return <Bike className="w-4 h-4" />;
    if (category === 'Keperluan') return <ShoppingBag className="w-4 h-4" />;
    if (category === 'Game') return <Gamepad2 className="w-4 h-4" />;
    return <Utensils className="w-4 h-4" />;
  }

  if (!authReady || enteringApp) {
    return (
      <Suspense fallback={<RouteLoadingFallback />}>
        <RemotionLoadingScreen />
      </Suspense>
    );
  }

  if (systemControl.maintenanceEnabled) {
    const isOldDefaultTitle =
      systemControl.maintenanceTitle === 'Sedang Pemeliharaan Sebentar' ||
      systemControl.maintenanceTitle === 'Bentar ya, lagi dirapiin dulu!';
    const isOldDefaultMsg =
      systemControl.maintenanceMessage.startsWith(
        'Catatanku ID sedang diperbarui agar makin cepat',
      ) || systemControl.maintenanceMessage.startsWith('Lagi beres-beres beberapa hal');
    const displayTitle = isOldDefaultTitle
      ? 'Tunggu sebentar ya, lagi dipoles biar makin gemes & ngebut!'
      : systemControl.maintenanceTitle;
    const displayMessage = isOldDefaultMsg
      ? 'Kucing Catatanku lagi sibuk ngencengin baut server biar nanti pas kamu nyatet jajan makin sat-set tanpa lemot. Minum air putih dulu gih, bentar lagi balik kok!'
      : systemControl.maintenanceMessage;

    return (
      <div className="min-h-screen w-full overflow-x-hidden bg-[#eef7fc] flex items-center justify-center p-4">
        <div className="relative w-full max-w-sm bg-white rounded-[32px] p-6 border-2 border-[#1E3A5F] shadow-[0_8px_0_#1E3A5F] text-center space-y-4 animate-[fadeInUp_0.3s_ease-out] overflow-hidden">
          <div className="pt-1">
            <CatMaintenanceSvg />
          </div>

          <div className="space-y-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FFF9E6] border border-amber-300 text-[11px] font-extrabold text-amber-900">
              <Wrench className="w-3 h-3 text-[#DB2777]" />
              Lagi Upgrade Sebentar
            </span>
            <h1 className="text-lg font-extrabold text-[#1E3A5F] leading-snug">
              {displayTitle}
            </h1>
            <p className="text-xs text-slate-600 leading-relaxed px-1">
              {displayMessage}
            </p>
          </div>

          <div className="space-y-2">
            {systemControl.maintenanceEta && (
              <div className="inline-flex items-center justify-center gap-1.5 text-[11px] font-extrabold text-[#0369A1] bg-[#EBF5FF] border border-[#B8E0F6] rounded-full px-3.5 py-1.5">
                <span className="w-2 h-2 rounded-full bg-pink-400 animate-pulse" />
                <span>{systemControl.maintenanceEta}</span>
              </div>
            )}

            <div className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-2xl bg-[#F4FAFF] border border-[#B8E0F6]/80 text-[11px] font-semibold text-[#1E3A5F]">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <span>Tenang, saldo &amp; semua catatanmu 100% aman kok!</span>
            </div>
          </div>

          <div className="space-y-2 pt-1">
            <button
              type="button"
              disabled={checkingMaintenance}
              onClick={async () => {
                setCheckingMaintenance(true);
                setMaintenanceRetryNote(null);
                try {
                  const latest = await fetchSystemControl({ force: true });
                  setSystemControl(latest);
                  if (latest.maintenanceEnabled) {
                    setMaintenanceRetryNote(
                      'Masih dipanasin dikit lagi nih, coba klik lagi sebentar ya!',
                    );
                  }
                } finally {
                  setCheckingMaintenance(false);
                }
              }}
              className="w-full inline-flex items-center justify-center gap-1.5 py-3 rounded-2xl bg-pink-300 hover:bg-pink-400 active:translate-y-0.5 text-white font-extrabold text-xs border-2 border-[#1E3A5F] shadow-[0_3px_0_#1E3A5F] transition disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${checkingMaintenance ? 'animate-spin' : ''}`} />
              {checkingMaintenance ? 'Lagi ngecek...' : 'Coba Masuk Lagi'}
            </button>

            {maintenanceRetryNote && (
              <p className="text-[11px] font-semibold text-[#9D174D] bg-[#FFF0F6] border border-[#FFB7D5] rounded-xl px-3 py-1.5">
                {maintenanceRetryNote}
              </p>
            )}
          </div>

          <p className="text-[10.5px] font-semibold text-slate-400 pt-1">
            Catatanku <span className="text-pink-400 font-extrabold">ID</span> • Semoga harimu menyenangkan!
          </p>
        </div>
      </div>
    );
  }

  if (accountBlocked && user) {
    return (
      <div className="min-h-screen w-full overflow-x-hidden bg-[#eef7fc] flex items-center justify-center p-4">
        <div className="w-full max-w-sm bg-white rounded-3xl p-6 border-2 border-[#1E3A5F] shadow-xl text-center space-y-4">
          <div className="w-16 h-16 mx-auto rounded-full bg-[#FFF0F6] border-2 border-[#1E3A5F] flex items-center justify-center">
            <ShieldAlert className="w-7 h-7 text-[#DB2777]" />
          </div>
          <h1 className="text-lg font-extrabold text-[#1E3A5F]">Akun Sementara Dinonaktifkan</h1>
          <p className="text-xs text-slate-600 leading-relaxed">
            Akses akun <span className="font-bold text-[#1E3A5F]">{user.email}</span> sedang dinonaktifkan oleh admin. Hubungi admin Catatanku ID untuk mengaktifkan kembali.
          </p>
          <button
            type="button"
            onClick={() => {
              setAccountBlocked(false);
              signOut(auth);
            }}
            className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 rounded-2xl bg-pink-300 hover:bg-pink-400 text-white font-bold text-xs border-2 border-[#1E3A5F] shadow-[0_2px_0_#1E3A5F]"
          >
            <LogOut className="w-4 h-4" />
            Keluar Akun
          </button>
        </div>
      </div>
    );
  }

  if (!user && !guestMode) {
    return (
      <AuthScreen
        onGuestEnter={() => setGuestMode(true)}
        turnstileSiteKey={systemControl.turnstileSiteKey}
      />
    );
  }

  if (pinLocked && pinConfigured) {
    return (
      <PinLockScreen
        userId={user?.uid ?? null}
        onUnlocked={() => setPinLocked(false)}
        onForgotPinReset={async () => {
          clearUserPin(user?.uid ?? null);
          setPinConfigured(false);
          setPinLocked(false);
          if (user) {
            await signOut(auth).catch(() => {});
          } else {
            setGuestMode(false);
          }
        }}
      />
    );
  }

  return (
    <div className="min-h-screen w-full overflow-x-hidden flex flex-col md:flex-row bg-[#eef7fc] text-slate-800">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:w-60 md:flex-col md:fixed md:inset-y-0 bg-white border-r border-sky-100 p-5 justify-between">
        <div className="space-y-8">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-white border border-sky-100 flex items-center justify-center shadow-sm p-1.5">
              <img
                src="https://files.catbox.moe/lvh10k.webp"
                alt="Catatku Logo"
                className="w-full h-full object-contain rounded-xl"
              />
            </div>
            <div>
              <h1 className="font-bold text-slate-800 leading-none">Catatku</h1>
              <p className="text-xs text-slate-400 mt-1">Pastel Finance</p>
            </div>
          </div>

          <nav className="space-y-1.5">
            {[
              { id: 'home', label: 'Beranda', icon: Home },
              { id: 'reports', label: 'Laporan', icon: PieChart },
              { id: 'wallets', label: 'Dompet', icon: WalletIcon },
              { id: 'goals', label: 'Target & Utang', icon: Target },
            ].map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => switchTab(item.id as Tab)}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-2xl text-sm font-medium transition ${
                    active
                      ? 'bg-sky-100/80 text-sky-900 font-semibold'
                      : 'text-slate-500 hover:bg-slate-50 hover:text-slate-800'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {item.label}
                </button>
              );
            })}
          </nav>
        </div>

        <button
          data-tour="add-tx-btn"
          onClick={() => setModalOpen(true)}
          className="w-full flex items-center justify-center gap-2 py-3 rounded-2xl bg-sky-200 hover:bg-sky-300 text-sky-950 font-semibold text-sm transition shadow-sm"
        >
          <Plus className="w-4 h-4" />
          Catat Cepat
        </button>
      </aside>

      {/* Main Content */}
      <div className="flex-1 md:pl-60 pb-24 md:pb-10 pt-[calc(3.5rem+env(safe-area-inset-top))] sm:pt-[calc(4rem+env(safe-area-inset-top))]">
        <header
          style={{ paddingTop: 'env(safe-area-inset-top)' }}
          className="fixed top-0 inset-x-0 md:left-60 z-30 bg-white/95 backdrop-blur-md border-b border-sky-100"
        >
          <div className="max-w-5xl mx-auto px-3 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setProfileModalOpen(true)}
              className="flex items-center gap-1.5 sm:gap-2 md:hidden text-left min-w-0"
              title="Pengaturan Profil & Dompet"
            >
              <div className="w-7 h-7 sm:w-9 sm:h-9 rounded-full bg-[#EBF5FF] border-2 border-[#1E3A5F] flex items-center justify-center overflow-hidden p-0.5 shrink-0">
                <CatAvatarSvg />
              </div>
              <span className="font-extrabold text-[#1E3A5F] text-[13px] sm:text-base tracking-tight whitespace-nowrap truncate">
                Catatanku <span className="text-[#F472B6]">ID</span>
              </span>
            </button>
            <div className="hidden md:block text-sm font-medium text-slate-500 capitalize">
              Ringkasan Keuangan —{' '}
              {new Date().toLocaleDateString('id-ID', { month: 'long', year: 'numeric' })}
            </div>

            <div data-tour="header-actions" className="flex items-center gap-0.5 sm:gap-2 shrink-0">
              <button
                type="button"
                onClick={() => void handleRefreshApp()}
                disabled={isRefreshing}
                title="Segarkan Data & Sinkronisasi Cloud"
                aria-label="Segarkan data"
                className="p-1.5 sm:p-2.5 rounded-xl sm:rounded-2xl bg-[#EBF5FF] hover:bg-sky-100 text-[#0369A1] transition active:scale-95 disabled:opacity-60"
              >
                <RefreshCw className={`w-4 h-4 sm:w-5 sm:h-5 ${isRefreshing ? 'animate-spin' : ''}`} />
              </button>
              <button
                type="button"
                onClick={() => setDarkMode((prev) => !prev)}
                title={darkMode ? 'Beralih ke Mode Pastel Terang' : 'Beralih ke Mode Gelap'}
                aria-label="Ubah tema tampilan"
                className="p-1.5 sm:p-2.5 rounded-xl sm:rounded-2xl bg-[#FFF9E6] hover:bg-amber-100 text-[#1E3A5F] transition active:scale-95"
              >
                {darkMode ? <Sun className="w-4 h-4 sm:w-5 sm:h-5" /> : <Moon className="w-4 h-4 sm:w-5 sm:h-5" />}
              </button>
              {systemControl.donationEnabled && systemControl.donationQrisImage && (
                <button
                  type="button"
                  onClick={() => {
                    setDonationMilestoneMode(false);
                    setDonationModalOpen(true);
                  }}
                  title={systemControl.donationTitle || 'Traktir Es Matcha Developer'}
                  aria-label="Traktir Es Matcha Developer"
                  className="relative p-1.5 sm:p-2.5 rounded-xl sm:rounded-2xl bg-[#FFF0F6] hover:bg-pink-100 text-[#DB2777] transition active:scale-95"
                >
                  <Coffee className="w-4 h-4 sm:w-5 sm:h-5" />
                  <span className="absolute top-1 right-1 sm:top-1.5 sm:right-1.5 w-2 h-2 rounded-full bg-amber-400" />
                </button>
              )}
              <button
                type="button"
                onClick={startInteractiveTour}
                title="Panduan Cara Pakai"
                aria-label="Panduan Cara Pakai"
                className="p-1.5 sm:p-2.5 rounded-xl sm:rounded-2xl bg-sky-50 hover:bg-sky-100 text-sky-700 transition active:scale-95"
              >
                <HelpCircle className="w-4 h-4 sm:w-5 sm:h-5" />
              </button>
              <button
                type="button"
                onClick={handleRequestPushNotification}
                title="Kotak Notifikasi & Pengingat"
                aria-label="Kotak Notifikasi & Pengingat"
                className="relative p-1.5 sm:p-2.5 rounded-xl sm:rounded-2xl bg-[#EBF5FF] hover:bg-sky-100 text-[#0369A1] transition active:scale-95"
              >
                <Bell className="w-4 h-4 sm:w-5 sm:h-5" />
                {unreadInboxCount > 0 ? (
                  <span className="absolute -top-1 -right-1 min-w-[16px] h-[16px] sm:min-w-[18px] sm:h-[18px] px-1 rounded-full bg-[#F472B6] border-2 border-white text-white text-[9px] font-extrabold flex items-center justify-center">
                    {unreadInboxCount > 9 ? '9+' : unreadInboxCount}
                  </span>
                ) : (
                  transactions.length > 0 && (
                    <span className="absolute top-1 right-1 sm:top-1.5 sm:right-1.5 w-2 h-2 rounded-full bg-pink-400" />
                  )
                )}
              </button>
              <button
                type="button"
                onClick={() => setProfileModalOpen(true)}
                title="Akun & Pengaturan"
                aria-label="Akun & Pengaturan"
                className="p-1.5 sm:p-2.5 rounded-xl sm:rounded-2xl bg-pink-50 hover:bg-pink-100 text-pink-600 transition active:scale-95"
              >
                <UserIcon className="w-4 h-4 sm:w-5 sm:h-5" />
              </button>
            </div>
          </div>
        </header>

        <main className="max-w-5xl mx-auto px-4 sm:px-6 pt-5 space-y-6">
          {(pullDistance > 12 || isRefreshing) && (
            <div className="flex justify-center -mt-2 transition-all">
              <div className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white border-2 border-[#B8E0F6] shadow-sm text-[11px] font-bold text-[#0369A1]">
                <RefreshCw
                  className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin text-[#DB2777]' : ''}`}
                />
                <span>
                  {isRefreshing
                    ? 'Menyegarkan data...'
                    : pullDistance >= 52
                      ? 'Lepaskan untuk refresh'
                      : 'Tarik ke bawah untuk refresh'}
                </span>
              </div>
            </div>
          )}

          {/* Global Admin Announcement Banner */}
          {systemControl.announcementEnabled && showAnnouncement && (
            <div
              className={`flex items-start justify-between gap-3 px-4 py-3 rounded-2xl border-2 text-[#1E3A5F] ${
                systemControl.announcementTone === 'promo'
                  ? 'bg-[#FFF0F6] border-[#FFB7D5]'
                  : systemControl.announcementTone === 'warning'
                    ? 'bg-[#FFF9E6] border-amber-300'
                    : 'bg-[#EBF5FF] border-[#B8E0F6]'
              }`}
            >
              <div className="flex items-start gap-2.5 min-w-0">
                <span className="w-8 h-8 rounded-xl bg-white border border-[#1E3A5F]/20 flex items-center justify-center shrink-0 mt-0.5">
                  <Megaphone className="w-4 h-4 text-[#0369A1]" />
                </span>
                <div className="text-xs leading-snug min-w-0">
                  <p className="font-extrabold text-[#1E3A5F]">{systemControl.announcementTitle}</p>
                  <p className="text-slate-600 mt-0.5">{systemControl.announcementMessage}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowAnnouncement(false)}
                className="text-xs font-bold text-slate-400 hover:text-[#1E3A5F] px-1.5 py-0.5 shrink-0"
              >
                Tutup
              </button>
            </div>
          )}

          {/* Daily Reminder Banner */}
          {showBanner && (
            <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-[#FFE9F2] border border-[#FFB7D5] text-[#1E3A5F]">
              <div className="flex items-center gap-2.5">
                <span className="w-8 h-8 rounded-xl bg-white/80 flex items-center justify-center text-[#DB2777] shrink-0">
                  <Bell className="w-4 h-4" />
                </span>
                <svg className="w-5 h-5 shrink-0" viewBox="0 0 32 32" aria-hidden="true">
                  <ellipse cx="16" cy="20" rx="6" ry="5" fill="#FFB7D5" stroke="#1E3A5F" strokeWidth="1.8" />
                  <circle cx="9" cy="12" r="2.5" fill="#FFB7D5" stroke="#1E3A5F" strokeWidth="1.5" />
                  <circle cx="16" cy="9" r="2.5" fill="#FFB7D5" stroke="#1E3A5F" strokeWidth="1.5" />
                  <circle cx="23" cy="12" r="2.5" fill="#FFB7D5" stroke="#1E3A5F" strokeWidth="1.5" />
                </svg>
                <div className="text-xs sm:text-sm leading-snug">
                  {transactions.length === 0 ? (
                    <span className="text-[#1E3A5F]/90 font-medium">
                      Belum ada catatan hari ini. Yuk, mulai catat pengeluaran atau pemasukanmu!
                    </span>
                  ) : (
                    <>
                      <span className="font-bold">Pengingat Harian:</span>{' '}
                      <span className="text-[#1E3A5F]/85">
                        Jangan lupa catat pengeluaranmu hari ini ya!
                      </span>
                    </>
                  )}
                </div>
              </div>
              <button
                onClick={() =>
                  setConfirmAction({
                    title: 'Tutup pengingat hari ini?',
                    description: 'Kamu tetap bisa mengaktifkan pengingat lewat ikon lonceng di atas.',
                    confirmLabel: 'Setujui',
                    onConfirm: () => {
                      setShowBanner(false);
                      setConfirmAction(null);
                    },
                  })
                }
                className="text-xs font-bold text-[#DB2777] hover:text-pink-800 px-2 py-1 shrink-0"
              >
                Tutup
              </button>
            </div>
          )}

          {tabLoading ? (
            <DashboardSkeleton />
          ) : (
            <div key={tab} className="space-y-6 animate-[slideSwitch_0.3s_ease-out]">
              {tab === 'home' && (
            <>
              {/* Top Grid */}
              <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <div className="lg:col-span-7 flex flex-col gap-3.5">
                <div
                  data-tour="balance-card"
                  className="rounded-3xl bg-white p-5 sm:p-6 border-2 border-[#B8E0F6] shadow-sm relative overflow-hidden"
                >
                  <div className="relative">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                            TOTAL SALDO KAMU
                          </p>
                          <button
                            type="button"
                            onClick={toggleHideBalances}
                            title={hideBalances ? 'Tampilkan Nominal' : 'Sembunyikan Nominal'}
                            aria-label={hideBalances ? 'Tampilkan nominal saldo' : 'Sembunyikan nominal saldo'}
                            className="p-1 rounded-full bg-[#F4FAFF] hover:bg-sky-100 border border-[#B8E0F6] text-[#0369A1] transition"
                          >
                            {hideBalances ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                          </button>
                        </div>
                        <h2 className="text-[26px] sm:text-4xl font-extrabold text-[#1E3A5F] mt-1 tabular-nums leading-tight break-words">
                          {maskMoneyDisplay(formatRupiah(totalBalance), hideBalances)}
                        </h2>
                        {hasLockedWallets && (
                          <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#EBF5FF] border border-[#B8E0F6] text-[#0369A1]">
                              Harian: {maskMoneyDisplay(formatRupiah(unlockedBalance), hideBalances)}
                            </span>
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#FFF9E6] border border-amber-200 text-amber-900">
                              🔒 Terkunci: {maskMoneyDisplay(formatRupiah(lockedBalance), hideBalances)}
                            </span>
                          </div>
                        )}
                        <p className="text-[11px] leading-snug text-slate-400 mt-1">
                          Total catatan semua dompetmu (bukan rekening bank asli)
                        </p>
                      </div>
                      <div className="shrink-0 -mt-1 -mr-1 pointer-events-none">
                        <CatCoinMascotSvg />
                      </div>
                    </div>
                    <button
                      type="button"
                      data-tour="initial-balance-btn"
                      onClick={openInitialBalanceModal}
                      className="mt-3 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#FFF0F6] hover:bg-pink-100 text-[#1E3A5F] border-2 border-[#1E3A5F]/25 text-[11px] font-bold transition active:scale-95"
                    >
                      <Plus className="w-3.5 h-3.5 text-[#DB2777]" />
                      {wallets.every((w) => w.balance === 0)
                        ? 'Isi Saldo Awal Kamu'
                        : 'Atur / Tambah Saldo Awal'}
                    </button>

                    <div className="grid grid-cols-2 gap-2.5 sm:gap-3 mt-4">
                      <div className="rounded-2xl bg-[#EBF5FF] p-3 sm:p-3.5 border border-[#B8E0F6] min-w-0">
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-[#0369A1]">
                          <span className="w-2 h-2 rounded-full bg-sky-400" />
                          Pemasukan
                          <TrendingUp className="w-3.5 h-3.5 ml-auto" />
                        </div>
                        <p className="text-sm sm:text-lg font-bold text-emerald-600 mt-1 tabular-nums break-words">
                          {hideBalances ? 'Rp ••••••' : `+${formatRupiah(totalIncome)}`}
                        </p>
                      </div>

                      <div className="rounded-2xl bg-[#FFF0F6] p-3 sm:p-3.5 border border-[#FFB7D5] min-w-0">
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-[#BE185D]">
                          <span className="w-2 h-2 rounded-full bg-pink-400" />
                          Pengeluaran
                          <TrendingDown className="w-3.5 h-3.5 ml-auto" />
                        </div>
                        <p className="text-sm sm:text-lg font-bold text-rose-600 mt-1 tabular-nums break-words">
                          {hideBalances ? 'Rp ••••••' : `-${formatRupiah(totalExpense)}`}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>

                {systemControl.donationEnabled && systemControl.donationQrisImage && (
                  <div className="rounded-3xl bg-[#FFF0F6] px-4 py-3 border-2 border-[#FFB7D5] shadow-sm flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-9 h-9 rounded-2xl bg-white border-2 border-[#1E3A5F] flex items-center justify-center shrink-0">
                        <Coffee className="w-4 h-4 text-[#DB2777]" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs sm:text-sm font-extrabold text-[#1E3A5F] leading-tight truncate">
                          {systemControl.donationTitle || 'Traktir Es Matcha Developer'}
                        </p>
                        <p className="text-[11px] text-slate-600 leading-snug mt-0.5">
                          Dukung server tetap gratis
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setDonationMilestoneMode(false);
                        setDonationModalOpen(true);
                      }}
                      className="shrink-0 inline-flex items-center justify-center gap-1 px-3.5 py-2 rounded-2xl bg-pink-300 hover:bg-pink-400 active:scale-95 text-white font-extrabold text-xs border-2 border-[#1E3A5F] shadow-[0_2px_0_#1E3A5F] transition whitespace-nowrap"
                    >
                      <Coffee className="w-3.5 h-3.5" />
                      Lihat QRIS
                    </button>
                  </div>
                )}
                </div>

                {/* Wallets & Quick Templates */}
                <div className="lg:col-span-5 flex flex-col justify-between gap-4">
                  <div className="rounded-3xl bg-white p-5 border border-slate-100 shadow-sm space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="font-semibold text-[#1E3A5F] text-sm">Dompet Saya</h3>
                      <span className="text-xs text-sky-600 font-semibold bg-sky-50 px-2.5 py-0.5 rounded-full">
                        {wallets.filter((w) => w.balance > 0).length} Aktif
                      </span>
                    </div>

                    {wallets.every((w) => w.balance === 0) && (
                      <div className="flex items-center gap-3 p-3 rounded-2xl bg-pink-50/60 border border-pink-100">
                        <SleepingWalletSvg />
                        <div className="flex-1">
                          <p className="text-xs font-medium text-slate-600 leading-snug">
                            Belum ada dompet aktif. Tambah dompet pertamamu!
                          </p>
                          <button
                            type="button"
                            onClick={() => setAddWalletOpen(true)}
                            className="mt-1.5 inline-flex items-center gap-1 px-3 py-1 rounded-full bg-white border border-[#1E3A5F]/30 text-[11px] font-bold text-[#1E3A5F] hover:bg-sky-50 transition"
                          >
                            + Tambah Dompet
                          </button>
                        </div>
                      </div>
                    )}

                    <div className="grid grid-cols-3 gap-2">
                      {wallets.map((w) => (
                        <button
                          key={w.id}
                          type="button"
                          onClick={() => setProfileModalOpen(true)}
                          className={`text-left rounded-2xl p-2.5 sm:p-3 border transition hover:scale-[1.02] ${
                            w.accent === 'sky'
                              ? 'bg-[#EBF5FF] border-[#B8E0F6]'
                              : w.accent === 'pink'
                              ? 'bg-[#FFF0F6] border-[#FFB7D5]'
                              : 'bg-amber-50/80 border-amber-200/80'
                          }`}
                        >
                          <div className="flex items-center gap-1 text-[11px] text-slate-600 font-medium">
                            <WalletIcon className="w-3 h-3 shrink-0" />
                            <span className="truncate">{w.name}</span>
                          </div>
                          <p className="font-bold text-[#1E3A5F] text-[11px] sm:text-sm mt-1 tabular-nums whitespace-nowrap">
                            {maskMoneyDisplay(formatRupiah(w.balance), hideBalances)}
                          </p>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="rounded-3xl bg-white p-5 border border-slate-100 shadow-sm">
                    <div className="flex items-center justify-between gap-2 mb-2.5">
                      <p className="text-xs font-bold text-[#1E3A5F]">Catat Cepat (1x Tap)</p>
                      <button
                        type="button"
                        onClick={() => setQuickTplModalOpen(true)}
                        className="text-[11px] font-bold text-[#0369A1] bg-[#EBF5FF] hover:bg-sky-100 px-2.5 py-0.5 rounded-full border border-[#B8E0F6] transition"
                      >
                        Atur Pintasan
                      </button>
                    </div>
                    {quickTemplates.length === 0 ? (
                      <div className="flex items-center gap-3 p-2">
                        <CatQuestionNotebookSvg />
                        <div className="flex-1">
                          <p className="text-xs text-slate-500 leading-snug mb-2">
                            Belum ada pintasan catatan. Tambah favoritmu!
                          </p>
                          <button
                            type="button"
                            onClick={() => setQuickTplModalOpen(true)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-dashed border-[#1E3A5F]/40 text-xs font-semibold text-[#1E3A5F] hover:bg-sky-50 transition"
                          >
                            + Buat Catat Cepat
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 gap-2">
                      {quickTemplates.map((tpl, idx) => {
                        const styles = [
                          'bg-[#FFF0F6] hover:bg-pink-100 text-[#9D174D] border-[#FFB7D5]',
                          'bg-purple-50 hover:bg-purple-100 text-purple-900 border-purple-200',
                          'bg-amber-50 hover:bg-amber-100 text-amber-900 border-amber-200',
                          'bg-[#EBF5FF] hover:bg-sky-100 text-[#0369A1] border-[#B8E0F6]',
                        ];
                        return (
                          <button
                            key={tpl.id}
                            onClick={() => handleQuickAdd(tpl)}
                            className={`inline-flex items-center justify-center gap-1 px-2 py-2 rounded-2xl active:scale-[0.98] text-[10.5px] sm:text-xs font-semibold border border-b-2 transition whitespace-nowrap truncate ${styles[idx % styles.length]}`}
                          >
                            {tpl.icon === 'coffee' && <Coffee className="w-3 h-3 shrink-0" />}
                            {tpl.icon === 'bike' && <Bike className="w-3 h-3 shrink-0" />}
                            {tpl.icon === 'utensils' && <Utensils className="w-3 h-3 shrink-0" />}
                            <span className="truncate">
                              {tpl.title} {tpl.type === 'income' ? '+' : ''}
                              {formatRupiah(tpl.amount)}
                            </span>
                          </button>
                        );
                      })}
                      </div>
                    )}
                  </div>

                  {/* Card Streak Harian & Koleksi Lencana Lucu */}
                  <div className="rounded-3xl bg-white p-4 border-2 border-[#B8E0F6] shadow-sm space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="w-8 h-8 rounded-2xl bg-[#FFF0F6] border border-[#FFB7D5] flex items-center justify-center shrink-0">
                          <Flame className="w-4 h-4 text-[#DB2777]" />
                        </span>
                        <div className="min-w-0">
                          <p className="text-xs font-extrabold text-[#1E3A5F] truncate">
                            Streak {streakSummary.currentStreak} Hari • {streakSummary.badges.filter((b) => b.unlocked).length}/6 Lencana
                          </p>
                          <p className="text-[10px] text-slate-400">
                            Rekor terbaik: {streakSummary.longestStreak} hari beruntun
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setStreakExpanded((v) => !v)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#F4FAFF] border border-[#B8E0F6] text-[10.5px] font-bold text-[#0369A1] shrink-0"
                      >
                        <Award className="w-3 h-3" />
                        <span>Lencana</span>
                        <ChevronDown className={`w-3 h-3 transition-transform ${streakExpanded ? 'rotate-180' : ''}`} />
                      </button>
                    </div>
                    {streakExpanded && (
                      <div className="grid grid-cols-2 gap-1.5 pt-1">
                        {streakSummary.badges.map((badge) => (
                          <div
                            key={badge.id}
                            className={`rounded-2xl p-2 border text-[10px] ${
                              badge.unlocked
                                ? 'bg-[#FFF9E6] border-amber-300 text-[#1E3A5F]'
                                : 'bg-slate-50 border-slate-200 text-slate-400 opacity-70'
                            }`}
                          >
                            <p className="font-extrabold truncate">
                              {badge.unlocked ? '✨ ' : '🔒 '}
                              {badge.title}
                            </p>
                            <p className="text-[9.5px] leading-snug mt-0.5">{badge.description}</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Card Draf Otomatis Notifikasi Bank / QRIS (Khusus Android) */}
                  {bankDrafts.length > 0 && (
                    <div className="rounded-3xl bg-[#FFF9E6] p-4 border-2 border-[#FFB7D5] shadow-sm space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-extrabold text-[#1E3A5F]">
                          Draf Otomatis Mutasi ({bankDrafts.length})
                        </p>
                        <button
                          type="button"
                          onClick={() => setBankDrafts([])}
                          className="text-[10px] font-bold text-[#DB2777]"
                        >
                          Bersihkan
                        </button>
                      </div>
                      <div className="space-y-1.5">
                        {bankDrafts.slice(0, 3).map((draft, idx) => (
                          <div
                            key={draft.id || idx}
                            className="flex items-center justify-between gap-2 rounded-2xl bg-white border border-[#FFB7D5] px-3 py-2"
                          >
                            <div className="min-w-0">
                              <p className="text-[11px] font-bold text-[#1E3A5F] truncate">{draft.title}</p>
                              <p className="text-[10px] text-slate-500">
                                {draft.channel} • {draft.type === 'income' ? '+' : '-'}
                                {formatRupiah(draft.amount)}
                              </p>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={async () => {
                                  try {
                                    await addTransaction({
                                      title: draft.title,
                                      amount: draft.amount,
                                      type: draft.type,
                                      category: draft.category,
                                      walletId: wallets[0]?.id || INITIAL_WALLETS[0].id,
                                      note: `Auto-draf ${draft.channel}`,
                                    });
                                    setBankDrafts((prev) => prev.filter((_, i) => i !== idx));
                                  } catch (err: unknown) {
                                    setErrorNotif(
                                      err instanceof Error ? err.message : 'Gagal menyimpan draf mutasi.',
                                    );
                                  }
                                }}
                                className="px-2.5 py-1 rounded-full bg-[#1E3A5F] text-white text-[10px] font-extrabold"
                              >
                                Catat
                              </button>
                              <button
                                type="button"
                                onClick={() => setBankDrafts((prev) => prev.filter((_, i) => i !== idx))}
                                className="p-1 rounded-full bg-slate-100 text-slate-500"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </section>

              {/* Transactions & Budgets */}
              <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <div
                  data-tour="transactions-card"
                  className="lg:col-span-7 rounded-3xl bg-white p-5 sm:p-6 border-2 border-[#B8E0F6] shadow-sm space-y-4"
                >
                  <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-sky-100">
                    <div className="flex items-center gap-2">
                      <h3 className="font-extrabold text-[#1E3A5F] text-base">Transaksi Terbaru</h3>
                      <span className="text-[11px] font-bold text-[#0369A1] bg-[#EBF5FF] border border-[#B8E0F6] px-2.5 py-0.5 rounded-full whitespace-nowrap">
                        {filteredTransactions.length}/{transactions.length} catatan
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingTxId(null);
                        setTxTitle('');
                        setTxAmount('');
                        setTxNote('');
                        setTxReceiptImage('');
                        setModalOpen(true);
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#FFF0F6] hover:bg-pink-100 text-[#9D174D] border border-[#FFB7D5] text-[11px] font-bold transition whitespace-nowrap"
                    >
                      <Plus className="w-3 h-3" />
                      Catat
                    </button>
                  </div>

                  {transactions.length > 0 && (
                    <div className="space-y-2">
                      <div className="relative">
                        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                        <input
                          type="text"
                          placeholder="Cari judul, kategori, atau catatan..."
                          value={txSearchQuery}
                          onChange={(e) => {
                            setTxSearchQuery(e.target.value);
                            setTxVisibleCount(15);
                          }}
                          className="w-full pl-8 pr-3 py-2 rounded-2xl bg-[#F8FCFF] border border-[#B8E0F6] text-xs text-[#1E3A5F] focus:outline-none focus:border-pink-300"
                        />
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {(
                          [
                            { id: 'all', label: 'Semua' },
                            { id: 'expense', label: 'Keluar' },
                            { id: 'income', label: 'Masuk' },
                            { id: 'transfer', label: 'Transfer' },
                          ] as Array<{ id: TransactionType | 'all'; label: string }>
                        ).map((f) => (
                          <button
                            key={f.id}
                            type="button"
                            onClick={() => {
                              setTxFilterType(f.id);
                              setTxVisibleCount(15);
                            }}
                            className={`px-2.5 py-1 rounded-full text-[11px] font-bold border transition ${
                              txFilterType === f.id
                                ? 'bg-[#1E3A5F] text-white border-[#1E3A5F]'
                                : 'bg-slate-50 text-slate-500 border-slate-200'
                            }`}
                          >
                            {f.label}
                          </button>
                        ))}
                        <select
                          value={txFilterWallet}
                          onChange={(e) => {
                            setTxFilterWallet(e.target.value);
                            setTxVisibleCount(15);
                          }}
                          aria-label="Filter dompet"
                          className="px-2.5 py-1 rounded-full bg-slate-50 border border-slate-200 text-[11px] font-bold text-[#1E3A5F]"
                        >
                          <option value="all">Semua Dompet</option>
                          {wallets.map((w) => (
                            <option key={w.id} value={w.id}>
                              {w.name}
                            </option>
                          ))}
                        </select>
                        <select
                          value={txFilterMonth}
                          onChange={(e) => {
                            setTxFilterMonth(e.target.value);
                            setTxVisibleCount(15);
                          }}
                          aria-label="Filter bulan"
                          className="px-2.5 py-1 rounded-full bg-slate-50 border border-slate-200 text-[11px] font-bold text-[#1E3A5F]"
                        >
                          <option value="all">Semua Bulan</option>
                          <option value={currentMonthKey}>Bulan Ini</option>
                        </select>
                        {allTxTags.length > 0 && (
                          <select
                            value={txTagFilter}
                            onChange={(e) => {
                              setTxTagFilter(e.target.value);
                              setTxVisibleCount(15);
                            }}
                            aria-label="Filter tag"
                            className="px-2.5 py-1 rounded-full bg-[#FFF0F6] border border-[#FFB7D5] text-[11px] font-bold text-[#9D174D]"
                          >
                            <option value="all">Semua Tag</option>
                            {allTxTags.map((tg) => (
                              <option key={tg} value={tg}>
                                #{tg}
                              </option>
                            ))}
                          </select>
                        )}
                      </div>
                    </div>
                  )}

                  {transactions.length === 0 ? (
                    <div className="flex flex-col items-center text-center py-5 px-3 rounded-2xl bg-[#F4FAFF]/70 border border-dashed border-[#B8E0F6]">
                      <CatQuestionNotebookSvg />
                      <p className="text-xs font-bold text-[#1E3A5F] mt-2">
                        Belum ada catatan transaksi.
                      </p>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        Tekan tombol + di bawah atau "+ Catat" untuk mulai mencatat harimu!
                      </p>
                    </div>
                  ) : filteredTransactions.length === 0 ? (
                    <div className="text-center py-6 px-3 rounded-2xl bg-[#F4FAFF]/70 border border-dashed border-[#B8E0F6]">
                      <p className="text-xs font-bold text-[#1E3A5F]">Tidak ada transaksi yang cocok.</p>
                      <button
                        type="button"
                        onClick={() => {
                          setTxSearchQuery('');
                          setTxFilterType('all');
                          setTxFilterWallet('all');
                          setTxFilterMonth('all');
                          setTxTagFilter('all');
                        }}
                        className="mt-2 px-3 py-1 rounded-full bg-white border border-[#B8E0F6] text-[11px] font-bold text-[#0369A1]"
                      >
                        Reset Filter
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-1.5 pb-1">
                        <div className="inline-flex items-center gap-1 rounded-full bg-[#F4FAFF] border border-[#B8E0F6] p-0.5">
                          {(
                            [
                              { id: 'newest', label: 'Terbaru' },
                              { id: 'highest', label: 'Terbesar' },
                              { id: 'lowest', label: 'Terkecil' },
                            ] as const
                          ).map((mode) => (
                            <button
                              key={mode.id}
                              type="button"
                              onClick={() => setTxSortMode(mode.id)}
                              className={`px-2.5 py-1 rounded-full text-[10px] font-bold transition ${
                                txSortMode === mode.id
                                  ? 'bg-[#1E3A5F] text-white shadow-xs'
                                  : 'text-[#0369A1] hover:bg-white/70'
                              }`}
                            >
                              {mode.label}
                            </button>
                          ))}
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setTxSelectMode((v) => !v);
                            setSelectedTxIds([]);
                          }}
                          className={`px-3 py-1 rounded-full text-[10px] font-extrabold border transition ${
                            txSelectMode
                              ? 'bg-[#FFB7D5]/40 border-[#DB2777] text-[#9D174D]'
                              : 'bg-[#FFF0F6] border-[#FFB7D5] text-[#9D174D] hover:bg-pink-100'
                          }`}
                        >
                          {txSelectMode ? 'Batal Pilih' : 'Pilih Banyak'}
                        </button>
                      </div>

                      {txSelectMode && (
                        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[#FFF0F6] border-2 border-[#FFB7D5] px-3 py-2">
                          <span className="text-[11px] font-extrabold text-[#9D174D]">
                            {selectedTxIds.length} transaksi dipilih
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                const visibleIds = filteredTransactions
                                  .slice(0, txVisibleCount)
                                  .map((t) => t.id);
                                setSelectedTxIds((prev) =>
                                  prev.length === visibleIds.length ? [] : visibleIds,
                                );
                              }}
                              className="px-2.5 py-1 rounded-full bg-white border border-[#FFB7D5] text-[10px] font-bold text-[#1E3A5F]"
                            >
                              Pilih Semua
                            </button>
                            <button
                              type="button"
                              disabled={selectedTxIds.length === 0}
                              onClick={() =>
                                setConfirmAction({
                                  title: `Hapus ${selectedTxIds.length} transaksi terpilih?`,
                                  description: 'Saldo dompet terkait akan disesuaikan otomatis.',
                                  confirmLabel: 'Hapus Semua',
                                  onConfirm: async () => {
                                    const targetIds = [...selectedTxIds];
                                    setConfirmAction(null);
                                    await handleBatchDeleteTx(targetIds);
                                  },
                                })
                              }
                              className="px-3 py-1 rounded-full bg-[#DB2777] disabled:opacity-45 text-white text-[10px] font-extrabold shadow-xs"
                            >
                              Hapus ({selectedTxIds.length})
                            </button>
                          </div>
                        </div>
                      )}

                      {filteredTransactions.slice(0, txVisibleCount).map((tx) => {
                        const walletName =
                          wallets.find((w) => w.id === tx.walletId)?.name || 'Dompet';
                        const isSelected = selectedTxIds.includes(tx.id);
                        return (
                          <div
                            key={tx.id}
                            onClick={
                              txSelectMode
                                ? () =>
                                    setSelectedTxIds((prev) =>
                                      prev.includes(tx.id)
                                        ? prev.filter((id) => id !== tx.id)
                                        : [...prev, tx.id],
                                    )
                                : undefined
                            }
                            className={`flex items-center justify-between gap-2.5 rounded-2xl border p-3 transition shadow-[0_1px_2px_rgba(30,58,95,0.04)] ${
                              txSelectMode && isSelected
                                ? 'bg-[#FFF0F6] border-[#DB2777] cursor-pointer'
                                : txSelectMode
                                ? 'bg-[#F8FCFF] border-[#B8E0F6]/80 hover:border-[#FFB7D5] cursor-pointer'
                                : 'bg-[#F8FCFF] border-[#B8E0F6]/80 hover:border-[#FFB7D5] hover:bg-white'
                            }`}
                          >
                            <div className="flex items-center gap-3 min-w-0 flex-1">
                              {txSelectMode && (
                                <span
                                  className={`w-5 h-5 rounded-lg border-2 flex items-center justify-center shrink-0 transition ${
                                    isSelected
                                      ? 'bg-[#DB2777] border-[#DB2777] text-white'
                                      : 'bg-white border-[#B8E0F6]'
                                  }`}
                                >
                                  {isSelected && <Check className="w-3 h-3" />}
                                </span>
                              )}
                              <div
                                className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 border-2 border-[#1E3A5F]/20 ${
                                  tx.type === 'income'
                                    ? 'bg-[#EBF5FF] text-[#0369A1]'
                                    : tx.type === 'transfer'
                                    ? 'bg-[#FFF9E6] text-amber-800'
                                    : 'bg-[#FFF0F6] text-[#BE185D]'
                                }`}
                              >
                                {renderCategoryIcon(tx.category, tx.type)}
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <p className="font-bold text-[#1E3A5F] text-sm truncate">
                                    {tx.title}
                                  </p>
                                  <span className="shrink-0 text-[10px] font-bold px-2 py-0.5 rounded-full bg-white border border-sky-100 text-[#0369A1]">
                                    {walletName}
                                  </span>
                                </div>
                                <p className="text-[11px] text-slate-400 truncate mt-0.5">
                                  {tx.category} • {formatHariTanggal(tx.date, true)}
                                  {tx.note ? ` • ${tx.note}` : ''}
                                </p>
                                {Array.isArray(tx.tags) && tx.tags.length > 0 && (
                                  <div className="flex flex-wrap gap-1 mt-1">
                                    {tx.tags.map((tg) => (
                                      <span
                                        key={tg}
                                        className="px-1.5 py-[1px] rounded-full bg-[#FFF0F6] border border-[#FFB7D5] text-[9px] font-bold text-[#9D174D]"
                                      >
                                        #{tg}
                                      </span>
                                    ))}
                                  </div>
                                )}
                              </div>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              {tx.receiptImage && (
                                <button
                                  type="button"
                                  onClick={() => setPreviewReceiptUrl(tx.receiptImage || null)}
                                  className="w-7 h-7 rounded-xl bg-[#FFF9E6] hover:bg-amber-100 text-amber-800 border border-amber-200 flex items-center justify-center transition active:scale-95"
                                  title="Lihat Foto Struk"
                                  aria-label="Lihat foto struk"
                                >
                                  <ImageIcon className="w-3.5 h-3.5" />
                                </button>
                              )}
                              <span
                                className={`font-extrabold text-xs sm:text-sm tabular-nums whitespace-nowrap mr-0.5 ${
                                  tx.type === 'income'
                                    ? 'text-emerald-600'
                                    : tx.type === 'transfer'
                                    ? 'text-slate-600'
                                    : 'text-rose-600'
                                }`}
                              >
                                {hideBalances
                                  ? 'Rp ••••'
                                  : `${tx.type === 'income' ? '+' : tx.type === 'expense' ? '-' : ''}${formatRupiah(tx.amount)}`}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleOpenEditTx(tx)}
                                className="w-7 h-7 rounded-xl bg-[#EBF5FF] hover:bg-sky-100 text-[#0369A1] border border-[#B8E0F6] flex items-center justify-center transition active:scale-95"
                                title="Ubah"
                                aria-label="Ubah transaksi"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setConfirmAction({
                                    title: 'Hapus catatan transaksi ini?',
                                    description: `${tx.title} (${formatRupiah(tx.amount)}) akan dihapus dari daftar.`,
                                    confirmLabel: 'Setujui',
                                    onConfirm: async () => {
                                      setConfirmAction(null);
                                      await handleDeleteTx(tx);
                                    },
                                  })
                                }
                                className="w-7 h-7 rounded-xl bg-[#FFF0F6] hover:bg-pink-100 text-[#DB2777] border border-[#FFB7D5] flex items-center justify-center transition active:scale-95"
                                title="Hapus"
                                aria-label="Hapus transaksi"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                      {filteredTransactions.length > txVisibleCount && (
                        <button
                          type="button"
                          onClick={() => setTxVisibleCount((c) => c + 15)}
                          className="w-full py-2 rounded-2xl bg-[#EBF5FF] hover:bg-sky-100 text-[#0369A1] font-bold text-xs border border-[#B8E0F6] transition"
                        >
                          Muat Lebih Banyak ({filteredTransactions.length - txVisibleCount} lagi)
                        </button>
                      )}
                    </div>
                  )}
                </div>

                <div className="lg:col-span-5 flex flex-col gap-5">
                <div
                  data-tour="budget-card"
                  className="rounded-3xl bg-white p-5 sm:p-6 border border-slate-100 shadow-sm space-y-4"
                >
                  <div className="flex items-center justify-between">
                    <h3 className="font-bold text-[#1E3A5F]">Anggaran Bulan Ini</h3>
                    <button
                      type="button"
                      onClick={() => {
                        setNewBudgetCategory('Makan');
                        setNewBudgetLimit('');
                        setBudgetModalOpen(true);
                      }}
                      className="text-xs font-bold text-[#0369A1] bg-[#EBF5FF] px-2.5 py-1 rounded-full border border-[#B8E0F6]"
                    >
                      + Tambah
                    </button>
                  </div>
                  {budgets.length === 0 ? (
                    <div className="text-center py-4">
                      <p className="text-xs font-semibold text-slate-500">Belum ada anggaran bulan ini.</p>
                      <p className="text-[11px] text-slate-400 mt-0.5">Klik + Tambah untuk mulai mengatur batas belanja!</p>
                    </div>
                  ) : (
                    budgets.map((b) => {
                      const spent = computeMonthlyBudgetSpend(transactions, b.category, currentMonthKey);
                      const usage = validateBudgetUsage(b, spent);
                      const pct = Math.min(100, usage.percent);
                      return (
                        <div key={b.id} className="space-y-1.5">
                          <div className="flex items-center justify-between gap-2 text-xs font-medium">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="text-slate-700 font-semibold truncate">{b.category}</span>
                              {usage.status === 'over' && (
                                <span className="text-[10px] font-extrabold px-1.5 py-0.5 rounded-full bg-rose-100 text-rose-700">
                                  Melebihi!
                                </span>
                              )}
                              {usage.status === 'warning' && (
                                <span className="text-[10px] font-extrabold px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-800">
                                  {usage.percent}%
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <span className="text-slate-500 tabular-nums">
                                {maskMoneyDisplay(formatRupiah(spent), hideBalances)} /{' '}
                                {maskMoneyDisplay(formatRupiah(b.limit), hideBalances)}
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  setNewBudgetCategory(b.category);
                                  setNewBudgetLimit(formatNominalInput(String(b.limit)));
                                  setBudgetModalOpen(true);
                                }}
                                title="Ubah Anggaran"
                                aria-label={`Ubah anggaran ${b.category}`}
                                className="w-5 h-5 rounded-md bg-[#EBF5FF] text-[#0369A1] flex items-center justify-center"
                              >
                                <Pencil className="w-2.5 h-2.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setConfirmAction({
                                    title: `Hapus anggaran ${b.category}?`,
                                    description: 'Batas anggaran kategori ini akan dihapus.',
                                    confirmLabel: 'Hapus',
                                    onConfirm: async () => {
                                      setConfirmAction(null);
                                      const current = financeRef.current;
                                      await commitFinanceChange({
                                        ...current,
                                        budgets: current.budgets.filter((item) => item.id !== b.id),
                                      });
                                      notifyActivityChange(
                                        `Anggaran ${b.category} dihapus.`,
                                        'Anggaran Dihapus',
                                        `Batas anggaran untuk ${b.category} dihapus.`,
                                        'budget',
                                      );
                                    },
                                  })
                                }
                                title="Hapus Anggaran"
                                aria-label={`Hapus anggaran ${b.category}`}
                                className="w-5 h-5 rounded-md bg-[#FFF0F6] text-[#DB2777] flex items-center justify-center"
                              >
                                <Trash2 className="w-2.5 h-2.5" />
                              </button>
                            </div>
                          </div>
                          <div className="w-full h-2.5 rounded-full bg-slate-100 overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all ${
                                usage.status === 'over'
                                  ? 'bg-rose-400'
                                  : usage.status === 'warning'
                                    ? 'bg-amber-300'
                                    : b.accent === 'sky'
                                      ? 'bg-sky-300'
                                      : 'bg-pink-300'
                              }`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                <RecurringSection
                  rules={recurring}
                  wallets={wallets}
                  customCategories={customCategories}
                  hideBalances={hideBalances}
                  onError={(msg) => setErrorNotif(msg)}
                  onSaveRule={async (rule, isEdit) => {
                    const current = financeRef.current;
                    const nextRules = isEdit
                      ? current.recurring.map((r) => (r.id === rule.id ? rule : r))
                      : [...current.recurring, rule];
                    const todayIso = new Date().toISOString().slice(0, 10);
                    if (rule.active && rule.nextRunDate <= todayIso) {
                      const processed = processDueRecurringRules(
                        { wallets: current.wallets, transactions: current.transactions, recurring: nextRules },
                        todayIso,
                      );
                      await commitFinanceChange({
                        ...current,
                        wallets: processed.wallets,
                        transactions: processed.transactions,
                        recurring: processed.recurring,
                      });
                      notifyActivityChange(
                        processed.generatedCount > 0
                          ? `Jadwal rutin disimpan & ${processed.generatedCount} transaksi langsung dicatat!`
                          : 'Jadwal transaksi berulang disimpan!',
                        'Jadwal Transaksi Berulang',
                        `${rule.title} (${formatRupiah(rule.amount)}) dijadwalkan.`,
                        'recurring',
                      );
                    } else {
                      await commitFinanceChange({ ...current, recurring: nextRules });
                      notifyActivityChange(
                        'Jadwal transaksi berulang disimpan!',
                        'Jadwal Transaksi Berulang',
                        `${rule.title} (${formatRupiah(rule.amount)}) dijadwalkan untuk ${rule.nextRunDate}.`,
                        'recurring',
                      );
                    }
                  }}
                  onToggleRuleActive={async (rule) => {
                    const current = financeRef.current;
                    const nextRules = current.recurring.map((r) =>
                      r.id === rule.id ? { ...r, active: !r.active } : r,
                    );
                    await commitFinanceChange({ ...current, recurring: nextRules });
                    notifyActivityChange(
                      rule.active ? 'Jadwal rutin dijeda.' : 'Jadwal rutin diaktifkan.',
                      rule.active ? 'Jadwal Rutin Dijeda' : 'Jadwal Rutin Diaktifkan',
                      `${rule.title} (${formatRupiah(rule.amount)}).`,
                      'recurring',
                    );
                  }}
                  onRunRuleNow={async (rule) => {
                    const current = financeRef.current;
                    const todayIso = new Date().toISOString().slice(0, 10);
                    const tx: Transaction = {
                      id: 't-rec-now-' + Date.now(),
                      title: rule.title,
                      amount: rule.amount,
                      type: rule.type,
                      category: rule.category,
                      walletId: current.wallets.some((w) => w.id === rule.walletId)
                        ? rule.walletId
                        : current.wallets[0]?.id || rule.walletId,
                      date: todayIso,
                      note: rule.note ? `${rule.note} (Rutin)` : 'Transaksi rutin',
                    };
                    const nextWallets = applyTransactionToWallets(current.wallets, tx, false);
                    const nextRules = current.recurring.map((r) =>
                      r.id === rule.id
                        ? {
                            ...r,
                            lastRunDate: todayIso,
                            nextRunDate:
                              r.nextRunDate <= todayIso
                                ? advanceRecurringDate(todayIso, r.frequency)
                                : r.nextRunDate,
                          }
                        : r,
                    );
                    await commitFinanceChange({
                      ...current,
                      wallets: nextWallets,
                      transactions: [tx, ...current.transactions],
                      recurring: nextRules,
                    });
                    notifyActivityChange(
                      `"${rule.title}" berhasil dicatat!`,
                      `Transaksi Rutin Tercatat: ${rule.title}`,
                      `${rule.type === 'income' ? '+' : '-'}${formatRupiah(rule.amount)} berhasil dicatat.`,
                      'recurring',
                    );
                  }}
                  onDeleteRule={(rule) =>
                    setConfirmAction({
                      title: `Hapus jadwal rutin "${rule.title}"?`,
                      description: 'Transaksi yang sudah tercatat sebelumnya tidak akan terhapus.',
                      confirmLabel: 'Hapus',
                      onConfirm: async () => {
                        setConfirmAction(null);
                        const current = financeRef.current;
                        await commitFinanceChange({
                          ...current,
                          recurring: current.recurring.filter((r) => r.id !== rule.id),
                        });
                        notifyActivityChange(
                          `Jadwal "${rule.title}" dihapus.`,
                          'Jadwal Rutin Dihapus',
                          `Jadwal berulang "${rule.title}" dihapus.`,
                          'recurring',
                        );
                      },
                    })
                  }
                />
                </div>
              </section>
            </>
          )}

          {tab === 'reports' && (
            <ReportsTab
              transactions={transactions}
              totalBalance={unlockedBalance}
              hideBalances={hideBalances}
              onRequestExport={(format, periodLabel, filteredTx) =>
                setConfirmAction({
                  title: `Ekspor data (${periodLabel}) ke ${
                    format === 'xlsx' ? 'Excel (.xlsx)' : format === 'pdf' ? 'PDF (.pdf)' : 'CSV'
                  }?`,
                  description: `${filteredTx.length} catatan transaksi akan disimpan ke folder Download.`,
                  confirmLabel: 'Setujui',
                  onConfirm: async () => {
                    setConfirmAction(null);
                    await handleExportFile(format, filteredTx, periodLabel);
                  },
                })
              }
              onExportBackupJson={handleExportBackupJson}
              onImportBackupJson={handleImportBackupJson}
              onImportCsv={handleImportCsvFile}
            />
          )}

          {tab === 'wallets' && (
            <WalletsTab
              wallets={wallets}
              hideBalances={hideBalances}
              onAddWallet={() => setAddWalletOpen(true)}
              onTransferFromWallet={(walletId) => {
                setTxType('transfer');
                setTxWalletId(walletId);
                setModalOpen(true);
              }}
              onAdjustWalletBalance={(w) => {
                setAdjustWalletTarget(w);
                setAdjustWalletAmount(w.balance > 0 ? formatNominalInput(String(w.balance)) : '');
              }}
              onToggleWalletLock={async (w) => {
                const current = financeRef.current;
                const nextLocked = !w.locked;
                const nextWallets = current.wallets.map((item) =>
                  item.id === w.id ? { ...item, locked: nextLocked } : item,
                );
                await commitFinanceChange({ ...current, wallets: nextWallets });
                notifyActivityChange(
                  nextLocked
                    ? `Dompet "${w.name}" ditandai sebagai Dana Terkunci!`
                    : `Dompet "${w.name}" kembali menjadi Saldo Harian!`,
                );
              }}
              onOpenSharedBook={() => {
                if (!user) {
                  setErrorNotif('Masuk akun dulu untuk memakai Buku Kas Bersama dengan keluarga/pasangan.');
                  return;
                }
                setSharedBookOpen(true);
              }}
              onEditWallet={(w) => {
                setEditingWalletTarget(w);
                setEditWalletName(w.name);
                setEditWalletAccent(w.accent);
              }}
              onDeleteWallet={(w) =>
                setConfirmAction({
                  title: `Hapus dompet "${w.name}"?`,
                  description: 'Dompet akan dihapus dari daftar dompet aktif.',
                  confirmLabel: 'Hapus',
                  onConfirm: async () => {
                    setConfirmAction(null);
                    const current = financeRef.current;
                    if (current.wallets.length <= 1) {
                      setErrorNotif('Minimal harus ada 1 dompet tersisa.');
                      return;
                    }
                    await commitFinanceChange({
                      ...current,
                      wallets: current.wallets.filter((item) => item.id !== w.id),
                    });
                    notifyActivityChange(
                      `Dompet ${w.name} berhasil dihapus.`,
                      'Dompet Dihapus',
                      `Dompet ${w.name} dihapus dari daftar dompet aktif.`,
                      'wallet',
                    );
                  },
                })
              }
            />
          )}

          {tab === 'goals' && (
            <GoalsTab
              goals={goals}
              debts={debts}
              hideBalances={hideBalances}
              onAddGoal={() => {
                setEditingGoalTarget(null);
                setNewGoalName('');
                setNewGoalTarget('');
                setNewGoalCurrent('0');
                setGoalModalOpen(true);
              }}
              onEditGoal={(g) => {
                setEditingGoalTarget(g);
                setNewGoalName(g.name);
                setNewGoalTarget(String(g.target));
                setNewGoalCurrent(String(g.current));
                setGoalModalOpen(true);
              }}
              onDeleteGoal={(g) =>
                setConfirmAction({
                  title: `Hapus target "${g.name}"?`,
                  description: 'Target tabungan ini akan dihapus dari daftar.',
                  confirmLabel: 'Hapus',
                  onConfirm: async () => {
                    setConfirmAction(null);
                    const current = financeRef.current;
                    await commitFinanceChange({
                      ...current,
                      goals: current.goals.filter((item) => item.id !== g.id),
                    });
                    notifyActivityChange(
                      `Target "${g.name}" dihapus.`,
                      'Target Tabungan Dihapus',
                      `Target "${g.name}" dihapus dari daftar.`,
                      'goal',
                    );
                  },
                })
              }
              onDepositGoal={(g) => {
                setDepositGoalTarget(g);
                setDepositGoalAmount('100.000');
                setDepositFromWalletId('');
              }}
              onAddDebt={() => {
                setEditingDebtTarget(null);
                setDebtKind('debt');
                setDebtPerson('');
                setDebtAmount('');
                setDebtDueDate(new Date().toISOString().slice(0, 10));
                setDebtWalletId('');
                setDebtNote('');
                setDebtModalOpen(true);
              }}
              onEditDebt={(d) => {
                setEditingDebtTarget(d);
                setDebtKind(d.kind);
                setDebtPerson(d.person);
                setDebtAmount(formatNominalInput(String(d.amount)));
                setDebtDueDate(d.dueDate || new Date().toISOString().slice(0, 10));
                setDebtWalletId(d.walletId || '');
                setDebtNote(d.note || '');
                setDebtModalOpen(true);
              }}
              onDeleteDebt={(d) =>
                setConfirmAction({
                  title: `Hapus catatan ${d.kind === 'receivable' ? 'Piutang' : 'Utang'} ${d.person}?`,
                  description: `Nominal ${formatRupiah(d.amount)} akan dihapus permanen.`,
                  confirmLabel: 'Hapus',
                  onConfirm: async () => {
                    setConfirmAction(null);
                    const current = financeRef.current;
                    await commitFinanceChange({
                      ...current,
                      debts: current.debts.filter((item) => item.id !== d.id),
                    });
                    notifyActivityChange(
                      'Catatan utang/piutang dihapus.',
                      'Catatan Utang/Piutang Dihapus',
                      `${d.person} (${formatRupiah(d.amount)}) dihapus.`,
                      'debt',
                    );
                  },
                })
              }
              onPartialPayDebt={(d) => {
                setPartialDebtTarget(d);
                setPartialDebtAmount('');
              }}
              onToggleDebtPaid={(d) =>
                setConfirmAction({
                  title: d.paid ? 'Batalkan status lunas?' : 'Tandai sudah lunas?',
                  description: `${d.person} — ${formatRupiah(d.amount)}`,
                  confirmLabel: 'Setujui',
                  onConfirm: async () => {
                    setConfirmAction(null);
                    try {
                      const current = financeRef.current;
                      const nextPaid = !d.paid;
                      const paidDelta = Math.max(0, d.amount - (d.paidAmount || 0));
                      const nextHistory =
                        nextPaid && paidDelta > 0
                          ? [
                              {
                                id: 'h-' + Date.now(),
                                date: new Date().toISOString().slice(0, 10),
                                amount: paidDelta,
                                note: 'Dilunasi penuh',
                              },
                              ...(d.history || []),
                            ]
                          : d.history;
                      const nextDebts = current.debts.map((item) =>
                        item.id === d.id
                          ? {
                              ...item,
                              paid: nextPaid,
                              paidAmount: nextPaid ? item.amount : 0,
                              ...(nextHistory ? { history: nextHistory } : {}),
                            }
                          : item,
                      );
                      await commitFinanceChange(
                        { ...current, debts: nextDebts },
                        () => apiClient.toggleDebtPaid(d.id, nextPaid),
                      );
                      notifyActivityChange(
                        'Status utang/piutang berhasil diperbarui!',
                        nextPaid ? 'Utang/Piutang Lunas!' : 'Status Utang/Piutang Diubah',
                        `${d.person} — ${formatRupiah(d.amount)} (${nextPaid ? 'Lunas' : 'Aktif'}).`,
                        'debt',
                      );
                    } catch (err: unknown) {
                      setErrorNotif(
                        err instanceof Error
                          ? err.message
                          : 'Gagal memperbarui status utang/piutang.',
                      );
                    }
                  },
                })
              }
            />
          )}
            </div>
          )}
        </main>
      </div>

      {/* Mobile Bottom Nav */}
      <nav
        style={{ paddingBottom: 'calc(0.5rem + env(safe-area-inset-bottom))' }}
        className="md:hidden fixed bottom-0 inset-x-0 bg-white/95 backdrop-blur-md border-t-2 border-[#B8E0F6] rounded-t-3xl px-1.5 sm:px-3 pt-2 flex items-center justify-around z-30 shadow-[0_-4px_20px_rgba(184,224,246,0.35)]"
      >
        <button
          onClick={() => switchTab('home')}
          className={`flex flex-col items-center gap-0.5 px-2 sm:px-3 py-1 rounded-2xl text-[10.5px] sm:text-[11px] min-w-0 transition ${
            tab === 'home' ? 'bg-[#EBF5FF] text-[#1E3A5F] font-bold' : 'text-slate-400'
          }`}
        >
          <Home className="w-5 h-5" />
          <span className="truncate">Beranda</span>
        </button>
        <button
          onClick={() => switchTab('reports')}
          className={`flex flex-col items-center gap-0.5 px-2 sm:px-3 py-1 rounded-2xl text-[10.5px] sm:text-[11px] min-w-0 transition ${
            tab === 'reports' ? 'bg-[#EBF5FF] text-[#1E3A5F] font-bold' : 'text-slate-400'
          }`}
        >
          <PieChart className="w-5 h-5" />
          <span className="truncate">Laporan</span>
        </button>

        {/* Kawaii Center + Button with Peeking Cat Ears */}
        <div className="relative -mt-7">
          <svg className="absolute -top-2.5 left-1/2 -translate-x-1/2 w-12 h-4 pointer-events-none" viewBox="0 0 60 20" aria-hidden="true">
            <path d="M8 18L14 3l12 11z" fill="#93D5FA" stroke="#1E3A5F" strokeWidth="2.5" strokeLinejoin="round" />
            <path d="M12 15l3-7 6 6z" fill="#FFB7D5" />
            <path d="M52 18L46 3 34 14z" fill="#93D5FA" stroke="#1E3A5F" strokeWidth="2.5" strokeLinejoin="round" />
            <path d="M48 15l-3-7-6 6z" fill="#FFB7D5" />
          </svg>
          <button
            data-tour="add-tx-btn"
            onClick={() => {
              setEditingTxId(null);
              setTxTitle('');
              setTxAmount('');
              setTxReceiptImage('');
              setModalOpen(true);
            }}
            aria-label="Catat Transaksi"
            className="relative w-14 h-14 rounded-[22px] bg-[#93D5FA] hover:bg-[#7cc9f7] border-[2.5px] border-[#1E3A5F] shadow-[0_4px_0_#1E3A5F] active:translate-y-0.5 active:shadow-[0_2px_0_#1E3A5F] active:scale-95 transition-all duration-150 flex items-center justify-center"
          >
            <Plus className="w-7 h-7 text-[#1E3A5F]" strokeWidth={2.75} />
          </button>
        </div>

        <button
          onClick={() => switchTab('wallets')}
          className={`flex flex-col items-center gap-0.5 px-2 sm:px-3 py-1 rounded-2xl text-[10.5px] sm:text-[11px] min-w-0 transition ${
            tab === 'wallets' ? 'bg-[#EBF5FF] text-[#1E3A5F] font-bold' : 'text-slate-400'
          }`}
        >
          <WalletIcon className="w-5 h-5" />
          <span className="truncate">Dompet</span>
        </button>
        <button
          onClick={() => switchTab('goals')}
          className={`flex flex-col items-center gap-0.5 px-2 sm:px-3 py-1 rounded-2xl text-[10.5px] sm:text-[11px] min-w-0 transition ${
            tab === 'goals' ? 'bg-[#EBF5FF] text-[#1E3A5F] font-bold' : 'text-slate-400'
          }`}
        >
          <Target className="w-5 h-5" />
          <span className="truncate">Target</span>
        </button>
      </nav>

      {/* Tambah / Ubah Target Tabungan Modal */}
      {goalModalOpen && !confirmAction && !errorNotif && (
        <div
          onClick={() => {
            setGoalModalOpen(false);
            setEditingGoalTarget(null);
          }}
          className="fixed inset-0 z-40 bg-slate-900/35 flex items-end sm:items-center justify-center p-3 sm:p-4"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => {
              e.preventDefault();
              const target = parseInt(newGoalTarget, 10);
              const current = parseInt(newGoalCurrent || '0', 10);
              if (!newGoalName.trim() || !target || target <= 0) {
                setErrorNotif('Masukkan nama target dan nominal target yang valid ya!');
                return;
              }
              const editingGoal = editingGoalTarget;
              setGoalModalOpen(false);
              setConfirmAction({
                title: editingGoal
                  ? `Simpan perubahan target "${newGoalName.trim()}"?`
                  : `Simpan target "${newGoalName.trim()}"?`,
                description: `Target dana: ${formatRupiah(target)}`,
                confirmLabel: 'Setujui',
                onConfirm: async () => {
                  setConfirmAction(null);
                  try {
                    const currState = financeRef.current;
                    if (editingGoal) {
                      const nextGoals = currState.goals.map((g) =>
                        g.id === editingGoal.id
                          ? {
                              ...g,
                              name: newGoalName.trim(),
                              target,
                              current: Math.max(0, current),
                            }
                          : g,
                      );
                      await commitFinanceChange({ ...currState, goals: nextGoals });
                      notifyActivityChange(
                        'Perubahan target tabungan disimpan!',
                        'Target Tabungan Diperbarui',
                        `${newGoalName.trim()} — target ${formatRupiah(target)}.`,
                        'goal',
                      );
                    } else {
                      const newGoal = {
                        id: 'g-' + Date.now(),
                        name: newGoalName.trim(),
                        target,
                        current: Math.max(0, current),
                      };
                      await commitFinanceChange(
                        { ...currState, goals: [...currState.goals, newGoal] },
                        () => apiClient.createGoal(newGoal),
                      );
                      notifyActivityChange(
                        'Target tabungan berhasil disimpan!',
                        'Target Tabungan Baru',
                        `${newGoal.name} — target ${formatRupiah(newGoal.target)}.`,
                        'goal',
                      );
                    }
                    setEditingGoalTarget(null);
                    setNewGoalName('');
                    setNewGoalTarget('');
                    setNewGoalCurrent('0');
                  } catch (err: unknown) {
                    setErrorNotif(
                      err instanceof Error ? err.message : 'Gagal menyimpan target tabungan.',
                    );
                  }
                },
              });
            }}
            className="bg-white w-full max-w-md rounded-3xl p-5 sm:p-6 border-2 border-[#B8E0F6] shadow-xl space-y-3.5 animate-[fadeInUp_0.25s_ease-out]"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-full bg-[#EBF5FF] border-2 border-[#1E3A5F] p-0.5 overflow-hidden">
                  <CatAvatarSvg mood="happy" />
                </div>
                <h4 className="font-extrabold text-[#1E3A5F] text-base">
                  {editingGoalTarget ? 'Ubah Target Tabungan' : 'Tambah Target Tabungan'}
                </h4>
              </div>
              <button
                type="button"
                onClick={() => {
                  setGoalModalOpen(false);
                  setEditingGoalTarget(null);
                }}
                className="p-1.5 rounded-full bg-slate-100 text-slate-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-500 mb-1">Nama Target</label>
              <input
                type="text"
                required
                placeholder="Misal: Beli Kamera / Liburan"
                value={newGoalName}
                onChange={(e) => setNewGoalName(e.target.value)}
                className="w-full px-4 py-2.5 rounded-2xl bg-slate-50 border border-slate-200 text-sm text-[#1E3A5F] focus:outline-none focus:border-sky-300"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-500 mb-1">Target Dana (Rp)</label>
                <input
                  type="number"
                  required
                  min={1}
                  placeholder="5000000"
                  value={newGoalTarget}
                  onChange={(e) => setNewGoalTarget(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-2xl bg-slate-50 border border-slate-200 text-sm text-[#1E3A5F]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-500 mb-1">Saldo Awal (Rp)</label>
                <input
                  type="number"
                  min={0}
                  placeholder="0"
                  value={newGoalCurrent}
                  onChange={(e) => setNewGoalCurrent(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-2xl bg-slate-50 border border-slate-200 text-sm text-[#1E3A5F]"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setGoalModalOpen(false)}
                className="py-3 rounded-2xl bg-sky-300 hover:bg-sky-400 text-white font-bold text-xs transition border-b-2 border-sky-400"
              >
                Batal
              </button>
              <button
                type="submit"
                className="py-3 rounded-2xl bg-pink-300 hover:bg-pink-400 text-white font-bold text-xs transition border-b-2 border-pink-400"
              >
                Simpan Target
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Catat Utang / Piutang Modal */}
      {debtModalOpen && !confirmAction && !errorNotif && (
        <div
          onClick={() => {
            if (tourPreviewDebtModal) return;
            setDebtModalOpen(false);
          }}
          className={
            tourPreviewDebtModal
              ? 'fixed inset-0 z-40 bg-slate-900/15 flex items-start justify-center pt-[72px] px-3 sm:pt-[76px] sm:px-4 overflow-hidden'
              : 'fixed inset-0 z-40 bg-slate-900/35 flex items-end sm:items-center justify-center p-3 sm:p-4'
          }
        >
          <form
            data-tour="debt-modal-form"
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => {
              e.preventDefault();
              if (tourPreviewDebtModal) return;
              const amt = parseNominal(debtAmount);
              if (!debtPerson.trim() || !amt || amt <= 0) {
                setErrorNotif('Masukkan nama pihak dan nominal yang valid ya!');
                return;
              }
              const editingDebt = editingDebtTarget;
              setDebtModalOpen(false);
              setConfirmAction({
                title: editingDebt
                  ? `Simpan perubahan ${debtKind === 'debt' ? 'Utang' : 'Piutang'}?`
                  : `Simpan catatan ${debtKind === 'debt' ? 'Utang' : 'Piutang'}?`,
                description: `${debtPerson.trim()} — ${formatRupiah(amt)}`,
                confirmLabel: 'Setujui',
                onConfirm: async () => {
                  setConfirmAction(null);
                  try {
                    const currState = financeRef.current;
                    if (editingDebt) {
                      const nextDebts = currState.debts.map((item) =>
                        item.id === editingDebt.id
                          ? {
                              ...item,
                              person: debtPerson.trim(),
                              amount: amt,
                              kind: debtKind,
                              dueDate: debtDueDate,
                              ...(debtNote.trim() ? { note: debtNote.trim() } : { note: undefined }),
                              ...(debtWalletId ? { walletId: debtWalletId } : { walletId: undefined }),
                            }
                          : item,
                      );
                      await commitFinanceChange({ ...currState, debts: nextDebts });
                      notifyActivityChange(
                        'Perubahan utang/piutang disimpan!',
                        'Utang/Piutang Diperbarui',
                        `${debtPerson.trim()} — ${formatRupiah(amt)}.`,
                        'debt',
                      );
                    } else {
                      const newDebt: DebtItem = {
                        id: 'd-' + Date.now(),
                        person: debtPerson.trim(),
                        amount: amt,
                        kind: debtKind,
                        paid: false,
                        dueDate: debtDueDate,
                        ...(debtNote.trim() ? { note: debtNote.trim() } : {}),
                        ...(debtWalletId ? { walletId: debtWalletId } : {}),
                      };
                      await commitFinanceChange(
                        { ...currState, debts: [...currState.debts, newDebt] },
                        () => apiClient.createDebt(newDebt),
                      );
                      notifyActivityChange(
                        'Catatan utang/piutang berhasil disimpan!',
                        newDebt.kind === 'receivable' ? 'Piutang Baru Dicatat' : 'Utang Baru Dicatat',
                        `${newDebt.person} — ${formatRupiah(newDebt.amount)} (tempo ${newDebt.dueDate}).`,
                        'debt',
                      );
                    }
                    setEditingDebtTarget(null);
                    setDebtPerson('');
                    setDebtAmount('');
                    setDebtNote('');
                    setDebtWalletId('');
                  } catch (err: unknown) {
                    setErrorNotif(
                      err instanceof Error ? err.message : 'Gagal menyimpan utang/piutang.',
                    );
                  }
                },
              });
            }}
            className={`relative bg-white w-full max-w-md rounded-3xl shadow-xl border-2 border-[#FFB7D5] ${
              tourPreviewDebtModal
                ? 'origin-top scale-[0.82] overflow-visible p-3.5 sm:p-4 space-y-2'
                : 'max-h-[90vh] overflow-y-auto p-4 sm:p-6 space-y-3.5 animate-[fadeInUp_0.25s_ease-out]'
            }`}
          >
            {/* Safe Corner Cloud & Heart Accents */}
            <svg className="absolute -top-2 right-12 w-16 opacity-60 pointer-events-none" viewBox="0 0 140 80" aria-hidden="true">
              <path d="M35 64h70a18 18 0 004-35.5A24 24 0 0062 20a20 20 0 00-31 15A16 16 0 0035 64z" fill="#FCE7F3" />
            </svg>

            <div className="flex items-center justify-between relative z-10">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-full bg-[#FFF0F6] border-2 border-[#1E3A5F] p-0.5 overflow-hidden">
                  <CatAvatarSvg mood="happy" />
                </div>
                <h4 className="font-extrabold text-[#1E3A5F] text-base">Catat Utang / Piutang</h4>
              </div>
              <button
                type="button"
                onClick={() => setDebtModalOpen(false)}
                aria-label="Tutup modal"
                className="p-1.5 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Segmented Pill Utang / Piutang */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setDebtKind('debt')}
                className={`py-2 rounded-full text-xs font-bold border transition ${
                  debtKind === 'debt'
                    ? 'bg-[#FFF0F6] border-[#FFB7D5] text-[#9D174D]'
                    : 'bg-slate-50 border-slate-100 text-slate-400'
                }`}
              >
                Utang
              </button>
              <button
                type="button"
                onClick={() => setDebtKind('receivable')}
                className={`py-2 rounded-full text-xs font-bold border transition ${
                  debtKind === 'receivable'
                    ? 'bg-[#EBF5FF] border-[#B8E0F6] text-[#0369A1]'
                    : 'bg-slate-50 border-slate-100 text-slate-400'
                }`}
              >
                Piutang
              </button>
            </div>

            {/* Nama Pihak / Orang */}
            <div>
              <label className="block text-[11px] font-bold text-slate-500 mb-1">
                {debtKind === 'debt' ? 'Nama Pemberi Pinjaman' : 'Nama Peminjam'}
              </label>
              <input
                type="text"
                required
                placeholder="Misal: Raka / Dina"
                value={debtPerson}
                onChange={(e) => setDebtPerson(e.target.value)}
                className="w-full px-4 py-2.5 rounded-2xl bg-slate-50 border border-slate-200 text-sm text-[#1E3A5F] focus:outline-none focus:ring-2 focus:ring-pink-200 focus:border-pink-300"
              />
            </div>

            {/* Nominal (Rupiah) */}
            <div>
              <label className="block text-[11px] font-bold text-slate-500 mb-1">Nominal (Rupiah)</label>
              <div className="relative">
                <span className="absolute left-3.5 top-2.5 text-sm font-bold text-slate-400">Rp</span>
                <input
                  type="text"
                  inputMode="numeric"
                  required
                  placeholder="Misal: 150.000"
                  value={debtAmount}
                  onChange={(e) => setDebtAmount(formatNominalInput(e.target.value))}
                  className="w-full pl-10 pr-4 py-2.5 rounded-2xl bg-slate-50 border border-slate-200 text-sm font-semibold text-[#1E3A5F] focus:outline-none focus:ring-2 focus:ring-sky-200 focus:border-sky-300"
                />
              </div>
            </div>

            {/* Jatuh Tempo & Dompet */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-500 mb-1">Jatuh Tempo</label>
                <input
                  type="date"
                  value={debtDueDate}
                  onChange={(e) => setDebtDueDate(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs font-medium text-[#1E3A5F]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-500 mb-1">Dompet</label>
                <WalletSelect
                  wallets={wallets}
                  value={debtWalletId}
                  onChange={setDebtWalletId}
                  allowEmpty
                  emptyLabel="Tanpa Dompet"
                />
              </div>
            </div>

            {/* Catatan Tambahan */}
            <div>
              <label className="block text-[11px] font-bold text-slate-500 mb-1">Catatan Tambahan (Opsional)</label>
              <input
                type="text"
                placeholder="Misal: Patungan makan siang"
                value={debtNote}
                onChange={(e) => setDebtNote(e.target.value)}
                className="w-full px-4 py-2.5 rounded-2xl bg-slate-50 border border-slate-200 text-sm text-[#1E3A5F] focus:outline-none focus:ring-2 focus:ring-sky-200 focus:border-sky-300"
              />
            </div>

            {/* Tombol Aksi */}
            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setDebtModalOpen(false)}
                className="py-3 rounded-2xl bg-sky-300 hover:bg-sky-400 active:scale-[0.99] text-white font-bold text-xs transition border-b-2 border-sky-400"
              >
                Batal
              </button>
              <button
                type="submit"
                className="py-3 rounded-2xl bg-pink-300 hover:bg-pink-400 active:scale-[0.99] text-white font-bold text-xs transition border-b-2 border-pink-400"
              >
                Simpan Catatan
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Add Wallet Modal */}
      {addWalletOpen && !confirmAction && !errorNotif && (
        <div
          onClick={() => setAddWalletOpen(false)}
          className="fixed inset-0 z-50 bg-slate-900/35 flex items-center justify-center p-4"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={async (e) => {
              e.preventDefault();
              const bal = parseInt(newWalletBalance || '0', 10);
              try {
                const currState = financeRef.current;
                const accents: Array<'sky' | 'pink' | 'slate'> = ['sky', 'pink', 'slate'];
                const newWallet: Wallet = {
                  id: 'w-' + Date.now(),
                  name: newWalletName.trim(),
                  balance: bal,
                  accent: accents[currState.wallets.length % accents.length],
                };
                await commitFinanceChange(
                  { ...currState, wallets: [...currState.wallets, newWallet] },
                  () =>
                    createWalletApi(newWallet.name, newWallet.balance, {
                      id: newWallet.id,
                      accent: newWallet.accent,
                    }),
                );
                setNewWalletName('');
                setNewWalletBalance('0');
                setAddWalletOpen(false);
                notifyActivityChange(
                  'Dompet baru berhasil disimpan!',
                  'Dompet Baru Ditambahkan',
                  `${newWallet.name} — saldo awal ${formatRupiah(newWallet.balance)}.`,
                  'wallet',
                );
              } catch (err: unknown) {
                setErrorNotif(err instanceof Error ? err.message : 'Gagal menambah dompet.');
              }
            }}
            className="bg-white w-full max-w-xs rounded-3xl p-6 border-2 border-[#B8E0F6] shadow-xl space-y-4 animate-[fadeInUp_0.25s_ease-out]"
          >
            <div className="flex items-center justify-between">
              <h4 className="font-extrabold text-[#1E3A5F] text-base">Tambah Dompet</h4>
              <button
                type="button"
                onClick={() => setAddWalletOpen(false)}
                className="p-1 rounded-full bg-slate-100 text-slate-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <input
              type="text"
              required
              placeholder="Nama dompet (misal: Mandiri)"
              value={newWalletName}
              onChange={(e) => setNewWalletName(e.target.value)}
              className="w-full px-4 py-2.5 rounded-2xl bg-slate-50 border border-slate-200 text-sm text-[#1E3A5F] focus:outline-none focus:border-sky-300"
            />
            <input
              type="number"
              min={0}
              placeholder="Saldo awal (Rp)"
              value={newWalletBalance}
              onChange={(e) => setNewWalletBalance(e.target.value)}
              className="w-full px-4 py-2.5 rounded-2xl bg-slate-50 border border-slate-200 text-sm text-[#1E3A5F] focus:outline-none focus:border-pink-300"
            />
            <button
              type="submit"
              className="w-full py-2.5 rounded-2xl bg-pink-300 hover:bg-pink-400 text-white font-bold text-xs transition border-b-2 border-pink-400"
            >
              Simpan Dompet
            </button>
          </form>
        </div>
      )}

      {/* Account & Settings Popup Modal */}
      {profileModalOpen && !confirmAction && !errorNotif && (
        <div
          onClick={() => setProfileModalOpen(false)}
          className="fixed inset-0 z-50 bg-slate-900/35 flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative bg-white w-full max-w-sm max-h-[90vh] overflow-y-auto rounded-3xl p-5 sm:p-6 border-2 border-[#B8E0F6] shadow-xl space-y-4 animate-[fadeInUp_0.25s_ease-out]"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-full bg-[#EBF5FF] border-2 border-[#1E3A5F] p-0.5 overflow-hidden">
                  <CatAvatarSvg mood="happy" />
                </div>
                <div>
                  <h4 className="font-extrabold text-[#1E3A5F] text-base leading-tight">Akun Saya</h4>
                  <p className="text-[11px] text-slate-400">Profil & Dompet • v2.0.13</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setProfileModalOpen(false)}
                className="p-1.5 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2.5 p-3.5 rounded-2xl bg-[#EBF5FF]/60 border border-[#B8E0F6]">
              <p className="text-[11px] font-bold text-[#0369A1]">Info Akun</p>
              <div>
                <label className="block text-[10px] font-semibold text-slate-500 mb-1">Nama Lengkap</label>
                <input
                  type="text"
                  placeholder="Nama lengkap kamu"
                  value={profileName || user?.displayName || ''}
                  onChange={(e) => setProfileName(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-white border border-sky-100 text-xs font-semibold text-[#1E3A5F]"
                />
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-slate-500 mb-1">Email</label>
                <input
                  type="email"
                  readOnly
                  value={user?.email || 'Mode Tamu'}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-500"
                />
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-slate-500 mb-1">Nomor Telepon</label>
                <input
                  type="tel"
                  placeholder="08123456789"
                  value={profilePhone}
                  onChange={(e) => setProfilePhone(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-white border border-sky-100 text-xs font-semibold text-[#1E3A5F]"
                />
              </div>
            </div>

            <div className="space-y-2.5">
              <p className="text-xs font-bold text-slate-500">Custom Nama Dompet</p>
              {wallets.map((w, idx) => (
                <div key={w.id} className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-slate-400 w-16">Dompet {idx + 1}</span>
                  <input
                    type="text"
                    value={w.name}
                    onChange={(e) => {
                      const val = e.target.value;
                      setWallets((prev) =>
                        prev.map((item) => (item.id === w.id ? { ...item, name: val } : item))
                      );
                    }}
                    className="flex-1 px-3 py-2 rounded-2xl bg-slate-50 border border-slate-200 text-xs font-semibold text-[#1E3A5F] focus:outline-none focus:border-pink-300"
                  />
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={async () => {
                try {
                  const uidKey = user ? user.uid : 'guest';
                  const cleanName = profileName || user?.displayName || '';
                  localStorage.setItem(
                    `catatku_profile_${uidKey}`,
                    JSON.stringify({
                      fullName: cleanName,
                      phone: profilePhone,
                      email: user?.email || '',
                    }),
                  );
                  if (user) {
                    setDoc(
                      doc(db, 'users', user.uid),
                      {
                        fullName: cleanName,
                        name: cleanName || user.email?.split('@')[0] || 'Pengguna',
                        phone: profilePhone,
                        updatedAt: Date.now(),
                      },
                      { merge: true },
                    ).catch(() => {});
                  }
                  await commitFinanceChange(financeRef.current);
                  setProfileModalOpen(false);
                  notifyActivityChange(
                    'Profil & dompet berhasil disimpan!',
                    'Profil & Dompet Diperbarui',
                    'Perubahan info akun dan nama dompet sudah tersimpan.',
                    'security',
                  );
                } catch (err: unknown) {
                  setErrorNotif(
                    err instanceof Error ? err.message : 'Gagal menyimpan perubahan dompet.',
                  );
                }
              }}
              className="w-full py-2.5 rounded-2xl bg-pink-300 hover:bg-pink-400 text-white font-bold text-xs transition border-b-2 border-pink-400"
            >
              Simpan Perubahan
            </button>

            {/* Keamanan PIN Aplikasi */}
            <div className="p-3.5 rounded-2xl bg-[#FFF9E6]/80 border border-amber-200 space-y-2">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold text-[#1E3A5F]">
                  <Lock className="w-3.5 h-3.5 text-amber-700" />
                  Kunci PIN Aplikasi
                </span>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white border border-amber-200 text-amber-900">
                  {pinConfigured ? 'Aktif (Auto-Lock)' : 'Nonaktif'}
                </span>
              </div>
              <p className="text-[10px] text-amber-900/75 leading-relaxed">
                Otomatis mengunci kembali setelah 45 detik di latar belakang &amp; tersedia tombol Lupa PIN.
              </p>
              <div className="flex items-center gap-2">
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  placeholder={pinConfigured ? 'PIN baru (4-6 digit)' : 'Buat PIN (4-6 digit)'}
                  value={pinDraft}
                  onChange={(e) => setPinDraft(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  className="flex-1 px-3 py-1.5 rounded-xl bg-white border border-amber-200 text-xs font-bold text-[#1E3A5F]"
                />
                <button
                  type="button"
                  onClick={async () => {
                    if (pinDraft.length < 4) {
                      setErrorNotif('PIN harus minimal 4 angka ya!');
                      return;
                    }
                    await saveUserPin(user?.uid ?? null, pinDraft);
                    setPinConfigured(true);
                    setPinDraft('');
                    notifyActivityChange(
                      'Kunci PIN aplikasi berhasil diaktifkan!',
                      'Keamanan PIN Diaktifkan',
                      'Aplikasi sekarang terlindungi dengan Kunci PIN.',
                      'security',
                    );
                  }}
                  className="px-3 py-1.5 rounded-xl bg-[#1E3A5F] text-white text-[11px] font-bold"
                >
                  Simpan PIN
                </button>
                {pinConfigured && (
                  <button
                    type="button"
                    onClick={() => {
                      clearUserPin(user?.uid ?? null);
                      setPinConfigured(false);
                      setPinLocked(false);
                      setBiometricEnabledState(false);
                      notifyActivityChange(
                        'Kunci PIN dinonaktifkan.',
                        'Keamanan PIN Dimatikan',
                        'Kunci PIN aplikasi telah dinonaktifkan.',
                        'security',
                      );
                    }}
                    className="px-2.5 py-1.5 rounded-xl bg-white border border-rose-200 text-rose-600 text-[11px] font-bold"
                  >
                    Matikan
                  </button>
                )}
              </div>
              {pinConfigured && biometricAvailable && (
                <label className="flex items-center justify-between gap-2 pt-1.5 border-t border-amber-200/70 text-[11px] font-bold text-[#1E3A5F] cursor-pointer">
                  <span className="inline-flex items-center gap-1.5">
                    <Fingerprint className="w-3.5 h-3.5 text-[#0369A1]" />
                    Buka Kunci dengan Sidik Jari / Biometrik
                  </span>
                  <input
                    type="checkbox"
                    checked={biometricEnabled}
                    onChange={(e) => {
                      const next = e.target.checked;
                      setBiometricEnabled(user?.uid ?? null, next);
                      setBiometricEnabledState(next);
                    }}
                    className="w-4 h-4 accent-[#1E3A5F]"
                  />
                </label>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={isRefreshing}
                onClick={async () => {
                  await handleRefreshApp();
                  setProfileModalOpen(false);
                }}
                className="inline-flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-2xl bg-[#EBF5FF] hover:bg-sky-100 text-[#0369A1] border-2 border-[#B8E0F6] font-bold text-[11px] transition disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
                Segarkan Data
              </button>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="inline-flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-2xl bg-[#F4FAFF] hover:bg-sky-50 text-[#1E3A5F] border-2 border-[#1E3A5F]/20 font-bold text-[11px] transition"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Muat Ulang Halaman
              </button>
            </div>

            {isNativeCapacitor() && (
              <button
                type="button"
                onClick={() => {
                  setProfileModalOpen(false);
                  window.dispatchEvent(new Event('catatanku-check-update'));
                }}
                className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 rounded-2xl bg-[#EBF5FF] hover:bg-sky-100 text-[#0369A1] border-2 border-[#B8E0F6] font-bold text-xs transition"
              >
                <Download className="w-3.5 h-3.5" />
                Cek Pembaruan APK Terbaru
              </button>
            )}

            {/* Personalisasi Tema Pastel & Suara Aplikasi */}
            <div className="rounded-2xl bg-[#F8FCFF] border border-[#B8E0F6] p-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-extrabold text-[#1E3A5F] inline-flex items-center gap-1.5">
                  <Palette className="w-3.5 h-3.5 text-[#DB2777]" />
                  Tema Warna Pastel
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const nextMuted = !soundMuted;
                    setSoundMuted(nextMuted);
                    persistSoundMuted(nextMuted);
                  }}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold border transition ${
                    soundMuted
                      ? 'bg-slate-100 border-slate-300 text-slate-500'
                      : 'bg-[#FFF0F6] border-[#FFB7D5] text-[#9D174D]'
                  }`}
                >
                  {soundMuted ? <VolumeX className="w-3 h-3" /> : <Volume2 className="w-3 h-3" />}
                  {soundMuted ? 'Suara Bisu' : 'Suara Aktif'}
                </button>
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {(
                  [
                    { id: 'sky', label: 'Sky' },
                    { id: 'sakura', label: 'Sakura' },
                    { id: 'matcha', label: 'Matcha' },
                    { id: 'lavender', label: 'Lavender' },
                  ] as const
                ).map((pal) => (
                  <button
                    key={pal.id}
                    type="button"
                    onClick={() => setThemeAccent(pal.id)}
                    className={`py-1.5 rounded-xl text-[10.5px] font-bold border transition ${
                      themeAccent === pal.id
                        ? 'bg-[#1E3A5F] text-white border-[#1E3A5F]'
                        : 'bg-white text-[#1E3A5F] border-[#B8E0F6]'
                    }`}
                  >
                    {pal.label}
                  </button>
                ))}
              </div>
              {isNativeCapacitor() && (
                <button
                  type="button"
                  onClick={() => void openBankNotificationListenerSettings()}
                  className="w-full py-2 px-3 rounded-xl bg-white hover:bg-amber-50 border border-[#FFB7D5] text-[10.5px] font-bold text-[#1E3A5F] flex items-center justify-between"
                >
                  <span>Pendeteksi Notifikasi Bank / QRIS</span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[9.5px] font-extrabold ${
                      bankListenerEnabled
                        ? 'bg-emerald-100 text-emerald-700'
                        : 'bg-[#FFF0F6] text-[#9D174D]'
                    }`}
                  >
                    {bankListenerEnabled ? 'AKTIF' : 'ATUR IZIN'}
                  </span>
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={startInteractiveTour}
              className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 rounded-2xl bg-[#FFF9E6] hover:bg-amber-100 text-[#1E3A5F] border-2 border-[#1E3A5F]/25 font-bold text-xs transition"
            >
              <HelpCircle className="w-3.5 h-3.5" />
              Lihat Tutorial Panduan Lagi
            </button>

            <button
              type="button"
              onClick={() => {
                setProfileModalOpen(false);
                setFeedbackModalOpen(true);
              }}
              className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 rounded-2xl bg-[#EBF5FF] hover:bg-sky-100 text-[#1E3A5F] border-2 border-[#1E3A5F]/25 font-bold text-xs transition"
            >
              <MessageSquarePlus className="w-3.5 h-3.5 text-[#0369A1]" />
              Kirim Saran / Lapor Bug
            </button>

            {systemControl.donationEnabled && systemControl.donationQrisImage && (
              <button
                type="button"
                onClick={() => {
                  setProfileModalOpen(false);
                  setDonationMilestoneMode(false);
                  setDonationModalOpen(true);
                }}
                className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 rounded-2xl bg-[#FFF0F6] hover:bg-pink-100 text-[#9D174D] border-2 border-[#FFB7D5] font-bold text-xs transition"
              >
                <Coffee className="w-3.5 h-3.5 text-[#DB2777]" />
                {systemControl.donationTitle || 'Traktir Es Matcha Developer (QRIS)'}
              </button>
            )}

            <div className="rounded-2xl bg-[#FFF9E6]/90 border-2 border-[#FFB7D5] p-3 space-y-2">
              <p className="text-[11px] font-extrabold text-[#1E3A5F] flex items-center gap-1.5">
                <ShieldAlert className="w-3.5 h-3.5 text-[#DB2777]" />
                Zona Reset &amp; Privasi Data
              </p>
              <div className="flex flex-wrap gap-x-3 gap-y-1 text-[10px] font-bold">
                <a href="/privacy" className="text-[#0369A1] underline underline-offset-2">Kebijakan Privasi</a>
                <a href="/terms" className="text-[#0369A1] underline underline-offset-2">Ketentuan Layanan</a>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setProfileModalOpen(false);
                    setConfirmAction({
                      title: 'Kosongkan semua catatan keuangan?',
                      description:
                        'Semua transaksi, anggaran, target, utang/piutang, dan aturan rutin akan dihapus, serta saldo semua dompet di-nol-kan.',
                      confirmLabel: 'Reset Data',
                      onConfirm: async () => {
                        setConfirmAction(null);
                        try {
                          const current = financeRef.current;
                          const nowTs = Date.now();
                          const nextDeleted: Record<string, number> = {
                            ...(current.deletedIds || {}),
                          };
                          for (const tx of current.transactions) nextDeleted[tx.id] = nowTs;
                          for (const b of current.budgets) nextDeleted[b.id] = nowTs;
                          for (const g of current.goals) nextDeleted[g.id] = nowTs;
                          for (const d of current.debts) nextDeleted[d.id] = nowTs;
                          for (const r of current.recurring) nextDeleted[r.id] = nowTs;
                          const zeroWallets = current.wallets.map((w) => ({
                            ...w,
                            balance: 0,
                          }));
                          await commitFinanceChange({
                            ...current,
                            wallets: zeroWallets,
                            transactions: [],
                            budgets: [],
                            goals: [],
                            debts: [],
                            recurring: [],
                            deletedIds: nextDeleted,
                          });
                          notifyActivityChange('Semua catatan keuangan berhasil di-reset ke nol!');
                        } catch (err: unknown) {
                          setErrorNotif(
                            err instanceof Error
                              ? err.message
                              : 'Gagal mereset catatan keuangan.',
                          );
                        }
                      },
                    });
                  }}
                  className="inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-white hover:bg-amber-50 text-[#1E3A5F] border border-[#FFB7D5] font-bold text-[11px] transition"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-amber-600" />
                  Kosongkan Catatan
                </button>
                {user && (
                  <button
                    type="button"
                    onClick={() => {
                      setProfileModalOpen(false);
                      setConfirmAction({
                        title: 'Hapus akun & seluruh data permanen?',
                        description:
                          'Seluruh data cloud Firestore milik akun ini dan akun login Firebase Anda akan dihapus permanen. Tindakan ini tidak bisa dibatalkan.',
                        confirmLabel: 'Hapus Akun',
                        onConfirm: async () => {
                          setConfirmAction(null);
                          try {
                            const uid = user.uid;
                            await wipeUserAccountCloudData(uid);
                            await deleteUser(user);
                            try {
                              localStorage.removeItem(`catatku_custom_categories_v1_${uid}`);
                              localStorage.removeItem(`catatku_quick_templates_v1_${uid}`);
                            } catch {
                              // Ignore storage cleanup failures.
                            }
                            const empty = createEmptyFinanceSnapshot();
                            financeRef.current = {
                              wallets: empty.wallets,
                              transactions: empty.transactions,
                              budgets: empty.budgets,
                              goals: empty.goals,
                              debts: empty.debts,
                              recurring: empty.recurring || [],
                              customCategories: { expense: [], income: [] },
                              quickTemplates: QUICK_TEMPLATES,
                              deletedIds: {},
                            };
                            setWallets(empty.wallets);
                            setTransactions(empty.transactions);
                            setBudgets(empty.budgets);
                            setGoals(empty.goals);
                            setDebts(empty.debts);
                            setRecurring(empty.recurring || []);
                            setDeletedIds({});
                            setSaveNotif('Akun dan seluruh data berhasil dihapus permanen.');
                          } catch (err: unknown) {
                            const code =
                              typeof err === 'object' && err !== null && 'code' in err
                                ? String((err as { code?: unknown }).code)
                                : '';
                            if (code === 'auth/requires-recent-login') {
                              setErrorNotif(
                                'Untuk keamanan, silakan keluar akun lalu masuk kembali terlebih dahulu sebelum menghapus akun permanen.',
                              );
                            } else {
                              setErrorNotif(
                                err instanceof Error
                                  ? err.message
                                  : 'Gagal menghapus akun permanen.',
                              );
                            }
                          }
                        },
                      });
                    }}
                    className="inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-bold text-[11px] transition"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Hapus Akun
                  </button>
                )}
              </div>
            </div>

            <div className="pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => {
                  setProfileModalOpen(false);
                  setLogoutModalOpen(true);
                }}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-2xl bg-[#FFF0F6] hover:bg-pink-100 active:translate-y-0.5 text-[#1E3A5F] border-2 border-[#1E3A5F] shadow-[0_2px_0_#1E3A5F] font-extrabold text-xs transition"
              >
                <LogOut className="w-4 h-4 text-[#DB2777]" />
                Keluar Akun
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Popup Dukungan / Traktir Es Matcha via QRIS */}
      {donationModalOpen &&
        systemControl.donationEnabled &&
        systemControl.donationQrisImage &&
        !confirmAction &&
        !errorNotif && (
          <DonationQrisModal
            config={systemControl}
            milestoneMode={donationMilestoneMode}
            userId={user?.uid ?? null}
            defaultName={profileName || user?.displayName || ''}
            defaultEmail={user?.email || '-'}
            defaultWhatsapp={profilePhone || ''}
            onClose={() => setDonationModalOpen(false)}
            onDownloaded={(msg) => setSaveNotif(msg)}
          />
        )}

      {/* Kirim Saran / Lapor Bug Modal (masuk ke Inbox Admin) */}
      {feedbackModalOpen && !confirmAction && !errorNotif && (
        <div
          onClick={() => setFeedbackModalOpen(false)}
          className="fixed inset-0 z-50 bg-slate-900/35 flex items-center justify-center p-4"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={async (e) => {
              e.preventDefault();
              if (!feedbackText.trim()) {
                setErrorNotif('Tuliskan saran atau laporanmu dulu ya!');
                return;
              }
              setSendingFeedback(true);
              try {
                await submitUserFeedback({
                  userId: user?.uid ?? null,
                  userName: profileName || user?.displayName || 'Pengguna',
                  userEmail: user?.email || 'Mode Tamu',
                  category: feedbackCategory,
                  message: feedbackText.trim(),
                });
                setFeedbackText('');
                setFeedbackModalOpen(false);
                notifyActivityChange(
                  'Terima kasih! Pesanmu sudah terkirim ke Admin Catatanku ID.',
                  'Pesan Terkirim ke Admin',
                  'Saran/laporanmu sudah masuk dan akan dibalas di Kotak Masuk.',
                  'inbox',
                );
              } catch {
                setErrorNotif('Gagal mengirim saran. Periksa koneksi internetmu ya!');
              } finally {
                setSendingFeedback(false);
              }
            }}
            className="bg-white w-full max-w-sm rounded-3xl p-5 border-2 border-[#1E3A5F] shadow-2xl space-y-3.5 animate-[fadeInUp_0.25s_ease-out]"
          >
            <div className="flex items-center justify-between">
              <h4 className="font-extrabold text-[#1E3A5F] text-base">Kirim Saran / Lapor Bug</h4>
              <button
                type="button"
                onClick={() => setFeedbackModalOpen(false)}
                className="p-1 rounded-full bg-slate-100 text-slate-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  { id: 'saran', label: 'Saran Fitur' },
                  { id: 'bug', label: 'Lapor Bug' },
                  { id: 'pertanyaan', label: 'Pertanyaan' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setFeedbackCategory(opt.id)}
                  className={`py-1.5 rounded-xl text-[11px] font-bold border transition ${
                    feedbackCategory === opt.id
                      ? 'bg-[#FFF0F6] border-[#FFB7D5] text-[#9D174D]'
                      : 'bg-slate-50 border-slate-200 text-slate-500'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <textarea
              required
              rows={4}
              placeholder="Ceritakan saran fitur atau kendala yang kamu alami..."
              value={feedbackText}
              onChange={(e) => setFeedbackText(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs text-[#1E3A5F] focus:outline-none focus:border-pink-300"
            />
            <button
              type="submit"
              disabled={sendingFeedback}
              className="w-full py-2.5 rounded-2xl bg-pink-300 hover:bg-pink-400 text-white font-bold text-xs border-2 border-[#1E3A5F] shadow-[0_2px_0_#1E3A5F] transition disabled:opacity-60"
            >
              {sendingFeedback ? 'Mengirim...' : 'Kirim ke Admin'}
            </button>
          </form>
        </div>
      )}

      {/* Ubah Dompet Modal */}
      {editingWalletTarget && !confirmAction && !errorNotif && (
        <div
          onClick={() => setEditingWalletTarget(null)}
          className="fixed inset-0 z-50 bg-slate-900/35 flex items-center justify-center p-4"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={async (e) => {
              e.preventDefault();
              if (!editWalletName.trim()) {
                setErrorNotif('Masukkan nama dompet yang valid ya!');
                return;
              }
              const target = editingWalletTarget;
              const current = financeRef.current;
              const nextWallets = current.wallets.map((w) =>
                w.id === target.id
                  ? { ...w, name: editWalletName.trim(), accent: editWalletAccent }
                  : w,
              );
              await commitFinanceChange(
                { ...current, wallets: nextWallets },
                () => apiClient.updateWallet(target.id, { name: editWalletName.trim() }),
              );
              setEditingWalletTarget(null);
              notifyActivityChange(
                'Dompet berhasil diperbarui!',
                'Dompet Diperbarui',
                `Dompet "${editWalletName.trim()}" berhasil disimpan.`,
                'wallet',
              );
            }}
            className="bg-white w-full max-w-xs rounded-3xl p-6 border-2 border-[#B8E0F6] shadow-xl space-y-4 animate-[fadeInUp_0.25s_ease-out]"
          >
            <div className="flex items-center justify-between">
              <h4 className="font-extrabold text-[#1E3A5F] text-base">Ubah Dompet</h4>
              <button
                type="button"
                onClick={() => setEditingWalletTarget(null)}
                className="p-1 rounded-full bg-slate-100 text-slate-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <input
              type="text"
              required
              value={editWalletName}
              onChange={(e) => setEditWalletName(e.target.value)}
              placeholder="Nama dompet"
              className="w-full px-4 py-2.5 rounded-2xl bg-slate-50 border border-slate-200 text-sm font-semibold text-[#1E3A5F]"
            />
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'sky', label: 'Biru' },
                  { id: 'pink', label: 'Pink' },
                  { id: 'slate', label: 'Krem' },
                ] as const
              ).map((acc) => (
                <button
                  key={acc.id}
                  type="button"
                  onClick={() => setEditWalletAccent(acc.id)}
                  className={`py-2 rounded-xl text-xs font-bold border ${
                    editWalletAccent === acc.id
                      ? 'bg-[#1E3A5F] text-white border-[#1E3A5F]'
                      : 'bg-slate-50 text-slate-600 border-slate-200'
                  }`}
                >
                  {acc.label}
                </button>
              ))}
            </div>
            <button
              type="submit"
              className="w-full py-2.5 rounded-2xl bg-pink-300 hover:bg-pink-400 text-white font-bold text-xs border-b-2 border-pink-400"
            >
              Simpan Perubahan
            </button>
          </form>
        </div>
      )}

      {/* Cicil Utang / Piutang Modal */}
      {partialDebtTarget && !confirmAction && !errorNotif && (
        <div
          onClick={() => setPartialDebtTarget(null)}
          className="fixed inset-0 z-50 bg-slate-900/35 flex items-center justify-center p-4"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={async (e) => {
              e.preventDefault();
              const amt = parseNominal(partialDebtAmount);
              if (!amt || amt <= 0) {
                setErrorNotif('Masukkan nominal cicilan yang valid ya!');
                return;
              }
              const target = partialDebtTarget;
              const current = financeRef.current;
              const updatedBase = applyPartialDebtPayment(target, amt);
              const historyEntry = {
                id: 'h-' + Date.now(),
                date: new Date().toISOString().slice(0, 10),
                amount: amt,
              };
              const updatedDebt: DebtItem = {
                ...updatedBase,
                history: [historyEntry, ...(target.history || [])],
              };
              const nextDebts = current.debts.map((item) =>
                item.id === target.id ? updatedDebt : item,
              );
              await commitFinanceChange({ ...current, debts: nextDebts });
              setPartialDebtTarget(null);
              setPartialDebtAmount('');
              notifyActivityChange(
                `Cicilan ${formatRupiah(amt)} untuk ${target.person} tercatat!`,
                updatedDebt.paid ? 'Utang/Piutang Lunas!' : `Cicilan Dicatat: ${target.person}`,
                updatedDebt.paid
                  ? `${target.person} sudah lunas sepenuhnya (${formatRupiah(target.amount)}).`
                  : `Cicilan ${formatRupiah(amt)} tersimpan.`,
                'debt',
              );
            }}
            className="bg-white w-full max-w-xs rounded-3xl p-6 border-2 border-[#FFB7D5] shadow-xl space-y-4 animate-[fadeInUp_0.25s_ease-out]"
          >
            <div className="flex items-center justify-between">
              <h4 className="font-extrabold text-[#1E3A5F] text-base truncate pr-2">
                Cicil {partialDebtTarget.person}
              </h4>
              <button
                type="button"
                onClick={() => setPartialDebtTarget(null)}
                className="p-1 rounded-full bg-slate-100 text-slate-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="relative">
              <span className="absolute left-3.5 top-2.5 text-sm font-bold text-slate-400">Rp</span>
              <input
                type="text"
                inputMode="numeric"
                required
                placeholder="Misal: 50.000"
                value={partialDebtAmount}
                onChange={(e) => setPartialDebtAmount(formatNominalInput(e.target.value))}
                className="w-full pl-10 pr-4 py-2.5 rounded-2xl bg-slate-50 border border-slate-200 text-sm font-semibold text-[#1E3A5F]"
              />
            </div>
            <button
              type="submit"
              className="w-full py-2.5 rounded-2xl bg-pink-300 hover:bg-pink-400 text-white font-bold text-xs border-b-2 border-pink-400"
            >
              Simpan Cicilan
            </button>
          </form>
        </div>
      )}

      {/* Kelola Pintasan Catat Cepat Modal */}
      {quickTplModalOpen && !confirmAction && !errorNotif && (
        <div
          onClick={() => setQuickTplModalOpen(false)}
          className="fixed inset-0 z-50 bg-slate-900/35 flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white w-full max-w-sm max-h-[88vh] overflow-y-auto rounded-3xl p-5 border-2 border-[#B8E0F6] shadow-xl space-y-4 animate-[fadeInUp_0.25s_ease-out]"
          >
            <div className="flex items-center justify-between">
              <h4 className="font-extrabold text-[#1E3A5F] text-base">Atur Catat Cepat</h4>
              <button
                type="button"
                onClick={() => setQuickTplModalOpen(false)}
                className="p-1 rounded-full bg-slate-100 text-slate-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2">
              {quickTemplates.map((tpl) => (
                <div
                  key={tpl.id}
                  className="flex items-center justify-between gap-2 px-3 py-2 rounded-2xl bg-[#F8FCFF] border border-[#B8E0F6]"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#1E3A5F] truncate">{tpl.title}</p>
                    <p className="text-[11px] text-slate-400">
                      {tpl.type === 'income' ? 'Pemasukan' : 'Pengeluaran'} • {tpl.category} •{' '}
                      {formatRupiah(tpl.amount)}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingQuickTplId(tpl.id);
                        setNewQuickTitle(tpl.title);
                        setNewQuickAmount(formatNominalInput(String(tpl.amount)));
                        setNewQuickCategory(tpl.category);
                        setNewQuickIcon(tpl.icon);
                        setNewQuickType(tpl.type === 'income' ? 'income' : 'expense');
                      }}
                      className="p-1.5 rounded-xl bg-[#EBF5FF] text-[#0369A1] border border-[#B8E0F6]"
                      title="Ubah pintasan"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        persistQuickTemplates(quickTemplates.filter((item) => item.id !== tpl.id));
                        if (editingQuickTplId === tpl.id) setEditingQuickTplId(null);
                      }}
                      className="p-1.5 rounded-xl bg-[#FFF0F6] text-[#DB2777] border border-[#FFB7D5]"
                      title="Hapus pintasan"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                const amt = parseNominal(newQuickAmount);
                if (!newQuickTitle.trim() || !amt || amt <= 0) {
                  setErrorNotif('Lengkapi nama dan nominal pintasan ya!');
                  return;
                }
                if (editingQuickTplId) {
                  persistQuickTemplates(
                    quickTemplates.map((item) =>
                      item.id === editingQuickTplId
                        ? {
                            ...item,
                            title: newQuickTitle.trim(),
                            amount: amt,
                            category: newQuickCategory.trim() || 'Jajan',
                            icon: newQuickIcon,
                            type: newQuickType,
                          }
                        : item,
                    ),
                  );
                } else {
                  const next: QuickTemplate = {
                    id: 'q-' + Date.now(),
                    title: newQuickTitle.trim(),
                    amount: amt,
                    category: newQuickCategory.trim() || 'Jajan',
                    icon: newQuickIcon,
                    type: newQuickType,
                  };
                  persistQuickTemplates([...quickTemplates, next]);
                }
                setEditingQuickTplId(null);
                setNewQuickTitle('');
                setNewQuickAmount('');
              }}
              className="space-y-2.5 pt-3 border-t border-slate-100"
            >
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold text-[#1E3A5F]">
                  {editingQuickTplId ? 'Ubah Pintasan' : 'Tambah Pintasan Baru'}
                </p>
                {editingQuickTplId && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingQuickTplId(null);
                      setNewQuickTitle('');
                      setNewQuickAmount('');
                    }}
                    className="text-[10px] font-bold text-[#DB2777]"
                  >
                    Batal Edit
                  </button>
                )}
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {(['expense', 'income'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setNewQuickType(t)}
                    className={`py-1.5 rounded-xl text-[11px] font-bold border ${
                      newQuickType === t
                        ? t === 'expense'
                          ? 'bg-[#FFF0F6] border-[#DB2777] text-[#9D174D]'
                          : 'bg-[#EBF5FF] border-[#0369A1] text-[#0369A1]'
                        : 'bg-slate-50 border-slate-200 text-slate-500'
                    }`}
                  >
                    {t === 'expense' ? 'Pengeluaran' : 'Pemasukan'}
                  </button>
                ))}
              </div>
              <input
                type="text"
                placeholder="Nama (misal: Es Matcha)"
                value={newQuickTitle}
                onChange={(e) => setNewQuickTitle(e.target.value)}
                className="w-full px-3.5 py-2 rounded-2xl bg-slate-50 border border-slate-200 text-xs text-[#1E3A5F]"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  inputMode="numeric"
                  placeholder="Nominal (Rp)"
                  value={newQuickAmount}
                  onChange={(e) => setNewQuickAmount(formatNominalInput(e.target.value))}
                  className="px-3.5 py-2 rounded-2xl bg-slate-50 border border-slate-200 text-xs font-semibold text-[#1E3A5F]"
                />
                <input
                  type="text"
                  placeholder="Kategori"
                  value={newQuickCategory}
                  onChange={(e) => setNewQuickCategory(e.target.value)}
                  className="px-3.5 py-2 rounded-2xl bg-slate-50 border border-slate-200 text-xs text-[#1E3A5F]"
                />
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: 'coffee', label: 'Minuman' },
                    { id: 'utensils', label: 'Makan' },
                    { id: 'bike', label: 'Transport' },
                  ] as const
                ).map((ic) => (
                  <button
                    key={ic.id}
                    type="button"
                    onClick={() => setNewQuickIcon(ic.id)}
                    className={`py-1.5 rounded-xl text-[11px] font-bold border ${
                      newQuickIcon === ic.id
                        ? 'bg-[#EBF5FF] border-[#B8E0F6] text-[#0369A1]'
                        : 'bg-slate-50 border-slate-200 text-slate-500'
                    }`}
                  >
                    {ic.label}
                  </button>
                ))}
              </div>
              <button
                type="submit"
                className="w-full py-2.5 rounded-2xl bg-pink-300 hover:bg-pink-400 text-white font-bold text-xs border-b-2 border-pink-400"
              >
                {editingQuickTplId ? 'Simpan Perubahan' : '+ Tambah Pintasan'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Sesuaikan Saldo Dompet Modal */}
      {adjustWalletTarget && !confirmAction && !errorNotif && (
        <div
          onClick={() => setAdjustWalletTarget(null)}
          className="fixed inset-0 z-50 bg-slate-900/35 flex items-center justify-center p-4"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={async (e) => {
              e.preventDefault();
              const nextBal = parseNominal(adjustWalletAmount);
              const target = adjustWalletTarget;
              try {
                const current = financeRef.current;
                const nextWallets = current.wallets.map((item) =>
                  item.id === target.id ? { ...item, balance: nextBal } : item,
                );
                await commitFinanceChange(
                  { ...current, wallets: nextWallets },
                  () => updateWalletBalanceApi(target.id, nextBal),
                );
                setAdjustWalletTarget(null);
                notifyActivityChange(
                  `Saldo ${target.name} diatur ke ${formatRupiah(nextBal)}!`,
                  `Saldo ${target.name} Diperbarui`,
                  `Saldo dompet ${target.name} sekarang ${formatRupiah(nextBal)}.`,
                  'wallet',
                );
              } catch (err: unknown) {
                setErrorNotif(
                  err instanceof Error ? err.message : 'Gagal menyesuaikan saldo dompet.',
                );
              }
            }}
            className="bg-white w-full max-w-xs rounded-3xl p-6 border-2 border-[#B8E0F6] shadow-xl space-y-4 animate-[fadeInUp_0.25s_ease-out]"
          >
            <div className="flex items-center justify-between">
              <h4 className="font-extrabold text-[#1E3A5F] text-base">
                Atur Saldo {adjustWalletTarget.name}
              </h4>
              <button
                type="button"
                onClick={() => setAdjustWalletTarget(null)}
                className="p-1 rounded-full bg-slate-100 text-slate-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-500 leading-relaxed">
              Masukkan jumlah uang yang kamu punya di <span className="font-bold text-[#1E3A5F]">{adjustWalletTarget.name}</span> saat ini (untuk isi saldo awal atau koreksi).
            </p>
            <div className="relative">
              <span className="absolute left-3.5 top-2.5 text-sm font-bold text-slate-400">Rp</span>
              <input
                type="text"
                inputMode="numeric"
                placeholder="Misal: 500.000"
                value={adjustWalletAmount}
                onChange={(e) => setAdjustWalletAmount(formatNominalInput(e.target.value))}
                className="w-full pl-10 pr-4 py-2.5 rounded-2xl bg-slate-50 border border-slate-200 text-sm font-semibold text-[#1E3A5F] focus:outline-none focus:border-pink-300"
              />
            </div>
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setAdjustWalletAmount('0')}
                className="px-3 py-2 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-600 font-bold text-xs transition"
              >
                Reset Rp 0
              </button>
              <button
                type="submit"
                className="flex-1 py-2.5 rounded-2xl bg-pink-300 hover:bg-pink-400 text-white font-bold text-xs transition border-b-2 border-pink-400"
              >
                Simpan Saldo
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Tambah Anggaran Bulan Ini Modal */}
      {budgetModalOpen && !confirmAction && !errorNotif && (
        <div
          onClick={() => setBudgetModalOpen(false)}
          className="fixed inset-0 z-50 bg-slate-900/35 flex items-center justify-center p-4"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={async (e) => {
              e.preventDefault();
              const limit = parseNominal(newBudgetLimit);
              if (!limit || limit <= 0) {
                setErrorNotif('Masukkan batas anggaran yang valid ya!');
                return;
              }
              const current = financeRef.current;
              const existing = current.budgets.find((b) => b.category === newBudgetCategory);
              const newBudget = {
                id: existing ? existing.id : 'b-' + Date.now(),
                category: newBudgetCategory,
                limit,
                accent: (existing
                  ? existing.accent
                  : current.budgets.length % 2 === 0
                    ? 'sky'
                    : 'pink') as 'sky' | 'pink',
              };
              const nextBudgets = existing
                ? current.budgets.map((b) => (b.id === existing.id ? newBudget : b))
                : [...current.budgets, newBudget];
              try {
                await commitFinanceChange(
                  { ...current, budgets: nextBudgets },
                  () => apiClient.createBudget(newBudget),
                );
                setBudgetModalOpen(false);
                setNewBudgetLimit('');
                notifyActivityChange(
                  `Anggaran ${newBudgetCategory} berhasil disimpan!`,
                  'Anggaran Bulan Ini Diperbarui',
                  `Batas pengeluaran ${newBudgetCategory} diatur ke ${formatRupiah(limit)}.`,
                  'budget',
                );
              } catch (err: unknown) {
                setErrorNotif(
                  err instanceof Error ? err.message : 'Gagal menyimpan anggaran baru.',
                );
              }
            }}
            className="bg-white w-full max-w-xs rounded-3xl p-6 border-2 border-[#B8E0F6] shadow-xl space-y-4 animate-[fadeInUp_0.25s_ease-out]"
          >
            <div className="flex items-center justify-between">
              <h4 className="font-extrabold text-[#1E3A5F] text-base">Atur Anggaran</h4>
              <button
                type="button"
                onClick={() => setBudgetModalOpen(false)}
                className="p-1 rounded-full bg-slate-100 text-slate-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-500 mb-1.5">
                Kategori Pengeluaran
              </label>
              <div className="flex flex-wrap gap-1.5">
                {Array.from(
                  new Set(['Makan', 'Jajan', 'Transport', 'Keperluan', 'Game', ...customCategories.expense]),
                ).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setNewBudgetCategory(cat)}
                    className={`px-3 py-1.5 rounded-full text-xs font-bold border transition ${
                      newBudgetCategory === cat
                        ? 'bg-[#FFF0F6] border-[#FFB7D5] text-[#9D174D]'
                        : 'bg-slate-50 border-slate-200 text-slate-500'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-500 mb-1">
                Batas Maksimal Bulan Ini (Rp)
              </label>
              <div className="relative">
                <span className="absolute left-3.5 top-2.5 text-sm font-bold text-slate-400">Rp</span>
                <input
                  type="text"
                  inputMode="numeric"
                  required
                  placeholder="Misal: 500.000"
                  value={newBudgetLimit}
                  onChange={(e) => setNewBudgetLimit(formatNominalInput(e.target.value))}
                  className="w-full pl-10 pr-4 py-2.5 rounded-2xl bg-slate-50 border border-slate-200 text-sm font-semibold text-[#1E3A5F] focus:outline-none focus:border-sky-300"
                />
              </div>
            </div>
            <button
              type="submit"
              className="w-full py-2.5 rounded-2xl bg-pink-300 hover:bg-pink-400 text-white font-bold text-xs transition border-b-2 border-pink-400"
            >
              Simpan Anggaran
            </button>
          </form>
        </div>
      )}

      {/* Setor Target Tabungan Modal */}
      {depositGoalTarget && !confirmAction && !errorNotif && (
        <div
          onClick={() => setDepositGoalTarget(null)}
          className="fixed inset-0 z-50 bg-slate-900/35 flex items-center justify-center p-4"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={async (e) => {
              e.preventDefault();
              const amt = parseNominal(depositGoalAmount);
              if (!amt || amt <= 0) {
                setErrorNotif('Masukkan nominal setoran yang valid ya!');
                return;
              }
              const target = depositGoalTarget;
              try {
                const current = financeRef.current;
                const sourceWallet = depositFromWalletId
                  ? current.wallets.find((w) => w.id === depositFromWalletId)
                  : undefined;
                const historyEntry = {
                  id: 'h-' + Date.now(),
                  date: new Date().toISOString().slice(0, 10),
                  amount: amt,
                  ...(sourceWallet
                    ? { walletId: sourceWallet.id, walletName: sourceWallet.name }
                    : { walletName: 'Progres Saja' }),
                };
                const nextGoals = current.goals.map((item) =>
                  item.id === target.id
                    ? {
                        ...item,
                        current: item.current + amt,
                        history: [historyEntry, ...(item.history || [])],
                      }
                    : item,
                );
                let nextWallets = current.wallets;
                let nextTransactions = current.transactions;
                if (sourceWallet) {
                  const tx: Transaction = {
                    id: 't-' + Date.now(),
                    title: `Setor Target: ${target.name}`,
                    amount: amt,
                    type: 'expense',
                    category: 'Tabungan',
                    walletId: sourceWallet.id,
                    date: new Date().toISOString().slice(0, 10),
                  };
                  nextWallets = applyTransactionToWallets(current.wallets, tx, false);
                  nextTransactions = [tx, ...current.transactions];
                }
                await commitFinanceChange(
                  { ...current, goals: nextGoals, wallets: nextWallets, transactions: nextTransactions },
                  () => apiClient.depositGoal(target.id, amt),
                );
                const nextTotal = target.current + amt;
                const reachedTarget = nextTotal >= target.target;
                setDepositGoalTarget(null);
                setDepositFromWalletId('');
                notifyActivityChange(
                  `Berhasil setor ${formatRupiah(amt)} ke ${target.name}!`,
                  reachedTarget ? `Target Tercapai: ${target.name}!` : `Setoran Target: ${target.name}`,
                  reachedTarget
                    ? `Selamat! Tabungan "${target.name}" sudah mencapai 100% (${formatRupiah(nextTotal)}).`
                    : `+${formatRupiah(amt)} disetor (${formatRupiah(nextTotal)} / ${formatRupiah(target.target)}).`,
                  'goal',
                );
              } catch (err: unknown) {
                setErrorNotif(
                  err instanceof Error ? err.message : 'Gagal menyimpan setoran target.',
                );
              }
            }}
            className="bg-white w-full max-w-xs rounded-3xl p-6 border-2 border-[#B8E0F6] shadow-xl space-y-4 animate-[fadeInUp_0.25s_ease-out]"
          >
            <div className="flex items-center justify-between">
              <h4 className="font-extrabold text-[#1E3A5F] text-base truncate pr-2">
                Setor ke {depositGoalTarget.name}
              </h4>
              <button
                type="button"
                onClick={() => setDepositGoalTarget(null)}
                className="p-1 rounded-full bg-slate-100 text-slate-500 shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="relative">
              <span className="absolute left-3.5 top-2.5 text-sm font-bold text-slate-400">Rp</span>
              <input
                type="text"
                inputMode="numeric"
                required
                placeholder="100.000"
                value={depositGoalAmount}
                onChange={(e) => setDepositGoalAmount(formatNominalInput(e.target.value))}
                className="w-full pl-10 pr-4 py-2.5 rounded-2xl bg-slate-50 border border-slate-200 text-sm font-semibold text-[#1E3A5F] focus:outline-none focus:border-pink-300"
              />
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {[50000, 100000, 250000].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setDepositGoalAmount(formatNominalInput(String(preset)))}
                  className="py-1.5 rounded-xl bg-[#EBF5FF] hover:bg-sky-100 text-[#0369A1] text-[11px] font-bold transition"
                >
                  +{preset / 1000}rb
                </button>
              ))}
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-500 mb-1">
                Potong dari Dompet (Opsional)
              </label>
              <WalletSelect
                wallets={wallets}
                value={depositFromWalletId}
                onChange={setDepositFromWalletId}
                allowEmpty
                emptyLabel="Catat progres saja (tanpa potong saldo)"
              />
            </div>
            <button
              type="submit"
              className="w-full py-2.5 rounded-2xl bg-pink-300 hover:bg-pink-400 text-white font-bold text-xs transition border-b-2 border-pink-400"
            >
              Simpan Setoran
            </button>
          </form>
        </div>
      )}

      {/* Isi Saldo Awal Dompet Modal (compact & tidak menutupi header maupun navbar bawah) */}
      {initialBalanceOpen && !confirmAction && !errorNotif && (
        <div
          onClick={() => {
            if (tourPreviewInitialBalance) return;
            setInitialBalanceOpen(false);
          }}
          className={
            tourPreviewInitialBalance
              ? 'fixed inset-0 z-40 bg-slate-900/15 flex items-start justify-center pt-[72px] px-3 sm:pt-[76px] sm:px-4 overflow-hidden'
              : 'fixed inset-x-0 md:left-60 top-16 bottom-[84px] md:bottom-0 z-40 bg-slate-900/35 flex items-center justify-center p-3 sm:p-4'
          }
        >
          <form
            data-tour="initial-balance-form"
            onClick={(e) => e.stopPropagation()}
            onSubmit={async (e) => {
              e.preventDefault();
              if (tourPreviewInitialBalance) return;
              try {
                const current = financeRef.current;
                const nextWallets = current.wallets.map((w) => ({
                  ...w,
                  balance: parseNominal(initialBalanceDraft[w.id] || '0'),
                }));
                const nextTotal = nextWallets.reduce((acc, w) => acc + w.balance, 0);
                await commitFinanceChange({ ...current, wallets: nextWallets }, async () => {
                  await Promise.allSettled(
                    nextWallets.map((w) => updateWalletBalanceApi(w.id, w.balance)),
                  );
                });
                setInitialBalanceOpen(false);
                notifyActivityChange(
                  nextTotal > 0
                    ? `Saldo awal ${formatRupiah(nextTotal)} tersimpan! Sekarang siap mencatat.`
                    : 'Saldo awal disimpan! Kamu bisa atur lagi kapan saja.',
                  'Saldo Awal Dompet Tersimpan',
                  `Total saldo semua dompet sekarang ${formatRupiah(nextTotal)}.`,
                  'wallet',
                );
              } catch (err: unknown) {
                setErrorNotif(
                  err instanceof Error ? err.message : 'Gagal menyimpan saldo awal dompet.',
                );
              }
            }}
            className={`bg-white w-full max-w-sm rounded-3xl border-2 border-[#1E3A5F] shadow-2xl ${
              tourPreviewInitialBalance
                ? 'origin-top scale-[0.88] overflow-visible p-3.5 sm:p-4 space-y-2'
                : 'max-h-full overflow-y-auto p-4 sm:p-5 space-y-3 animate-[fadeInUp_0.25s_ease-out]'
            }`}
          >
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-sky-100">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-full bg-[#EBF5FF] border-2 border-[#1E3A5F] p-0.5 overflow-hidden shrink-0">
                  <CatAvatarSvg mood="happy" />
                </div>
                <div>
                  <h4 className="font-extrabold text-[#1E3A5F] text-sm sm:text-base leading-tight">
                    Isi Saldo Awal Kamu
                  </h4>
                  <p className="text-[10.5px] text-slate-400">Biar tidak mulai dari Rp 0</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setInitialBalanceOpen(false)}
                aria-label="Tutup modal saldo awal"
                className="w-7 h-7 rounded-full bg-[#F4FAFF] hover:bg-sky-100 border border-[#B8E0F6] text-[#1E3A5F] flex items-center justify-center shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            {!tourPreviewInitialBalance && (
              <p className="text-[11.5px] text-slate-600 leading-relaxed">
                Isi uang yang sedang kamu pegang sekarang (misal Tunai <span className="font-bold text-[#1E3A5F]">Rp 100.000</span>) agar pengeluaran &amp; pemasukan langsung terhitung akurat dari saldo awalmu.
              </p>
            )}

            <div className="space-y-2">
              {wallets.map((w) => {
                const isTunai = w.name.toLowerCase().includes('tunai') || w.id === 'w-tunai';
                return (
                  <div
                    key={w.id}
                    className={`p-2.5 rounded-2xl border space-y-1.5 ${
                      w.accent === 'sky'
                        ? 'bg-[#EBF5FF]/70 border-[#B8E0F6]'
                        : w.accent === 'pink'
                        ? 'bg-[#FFF0F6]/70 border-[#FFB7D5]'
                        : 'bg-[#FFF9E6]/80 border-amber-200'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <label className="text-xs font-extrabold text-[#1E3A5F] w-16 shrink-0 truncate">
                        {w.name}
                      </label>
                      <div className="relative flex-1">
                        <span className="absolute left-3 top-2 text-xs font-bold text-slate-400">
                          Rp
                        </span>
                        <input
                          type="text"
                          inputMode="numeric"
                          placeholder="0"
                          value={initialBalanceDraft[w.id] ?? ''}
                          onChange={(e) =>
                            setInitialBalanceDraft((prev) => ({
                              ...prev,
                              [w.id]: formatNominalInput(e.target.value),
                            }))
                          }
                          className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-white border border-slate-200 text-xs sm:text-sm font-bold text-[#1E3A5F] focus:outline-none focus:border-pink-300"
                        />
                      </div>
                    </div>
                    {isTunai && (
                      <div className="grid grid-cols-4 gap-1.5 pt-0.5">
                        {[50000, 100000, 200000, 500000].map((preset) => (
                          <button
                            key={preset}
                            type="button"
                            onClick={() =>
                              setInitialBalanceDraft((prev) => ({
                                ...prev,
                                [w.id]: formatNominalInput(String(preset)),
                              }))
                            }
                            className="py-1 rounded-lg bg-white hover:bg-amber-100 text-[#1E3A5F] border border-amber-200 text-[10px] font-bold transition"
                          >
                            {preset / 1000}rb
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="flex items-center justify-between px-3 py-2 rounded-2xl bg-[#EBF5FF] border border-[#B8E0F6]">
              <span className="text-xs font-bold text-[#0369A1]">Total Saldo Awal</span>
              <span className="text-sm font-extrabold text-[#1E3A5F] tabular-nums">
                {formatRupiah(
                  wallets.reduce((sum, w) => sum + parseNominal(initialBalanceDraft[w.id] || '0'), 0),
                )}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-0.5">
              <button
                type="button"
                onClick={() => setInitialBalanceOpen(false)}
                className="py-2.5 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-600 font-bold text-xs transition"
              >
                Nanti Dulu
              </button>
              <button
                type="submit"
                className="py-2.5 rounded-2xl bg-pink-300 hover:bg-pink-400 active:scale-[0.99] text-white font-bold text-xs border-2 border-[#1E3A5F] shadow-[0_2px_0_#1E3A5F] transition"
              >
                Simpan Saldo
              </button>
            </div>
          </form>
        </div>
      )}

      <UpdateCheckerModal />

      {/* Cute Welcome User Popup (with Cat, Flowers, Heart & Iced Matcha) */}
      {welcomeOpen && (
        <WelcomeUserModal
          userName={profileName || user?.displayName || 'Kakak'}
          isNewUser={isNewRegisteredUser}
          onStartTour={startInteractiveTour}
          onClose={() => {
            // Tidak menandai sudah mengerti: panduan akan muncul lagi sampai user centang "Sudah mengerti"
            setWelcomeOpen(false);
          }}
        />
      )}

      {/* Interactive Guided Spotlight & Visual Tutorial Walkthrough */}
      {!welcomeOpen && tutorialOpen && (
        <TutorialModal
          activeTab={tab}
          initialUnderstood={hasUnderstoodTutorial}
          onNavigateTab={navigateTabForTour}
          onToggleInitialBalanceModal={handleToggleInitialBalanceForTour}
          onToggleTxModal={handleToggleTxModalForTour}
          onToggleDebtModal={handleToggleDebtModalForTour}
          onClose={(understood) => {
            handleToggleInitialBalanceForTour(false);
            handleToggleTxModalForTour(false);
            handleToggleDebtModalForTour(false);
            saveTutorialUnderstood(understood);
            setTutorialOpen(false);
            setTab('home');
            if (understood && financeRef.current.wallets.every((w) => w.balance === 0)) {
              setTimeout(() => openInitialBalanceModal(), 250);
            }
          }}
        />
      )}

      {/* Cute Notification & Inbox Popup Modal */}
      {notifModalOpen && !confirmAction && !errorNotif && (
        <NotificationSettingsModal
          prefs={notifPrefs}
          snapshot={financialSnapshot}
          userId={user?.uid ?? null}
          onChange={setNotifPrefs}
          onClose={() => setNotifModalOpen(false)}
          onSaveAndActivate={handleEnablePush}
          onSendTestNotification={handleRequestTestNotification}
          onOpenFeedback={() => {
            setNotifModalOpen(false);
            setFeedbackModalOpen(true);
          }}
          onInboxRead={() => setUnreadInboxCount(0)}
        />
      )}

      {/* Popup Banner Notifikasi Baru di Dalam Aplikasi (klik langsung buka Kotak Masuk) */}
      {inboxToast && !notifModalOpen && (
        <div className="fixed top-[72px] left-1/2 -translate-x-1/2 z-50 w-[92%] max-w-sm animate-[fadeInUp_0.3s_ease-out]">
          <div className="flex items-start gap-2.5 px-4 py-3 rounded-3xl bg-white border-2 border-[#1E3A5F] shadow-[0_6px_0_#1E3A5F]">
            <button
              type="button"
              onClick={() => {
                setInboxToast(null);
                handleRequestPushNotification();
              }}
              className="flex-1 flex items-start gap-2.5 text-left min-w-0"
            >
              <span className="w-9 h-9 rounded-2xl bg-[#FFF0F6] border border-[#FFB7D5] flex items-center justify-center shrink-0 mt-0.5">
                <Bell className="w-4 h-4 text-[#DB2777]" />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-extrabold text-[#1E3A5F] leading-snug truncate">
                  {inboxToast.title}
                </p>
                <p className="text-[11px] text-slate-600 line-clamp-2 mt-0.5 leading-snug">
                  {inboxToast.body}
                </p>
                <p className="text-[10px] font-bold text-[#DB2777] mt-1">
                  Ketuk untuk buka Kotak Masuk
                </p>
              </div>
            </button>
            <button
              type="button"
              onClick={() => setInboxToast(null)}
              aria-label="Tutup notifikasi"
              className="p-1 rounded-full bg-slate-100 text-slate-400 hover:text-slate-600 shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Cute Cloud & Cat Logout Confirmation Modal */}
      {logoutModalOpen && !confirmAction && !errorNotif && (
        <div
          onClick={() => setLogoutModalOpen(false)}
          className="fixed inset-0 z-50 bg-slate-900/30 flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative bg-white w-full max-w-xs rounded-3xl p-6 border-2 border-sky-100 shadow-xl text-center animate-[fadeInUp_0.25s_ease-out] overflow-hidden"
          >
            {/* Cute Pastel Clouds */}
            <svg className="absolute -top-2 -left-3 w-20 opacity-80 pointer-events-none" viewBox="0 0 140 80">
              <path d="M35 64h70a18 18 0 004-35.5A24 24 0 0062 20a20 20 0 00-31 15A16 16 0 0035 64z" fill="#E0F2FE" stroke="#7DD3FC" strokeWidth="3" strokeLinejoin="round" />
            </svg>
            <svg className="absolute -top-2 -right-3 w-20 opacity-80 pointer-events-none" viewBox="0 0 140 80">
              <path d="M35 64h70a18 18 0 004-35.5A24 24 0 0062 20a20 20 0 00-31 15A16 16 0 0035 64z" fill="#FCE7F3" stroke="#F9A8D4" strokeWidth="3" strokeLinejoin="round" />
            </svg>

            <img
              src="/cat-mascot.png"
              alt="Kucing Catatanku ID"
              className="w-28 h-auto mx-auto object-contain mix-blend-multiply relative z-10"
            />
            <h4 className="font-bold text-slate-800 text-base mt-1">Mau keluar dulu?</h4>
            <p className="text-xs text-slate-500 mt-1 mb-5">
              Tenang, semua catatan keuanganmu sudah tersimpan rapi kok!
            </p>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setLogoutModalOpen(false)}
                className="py-2.5 rounded-2xl bg-sky-100 hover:bg-sky-200 text-sky-900 font-semibold text-xs transition"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={async () => {
                  setLogoutModalOpen(false);
                  await flushPendingFinanceWrite().catch(() => {});
                  setGuestMode(false);
                  signOut(auth);
                }}
                className="py-2.5 rounded-2xl bg-pink-300 hover:bg-pink-400 text-white font-bold text-xs transition border-b-2 border-pink-400"
              >
                Ya, Keluar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add Transaction Modal */}
      {modalOpen && !confirmAction && !errorNotif && (
        <div
          onClick={() => {
            if (tourPreviewTxModal) return;
            setEditingTxId(null);
            setModalOpen(false);
          }}
          className={
            tourPreviewTxModal
              ? 'fixed inset-0 z-40 bg-slate-900/15 flex items-start justify-center pt-[72px] px-3 sm:pt-[76px] sm:px-4 overflow-hidden'
              : 'fixed inset-0 z-50 bg-slate-900/35 flex items-end sm:items-center justify-center p-3 sm:p-4 overflow-y-auto'
          }
        >
          <form
            data-tour="tx-modal-form"
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleSubmitModal}
            className={`relative bg-white w-full max-w-md rounded-3xl shadow-xl border-2 border-[#B8E0F6] ${
              tourPreviewTxModal
                ? 'origin-top scale-[0.76] overflow-visible p-3.5 sm:p-4 space-y-2'
                : 'max-h-[90vh] overflow-y-auto p-4 sm:p-6 space-y-3.5 animate-[fadeInUp_0.25s_ease-out]'
            }`}
          >
            {/* Cute Cloud & Flower Accents (safely positioned in top corners) */}
            <svg className="absolute -top-2 right-12 w-16 opacity-60 pointer-events-none" viewBox="0 0 140 80">
              <path d="M35 64h70a18 18 0 004-35.5A24 24 0 0062 20a20 20 0 00-31 15A16 16 0 0035 64z" fill="#E0F2FE" />
            </svg>
            <svg className="absolute -top-2 left-14 w-14 opacity-55 pointer-events-none" viewBox="0 0 140 80">
              <path d="M35 64h70a18 18 0 004-35.5A24 24 0 0062 20a20 20 0 00-31 15A16 16 0 0035 64z" fill="#FCE7F3" />
            </svg>
            <svg className="absolute top-12 right-3 w-5 h-5 opacity-70 pointer-events-none" viewBox="0 0 32 32">
              <circle cx="16" cy="9" r="4.5" fill="#FBCFE8" />
              <circle cx="23" cy="14" r="4.5" fill="#FBCFE8" />
              <circle cx="20" cy="22" r="4.5" fill="#FBCFE8" />
              <circle cx="12" cy="22" r="4.5" fill="#FBCFE8" />
              <circle cx="9" cy="14" r="4.5" fill="#FBCFE8" />
              <circle cx="16" cy="16" r="4" fill="#FEF08A" />
            </svg>

            {/* Header Modal & Mascot */}
            <div className="flex items-center justify-between relative z-10">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-full bg-[#EBF5FF] border-2 border-[#1E3A5F] p-0.5 overflow-hidden">
                  <CatAvatarSvg mood="happy" />
                </div>
                <h4 className="font-extrabold text-[#1E3A5F] text-base">
                  {editingTxId ? 'Ubah Transaksi' : 'Catat Transaksi'}
                </h4>
              </div>
              <button
                type="button"
                onClick={() => {
                  setEditingTxId(null);
                  setModalOpen(false);
                }}
                aria-label="Tutup modal"
                className="p-1.5 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Jenis Transaksi */}
            <div className="grid grid-cols-3 gap-2">
              {(['expense', 'income', 'transfer'] as TransactionType[]).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => {
                    setTxType(t);
                    setTxCategory(t === 'income' ? 'Gaji' : 'Makan');
                  }}
                  className={`py-2 rounded-2xl text-xs font-bold border transition ${
                    txType === t
                      ? t === 'expense'
                        ? 'bg-[#FFF0F6] border-[#FFB7D5] text-[#9D174D]'
                        : t === 'income'
                        ? 'bg-[#EBF5FF] border-[#B8E0F6] text-[#0369A1]'
                        : 'bg-slate-100 border-slate-300 text-[#1E3A5F]'
                      : 'bg-slate-50 border-slate-100 text-slate-400'
                  }`}
                >
                  {t === 'expense' ? 'Pengeluaran' : t === 'income' ? 'Pemasukan' : 'Transfer'}
                </button>
              ))}
            </div>

            {/* Pilih Pos / Kategori */}
            {txType !== 'transfer' && (
              <div className="space-y-2">
                <p className="text-[11px] font-bold text-slate-500">Pilih Pos / Kategori</p>
                <div className="grid grid-cols-5 gap-1.5">
                  {(txType === 'income'
                    ? [
                        { name: 'Gaji', icon: Briefcase, bg: 'bg-[#EBF5FF]', isCustom: false },
                        { name: 'Bonus', icon: TrendingUp, bg: 'bg-emerald-50', isCustom: false },
                        { name: 'Freelance', icon: ShoppingBag, bg: 'bg-purple-50', isCustom: false },
                        { name: 'Hadiah', icon: Coffee, bg: 'bg-[#FFF0F6]', isCustom: false },
                        { name: 'Lainnya', icon: WalletIcon, bg: 'bg-amber-50', isCustom: false },
                        ...customCategories.income.map((name) => ({
                          name,
                          icon: Briefcase,
                          bg: 'bg-[#EBF5FF]',
                          isCustom: true,
                        })),
                      ]
                    : [
                        { name: 'Makan', icon: Utensils, bg: 'bg-[#FFF0F6]', isCustom: false },
                        { name: 'Transport', icon: Bike, bg: 'bg-[#EBF5FF]', isCustom: false },
                        { name: 'Jajan', icon: Coffee, bg: 'bg-amber-50', isCustom: false },
                        { name: 'Keperluan', icon: ShoppingBag, bg: 'bg-purple-50', isCustom: false },
                        { name: 'Game', icon: Gamepad2, bg: 'bg-emerald-50', isCustom: false },
                        ...customCategories.expense.map((name) => ({
                          name,
                          icon: ShoppingBag,
                          bg: 'bg-[#FFF0F6]',
                          isCustom: true,
                        })),
                      ]
                  ).map((cat) => {
                    const Icon = cat.icon;
                    const active = txCategory === cat.name;
                    const bucket = txType === 'income' ? 'income' : 'expense';
                    return (
                      <div key={cat.name} className="relative group">
                        <button
                          type="button"
                          onClick={() => setTxCategory(cat.name)}
                          className={`w-full flex flex-col items-center gap-1 py-2 px-1 rounded-2xl border text-[10px] font-semibold transition ${
                            active
                              ? `${cat.bg} border-[#1E3A5F] text-[#1E3A5F]`
                              : 'bg-slate-50 border-slate-100 text-slate-500 hover:bg-slate-100'
                          }`}
                        >
                          <Icon className="w-4 h-4" />
                          <span className="truncate max-w-full">{cat.name}</span>
                        </button>
                        {cat.isCustom && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              const nextList = customCategories[bucket].filter(
                                (item) => item !== cat.name,
                              );
                              persistCustomCategories({
                                ...customCategories,
                                [bucket]: nextList,
                              });
                              if (txCategory === cat.name) {
                                setTxCategory(txType === 'income' ? 'Gaji' : 'Makan');
                              }
                            }}
                            title={`Hapus kategori ${cat.name}`}
                            aria-label={`Hapus kategori ${cat.name}`}
                            className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[#DB2777] text-white text-[9px] font-black flex items-center justify-center shadow-xs"
                          >
                            ×
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    placeholder="+ Tambah kategori kustom..."
                    value={newCategoryInput}
                    onChange={(e) => setNewCategoryInput(e.target.value)}
                    className="flex-1 px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-[11px] text-[#1E3A5F]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const clean = newCategoryInput.trim();
                      if (!clean) return;
                      const bucket = txType === 'income' ? 'income' : 'expense';
                      if (!customCategories[bucket].includes(clean)) {
                        persistCustomCategories({
                          ...customCategories,
                          [bucket]: [...customCategories[bucket], clean],
                        });
                      }
                      setTxCategory(clean);
                      setNewCategoryInput('');
                    }}
                    className="px-3 py-1.5 rounded-xl bg-[#EBF5FF] hover:bg-sky-100 text-[#0369A1] border border-[#B8E0F6] text-[11px] font-bold"
                  >
                    Tambah
                  </button>
                </div>
              </div>
            )}

            {/* Alat Bantu Lucu: Kalkulator Mini, Kurs Asing, Patungan */}
            {!tourPreviewTxModal && (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {!editingTxId && txType === 'expense' && (
                    <button
                      type="button"
                      onClick={() => setReceiptScanOpen(true)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-[11px] font-extrabold border-2 border-[#FFB7D5] bg-white text-[#9D174D] shadow-[0_2px_0_#FFB7D5] hover:bg-[#FFF0F6] transition"
                    >
                      <Sparkles className="w-3 h-3 text-[#DB2777]" />
                      Scan Struk AI
                      <span className="ml-0.5 px-1 rounded-full bg-[#FFE4F1] text-[8.5px] font-black uppercase tracking-wide">
                        baru
                      </span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      setTxToolPanel((prev) => (prev === 'calc' ? 'none' : 'calc'))
                    }
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-[11px] font-bold border transition ${
                      txToolPanel === 'calc'
                        ? 'bg-[#EBF5FF] border-[#1E3A5F] text-[#1E3A5F]'
                        : 'bg-[#F8FCFF] border-[#B8E0F6] text-[#0369A1]'
                    }`}
                  >
                    <Calculator className="w-3 h-3" />
                    Kalkulator Mini
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setTxToolPanel((prev) => (prev === 'fx' ? 'none' : 'fx'))
                    }
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-[11px] font-bold border transition ${
                      txToolPanel === 'fx'
                        ? 'bg-[#FFF9E6] border-[#1E3A5F] text-[#1E3A5F]'
                        : 'bg-[#FFF9E6]/70 border-[#B8E0F6] text-[#1E3A5F]'
                    }`}
                  >
                    <ArrowLeftRight className="w-3 h-3 text-[#0369A1]" />
                    Kurs Asing
                  </button>
                  {txType === 'expense' && !editingTxId && (
                    <button
                      type="button"
                      onClick={() => {
                        const nextOpen = txToolPanel === 'split' ? 'none' : 'split';
                        setTxToolPanel(nextOpen);
                        setSplitEnabled(nextOpen === 'split');
                      }}
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-[11px] font-bold border transition ${
                        splitEnabled || txToolPanel === 'split'
                          ? 'bg-[#FFF0F6] border-[#DB2777] text-[#9D174D]'
                          : 'bg-[#FFF0F6]/70 border-[#FFB7D5] text-[#9D174D]'
                      }`}
                    >
                      <Users className="w-3 h-3" />
                      Patungan {splitEnabled ? '(Aktif)' : ''}
                    </button>
                  )}
                </div>

                {txToolPanel === 'calc' && (
                  <div className="rounded-2xl bg-[#F4FAFF] border-2 border-[#B8E0F6] p-3 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-extrabold text-[#1E3A5F]">
                        Kalkulator Cepat (contoh: 25000*2+5000)
                      </span>
                      {evaluateQuickCalculator(calcExpr) !== null && (
                        <span className="text-[11px] font-black text-[#0369A1]">
                          = {formatRupiah(evaluateQuickCalculator(calcExpr) || 0)}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        placeholder="25000+15000*2"
                        value={calcExpr}
                        onChange={(e) => setCalcExpr(e.target.value)}
                        className="flex-1 px-3 py-1.5 rounded-xl bg-white border border-[#B8E0F6] text-xs font-bold text-[#1E3A5F]"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const res = evaluateQuickCalculator(calcExpr);
                          if (res === null || res <= 0) {
                            setErrorNotif('Rumus kalkulator belum valid atau hasilnya 0.');
                            return;
                          }
                          setTxAmount(formatNominalInput(String(res)));
                          setTxToolPanel('none');
                        }}
                        className="px-3 py-1.5 rounded-xl bg-[#1E3A5F] text-white text-[11px] font-bold shrink-0"
                      >
                        Pakai
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {['+', '-', '*', '/', '(', ')', 'C'].map((op) => (
                        <button
                          key={op}
                          type="button"
                          onClick={() =>
                            setCalcExpr((prev) => (op === 'C' ? '' : `${prev}${op}`))
                          }
                          className="px-2.5 py-1 rounded-lg bg-white border border-[#B8E0F6] text-[11px] font-extrabold text-[#1E3A5F]"
                        >
                          {op === '*' ? '×' : op === '/' ? '÷' : op}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {txToolPanel === 'fx' && (
                  <div className="rounded-2xl bg-[#FFF9E6] border-2 border-[#B8E0F6] p-3 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <span className="text-[11px] font-extrabold text-[#1E3A5F]">
                        Konversi Mata Uang Asing → Rp
                      </span>
                      <div className="flex flex-wrap gap-1">
                        {(Object.keys(FOREIGN_CURRENCY_RATES) as ForeignCurrencyCode[]).map(
                          (code) => (
                            <button
                              key={code}
                              type="button"
                              onClick={() => {
                                setFxCurrency(code);
                                setFxRate(String(FOREIGN_CURRENCY_RATES[code].defaultRate));
                              }}
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                                fxCurrency === code
                                  ? 'bg-[#1E3A5F] border-[#1E3A5F] text-white'
                                  : 'bg-white border-[#B8E0F6] text-[#0369A1]'
                              }`}
                            >
                              {code}
                            </button>
                          ),
                        )}
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      <input
                        type="number"
                        step="any"
                        placeholder={`Jumlah ${fxCurrency}`}
                        value={fxAmount}
                        onChange={(e) => setFxAmount(e.target.value)}
                        className="px-2.5 py-1.5 rounded-xl bg-white border border-[#B8E0F6] text-xs font-bold text-[#1E3A5F]"
                      />
                      <input
                        type="number"
                        step="any"
                        placeholder="Kurs Rp"
                        value={fxRate}
                        onChange={(e) => setFxRate(e.target.value)}
                        className="px-2.5 py-1.5 rounded-xl bg-white border border-[#B8E0F6] text-xs font-bold text-[#1E3A5F]"
                      />
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-[#0369A1]">
                        Estimasi:{' '}
                        {formatRupiah(
                          convertForeignToIdr(
                            parseFloat(fxAmount) || 0,
                            parseFloat(fxRate) || FOREIGN_CURRENCY_RATES[fxCurrency].defaultRate,
                          ),
                        )}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          const converted = convertForeignToIdr(
                            parseFloat(fxAmount) || 0,
                            parseFloat(fxRate) || FOREIGN_CURRENCY_RATES[fxCurrency].defaultRate,
                          );
                          if (converted <= 0) {
                            setErrorNotif('Masukkan nominal mata uang asing lebih dari 0.');
                            return;
                          }
                          setTxAmount(formatNominalInput(String(converted)));
                          if (!txNote.trim()) {
                            setTxNote(`${fxAmount} ${fxCurrency} @ Rp ${fxRate}`);
                          }
                          setTxToolPanel('none');
                        }}
                        className="px-3 py-1.5 rounded-xl bg-[#1E3A5F] text-white text-[11px] font-bold"
                      >
                        Pakai ke Nominal
                      </button>
                    </div>
                  </div>
                )}

                {txToolPanel === 'split' && txType === 'expense' && !editingTxId && (
                  <div className="rounded-2xl bg-[#FFF0F6] border-2 border-[#FFB7D5] p-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-extrabold text-[#9D174D]">
                        Patungan / Split Bill (Otomatis Catat Piutang)
                      </span>
                      <label className="inline-flex items-center gap-1.5 text-[10px] font-bold text-[#9D174D] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={splitEnabled}
                          onChange={(e) => setSplitEnabled(e.target.checked)}
                          className="rounded border-[#FFB7D5]"
                        />
                        Aktifkan
                      </label>
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      <input
                        type="number"
                        min={2}
                        max={20}
                        placeholder="Jumlah org"
                        value={splitPeople}
                        onChange={(e) => setSplitPeople(e.target.value)}
                        className="px-2.5 py-1.5 rounded-xl bg-white border border-[#FFB7D5] text-xs font-bold text-[#1E3A5F]"
                      />
                      <input
                        type="text"
                        placeholder="Nama teman / grup"
                        value={splitPersonName}
                        onChange={(e) => setSplitPersonName(e.target.value)}
                        className="col-span-2 px-2.5 py-1.5 rounded-xl bg-white border border-[#FFB7D5] text-xs font-bold text-[#1E3A5F]"
                      />
                    </div>
                    {parseNominal(txAmount) > 0 && (() => {
                      const splitRes = computeSplitBill(
                        parseNominal(txAmount),
                        Math.max(2, parseInt(splitPeople, 10) || 2),
                      );
                      return (
                        <p className="text-[10px] font-bold text-[#9D174D]">
                          Bagianmu: {formatRupiah(splitRes.sharePerPerson)} • Piutang teman:{' '}
                          {formatRupiah(splitRes.receivableTotal)}
                        </p>
                      );
                    })()}
                  </div>
                )}
              </div>
            )}

            {/* Nominal (Rupiah) */}
            <div>
              <label className="block text-[11px] font-bold text-slate-500 mb-1">Nominal (Rupiah)</label>
              <div className="relative">
                <span className="absolute left-3.5 top-2.5 text-sm font-bold text-slate-400">Rp</span>
                <input
                  type="text"
                  inputMode="numeric"
                  required
                  placeholder="Misal: 35.000"
                  value={txAmount}
                  onChange={(e) => setTxAmount(formatNominalInput(e.target.value))}
                  className="w-full pl-10 pr-4 py-2.5 rounded-2xl bg-slate-50 border border-slate-200 text-sm font-semibold text-[#1E3A5F] focus:outline-none focus:ring-2 focus:ring-pink-200 focus:border-pink-300"
                />
              </div>
            </div>

            {/* Keterangan / Nama Transaksi */}
            <div>
              <label className="block text-[11px] font-bold text-slate-500 mb-1">Keterangan</label>
              <input
                type="text"
                placeholder="Misal: Nasi Padang / Belanja sayur"
                value={txTitle}
                onChange={(e) => setTxTitle(e.target.value)}
                className="w-full px-4 py-2.5 rounded-2xl bg-slate-50 border border-slate-200 text-sm text-[#1E3A5F] focus:outline-none focus:ring-2 focus:ring-sky-200 focus:border-sky-300"
              />
            </div>

            {/* Catatan Tambahan */}
            <div>
              <label className="block text-[11px] font-bold text-slate-500 mb-1">Catatan (Opsional)</label>
              <input
                type="text"
                placeholder="Misal: Bayar bareng teman"
                value={txNote}
                onChange={(e) => setTxNote(e.target.value)}
                className="w-full px-4 py-2 rounded-2xl bg-slate-50 border border-slate-200 text-xs text-[#1E3A5F] focus:outline-none focus:ring-2 focus:ring-sky-200 focus:border-sky-300"
              />
            </div>

            {/* Tag / Label Warna */}
            {!tourPreviewTxModal && (
              <div className="space-y-1.5">
                <label className="text-[11px] font-bold text-slate-500 inline-flex items-center gap-1">
                  <Tag className="w-3 h-3 text-[#DB2777]" />
                  <span>Tag / Label (Opsional)</span>
                </label>
                <div className="flex flex-wrap gap-1">
                  {['keluarga', 'kantor', 'liburan', 'wajib', 'hobi'].map((preset) => {
                    const active = txTags.includes(preset);
                    return (
                      <button
                        key={preset}
                        type="button"
                        onClick={() =>
                          setTxTags((prev) =>
                            active ? prev.filter((t) => t !== preset) : [...prev, preset].slice(0, 6),
                          )
                        }
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold border transition ${
                          active
                            ? 'bg-[#DB2777] text-white border-[#DB2777]'
                            : 'bg-[#FFF0F6] text-[#9D174D] border-[#FFB7D5]'
                        }`}
                      >
                        #{preset}
                      </button>
                    );
                  })}
                  {txTags
                    .filter((t) => !['keluarga', 'kantor', 'liburan', 'wajib', 'hobi'].includes(t))
                    .map((customTg) => (
                      <button
                        key={customTg}
                        type="button"
                        onClick={() => setTxTags((prev) => prev.filter((t) => t !== customTg))}
                        className="px-2 py-0.5 rounded-full text-[10px] font-bold border bg-[#DB2777] text-white border-[#DB2777]"
                      >
                        #{customTg} ×
                      </button>
                    ))}
                </div>
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    placeholder="#tagkustom..."
                    value={txTagInput}
                    onChange={(e) => setTxTagInput(e.target.value)}
                    className="flex-1 px-3 py-1 rounded-xl bg-slate-50 border border-slate-200 text-[11px] text-[#1E3A5F]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const clean = txTagInput.trim().replace(/^#/, '').slice(0, 20);
                      if (!clean) return;
                      if (!txTags.includes(clean)) {
                        setTxTags((prev) => [...prev, clean].slice(0, 6));
                      }
                      setTxTagInput('');
                    }}
                    className="px-2.5 py-1 rounded-xl bg-[#FFF0F6] border border-[#FFB7D5] text-[10.5px] font-bold text-[#9D174D]"
                  >
                    + Tag
                  </button>
                </div>
              </div>
            )}

            {/* Lampiran Foto Struk / Nota */}
            {!tourPreviewTxModal && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label className="text-[11px] font-bold text-slate-500">Foto Struk / Nota (Opsional)</label>
                <div className="flex items-center gap-1.5">
                  <label className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#EBF5FF] hover:bg-sky-100 border border-[#B8E0F6] text-[10.5px] font-bold text-[#0369A1] cursor-pointer">
                    <Camera className="w-3 h-3" />
                    <span>{txReceiptImage ? 'Ganti Foto' : 'Unggah Struk'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      capture="environment"
                      className="hidden"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        if (!file) return;
                        try {
                          const compressed = await compressReceiptFile(file);
                          setTxReceiptImage(compressed);
                        } catch (err: unknown) {
                          setErrorNotif(
                            err instanceof Error ? err.message : 'Gagal memproses foto struk.',
                          );
                        }
                      }}
                    />
                  </label>
                  {txReceiptImage && (
                    <button
                      type="button"
                      onClick={() => setTxReceiptImage('')}
                      className="px-2 py-1 rounded-full bg-[#FFF0F6] border border-[#FFB7D5] text-[10px] font-bold text-[#9D174D]"
                    >
                      Hapus
                    </button>
                  )}
                </div>
              </div>
              {txReceiptImage && (
                <button
                  type="button"
                  onClick={() => setPreviewReceiptUrl(txReceiptImage)}
                  className="block w-full rounded-2xl overflow-hidden border border-[#B8E0F6] bg-slate-50 max-h-28"
                >
                  <img
                    src={txReceiptImage}
                    alt="Pratinjau foto struk"
                    className="w-full h-24 object-cover"
                  />
                </button>
              )}
            </div>
            )}

            {/* Tanggal & Dompet / Metode */}
            <div className="space-y-2">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 mb-1">Tanggal</label>
                  <input
                    type="date"
                    value={txDate}
                    onChange={(e) => setTxDate(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs font-medium text-[#1E3A5F]"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-500 mb-1">Dompet / Metode</label>
                  <WalletSelect
                    wallets={wallets}
                    value={txWalletId}
                    onChange={setTxWalletId}
                  />
                </div>
              </div>
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#EBF5FF] border border-[#B8E0F6] text-[11px] font-semibold text-[#1E3A5F]">
                <span>Hari: {formatHariTanggal(txDate)}</span>
              </div>
            </div>

            {txType === 'transfer' && (
              <div>
                <label className="block text-[11px] font-bold text-slate-500 mb-1">Tujuan Transfer</label>
                <WalletSelect
                  wallets={wallets}
                  value={txToWalletId}
                  onChange={setTxToWalletId}
                  prefixLabel="Ke: "
                />
              </div>
            )}

            {/* Tombol Aksi */}
            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => {
                  setEditingTxId(null);
                  setModalOpen(false);
                }}
                className="py-3 rounded-2xl bg-sky-300 hover:bg-sky-400 active:scale-[0.99] text-white font-bold text-xs transition border-b-2 border-sky-400"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={isSavingRecord}
                className="py-3 rounded-2xl bg-pink-300 hover:bg-pink-400 active:scale-[0.99] text-white font-bold text-xs transition border-b-2 border-pink-400 disabled:opacity-60"
              >
                {isSavingRecord
                  ? 'Menyimpan...'
                  : editingTxId
                    ? 'Simpan Perubahan'
                    : 'Simpan Transaksi'}
              </button>
            </div>
          </form>
        </div>
      )}

      {receiptScanOpen && (
        <ReceiptScanModal
          open={receiptScanOpen}
          onClose={() => setReceiptScanOpen(false)}
          categories={Array.from(
            new Set(['Makan', 'Jajan', 'Transport', 'Keperluan', 'Game', ...customCategories.expense]),
          )}
          wallets={wallets}
          defaultWalletId={
            wallets.some((w) => w.id === txWalletId) ? txWalletId : wallets[0]?.id || ''
          }
          defaultCategory={txCategory}
          userId={user ? user.uid : null}
          aiEnabled={systemControl.aiReceiptScanEnabled}
          dailyLimit={systemControl.aiReceiptDailyLimit}
          saving={isSavingRecord}
          onApplySingle={handleReceiptScanSingle}
          onApplySplit={handleReceiptScanSplit}
        />
      )}

      {user && (
        <SharedBookModal
          open={sharedBookOpen}
          onClose={() => setSharedBookOpen(false)}
          book={sharedBookDoc}
          userId={user.uid}
          userName={profileName || user.displayName || 'Anggota'}
          onCreateBook={async (name) => {
            const created = await createSharedBook({
              name,
              uid: user.uid,
              displayName: profileName || user.displayName || 'Anggota',
            });
            setSavedSharedBookId(user.uid, created.id);
            setSharedBookId(created.id);
            setSaveNotif(`Buku kas "${created.name}" dibuat! Kode: ${created.id}`);
          }}
          onJoinBook={async (code) => {
            const joined = await joinSharedBookByCode({
              code,
              uid: user.uid,
              displayName: profileName || user.displayName || 'Anggota',
            });
            setSavedSharedBookId(user.uid, joined.id);
            setSharedBookId(joined.id);
            setSaveNotif(`Berhasil gabung buku kas "${joined.name}"!`);
          }}
          onLeaveBook={() => {
            setSavedSharedBookId(user.uid, '');
            setSharedBookId('');
            setSharedBookDoc(null);
          }}
          onAddEntry={async (payload) => {
            if (!sharedBookDoc) return;
            await addSharedBookEntry(sharedBookDoc, {
              id: 'sb-' + Date.now(),
              ...payload,
              date: new Date().toISOString().slice(0, 10),
              authorName: profileName || user.displayName || 'Anggota',
              authorUid: user.uid,
            });
          }}
          onDeleteEntry={async (entryId) => {
            if (!sharedBookDoc) return;
            await removeSharedBookEntry(sharedBookDoc, entryId);
          }}
          onNotify={(msg) => setSaveNotif(msg)}
          onError={(msg) => setErrorNotif(msg)}
        />
      )}

      {previewReceiptUrl && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-900/70 backdrop-blur-sm p-4"
          onClick={() => setPreviewReceiptUrl(null)}
        >
          <div
            className="w-full max-w-md rounded-3xl bg-white border-2 border-[#1E3A5F] p-4 space-y-3 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h4 className="font-extrabold text-sm text-[#1E3A5F]">Foto Struk / Nota</h4>
              <button
                type="button"
                onClick={() => setPreviewReceiptUrl(null)}
                className="p-1.5 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <img
              src={previewReceiptUrl}
              alt="Foto Struk Transaksi"
              className="w-full max-h-[70vh] object-contain rounded-2xl border border-slate-200 bg-slate-50"
            />
          </div>
        </div>
      )}

      {/* Reusable Cute Confirm Action Modal (selalu tampil sendiri, tanpa tumpuk) */}
      {confirmAction && (
        <ConfirmActionModal
          title={confirmAction.title}
          description={confirmAction.description}
          confirmLabel={confirmAction.confirmLabel}
          onConfirm={confirmAction.onConfirm}
          onCancel={() => setConfirmAction(null)}
        />
      )}

      {/* Kawaii Error Popup Modal (selalu di atas tanpa tumpuk) */}
      {errorNotif && (
        <ErrorPopupModal
          message={errorNotif}
          onClose={() => setErrorNotif(null)}
        />
      )}

      {/* Kawaii Success / Undo Toast */}
      {(saveNotif || undoTx) && (
        <SuccessPopup
          message={undoTx ? `"${undoTx.title}" dihapus` : saveNotif || ''}
          playSound={playPopupDing}
          onUndo={undoTx ? handleUndoDelete : undefined}
          onClose={() => {
            setSaveNotif(null);
            setUndoTx(null);
          }}
        />
      )}
    </div>
  );
}

export default App;
