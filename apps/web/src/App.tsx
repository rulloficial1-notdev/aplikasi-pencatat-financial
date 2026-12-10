import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  Banknote,
  Bell,
  Briefcase,
  Coffee,
  CreditCard,
  Download,
  HelpCircle,
  Home,
  Megaphone,
  MessageSquarePlus,
  Pencil,
  PieChart,
  Plus,
  RefreshCw,
  ShieldAlert,
  Smartphone,
  Target,
  Trash2,
  User as UserIcon,
  Utensils,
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
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { db } from './lib/firebase';
import { auth } from './lib/firebase';
import { playCuteClickSound } from './lib/sound';
import {
  buildNotificationContent,
  listenForegroundMessages,
  loadNotificationPreferences,
  requestNotificationPermission,
  saveNotificationPreferences,
  scheduleDailyLocalNotifications,
  sendTestNotification,
  syncAdminNotificationConfig,
  triggerInboxDeviceNotification,
  type FinancialSummarySnapshot,
  type NotificationPreferences,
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
} from './lib/financeSync';
import { exportTransactionsFile, type ExportFormat } from './lib/exportFiles';
import {
  fetchSystemControl,
  fetchUserInbox,
  getLastNotifiedInboxAt,
  getUnreadInboxCount,
  loadSystemControlLocal,
  markInboxNotifiedAt,
  submitUserFeedback,
  SYSTEM_CONTROL_STORAGE_KEY,
  type SystemControlConfig,
} from './lib/systemControl';
import { AuthScreen } from './components/AuthScreen';
import { RemotionLoadingScreen } from './components/RemotionLoadingScreen';
import {
  CatAvatarSvg,
  CatCoinMascotSvg,
  CatMaintenanceSvg,
  CatPieChartEmptySvg,
  CatQuestionNotebookSvg,
  SleepingWalletSvg,
} from './components/PastelIllustrations';
import { TutorialModal } from './components/TutorialModal';
import { ConfirmActionModal } from './components/ConfirmActionModal';
import { ErrorPopupModal, SuccessPopup } from './components/KawaiiPopups';
import { DashboardSkeleton } from './components/DashboardSkeleton';
import { WelcomeUserModal } from './components/WelcomeUserModal';
import { UpdateCheckerModal } from './components/UpdateCheckerModal';
import { AdminPortal } from './components/AdminPortal';
import { DownloadPage } from './components/DownloadPage';
import { DonationQrisModal } from './components/DonationQrisModal';
import { WalletSelect } from './components/WalletSelect';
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
import type { DebtItem, QuickTemplate, Transaction, TransactionType, Wallet } from './types/finance';

type Tab = 'home' | 'reports' | 'wallets' | 'goals';

export function App() {
  if (window.location.pathname.startsWith('/admin')) {
    return <AdminPortal />;
  }
  if (window.location.pathname.startsWith('/download')) {
    return <DownloadPage />;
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

  useEffect(() => {
    fetchSystemControl()
      .then((cfg) => setSystemControl(cfg))
      .catch(() => {});

    const onStorage = (e: StorageEvent) => {
      if (e.key === SYSTEM_CONTROL_STORAGE_KEY) {
        setSystemControl(loadSystemControlLocal());
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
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
        checkedAt?: number;
      } | null;
      if (
        cached &&
        typeof cached.checkedAt === 'number' &&
        Date.now() - cached.checkedAt < 6 * 60 * 60 * 1000
      ) {
        setAccountBlocked(Boolean(cached.blocked));
        return;
      }
    } catch {
      // Ignore cache read error
    }
    getDoc(doc(db, 'users', user.uid))
      .then((snap) => {
        const data = snap.exists() ? (snap.data() as Record<string, unknown>) : {};
        const isBlocked = data.active === false || data.status === 'Nonaktif';
        setAccountBlocked(isBlocked);
        try {
          localStorage.setItem(
            statusCacheKey,
            JSON.stringify({ blocked: isBlocked, checkedAt: Date.now() }),
          );
        } catch {
          // Ignore
        }
      })
      .catch(() => {});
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
  const [editingTxId, setEditingTxId] = useState<string | null>(null);
  const [isSavingRecord, setIsSavingRecord] = useState(false);

  const mutationSeqRef = useRef(0);
  const financeRef = useRef({ wallets, transactions, budgets, goals, debts });
  financeRef.current = { wallets, transactions, budgets, goals, debts };

  useEffect(() => {
    if (!authReady || (!user && !guestMode)) return;
    let cancelled = false;
    const startSeq = mutationSeqRef.current;
    const activeUid = user ? user.uid : null;

    hydrateFinanceSnapshot(activeUid)
      .then(({ snapshot, warning }) => {
        if (cancelled) return;
        // Guard against stale async hydration overwriting newer mutations
        if (mutationSeqRef.current !== startSeq) return;
        setWallets(snapshot.wallets);
        setTransactions(snapshot.transactions);
        setBudgets(snapshot.budgets);
        setGoals(snapshot.goals);
        setDebts(snapshot.debts);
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
        if (warning) {
          setErrorNotif(warning);
        }
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (mutationSeqRef.current === startSeq) {
          const localSnap = loadLocalFinanceSnapshot(activeUid);
          setWallets(localSnap.wallets);
          setTransactions(localSnap.transactions);
          setBudgets(localSnap.budgets);
          setGoals(localSnap.goals);
          setDebts(localSnap.debts);
        }
        setErrorNotif(
          err instanceof Error ? err.message : 'Gagal memuat data pencatatan dari server.',
        );
      });

    return () => {
      cancelled = true;
    };
  }, [authReady, user, guestMode]);

  async function commitFinanceChange(
    next: {
      wallets: Wallet[];
      transactions: Transaction[];
      budgets: typeof INITIAL_BUDGETS;
      goals: typeof INITIAL_GOALS;
      debts: DebtItem[];
    },
    apiOperation?: () => Promise<unknown>,
  ) {
    setIsSavingRecord(true);
    mutationSeqRef.current += 1;
    try {
      const saved = await persistFinanceSnapshot(user ? user.uid : null, next, apiOperation);
      setWallets(saved.wallets);
      setTransactions(saved.transactions);
      setBudgets(saved.budgets);
      setGoals(saved.goals);
      setDebts(saved.debts);
      return saved;
    } finally {
      setIsSavingRecord(false);
    }
  }

  const [showBanner, setShowBanner] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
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
  const [profileName, setProfileName] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('catatku_profile') || '{}').fullName || '';
    } catch {
      return '';
    }
  });
  const [profilePhone, setProfilePhone] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('catatku_profile') || '{}').phone || '';
    } catch {
      return '';
    }
  });
  const [goalModalOpen, setGoalModalOpen] = useState(false);
  const [newGoalName, setNewGoalName] = useState('');
  const [newGoalTarget, setNewGoalTarget] = useState('');
  const [newGoalCurrent, setNewGoalCurrent] = useState('0');
  const [adjustWalletTarget, setAdjustWalletTarget] = useState<Wallet | null>(null);
  const [adjustWalletAmount, setAdjustWalletAmount] = useState('');
  const [budgetModalOpen, setBudgetModalOpen] = useState(false);
  const [newBudgetCategory, setNewBudgetCategory] = useState('Makan');
  const [newBudgetLimit, setNewBudgetLimit] = useState('');
  const [depositGoalTarget, setDepositGoalTarget] = useState<(typeof INITIAL_GOALS)[number] | null>(null);
  const [depositGoalAmount, setDepositGoalAmount] = useState('100.000');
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
  const [errorNotif, setErrorNotif] = useState<string | null>(null);
  const [undoTx, setUndoTx] = useState<Transaction | null>(null);

  useEffect(() => {
    if (!user && !guestMode) return;
    let cleanup: (() => void) | undefined;
    listenForegroundMessages(
      (title, body) => {
        setSaveNotif(`${title}: ${body}`);
      },
      () => notifPrefsRef.current,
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
  const [txWalletId, setTxWalletId] = useState(INITIAL_WALLETS[0].id);
  const [txToWalletId, setTxToWalletId] = useState(INITIAL_WALLETS[1].id);

  const totalBalance = wallets.reduce((acc, w) => acc + w.balance, 0);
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
    const budgetUsedPercent =
      totalBudgetLimit > 0 ? Math.min(999, (totalExpense / totalBudgetLimit) * 100) : 0;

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
  }

  function handleOpenEditTx(tx: Transaction) {
    setEditingTxId(tx.id);
    setTxType(tx.type);
    setTxTitle(tx.title);
    setTxAmount(formatNominalInput(String(tx.amount)));
    setTxCategory(tx.category);
    setTxDate(tx.date);
    setTxWalletId(tx.walletId);
    if (tx.toWalletId) {
      setTxToWalletId(tx.toWalletId);
    }
    setModalOpen(true);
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
            type: 'expense',
            category: tpl.category,
            walletId: wallets[1]?.id ?? wallets[0].id,
          });
          setSaveNotif('Transaksi berhasil disimpan!');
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

    const payload: Omit<Transaction, 'id'> = {
      title: txTitle.trim() || (txType === 'transfer' ? 'Transfer Saldo' : txCategory),
      amount,
      type: txType,
      category: txType === 'transfer' ? 'Transfer' : txCategory,
      walletId: txWalletId,
      ...(txType === 'transfer' && txToWalletId ? { toWalletId: txToWalletId } : {}),
      date: txDate,
    };

    try {
      if (editingTxId) {
        await updateTransaction(editingTxId, payload);
        setSaveNotif('Perubahan transaksi berhasil disimpan!');
      } else {
        await addTransaction(payload);
        setSaveNotif('Transaksi berhasil disimpan!');
      }
      setEditingTxId(null);
      setTxTitle('');
      setTxAmount('');
      setModalOpen(false);
    } catch (err: unknown) {
      setErrorNotif(err instanceof Error ? err.message : 'Gagal menyimpan transaksi ke server.');
    }
  }

  async function handleDeleteTx(tx: Transaction) {
    const current = financeRef.current;
    const nextWallets = applyTransactionToWallets(current.wallets, tx, true);
    const nextTransactions = current.transactions.filter((item) => item.id !== tx.id);
    try {
      await commitFinanceChange(
        {
          ...current,
          wallets: nextWallets,
          transactions: nextTransactions,
        },
        () => apiClient.deleteTransaction(tx.id),
      );
      setUndoTx(tx);
    } catch (err: unknown) {
      setErrorNotif(err instanceof Error ? err.message : 'Gagal menghapus transaksi dari server.');
    }
  }

  async function handleUndoDelete() {
    if (!undoTx) return;
    const restoreTx = undoTx;
    const current = financeRef.current;
    const nextWallets = applyTransactionToWallets(current.wallets, restoreTx, false);
    const nextTransactions = [restoreTx, ...current.transactions];
    try {
      await commitFinanceChange(
        {
          ...current,
          wallets: nextWallets,
          transactions: nextTransactions,
        },
        () => apiClient.createTransaction(restoreTx),
      );
      setUndoTx(null);
      setSaveNotif('Transaksi berhasil dipulihkan!');
    } catch (err: unknown) {
      setErrorNotif(err instanceof Error ? err.message : 'Gagal memulihkan transaksi.');
    }
  }

  async function handleExportFile(format: ExportFormat) {
    const res = await exportTransactionsFile(transactions, wallets, format);
    if (res.ok) {
      const label = format === 'xlsx' ? 'Excel (.xlsx)' : 'CSV (.csv)';
      setSaveNotif(`Laporan ${label} tersimpan di ${res.displayPath || res.fileName}`);
    } else {
      setErrorNotif(res.error || 'Gagal mengekspor laporan.');
    }
  }

  function closeAllFormModals() {
    setModalOpen(false);
    setGoalModalOpen(false);
    setDebtModalOpen(false);
    setAddWalletOpen(false);
    setAdjustWalletTarget(null);
    setBudgetModalOpen(false);
    setDepositGoalTarget(null);
    setInitialBalanceOpen(false);
    setFeedbackModalOpen(false);
    setDonationModalOpen(false);
    setProfileModalOpen(false);
    setNotifModalOpen(false);
    setLogoutModalOpen(false);
  }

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
    return <RemotionLoadingScreen />;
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
      <div className="flex-1 md:pl-60 pb-24 md:pb-10 pt-[calc(4rem+env(safe-area-inset-top))]">
        <header
          style={{ paddingTop: 'env(safe-area-inset-top)' }}
          className="fixed top-0 inset-x-0 md:left-60 z-30 bg-white/95 backdrop-blur-md border-b border-sky-100"
        >
          <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
            <button
              type="button"
              onClick={() => setProfileModalOpen(true)}
              className="flex items-center gap-2.5 md:hidden text-left"
              title="Pengaturan Profil & Dompet"
            >
              <div className="w-9 h-9 rounded-full bg-[#EBF5FF] border-2 border-[#1E3A5F] flex items-center justify-center overflow-hidden p-0.5 shrink-0">
                <CatAvatarSvg />
              </div>
              <span className="font-extrabold text-[#1E3A5F] text-base tracking-tight">
                Catatanku <span className="text-[#F472B6]">ID</span>
              </span>
            </button>
            <div className="hidden md:block text-sm font-medium text-slate-500">
              Ringkasan Keuangan — Desember 2026
            </div>

            <div data-tour="header-actions" className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              {systemControl.donationEnabled && systemControl.donationQrisImage && (
                <button
                  type="button"
                  onClick={() => {
                    setDonationMilestoneMode(false);
                    setDonationModalOpen(true);
                  }}
                  title={systemControl.donationTitle || 'Traktir Es Matcha Developer'}
                  aria-label="Traktir Es Matcha Developer"
                  className="relative p-2 sm:p-2.5 rounded-2xl bg-[#FFF0F6] hover:bg-pink-100 text-[#DB2777] transition active:scale-95"
                >
                  <Coffee className="w-5 h-5" />
                  <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-amber-400" />
                </button>
              )}
              <button
                type="button"
                onClick={startInteractiveTour}
                title="Panduan Cara Pakai"
                aria-label="Panduan Cara Pakai"
                className="p-2 sm:p-2.5 rounded-2xl bg-sky-50 hover:bg-sky-100 text-sky-700 transition active:scale-95"
              >
                <HelpCircle className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={handleRequestPushNotification}
                title="Kotak Notifikasi & Pengingat"
                aria-label="Kotak Notifikasi & Pengingat"
                className="relative p-2 sm:p-2.5 rounded-2xl bg-[#EBF5FF] hover:bg-sky-100 text-[#0369A1] transition active:scale-95"
              >
                <Bell className="w-5 h-5" />
                {unreadInboxCount > 0 ? (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#F472B6] border-2 border-white text-white text-[9.5px] font-extrabold flex items-center justify-center">
                    {unreadInboxCount > 9 ? '9+' : unreadInboxCount}
                  </span>
                ) : (
                  transactions.length > 0 && (
                    <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-pink-400" />
                  )
                )}
              </button>
              <button
                type="button"
                onClick={() => setProfileModalOpen(true)}
                title="Akun & Pengaturan"
                aria-label="Akun & Pengaturan"
                className="p-2 sm:p-2.5 rounded-2xl bg-pink-50 hover:bg-pink-100 text-pink-600 transition active:scale-95"
              >
                <UserIcon className="w-5 h-5" />
              </button>
            </div>
          </div>
        </header>

        <main className="max-w-5xl mx-auto px-4 sm:px-6 pt-5 space-y-6">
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
                        <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                          TOTAL SALDO KAMU
                        </p>
                        <h2 className="text-[26px] sm:text-4xl font-extrabold text-[#1E3A5F] mt-1 tabular-nums leading-tight break-words">
                          {formatRupiah(totalBalance)}
                        </h2>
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

                    <div className="grid grid-cols-2 gap-3 mt-4">
                      <div className="rounded-2xl bg-[#EBF5FF] p-3.5 border border-[#B8E0F6]">
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-[#0369A1]">
                          <span className="w-2 h-2 rounded-full bg-sky-400" />
                          Pemasukan
                          <TrendingUp className="w-3.5 h-3.5 ml-auto" />
                        </div>
                        <p className="text-sm sm:text-lg font-bold text-emerald-600 mt-1 tabular-nums whitespace-nowrap">
                          +{formatRupiah(totalIncome)}
                        </p>
                      </div>

                      <div className="rounded-2xl bg-[#FFF0F6] p-3.5 border border-[#FFB7D5]">
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-[#BE185D]">
                          <span className="w-2 h-2 rounded-full bg-pink-400" />
                          Pengeluaran
                          <TrendingDown className="w-3.5 h-3.5 ml-auto" />
                        </div>
                        <p className="text-sm sm:text-lg font-bold text-rose-600 mt-1 tabular-nums whitespace-nowrap">
                          -{formatRupiah(totalExpense)}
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
                            {formatRupiah(w.balance)}
                          </p>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="rounded-3xl bg-white p-5 border border-slate-100 shadow-sm">
                    <p className="text-xs font-bold text-[#1E3A5F] mb-2.5">Catat Cepat (1x Tap)</p>
                    {transactions.length === 0 ? (
                      <div className="flex items-center gap-3 p-2">
                        <CatQuestionNotebookSvg />
                        <div className="flex-1">
                          <p className="text-xs text-slate-500 leading-snug mb-2">
                            Belum ada pintasan catatan. Tambah kategori favoritmu!
                          </p>
                          <button
                            type="button"
                            onClick={() => setModalOpen(true)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-dashed border-[#1E3A5F]/40 text-xs font-semibold text-[#1E3A5F] hover:bg-sky-50 transition"
                          >
                            + Buat Catat Cepat
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 gap-2">
                      {QUICK_TEMPLATES.map((tpl, idx) => {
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
                            className={`inline-flex items-center justify-center gap-1 px-2 py-2 rounded-2xl active:scale-[0.98] text-[10.5px] sm:text-xs font-semibold border border-b-2 transition whitespace-nowrap ${styles[idx % styles.length]}`}
                          >
                            {tpl.icon === 'coffee' && <Coffee className="w-3 h-3 shrink-0" />}
                            {tpl.icon === 'bike' && <Bike className="w-3 h-3 shrink-0" />}
                            {tpl.icon === 'utensils' && <Utensils className="w-3 h-3 shrink-0" />}
                            <span>{tpl.title} {formatRupiah(tpl.amount)}</span>
                          </button>
                        );
                      })}
                      </div>
                    )}
                  </div>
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
                        {transactions.length} catatan
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingTxId(null);
                        setTxTitle('');
                        setTxAmount('');
                        setModalOpen(true);
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#FFF0F6] hover:bg-pink-100 text-[#9D174D] border border-[#FFB7D5] text-[11px] font-bold transition whitespace-nowrap"
                    >
                      <Plus className="w-3 h-3" />
                      Catat
                    </button>
                  </div>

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
                  ) : (
                    <div className="space-y-2.5">
                      {transactions.map((tx) => {
                        const walletName =
                          wallets.find((w) => w.id === tx.walletId)?.name || 'Dompet';
                        return (
                          <div
                            key={tx.id}
                            className="flex items-center justify-between gap-2.5 rounded-2xl bg-[#F8FCFF] border border-[#B8E0F6]/80 p-3 hover:border-[#FFB7D5] hover:bg-white transition shadow-[0_1px_2px_rgba(30,58,95,0.04)]"
                          >
                            <div className="flex items-center gap-3 min-w-0 flex-1">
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
                                </p>
                              </div>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              <span
                                className={`font-extrabold text-xs sm:text-sm tabular-nums whitespace-nowrap mr-0.5 ${
                                  tx.type === 'income'
                                    ? 'text-emerald-600'
                                    : tx.type === 'transfer'
                                    ? 'text-slate-600'
                                    : 'text-rose-600'
                                }`}
                              >
                                {tx.type === 'income' ? '+' : tx.type === 'expense' ? '-' : ''}
                                {formatRupiah(tx.amount)}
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
                    </div>
                  )}
                </div>

                <div
                  data-tour="budget-card"
                  className="lg:col-span-5 rounded-3xl bg-white p-5 sm:p-6 border border-slate-100 shadow-sm space-y-4"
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
                      const spent = transactions
                        .filter((t) => t.type === 'expense' && t.category === b.category)
                        .reduce((a, c) => a + c.amount, 0);
                      const pct = Math.min(100, Math.round((spent / b.limit) * 100));
                      return (
                        <div key={b.id} className="space-y-1.5">
                          <div className="flex justify-between text-xs font-medium">
                            <span className="text-slate-600">{b.category}</span>
                            <span className="text-slate-500 tabular-nums">
                              {formatRupiah(spent)} / {formatRupiah(b.limit)}
                            </span>
                          </div>
                          <div className="w-full h-2.5 rounded-full bg-slate-100 overflow-hidden">
                            <div
                              className={`h-full rounded-full ${
                                b.accent === 'sky' ? 'bg-sky-300' : 'bg-pink-300'
                              }`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </section>
            </>
          )}

          {tab === 'reports' && (
            <section
              className="rounded-3xl bg-white p-5 sm:p-6 border-2 border-[#B8E0F6] shadow-sm space-y-5"
            >
              <div data-tour="reports-section" className="space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 className="font-extrabold text-[#1E3A5F] text-lg">Laporan Keuangan</h3>
                  <p className="text-xs text-slate-500 mt-0.5">Ringkasan arus kas & ekspor CSV / Excel</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      setConfirmAction({
                        title: 'Ekspor data ke CSV?',
                        description:
                          'Semua catatan transaksimu akan disimpan dalam format .csv ke folder Download.',
                        confirmLabel: 'Setujui',
                        onConfirm: async () => {
                          setConfirmAction(null);
                          await handleExportFile('csv');
                        },
                      })
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-2xl bg-[#B8E0F6] hover:bg-sky-200 text-[#1E3A5F] border-2 border-[#1E3A5F] shadow-[0_2px_0_#1E3A5F] font-extrabold text-xs transition whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Ekspor CSV
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setConfirmAction({
                        title: 'Ekspor data ke Excel (.xlsx)?',
                        description:
                          'Semua catatan transaksimu beserta ringkasan saldo akan disimpan dalam format .xlsx ke folder Download.',
                        confirmLabel: 'Setujui',
                        onConfirm: async () => {
                          setConfirmAction(null);
                          await handleExportFile('xlsx');
                        },
                      })
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-2xl bg-[#FFB7D5] hover:bg-pink-300 text-[#1E3A5F] border-2 border-[#1E3A5F] shadow-[0_2px_0_#1E3A5F] font-extrabold text-xs transition whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Ekspor Excel
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="relative p-4 rounded-2xl bg-[#EBF5FF] border border-[#B8E0F6] overflow-hidden">
                  <div className="flex items-center gap-1 text-xs font-semibold text-[#0369A1]">
                    <span>Total Pemasukan</span>
                    <TrendingUp className="w-3.5 h-3.5" />
                  </div>
                  <p className="text-lg sm:text-xl font-extrabold text-[#1E3A5F] mt-1 tabular-nums">
                    {formatRupiah(totalIncome)}
                  </p>
                  <svg className="absolute -bottom-1 right-1 w-10 opacity-70 pointer-events-none" viewBox="0 0 60 36">
                    <circle cx="44" cy="22" r="7" fill="#FDE047" stroke="#1E3A5F" strokeWidth="1.5" />
                    <path d="M12 30h24a6 6 0 001-11.8A8 8 0 0021 15a7 7 0 00-11 5A6 6 0 0012 30z" fill="#FFFFFF" stroke="#1E3A5F" strokeWidth="1.5" />
                  </svg>
                </div>

                <div className="relative p-4 rounded-2xl bg-[#FFF0F6] border border-[#FFB7D5] overflow-hidden">
                  <div className="flex items-center gap-1 text-xs font-semibold text-[#BE185D]">
                    <span>Total Pengeluaran</span>
                    <TrendingDown className="w-3.5 h-3.5" />
                  </div>
                  <p className="text-lg sm:text-xl font-extrabold text-[#1E3A5F] mt-1 tabular-nums">
                    {formatRupiah(totalExpense)}
                  </p>
                  <svg className="absolute bottom-1.5 right-2 w-5 h-5 opacity-80 pointer-events-none" viewBox="0 0 24 24">
                    <path d="M12 20.5s-7-4.5-9-8.7C1.4 8.5 3.6 5 7 5c2 0 3.6 1 5 2.7C13.4 6 15 5 17 5c3.4 0 5.6 3.5 4 6.8-2 4.2-9 8.7-9 8.7z" fill="#FFB7D5" stroke="#1E3A5F" strokeWidth="1.8" />
                  </svg>
                </div>
              </div>
              </div>

              <div className="flex items-center justify-between p-4 rounded-2xl bg-[#FFF9E6] border border-amber-200/80">
                <div>
                  <p className="text-xs font-semibold text-amber-900/70">Selisih Bersih</p>
                  <p className="text-xl font-extrabold text-[#1E3A5F] mt-1 tabular-nums">
                    {formatRupiah(totalIncome - totalExpense)}
                  </p>
                </div>
                <CatQuestionNotebookSvg />
              </div>

              {/* Kategori Donut Chart (SVG) */}
              <div className="pt-4 border-t border-slate-100">
                <h4 className="font-bold text-[#1E3A5F] text-sm mb-3">Proporsi Pengeluaran per Kategori</h4>
                {(() => {
                  const byCat: Record<string, number> = {};
                  transactions
                    .filter((t) => t.type === 'expense')
                    .forEach((t) => {
                      byCat[t.category] = (byCat[t.category] || 0) + t.amount;
                    });
                  const entries = Object.entries(byCat).sort((a, b) => b[1] - a[1]);
                  const colors = ['#7dd3fc', '#f9a8d4', '#bae6fd', '#fbcfe8', '#cbd5e1'];
                  let offset = 0;
                  return entries.length === 0 ? (
                    <div className="flex flex-col items-center text-center py-4">
                      <CatPieChartEmptySvg />
                      <p className="text-xs font-bold text-[#1E3A5F] mt-2">Belum ada data pengeluaran.</p>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        Catat transaksi pertamamu untuk melihat grafik kategori!
                      </p>
                    </div>
                  ) : (
                    <div className="flex flex-col sm:flex-row items-center gap-6">
                      <svg viewBox="0 0 36 36" className="w-36 h-36 -rotate-90 shrink-0">
                        {entries.map(([cat, val], idx) => {
                          const pct = totalExpense > 0 ? (val / totalExpense) * 100 : 0;
                          const dash = `${pct} ${100 - pct}`;
                          const el = (
                            <circle
                              key={cat}
                              cx="18"
                              cy="18"
                              r="15.915"
                              fill="transparent"
                              stroke={colors[idx % colors.length]}
                              strokeWidth="4.5"
                              strokeDasharray={dash}
                              strokeDashoffset={-offset}
                            />
                          );
                          offset += pct;
                          return el;
                        })}
                      </svg>
                      <div className="flex-1 w-full space-y-2">
                        {entries.map(([cat, val], idx) => {
                          const pct = totalExpense > 0 ? Math.round((val / totalExpense) * 100) : 0;
                          return (
                            <div key={cat} className="flex items-center justify-between text-xs">
                              <div className="flex items-center gap-2">
                                <span
                                  className="w-3 h-3 rounded-full"
                                  style={{ backgroundColor: colors[idx % colors.length] }}
                                />
                                <span className="font-medium text-slate-700">{cat}</span>
                              </div>
                              <span className="text-slate-500 tabular-nums">
                                {formatRupiah(val)} ({pct}%)
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })()}
              </div>
            </section>
          )}

          {tab === 'wallets' && (
            <section
              className="relative rounded-3xl bg-white p-5 sm:p-6 border-2 border-[#B8E0F6] shadow-sm space-y-5 overflow-hidden"
            >
              <svg className="absolute bottom-2 right-3 w-14 opacity-45 pointer-events-none" viewBox="0 0 140 80" aria-hidden="true">
                <path d="M35 64h70a18 18 0 004-35.5A24 24 0 0062 20a20 20 0 00-31 15A16 16 0 0035 64z" fill="#E0F2FE" stroke="#1E3A5F" strokeWidth="2.5" strokeLinejoin="round" />
              </svg>

              <div className="flex items-center justify-between gap-2 flex-wrap sm:flex-nowrap relative z-10">
                <div className="flex items-center gap-2">
                  <h3 className="whitespace-nowrap text-base sm:text-lg font-extrabold text-[#1E3A5F]">Daftar Dompet</h3>
                  <span className="shrink-0 whitespace-nowrap text-[11px] font-bold text-[#0369A1] bg-[#EBF5FF] border border-[#B8E0F6] px-2.5 py-0.5 rounded-full">
                    {wallets.length} Dompet
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setAddWalletOpen(true)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-pink-300 hover:bg-pink-400 text-white font-bold text-xs transition border-b-2 border-pink-400 whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Tambah Dompet
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 relative z-10">
                {wallets.map((w, idx) => {
                  const Icon = w.accent === 'sky' ? CreditCard : w.accent === 'pink' ? Smartphone : Banknote;
                  return (
                    <div
                      key={w.id}
                      data-tour={idx === 0 ? 'wallets-section' : undefined}
                      className={`relative p-4 rounded-2xl border-2 transition ${
                        w.accent === 'sky'
                          ? 'bg-[#EBF5FF] border-[#B8E0F6]'
                          : w.accent === 'pink'
                          ? 'bg-[#FFF0F6] border-[#FFB7D5]'
                          : 'bg-[#FFF9E6] border-amber-200'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span className="w-8 h-8 rounded-xl bg-white border border-[#1E3A5F]/20 flex items-center justify-center text-[#1E3A5F]">
                            <Icon className="w-4 h-4" />
                          </span>
                          <p className="text-sm font-bold text-[#1E3A5F]">{w.name}</p>
                        </div>
                      </div>
                      <p className="text-xl font-extrabold text-[#1E3A5F] mt-3 tabular-nums whitespace-nowrap">
                        {formatRupiah(w.balance)}
                      </p>
                      <div className="flex items-center gap-2 mt-3 pt-2.5 border-t border-white/70">
                        <button
                          type="button"
                          onClick={() => {
                            setTxType('transfer');
                            setTxWalletId(w.id);
                            setModalOpen(true);
                          }}
                          className="flex-1 py-1.5 rounded-xl bg-white hover:bg-slate-50 text-[#1E3A5F] font-semibold text-[11px] border border-slate-200 transition"
                        >
                          Transfer
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setAdjustWalletTarget(w);
                            setAdjustWalletAmount(w.balance > 0 ? formatNominalInput(String(w.balance)) : '');
                          }}
                          className="flex-1 py-1.5 rounded-xl bg-white hover:bg-slate-50 text-slate-600 font-semibold text-[11px] border border-slate-200 transition"
                        >
                          Sesuaikan
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {tab === 'goals' && (
            <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <div
                data-tour="goals-section"
                className="relative rounded-3xl bg-white p-5 sm:p-6 border-2 border-[#B8E0F6] shadow-sm space-y-4 overflow-hidden"
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-extrabold text-[#1E3A5F] text-lg">Target Tabungan</h3>
                  <button
                    type="button"
                    onClick={() => setGoalModalOpen(true)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#EBF5FF] hover:bg-sky-100 text-[#0369A1] border border-[#B8E0F6] font-bold text-xs transition whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Tambah Target
                  </button>
                </div>

                <div className="space-y-4">
                  {goals.map((g: (typeof INITIAL_GOALS)[number]) => {
                    const pct = Math.min(100, Math.round((g.current / g.target) * 100));
                    return (
                      <div key={g.id} className="p-3.5 rounded-2xl bg-slate-50/70 border border-sky-100 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-xs sm:text-sm text-[#1E3A5F]">{g.name}</span>
                          <span className="text-xs font-extrabold text-[#0369A1] bg-[#EBF5FF] px-2 py-0.5 rounded-full">
                            {pct}%
                          </span>
                        </div>
                        <div className="w-full h-2.5 rounded-full bg-slate-200/70 overflow-hidden">
                          <div className="h-full bg-sky-300 rounded-full transition-all" style={{ width: `${pct}%` }} />
                        </div>
                        <div className="flex items-center justify-between gap-2 pt-0.5">
                          <span className="text-[11px] text-slate-500 tabular-nums whitespace-nowrap">
                            {formatRupiah(g.current)} / {formatRupiah(g.target)}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setDepositGoalTarget(g);
                              setDepositGoalAmount('100.000');
                            }}
                            className="px-3 py-1 rounded-full bg-pink-300 hover:bg-pink-400 text-white font-bold text-[11px] transition border-b-2 border-pink-400 whitespace-nowrap"
                          >
                            Setor
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div
                data-tour="debts-section"
                className="rounded-3xl bg-white p-5 sm:p-6 border-2 border-[#FFB7D5]/80 shadow-sm space-y-4"
              >
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2">
                    <h3 className="font-extrabold text-[#1E3A5F] text-lg">Utang & Piutang</h3>
                    <span className="text-[11px] font-bold text-[#BE185D] bg-[#FFF0F6] border border-[#FFB7D5] px-2.5 py-0.5 rounded-full whitespace-nowrap">
                      {debts.filter((d) => !d.paid).length} Aktif
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDebtModalOpen(true)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#FFF0F6] hover:bg-pink-100 text-[#BE185D] border border-[#FFB7D5] font-bold text-xs transition whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Catat Utang / Piutang
                  </button>
                </div>

                {debts.length === 0 ? (
                  <div className="flex flex-col items-center text-center py-6 px-3">
                    <CatQuestionNotebookSvg />
                    <p className="text-xs font-bold text-[#1E3A5F] mt-2">
                      Belum ada catatan utang atau piutang.
                    </p>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Catat jika ada pinjaman agar tidak lupa!
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {debts.map((d) => (
                      <div
                        key={d.id}
                        className="flex items-center justify-between gap-2 p-3 rounded-2xl bg-slate-50/80 border border-pink-100"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-sm text-[#1E3A5F] truncate">
                            {d.kind === 'receivable' ? `Piutang: ${d.person}` : `Utang: ${d.person}`}
                          </p>
                          <p className="text-xs text-slate-400 whitespace-nowrap">Jatuh tempo: {d.dueDate}</p>
                        </div>
                        <button
                          onClick={() =>
                            setConfirmAction({
                              title: d.paid ? 'Batalkan status lunas?' : 'Tandai sudah lunas?',
                              description: `${d.person} — ${formatRupiah(d.amount)}`,
                              confirmLabel: 'Setujui',
                              onConfirm: async () => {
                                setConfirmAction(null);
                                try {
                                  const current = financeRef.current;
                                  const nextPaid = !d.paid;
                                  const nextDebts = current.debts.map((item) =>
                                    item.id === d.id ? { ...item, paid: nextPaid } : item,
                                  );
                                  await commitFinanceChange(
                                    { ...current, debts: nextDebts },
                                    () => apiClient.toggleDebtPaid(d.id, nextPaid),
                                  );
                                  setSaveNotif('Status utang/piutang berhasil diperbarui!');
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
                          className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold whitespace-nowrap shrink-0 ${
                            d.paid ? 'bg-[#EBF5FF] text-[#0369A1]' : 'bg-[#FFF0F6] text-[#BE185D]'
                          }`}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          {d.paid ? 'Lunas' : formatRupiah(d.amount)}
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>
          )}
            </div>
          )}
        </main>
      </div>

      {/* Mobile Bottom Nav */}
      <nav
        style={{ paddingBottom: 'calc(0.5rem + env(safe-area-inset-bottom))' }}
        className="md:hidden fixed bottom-0 inset-x-0 bg-white/95 backdrop-blur-md border-t-2 border-[#B8E0F6] rounded-t-3xl px-3 pt-2 flex items-center justify-around z-30 shadow-[0_-4px_20px_rgba(184,224,246,0.35)]"
      >
        <button
          onClick={() => switchTab('home')}
          className={`flex flex-col items-center gap-0.5 px-3 py-1 rounded-2xl text-[11px] transition ${
            tab === 'home' ? 'bg-[#EBF5FF] text-[#1E3A5F] font-bold' : 'text-slate-400'
          }`}
        >
          <Home className="w-5 h-5" />
          <span>Beranda</span>
        </button>
        <button
          onClick={() => switchTab('reports')}
          className={`flex flex-col items-center gap-0.5 px-3 py-1 rounded-2xl text-[11px] transition ${
            tab === 'reports' ? 'bg-[#EBF5FF] text-[#1E3A5F] font-bold' : 'text-slate-400'
          }`}
        >
          <PieChart className="w-5 h-5" />
          <span>Laporan</span>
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
          className={`flex flex-col items-center gap-0.5 px-3 py-1 rounded-2xl text-[11px] transition ${
            tab === 'wallets' ? 'bg-[#EBF5FF] text-[#1E3A5F] font-bold' : 'text-slate-400'
          }`}
        >
          <WalletIcon className="w-5 h-5" />
          <span>Dompet</span>
        </button>
        <button
          onClick={() => switchTab('goals')}
          className={`flex flex-col items-center gap-0.5 px-3 py-1 rounded-2xl text-[11px] transition ${
            tab === 'goals' ? 'bg-[#EBF5FF] text-[#1E3A5F] font-bold' : 'text-slate-400'
          }`}
        >
          <Target className="w-5 h-5" />
          <span>Target</span>
        </button>
      </nav>

      {/* Tambah Target Tabungan Modal */}
      {goalModalOpen && !confirmAction && !errorNotif && (
        <div
          onClick={() => setGoalModalOpen(false)}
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
              setGoalModalOpen(false);
              setConfirmAction({
                title: `Simpan target "${newGoalName.trim()}"?`,
                description: `Target dana: ${formatRupiah(target)}`,
                confirmLabel: 'Setujui',
                onConfirm: async () => {
                  setConfirmAction(null);
                  const newGoal = {
                    id: 'g-' + Date.now(),
                    name: newGoalName.trim(),
                    target,
                    current: Math.max(0, current),
                  };
                  try {
                    const currState = financeRef.current;
                    await commitFinanceChange(
                      { ...currState, goals: [...currState.goals, newGoal] },
                      () => apiClient.createGoal(newGoal),
                    );
                    setNewGoalName('');
                    setNewGoalTarget('');
                    setNewGoalCurrent('0');
                    setSaveNotif('Target tabungan berhasil disimpan!');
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
                <h4 className="font-extrabold text-[#1E3A5F] text-base">Tambah Target Tabungan</h4>
              </div>
              <button
                type="button"
                onClick={() => setGoalModalOpen(false)}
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
              setDebtModalOpen(false);
              setConfirmAction({
                title: `Simpan catatan ${debtKind === 'debt' ? 'Utang' : 'Piutang'}?`,
                description: `${debtPerson.trim()} — ${formatRupiah(amt)}`,
                confirmLabel: 'Setujui',
                onConfirm: async () => {
                  setConfirmAction(null);
                  const newDebt: DebtItem = {
                    id: 'd-' + Date.now(),
                    person: debtPerson.trim(),
                    amount: amt,
                    kind: debtKind,
                    paid: false,
                    dueDate: debtDueDate,
                  };
                  try {
                    const currState = financeRef.current;
                    await commitFinanceChange(
                      { ...currState, debts: [...currState.debts, newDebt] },
                      () => apiClient.createDebt(newDebt),
                    );
                    setDebtPerson('');
                    setDebtAmount('');
                    setDebtNote('');
                    setSaveNotif('Catatan utang/piutang berhasil disimpan!');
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
                setSaveNotif('Dompet baru berhasil disimpan!');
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
                  <p className="text-[11px] text-slate-400">Profil & Dompet • v2.0.5</p>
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
                  localStorage.setItem(
                    'catatku_profile',
                    JSON.stringify({
                      fullName: profileName || user?.displayName || '',
                      phone: profilePhone,
                      email: user?.email || '',
                    }),
                  );
                  await commitFinanceChange(financeRef.current);
                  setProfileModalOpen(false);
                  setSaveNotif('Profil & dompet berhasil disimpan!');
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
                setSaveNotif('Terima kasih! Pesanmu sudah terkirim ke Admin Catatanku ID.');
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
                setSaveNotif(`Saldo ${target.name} diatur ke ${formatRupiah(nextBal)}!`);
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
                setSaveNotif(`Anggaran ${newBudgetCategory} berhasil disimpan!`);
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
                {['Makan', 'Jajan', 'Transport', 'Keperluan', 'Game'].map((cat) => (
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
                const nextGoals = current.goals.map((item) =>
                  item.id === target.id ? { ...item, current: item.current + amt } : item,
                );
                await commitFinanceChange(
                  { ...current, goals: nextGoals },
                  () => apiClient.depositGoal(target.id, amt),
                );
                setDepositGoalTarget(null);
                setSaveNotif(`Berhasil setor ${formatRupiah(amt)} ke ${target.name}!`);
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
                setSaveNotif(
                  nextTotal > 0
                    ? `Saldo awal ${formatRupiah(nextTotal)} tersimpan! Sekarang siap mencatat.`
                    : 'Saldo awal disimpan! Kamu bisa atur lagi kapan saja.',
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
              <div>
                <p className="text-[11px] font-bold text-slate-500 mb-1.5">Pilih Pos / Kategori</p>
                <div className="grid grid-cols-5 gap-1.5">
                  {(txType === 'income'
                    ? [
                        { name: 'Gaji', icon: Briefcase, bg: 'bg-[#EBF5FF]' },
                        { name: 'Bonus', icon: TrendingUp, bg: 'bg-emerald-50' },
                        { name: 'Freelance', icon: ShoppingBag, bg: 'bg-purple-50' },
                        { name: 'Hadiah', icon: Coffee, bg: 'bg-[#FFF0F6]' },
                        { name: 'Lainnya', icon: WalletIcon, bg: 'bg-amber-50' },
                      ]
                    : [
                        { name: 'Makan', icon: Utensils, bg: 'bg-[#FFF0F6]' },
                        { name: 'Transport', icon: Bike, bg: 'bg-[#EBF5FF]' },
                        { name: 'Jajan', icon: Coffee, bg: 'bg-amber-50' },
                        { name: 'Keperluan', icon: ShoppingBag, bg: 'bg-purple-50' },
                        { name: 'Game', icon: Gamepad2, bg: 'bg-emerald-50' },
                      ]
                  ).map((cat) => {
                    const Icon = cat.icon;
                    const active = txCategory === cat.name;
                    return (
                      <button
                        key={cat.name}
                        type="button"
                        onClick={() => setTxCategory(cat.name)}
                        className={`flex flex-col items-center gap-1 py-2 px-1 rounded-2xl border text-[10px] font-semibold transition ${
                          active
                            ? `${cat.bg} border-[#1E3A5F] text-[#1E3A5F]`
                            : 'bg-slate-50 border-slate-100 text-slate-500 hover:bg-slate-100'
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                        <span>{cat.name}</span>
                      </button>
                    );
                  })}
                </div>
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
