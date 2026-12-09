import { useEffect, useState } from 'react';
import {
  ArrowLeftRight,
  Banknote,
  Bell,
  Briefcase,
  Coffee,
  CreditCard,
  Download,
  Home,
  PieChart,
  Plus,
  Smartphone,
  Target,
  Trash2,
  User as UserIcon,
  Utensils,
  Wallet as WalletIcon,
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
import { doc, setDoc } from 'firebase/firestore';
import { db } from './lib/firebase';
import { auth } from './lib/firebase';
import { playCuteClickSound } from './lib/sound';
import {
  requestNotificationPermission,
  scheduleDailyLocalNotifications,
  sendTestNotification,
} from './lib/notifications';
import { apiClient } from './lib/apiClient';
import { createWalletApi, updateWalletBalanceApi } from './lib/walletApi';
import { AuthScreen } from './components/AuthScreen';
import { RemotionLoadingScreen } from './components/RemotionLoadingScreen';
import { CatAvatarSvg, CatCoinMascotSvg, CatPieChartEmptySvg, CatQuestionNotebookSvg, SleepingWalletSvg } from './components/PastelIllustrations';
import { TutorialModal } from './components/TutorialModal';
import { ConfirmActionModal } from './components/ConfirmActionModal';
import { ErrorPopupModal, SuccessPopup } from './components/KawaiiPopups';
import { DashboardSkeleton } from './components/DashboardSkeleton';
import { WelcomeUserModal } from './components/WelcomeUserModal';
import { UpdateCheckerModal } from './components/UpdateCheckerModal';
import { AdminPortal } from './components/AdminPortal';
import { DownloadPage } from './components/DownloadPage';
import {
  formatHariTanggal,
  formatNominalInput,
  formatRupiah,
  INITIAL_BUDGETS,
  INITIAL_DEBTS,
  INITIAL_GOALS,
  INITIAL_TRANSACTIONS,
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
      setUser(u);
      if (u) {
        setDoc(
          doc(db, 'users', u.uid),
          {
            name: u.displayName || u.email?.split('@')[0] || 'Pengguna',
            email: u.email || '-',
            active: true,
            lastActive: new Date().toISOString().slice(0, 10),
            updatedAt: Date.now(),
          },
          { merge: true }
        ).catch(() => {});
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
  const [wallets, setWallets] = useState<Wallet[]>(() => {
    const saved = localStorage.getItem('catatku_wallets_v2');
    return saved ? JSON.parse(saved) : INITIAL_WALLETS;
  });
  const [transactions, setTransactions] = useState<Transaction[]>(() => {
    const saved = localStorage.getItem('catatku_transactions_v2');
    return saved ? JSON.parse(saved) : INITIAL_TRANSACTIONS;
  });
  const [debts, setDebts] = useState<DebtItem[]>(() => {
    const saved = localStorage.getItem('catatku_debts_v3');
    return saved ? JSON.parse(saved) : INITIAL_DEBTS;
  });

  useEffect(() => {
    localStorage.setItem('catatku_wallets_v2', JSON.stringify(wallets));
  }, [wallets]);

  useEffect(() => {
    localStorage.setItem('catatku_transactions_v2', JSON.stringify(transactions));
  }, [transactions]);

  useEffect(() => {
    localStorage.setItem('catatku_debts_v3', JSON.stringify(debts));
  }, [debts]);
  const [goals, setGoals] = useState(() => {
    const saved = localStorage.getItem('catatku_goals_v3');
    return saved ? JSON.parse(saved) : INITIAL_GOALS;
  });
  useEffect(() => {
    localStorage.setItem('catatku_goals_v3', JSON.stringify(goals));
  }, [goals]);
  const [budgets, setBudgets] = useState<typeof INITIAL_BUDGETS>(() => {
    const saved = localStorage.getItem('catatku_budgets_v3');
    return saved ? JSON.parse(saved) : INITIAL_BUDGETS;
  });
  useEffect(() => {
    localStorage.setItem('catatku_budgets_v3', JSON.stringify(budgets));
  }, [budgets]);

  const [showBanner, setShowBanner] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [logoutModalOpen, setLogoutModalOpen] = useState(false);
  const [notifModalOpen, setNotifModalOpen] = useState(false);
  const [morningNotifEnabled, setMorningNotifEnabled] = useState(true);
  const [morningTime, setMorningTime] = useState('07:00');
  const [dailyNotifEnabled, setDailyNotifEnabled] = useState(true);
  const [dueNotifEnabled, setDueNotifEnabled] = useState(true);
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
  const [tutorialOpen, setTutorialOpen] = useState(true);
  const [welcomeOpen, setWelcomeOpen] = useState(true);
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
    const name = profileName || user?.displayName || 'Kak';
    requestNotificationPermission()
      .then((res) => {
        if (res.granted && res.token) {
          const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Jakarta';
          return apiClient
            .registerFcmToken({
              token: res.token,
              timezone,
              reminderTime: morningTime,
              userName: name,
            })
            .catch(() => {});
        }
      })
      .catch(() => {});
    scheduleDailyLocalNotifications(name, morningTime);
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

  function addTransaction(newTx: Omit<Transaction, 'id' | 'date'> & { date?: string }) {
    const tx: Transaction = {
      ...newTx,
      id: 't-' + Date.now(),
      date: newTx.date || new Date().toISOString().slice(0, 10),
    };
    setTransactions((prev) => [tx, ...prev]);

    setWallets((prev) =>
      prev.map((w) => {
        if (tx.type === 'income' && w.id === tx.walletId) {
          return { ...w, balance: w.balance + tx.amount };
        }
        if (tx.type === 'expense' && w.id === tx.walletId) {
          return { ...w, balance: w.balance - tx.amount };
        }
        if (tx.type === 'transfer') {
          if (w.id === tx.walletId) return { ...w, balance: w.balance - tx.amount };
          if (w.id === tx.toWalletId) return { ...w, balance: w.balance + tx.amount };
        }
        return w;
      })
    );
  }

  function handleQuickAdd(tpl: QuickTemplate) {
    setConfirmAction({
      title: 'Catat transaksi cepat ini sekarang?',
      description: `${tpl.title} — ${formatRupiah(tpl.amount)} (${tpl.category})`,
      confirmLabel: 'Setujui',
      onConfirm: () => {
        addTransaction({
          title: tpl.title,
          amount: tpl.amount,
          type: 'expense',
          category: tpl.category,
          walletId: wallets[1]?.id ?? wallets[0].id,
        });
        setConfirmAction(null);
        setSaveNotif('Transaksi berhasil disimpan!');
      },
    });
  }

  function handleSubmitModal(e: React.FormEvent) {
    e.preventDefault();
    const amount = parseNominal(txAmount);
    if (!amount || amount <= 0) return;

    addTransaction({
      title: txTitle.trim() || (txType === 'transfer' ? 'Transfer Saldo' : txCategory),
      amount,
      type: txType,
      category: txType === 'transfer' ? 'Transfer' : txCategory,
      walletId: txWalletId,
      toWalletId: txType === 'transfer' ? txToWalletId : undefined,
      date: txDate,
    });

    setTxTitle('');
    setTxAmount('');
    setModalOpen(false);
    setSaveNotif('Transaksi berhasil disimpan!');
  }

  function handleDeleteTx(tx: Transaction) {
    setTransactions((prev) => prev.filter((item) => item.id !== tx.id));
    setUndoTx(tx);
  }

  function handleUndoDelete() {
    if (!undoTx) return;
    setTransactions((prev) => [undoTx, ...prev]);
    setUndoTx(null);
  }

  function handleExportCsv() {
    const header = 'Tanggal,Judul,Tipe,Kategori,Nominal\n';
    const rows = transactions
      .map((t) => `${t.date},"${t.title}",${t.type},${t.category},${t.amount}`)
      .join('\n');
    const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'catatku-transaksi.csv';
    a.click();
    URL.revokeObjectURL(url);
  }

  function handleRequestPushNotification() {
    setNotifModalOpen(true);
  }

  async function handleEnablePush() {
    const name = profileName || user?.displayName || 'Kak';
    const res = await requestNotificationPermission();
    await scheduleDailyLocalNotifications(name, morningTime);
    if (res.granted && res.token) {
      const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Jakarta';
      await apiClient
        .registerFcmToken({
          token: res.token,
          timezone,
          reminderTime: morningTime,
          userName: name,
        })
        .catch(() => {});
    }
    setNotifModalOpen(false);
    if (res.granted) {
      setSaveNotif('Notifikasi pengingat harian aktif!');
    } else if (res.error) {
      setErrorNotif(res.error);
    }
  }

  function renderCategoryIcon(category: string, type: TransactionType) {
    if (type === 'transfer') return <ArrowLeftRight className="w-4 h-4" />;
    if (type === 'income') return <Briefcase className="w-4 h-4" />;
    if (category === 'Minuman') return <Coffee className="w-4 h-4" />;
    if (category === 'Transportasi') return <Bike className="w-4 h-4" />;
    return <Utensils className="w-4 h-4" />;
  }

  if (!authReady || enteringApp) {
    return <RemotionLoadingScreen />;
  }

  if (!user && !guestMode) {
    return <AuthScreen onGuestEnter={() => setGuestMode(true)} />;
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
              <div className="w-9 h-9 rounded-full bg-[#EBF5FF] border-2 border-[#1E3A5F] flex items-center justify-center overflow-hidden p-0.5">
                <CatAvatarSvg />
              </div>
              <span className="font-extrabold text-[#1E3A5F] text-base tracking-tight">
                Catatanku <span className="text-[#F472B6]">ID</span>
              </span>
            </button>
            <div className="hidden md:block text-sm font-medium text-slate-500">
              Ringkasan Keuangan — Desember 2026
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={handleRequestPushNotification}
                title="Aktifkan Notifikasi Harian"
                className="relative p-2.5 rounded-2xl bg-sky-50 hover:bg-sky-100 text-sky-700 transition"
              >
                <Bell className="w-5 h-5" />
                {transactions.length > 0 && (
                  <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-pink-400" />
                )}
              </button>
              <button
                onClick={() => setProfileModalOpen(true)}
                title="Akun & Pengaturan"
                className="p-2.5 rounded-2xl bg-[#EBF5FF] hover:bg-sky-100 text-[#0369A1] transition"
              >
                <UserIcon className="w-5 h-5" />
              </button>
              <button
                onClick={() => setLogoutModalOpen(true)}
                title="Keluar"
                className="p-2.5 rounded-2xl bg-pink-50 hover:bg-pink-100 text-pink-700 transition"
              >
                <LogOut className="w-5 h-5" />
              </button>
            </div>
          </div>
        </header>

        <main className="max-w-5xl mx-auto px-4 sm:px-6 pt-5 space-y-6">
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
                <div className="lg:col-span-7 rounded-3xl bg-white p-6 border-2 border-[#B8E0F6] shadow-sm relative overflow-hidden">
                  <div className="absolute right-3 top-2 pointer-events-none">
                    <CatCoinMascotSvg />
                  </div>

                  <div className="relative">
                    <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                      TOTAL SALDO KAMU
                    </p>
                    <h2 className="text-3xl sm:text-4xl font-extrabold text-[#1E3A5F] mt-1 tabular-nums">
                      {formatRupiah(totalBalance)}
                    </h2>

                    <div className="grid grid-cols-2 gap-3 mt-6">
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
                            onClick={() => setModalOpen(true)}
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
                <div className="lg:col-span-7 rounded-3xl bg-white p-5 sm:p-6 border border-slate-100 shadow-sm relative overflow-hidden">
                  <svg className="absolute -top-2 right-6 w-16 opacity-75 pointer-events-none" viewBox="0 0 140 80" aria-hidden="true">
                    <path d="M35 64h70a18 18 0 004-35.5A24 24 0 0062 20a20 20 0 00-31 15A16 16 0 0035 64z" fill="#E0F2FE" stroke="#1E3A5F" strokeWidth="2.5" strokeLinejoin="round" />
                  </svg>
                  <div className="flex items-center justify-between mb-4 relative z-10">
                    <h3 className="font-bold text-[#1E3A5F]">Transaksi Terbaru</h3>
                    <span className="text-xs text-slate-400">{transactions.length} catatan</span>
                  </div>

                  <div className="space-y-2.5">
                    {transactions.map((tx) => (
                      <div
                        key={tx.id}
                        className="flex items-center justify-between gap-3 rounded-2xl bg-slate-50/70 border border-sky-100/80 p-3 hover:border-pink-200 transition group"
                      >
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          <div
                            className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 border border-[#1E3A5F]/20 ${
                              tx.type === 'income'
                                ? 'bg-[#EBF5FF] text-[#0369A1]'
                                : tx.type === 'transfer'
                                ? 'bg-slate-100 text-slate-600'
                                : 'bg-[#FFF0F6] text-[#BE185D]'
                            }`}
                          >
                            {renderCategoryIcon(tx.category, tx.type)}
                          </div>
                          <div className="min-w-0">
                            <p className="font-semibold text-[#1E3A5F] text-sm truncate">{tx.title}</p>
                            <p className="text-xs text-slate-400 whitespace-nowrap">
                              {tx.category} • {formatHariTanggal(tx.date, true)}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2.5 shrink-0">
                          <span
                            className={`font-bold text-sm tabular-nums whitespace-nowrap ${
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
                            onClick={() =>
                              setConfirmAction({
                                title: 'Hapus catatan transaksi ini?',
                                description: `${tx.title} (${formatRupiah(tx.amount)}) akan dihapus dari daftar.`,
                                confirmLabel: 'Setujui',
                                onConfirm: () => {
                                  handleDeleteTx(tx);
                                  setConfirmAction(null);
                                },
                              })
                            }
                            className="opacity-70 sm:opacity-0 sm:group-hover:opacity-100 text-slate-400 hover:text-pink-600 transition"
                            title="Hapus"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="lg:col-span-5 rounded-3xl bg-white p-5 sm:p-6 border border-slate-100 shadow-sm space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="font-bold text-[#1E3A5F]">Anggaran Bulan Ini</h3>
                    <button
                      type="button"
                      onClick={() => {
                        setBudgets((prev) => [
                          ...prev,
                          { id: 'b-' + Date.now(), category: 'Makan & Minum', limit: 500000, accent: prev.length % 2 === 0 ? 'sky' : 'pink' },
                        ]);
                        setSaveNotif('Anggaran baru ditambahkan!');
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
            <section className="rounded-3xl bg-white p-5 sm:p-6 border-2 border-[#B8E0F6] shadow-sm space-y-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="font-extrabold text-[#1E3A5F] text-lg">Laporan Keuangan</h3>
                  <p className="text-xs text-slate-500 mt-0.5">Ringkasan arus kas & ekspor data</p>
                </div>
                <button
                  onClick={() =>
                    setConfirmAction({
                      title: 'Ekspor data ke CSV?',
                      description: 'Semua catatan transaksimu akan diunduh dalam format .csv.',
                      confirmLabel: 'Setujui',
                      onConfirm: () => {
                        handleExportCsv();
                        setConfirmAction(null);
                        setSaveNotif('Laporan CSV berhasil diunduh!');
                      },
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl bg-[#E0F2FE] hover:bg-sky-200 text-[#0369A1] border border-[#B8E0F6] font-bold text-xs transition whitespace-nowrap shrink-0"
                >
                  <Download className="w-3.5 h-3.5" />
                  Ekspor CSV
                </button>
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
            <section className="relative rounded-3xl bg-white p-5 sm:p-6 border-2 border-[#B8E0F6] shadow-sm space-y-5 overflow-hidden">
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
                {wallets.map((w) => {
                  const Icon = w.accent === 'sky' ? CreditCard : w.accent === 'pink' ? Smartphone : Banknote;
                  return (
                    <div
                      key={w.id}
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
                            setConfirmAction({
                              title: `Reset saldo ${w.name} ke Rp 0?`,
                              description: 'Saldo dompet ini akan disesuaikan menjadi Rp 0.',
                              confirmLabel: 'Setujui',
                              onConfirm: async () => {
                                try {
                                  await updateWalletBalanceApi(w.id, 0);
                                  setWallets((prev) =>
                                    prev.map((item) => (item.id === w.id ? { ...item, balance: 0 } : item))
                                  );
                                  setConfirmAction(null);
                                  setSaveNotif(`Saldo ${w.name} berhasil disesuaikan!`);
                                } catch (err: unknown) {
                                  setConfirmAction(null);
                                  setErrorNotif(err instanceof Error ? err.message : 'Gagal menyesuaikan saldo.');
                                }
                              },
                            });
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
              <div className="relative rounded-3xl bg-white p-5 sm:p-6 border-2 border-[#B8E0F6] shadow-sm space-y-4 overflow-hidden">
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
                            onClick={() =>
                              setConfirmAction({
                                title: `Setor Rp 100.000 ke ${g.name}?`,
                                description: 'Tabunganmu akan bertambah Rp 100.000.',
                                confirmLabel: 'Setujui',
                                onConfirm: () => {
                                  setGoals((prev: typeof INITIAL_GOALS) =>
                                    prev.map((item) =>
                                      item.id === g.id ? { ...item, current: item.current + 100000 } : item
                                    )
                                  );
                                  setConfirmAction(null);
                                  setSaveNotif(`Berhasil setor ke ${g.name}!`);
                                },
                              })
                            }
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

              <div className="rounded-3xl bg-white p-5 sm:p-6 border-2 border-[#FFB7D5]/80 shadow-sm space-y-4">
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
                              onConfirm: () => {
                                setDebts((prev) =>
                                  prev.map((item) => (item.id === d.id ? { ...item, paid: !item.paid } : item))
                                );
                                setConfirmAction(null);
                                setSaveNotif('Status utang/piutang diperbarui!');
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
            onClick={() => setModalOpen(true)}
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

      {/* Reusable Cute Confirm Action Modal */}
      {confirmAction && (
        <ConfirmActionModal
          title={confirmAction.title}
          description={confirmAction.description}
          confirmLabel={confirmAction.confirmLabel}
          onConfirm={confirmAction.onConfirm}
          onCancel={() => setConfirmAction(null)}
        />
      )}

      {/* Kawaii Success / Undo Popup */}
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

      {/* Kawaii Error Popup Modal */}
      {errorNotif && (
        <ErrorPopupModal
          message={errorNotif}
          onClose={() => setErrorNotif(null)}
        />
      )}

      {/* Tambah Target Tabungan Modal */}
      {goalModalOpen && (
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
              setConfirmAction({
                title: `Simpan target "${newGoalName.trim()}"?`,
                description: `Target dana: ${formatRupiah(target)}`,
                confirmLabel: 'Setujui',
                onConfirm: () => {
                  setGoals((prev: typeof INITIAL_GOALS) => [
                    ...prev,
                    {
                      id: 'g-' + Date.now(),
                      name: newGoalName.trim(),
                      target,
                      current: Math.max(0, current),
                    },
                  ]);
                  setNewGoalName('');
                  setNewGoalTarget('');
                  setNewGoalCurrent('0');
                  setGoalModalOpen(false);
                  setConfirmAction(null);
                  setSaveNotif('Target tabungan berhasil ditambahkan!');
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
      {debtModalOpen && (
        <div
          onClick={() => setDebtModalOpen(false)}
          className="fixed inset-0 z-40 bg-slate-900/35 flex items-end sm:items-center justify-center p-3 sm:p-4"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => {
              e.preventDefault();
              const amt = parseNominal(debtAmount);
              if (!debtPerson.trim() || !amt || amt <= 0) {
                setErrorNotif('Masukkan nama pihak dan nominal yang valid ya!');
                return;
              }
              setConfirmAction({
                title: `Simpan catatan ${debtKind === 'debt' ? 'Utang' : 'Piutang'}?`,
                description: `${debtPerson.trim()} — ${formatRupiah(amt)}`,
                confirmLabel: 'Setujui',
                onConfirm: () => {
                  setDebts((prev) => [
                    ...prev,
                    {
                      id: 'd-' + Date.now(),
                      person: debtPerson.trim(),
                      amount: amt,
                      kind: debtKind,
                      paid: false,
                      dueDate: debtDueDate,
                    },
                  ]);
                  setDebtPerson('');
                  setDebtAmount('');
                  setDebtNote('');
                  setDebtModalOpen(false);
                  setConfirmAction(null);
                  setSaveNotif('Catatan utang/piutang berhasil disimpan!');
                },
              });
            }}
            className="relative bg-white w-full max-w-md max-h-[90vh] overflow-y-auto rounded-3xl p-4 sm:p-6 shadow-xl border-2 border-[#FFB7D5] space-y-3.5 animate-[fadeInUp_0.25s_ease-out]"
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
                <select
                  value={debtWalletId}
                  onChange={(e) => setDebtWalletId(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs font-medium text-[#1E3A5F]"
                >
                  <option value="">Tanpa Dompet</option>
                  {wallets.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name}
                    </option>
                  ))}
                </select>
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
      {addWalletOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/35 flex items-center justify-center p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const bal = parseInt(newWalletBalance || '0', 10);
              try {
                await createWalletApi(newWalletName, bal);
                const accents: Array<'sky' | 'pink' | 'slate'> = ['sky', 'pink', 'slate'];
                setWallets((prev) => [
                  ...prev,
                  {
                    id: 'w-' + Date.now(),
                    name: newWalletName.trim(),
                    balance: bal,
                    accent: accents[prev.length % accents.length],
                  },
                ]);
                setNewWalletName('');
                setNewWalletBalance('0');
                setAddWalletOpen(false);
                setSaveNotif('Dompet baru berhasil ditambahkan!');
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
      {profileModalOpen && (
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
                  <p className="text-[11px] text-slate-400">Profil & Dompet • v1.0.0</p>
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
              onClick={() => {
                localStorage.setItem(
                  'catatku_profile',
                  JSON.stringify({
                    fullName: profileName || user?.displayName || '',
                    phone: profilePhone,
                    email: user?.email || '',
                  })
                );
                setProfileModalOpen(false);
                setSaveNotif('Profil & dompet berhasil diperbarui!');
              }}
              className="w-full py-2.5 rounded-2xl bg-pink-300 hover:bg-pink-400 text-white font-bold text-xs transition border-b-2 border-pink-400"
            >
              Simpan Perubahan
            </button>
          </div>
        </div>
      )}

      <UpdateCheckerModal />

      {/* Cute Welcome User Popup (with Cat, Flowers, Heart & Iced Matcha) */}
      {welcomeOpen && (
        <WelcomeUserModal
          userName={profileName || user?.displayName || 'Kakak'}
          onClose={() => setWelcomeOpen(false)}
        />
      )}

      {/* Interactive Onboarding Tutorial Modal */}
      {!welcomeOpen && tutorialOpen && (
        <TutorialModal
          onClose={() => {
            localStorage.setItem('catatku_tutorial_done', 'true');
            setTutorialOpen(false);
          }}
        />
      )}

      {/* Cute Notification Popup Modal */}
      {notifModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/30 flex items-center justify-center p-4">
          <div className="relative bg-white w-full max-w-xs rounded-3xl p-6 border-2 border-[#B8E0F6] shadow-xl text-center animate-[fadeInUp_0.25s_ease-out] overflow-hidden">
            <svg className="absolute -top-2 -left-3 w-20 opacity-80 pointer-events-none" viewBox="0 0 140 80">
              <path d="M35 64h70a18 18 0 004-35.5A24 24 0 0062 20a20 20 0 00-31 15A16 16 0 0035 64z" fill="#E0F2FE" stroke="#7DD3FC" strokeWidth="3" strokeLinejoin="round" />
            </svg>
            <svg className="absolute -top-2 -right-3 w-20 opacity-80 pointer-events-none" viewBox="0 0 140 80">
              <path d="M35 64h70a18 18 0 004-35.5A24 24 0 0062 20a20 20 0 00-31 15A16 16 0 0035 64z" fill="#FCE7F3" stroke="#F9A8D4" strokeWidth="3" strokeLinejoin="round" />
            </svg>

            <div className="w-16 h-16 mx-auto rounded-full bg-[#EBF5FF] border-2 border-[#1E3A5F] p-1 flex items-center justify-center relative z-10">
              <CatAvatarSvg />
            </div>

            <h4 className="font-extrabold text-[#1E3A5F] text-base mt-3">Pengingat & Notifikasi</h4>
            <p className="text-[11px] text-slate-500 mt-1">
              Atur pengingat harian sekali sehari di luar aplikasi:
            </p>

            <div className="mt-3 space-y-2 text-left">
              <label className="flex items-center justify-between p-2.5 rounded-2xl bg-[#EBF5FF]/70 border border-[#B8E0F6] text-[11px] font-semibold text-[#1E3A5F]">
                <span>Ringkasan Pagi ({morningTime})</span>
                <input
                  type="checkbox"
                  checked={morningNotifEnabled}
                  onChange={(e) => setMorningNotifEnabled(e.target.checked)}
                  className="w-4 h-4 accent-sky-400"
                />
              </label>
              {morningNotifEnabled && (
                <div className="flex items-center justify-between px-3 py-1.5 rounded-xl bg-slate-50 text-[11px]">
                  <span className="text-slate-500">Jam Pagi</span>
                  <input
                    type="time"
                    value={morningTime}
                    onChange={(e) => setMorningTime(e.target.value)}
                    className="px-2 py-0.5 rounded-lg border border-slate-200 bg-white text-[11px]"
                  />
                </div>
              )}
              <label className="flex items-center justify-between p-2.5 rounded-2xl bg-[#FFF0F6]/70 border border-[#FFB7D5] text-[11px] font-semibold text-[#1E3A5F]">
                <span>Pengingat Catat Harian</span>
                <input
                  type="checkbox"
                  checked={dailyNotifEnabled}
                  onChange={(e) => setDailyNotifEnabled(e.target.checked)}
                  className="w-4 h-4 accent-pink-400"
                />
              </label>
              <label className="flex items-center justify-between p-2.5 rounded-2xl bg-[#FFF9E6] border border-amber-200 text-[11px] font-semibold text-[#1E3A5F]">
                <span>Target & Jatuh Tempo</span>
                <input
                  type="checkbox"
                  checked={dueNotifEnabled}
                  onChange={(e) => setDueNotifEnabled(e.target.checked)}
                  className="w-4 h-4 accent-amber-400"
                />
              </label>
            </div>

            <button
              type="button"
              onClick={() => {
                const name = profileName || user?.displayName || 'Kak';
                const totalPiutang = debts
                  .filter((d) => d.kind === 'receivable' && !d.paid)
                  .reduce((a, b) => a + b.amount, 0);
                setConfirmAction({
                  title: 'Kirim Tes Notif Sekarang?',
                  description: `Halo ${name}, pengeluaran hari ini ${formatRupiah(totalExpense)}, sisa saldo kamu ${formatRupiah(totalBalance)}, dan piutang aktif ${formatRupiah(totalPiutang)}.`,
                  confirmLabel: 'Setujui',
                  onConfirm: async () => {
                    setConfirmAction(null);
                    const res = await requestNotificationPermission();
                    if (res.granted) {
                      const body = `Halo ${name}, pengeluaran hari ini ${formatRupiah(totalExpense)}, sisa saldo kamu ${formatRupiah(totalBalance)}, dan piutang aktif ${formatRupiah(totalPiutang)}.`;
                      const sent = await sendTestNotification('Catatanku ID — Ringkasan', body);
                      if (sent) {
                        setSaveNotif('Tes notifikasi berhasil dikirim!');
                      } else {
                        setErrorNotif('Gagal mengirim tes notifikasi.');
                      }
                    } else {
                      setErrorNotif(res.error || 'Izin notifikasi belum aktif.');
                    }
                  },
                });
              }}
              className="mt-3 w-full py-2 rounded-2xl bg-[#FFF9E6] hover:bg-amber-100 text-[#1E3A5F] border border-amber-200 font-bold text-[11px] transition"
            >
              Kirim Tes Notif Sekarang
            </button>

            <div className="grid grid-cols-2 gap-2.5 mt-3">
              <button
                type="button"
                onClick={() => setNotifModalOpen(false)}
                className="py-2.5 rounded-2xl bg-[#EBF5FF] hover:bg-sky-200 text-[#1E3A5F] font-bold text-xs transition border border-[#B8E0F6]"
              >
                Tutup
              </button>
              <button
                type="button"
                onClick={handleEnablePush}
                className="py-2.5 rounded-2xl bg-pink-300 hover:bg-pink-400 active:scale-[0.99] text-white font-bold text-xs transition border-b-2 border-pink-400"
              >
                Aktifkan Push
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Cute Cloud & Cat Logout Confirmation Modal */}
      {logoutModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/30 flex items-center justify-center p-4">
          <div className="relative bg-white w-full max-w-xs rounded-3xl p-6 border-2 border-sky-100 shadow-xl text-center animate-[fadeInUp_0.25s_ease-out] overflow-hidden">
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
                onClick={() => {
                  setLogoutModalOpen(false);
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
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/35 flex items-end sm:items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <form
            onSubmit={handleSubmitModal}
            className="relative bg-white w-full max-w-md max-h-[90vh] overflow-y-auto rounded-3xl p-4 sm:p-6 shadow-xl border-2 border-[#B8E0F6] space-y-3.5 animate-[fadeInUp_0.25s_ease-out]"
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
                <h4 className="font-extrabold text-[#1E3A5F] text-base">Catat Transaksi</h4>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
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
                  <select
                    value={txWalletId}
                    onChange={(e) => setTxWalletId(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs font-medium text-[#1E3A5F]"
                  >
                    {wallets.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#EBF5FF] border border-[#B8E0F6] text-[11px] font-semibold text-[#1E3A5F]">
                <span>Hari: {formatHariTanggal(txDate)}</span>
              </div>
            </div>

            {txType === 'transfer' && (
              <div>
                <label className="block text-[11px] font-bold text-slate-500 mb-1">Tujuan Transfer</label>
                <select
                  value={txToWalletId}
                  onChange={(e) => setTxToWalletId(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs font-medium text-[#1E3A5F]"
                >
                  {wallets.map((w) => (
                    <option key={w.id} value={w.id}>
                      Ke: {w.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Tombol Aksi */}
            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="py-3 rounded-2xl bg-sky-300 hover:bg-sky-400 active:scale-[0.99] text-white font-bold text-xs transition border-b-2 border-sky-400"
              >
                Batal
              </button>
              <button
                type="submit"
                className="py-3 rounded-2xl bg-pink-300 hover:bg-pink-400 active:scale-[0.99] text-white font-bold text-xs transition border-b-2 border-pink-400"
              >
                Simpan Transaksi
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

export default App;
