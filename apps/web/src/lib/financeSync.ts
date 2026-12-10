import { doc, getDoc, setDoc } from 'firebase/firestore';
import { db } from './firebase';
import { apiClient, type RemoteFinanceState } from './apiClient';
import {
  INITIAL_BUDGETS,
  INITIAL_DEBTS,
  INITIAL_GOALS,
  INITIAL_TRANSACTIONS,
  INITIAL_WALLETS,
} from '../data/initialData';
import type { Budget, DebtItem, SavingsGoal, Transaction, Wallet } from '../types/finance';

export type UserFinanceSnapshot = RemoteFinanceState;

const SCOPED_STORAGE_PREFIX = 'catatku_finance_state_v4_';

export function createEmptyFinanceSnapshot(): UserFinanceSnapshot {
  return {
    wallets: INITIAL_WALLETS.map((w) => ({ ...w })),
    transactions: [...INITIAL_TRANSACTIONS],
    budgets: [...INITIAL_BUDGETS],
    goals: [...INITIAL_GOALS],
    debts: [...INITIAL_DEBTS],
    updatedAt: 0,
  };
}

export function applyTransactionToWallets(
  wallets: Wallet[],
  tx: Transaction,
  reverse = false,
): Wallet[] {
  const sign = reverse ? -1 : 1;
  return wallets.map((w) => {
    if (tx.type === 'income' && w.id === tx.walletId) {
      return { ...w, balance: w.balance + sign * tx.amount };
    }
    if (tx.type === 'expense' && w.id === tx.walletId) {
      return { ...w, balance: w.balance - sign * tx.amount };
    }
    if (tx.type === 'transfer') {
      if (w.id === tx.walletId) {
        return { ...w, balance: w.balance - sign * tx.amount };
      }
      if (tx.toWalletId && w.id === tx.toWalletId) {
        return { ...w, balance: w.balance + sign * tx.amount };
      }
    }
    return w;
  });
}

export function hasMeaningfulFinanceData(state: UserFinanceSnapshot | null | undefined): boolean {
  if (!state) return false;
  if (
    state.transactions.length > 0 ||
    state.budgets.length > 0 ||
    state.goals.length > 0 ||
    state.debts.length > 0
  ) {
    return true;
  }
  if (state.wallets.length !== INITIAL_WALLETS.length) return true;
  return state.wallets.some((w, idx) => {
    const base = INITIAL_WALLETS[idx];
    return !base || w.balance !== 0 || w.name !== base.name || w.id !== base.id;
  });
}

function normalizeSnapshot(raw: unknown): UserFinanceSnapshot {
  const base = createEmptyFinanceSnapshot();
  if (!raw || typeof raw !== 'object') return base;
  const obj = raw as Partial<UserFinanceSnapshot>;
  return {
    wallets:
      Array.isArray(obj.wallets) && obj.wallets.length > 0 ? (obj.wallets as Wallet[]) : base.wallets,
    transactions: Array.isArray(obj.transactions) ? (obj.transactions as Transaction[]) : [],
    budgets: Array.isArray(obj.budgets) ? (obj.budgets as Budget[]) : [],
    goals: Array.isArray(obj.goals) ? (obj.goals as SavingsGoal[]) : [],
    debts: Array.isArray(obj.debts) ? (obj.debts as DebtItem[]) : [],
    updatedAt: typeof obj.updatedAt === 'number' && Number.isFinite(obj.updatedAt) ? obj.updatedAt : 0,
  };
}

function getScopedStorageKey(userId: string | null): string {
  return `${SCOPED_STORAGE_PREFIX}${userId || 'guest'}`;
}

function readLegacySnapshot(): UserFinanceSnapshot | null {
  try {
    const wRaw = localStorage.getItem('catatku_wallets_v2');
    const tRaw = localStorage.getItem('catatku_transactions_v2');
    const bRaw = localStorage.getItem('catatku_budgets_v3');
    const gRaw = localStorage.getItem('catatku_goals_v3');
    const dRaw = localStorage.getItem('catatku_debts_v3');
    if (!wRaw && !tRaw && !bRaw && !gRaw && !dRaw) return null;

    const candidate = normalizeSnapshot({
      wallets: wRaw ? JSON.parse(wRaw) : undefined,
      transactions: tRaw ? JSON.parse(tRaw) : undefined,
      budgets: bRaw ? JSON.parse(bRaw) : undefined,
      goals: gRaw ? JSON.parse(gRaw) : undefined,
      debts: dRaw ? JSON.parse(dRaw) : undefined,
      updatedAt: 1,
    });
    return hasMeaningfulFinanceData(candidate) ? candidate : null;
  } catch {
    return null;
  }
}

export function loadLocalFinanceSnapshot(userId: string | null): UserFinanceSnapshot {
  try {
    const raw = localStorage.getItem(getScopedStorageKey(userId));
    if (raw) {
      return normalizeSnapshot(JSON.parse(raw));
    }
    const legacy = readLegacySnapshot();
    if (legacy) {
      return legacy;
    }
  } catch {
    // Ignore corrupt localStorage
  }
  return createEmptyFinanceSnapshot();
}

export function saveLocalFinanceSnapshot(
  userId: string | null,
  state: UserFinanceSnapshot,
): boolean {
  try {
    localStorage.setItem(getScopedStorageKey(userId), JSON.stringify(state));
    // Keep legacy keys mirrored for backward compatibility with other components if any
    localStorage.setItem('catatku_wallets_v2', JSON.stringify(state.wallets));
    localStorage.setItem('catatku_transactions_v2', JSON.stringify(state.transactions));
    localStorage.setItem('catatku_budgets_v3', JSON.stringify(state.budgets));
    localStorage.setItem('catatku_goals_v3', JSON.stringify(state.goals));
    localStorage.setItem('catatku_debts_v3', JSON.stringify(state.debts));
    return true;
  } catch {
    return false;
  }
}

function pickNewerSnapshot(
  a: UserFinanceSnapshot | null,
  b: UserFinanceSnapshot | null,
): UserFinanceSnapshot | null {
  if (!a) return b;
  if (!b) return a;
  const aHasData = hasMeaningfulFinanceData(a);
  const bHasData = hasMeaningfulFinanceData(b);
  if (aHasData && !bHasData && a.updatedAt >= b.updatedAt) return a;
  if (bHasData && !aHasData && b.updatedAt >= a.updatedAt) return b;
  if (b.updatedAt > a.updatedAt) return b;
  if (a.updatedAt > b.updatedAt) return a;
  return bHasData ? b : a;
}

export async function hydrateFinanceSnapshot(
  userId: string | null,
): Promise<{ snapshot: UserFinanceSnapshot; warning?: string }> {
  const localSnap = loadLocalFinanceSnapshot(userId);
  if (!userId) {
    return { snapshot: localSnap };
  }

  let apiSnap: UserFinanceSnapshot | null = null;
  let firestoreSnap: UserFinanceSnapshot | null = null;
  let remoteError: string | undefined;

  if (apiClient.isConfigured()) {
    try {
      const res = await apiClient.getFinanceState();
      if (res) {
        apiSnap = normalizeSnapshot(res);
      }
    } catch (err: unknown) {
      remoteError =
        err instanceof Error ? err.message : 'Gagal memuat data pencatatan dari server API.';
    }
  }

  try {
    const docSnap = await getDoc(doc(db, 'user_finance', userId));
    if (docSnap.exists()) {
      firestoreSnap = normalizeSnapshot(docSnap.data());
    }
  } catch {
    if (!apiClient.isConfigured()) {
      remoteError = 'Gagal memuat sinkronisasi cloud. Menampilkan data terakhir di perangkat.';
    }
  }

  const bestRemote = pickNewerSnapshot(apiSnap, firestoreSnap);
  const localHasRealData = hasMeaningfulFinanceData(localSnap);
  const remoteHasRealData = hasMeaningfulFinanceData(bestRemote);

  // Never let an empty/stale local cache overwrite real remote records!
  let winner: UserFinanceSnapshot;
  if (bestRemote && (remoteHasRealData || bestRemote.updatedAt >= localSnap.updatedAt)) {
    if (localHasRealData && localSnap.updatedAt > bestRemote.updatedAt) {
      winner = localSnap;
    } else {
      winner = bestRemote;
    }
  } else if (localHasRealData) {
    winner = localSnap;
  } else {
    winner = bestRemote || localSnap;
  }

  saveLocalFinanceSnapshot(userId, winner);

  // If local had genuinely newer unsynced data while remote was empty/older, push it safely
  if (
    localHasRealData &&
    (!bestRemote || winner.updatedAt > bestRemote.updatedAt)
  ) {
    if (apiClient.isConfigured()) {
      apiClient.saveFinanceState(winner).catch(() => {});
    }
    setDoc(doc(db, 'user_finance', userId), winner).catch(() => {});
  }

  return { snapshot: winner, warning: remoteError };
}

export async function persistFinanceSnapshot(
  userId: string | null,
  nextStateInput: Omit<UserFinanceSnapshot, 'updatedAt'>,
  apiOperation?: () => Promise<unknown>,
): Promise<UserFinanceSnapshot> {
  const nextState: UserFinanceSnapshot = {
    ...nextStateInput,
    updatedAt: Date.now(),
  };

  if (userId) {
    // 1. If Go/Rust API URL is configured, wait for API success BEFORE considering it saved
    if (apiClient.isConfigured()) {
      if (apiOperation) {
        await apiOperation();
      } else {
        await apiClient.saveFinanceState(nextState);
      }
    }

    // 2. Persist to Firestore for cross-reload & cross-device durability
    try {
      await setDoc(doc(db, 'user_finance', userId), nextState);
    } catch {
      if (!apiClient.isConfigured()) {
        throw new Error(
          'Gagal menyimpan pencatatan ke penyimpanan cloud. Periksa koneksi internet lalu coba lagi.',
        );
      }
    }
  }

  // 3. Persist locally only after remote persistence succeeds (or directly in guest mode)
  const localSaved = saveLocalFinanceSnapshot(userId, nextState);
  if (!localSaved && !userId) {
    throw new Error('Gagal menyimpan pencatatan ke penyimpanan perangkat (memori penuh).');
  }

  return nextState;
}
