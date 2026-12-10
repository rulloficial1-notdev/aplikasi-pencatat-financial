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
const PENDING_SYNC_STORAGE_PREFIX = 'catatku_pending_sync_v1_';
const REMOTE_SYNC_TIMEOUT_MS = 5000;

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
  } catch {
    return false;
  }

  try {
    // Keep legacy keys mirrored for backward compatibility with other components if any
    localStorage.setItem('catatku_wallets_v2', JSON.stringify(state.wallets));
    localStorage.setItem('catatku_transactions_v2', JSON.stringify(state.transactions));
    localStorage.setItem('catatku_budgets_v3', JSON.stringify(state.budgets));
    localStorage.setItem('catatku_goals_v3', JSON.stringify(state.goals));
    localStorage.setItem('catatku_debts_v3', JSON.stringify(state.debts));
  } catch {
    // The scoped snapshot above remains available after reload.
  }

  return true;
}

function getPendingSyncKey(userId: string): string {
  return `${PENDING_SYNC_STORAGE_PREFIX}${userId}`;
}

function hasPendingFinanceSync(userId: string): boolean {
  try {
    return localStorage.getItem(getPendingSyncKey(userId)) === '1';
  } catch {
    return false;
  }
}

function markPendingFinanceSync(userId: string): void {
  try {
    localStorage.setItem(getPendingSyncKey(userId), '1');
  } catch {
    // The scoped snapshot is already stored locally; hydration can retry from it.
  }
}

function clearPendingFinanceSync(userId: string): void {
  try {
    localStorage.removeItem(getPendingSyncKey(userId));
  } catch {
    // A stale pending marker is safe; the next hydration will retry.
  }
}

async function withRemoteTimeout<T>(promise: Promise<T>, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timeout = setTimeout(() => {
      reject(new Error(`${label} melewati batas waktu.`));
    }, REMOTE_SYNC_TIMEOUT_MS);

    promise.then(
      (value) => {
        clearTimeout(timeout);
        resolve(value);
      },
      (err: unknown) => {
        clearTimeout(timeout);
        reject(err);
      },
    );
  });
}

function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefinedDeep(item)) as T;
  }
  if (value && typeof value === 'object') {
    const cleaned: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (val !== undefined) {
        cleaned[key] = stripUndefinedDeep(val);
      }
    }
    return cleaned as T;
  }
  return value;
}

function toFirestoreSnapshot(state: UserFinanceSnapshot): UserFinanceSnapshot {
  return stripUndefinedDeep(state);
}

async function pushFinanceSnapshotToRemote(
  userId: string,
  state: UserFinanceSnapshot,
  apiOperation?: () => Promise<unknown>,
): Promise<boolean> {
  const remoteWrites: Promise<unknown>[] = [];

  if (apiClient.isConfigured()) {
    remoteWrites.push(
      withRemoteTimeout(
        Promise.resolve().then(() =>
          apiOperation ? apiOperation() : apiClient.saveFinanceState(state),
        ),
        'Sinkronisasi API pencatatan',
      ),
    );
  }

  remoteWrites.push(
    withRemoteTimeout(
      Promise.resolve().then(() =>
        setDoc(doc(db, 'user_finance', userId), toFirestoreSnapshot(state)),
      ),
      'Sinkronisasi Firestore pencatatan',
    ),
  );

  const results = await Promise.allSettled(remoteWrites);
  for (const result of results) {
    if (result.status === 'rejected') {
      console.warn('[CatatankuSync] Remote sync failed:', result.reason);
    }
  }
  return results.every((result) => result.status === 'fulfilled');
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
  const pendingSync = hasPendingFinanceSync(userId);

  if (apiClient.isConfigured()) {
    try {
      const res = await withRemoteTimeout(apiClient.getFinanceState(), 'Memuat API pencatatan');
      if (res) {
        apiSnap = normalizeSnapshot(res);
      }
    } catch (err: unknown) {
      remoteError =
        err instanceof Error ? err.message : 'Gagal memuat data pencatatan dari server API.';
    }
  }

  try {
    const docSnap = await withRemoteTimeout(
      getDoc(doc(db, 'user_finance', userId)),
      'Memuat Firestore pencatatan',
    );
    if (docSnap.exists()) {
      firestoreSnap = normalizeSnapshot(docSnap.data());
    }
  } catch {
    remoteError ??= 'Gagal memuat sinkronisasi cloud. Menampilkan data terakhir di perangkat.';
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

  // Retry locally persisted changes when remote data is empty, older, or unavailable.
  if (
    (localHasRealData || pendingSync) &&
    (!bestRemote || winner.updatedAt > bestRemote.updatedAt)
  ) {
    const remoteSynced = await pushFinanceSnapshotToRemote(userId, winner);
    if (remoteSynced) {
      clearPendingFinanceSync(userId);
    } else {
      markPendingFinanceSync(userId);
      remoteError ??= 'Pencatatan tersimpan lokal dan akan disinkronkan ulang.';
    }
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

  // Write locally first. Remote Firestore/API outages must never discard a user's entry.
  const localSaved = saveLocalFinanceSnapshot(userId, nextState);
  if (!localSaved) {
    throw new Error('Gagal menyimpan pencatatan ke penyimpanan perangkat (memori penuh).');
  }

  if (userId) {
    markPendingFinanceSync(userId);
    const remoteSynced = await pushFinanceSnapshotToRemote(userId, nextState, apiOperation);
    if (remoteSynced) {
      clearPendingFinanceSync(userId);
    } else {
      markPendingFinanceSync(userId);
    }
  }

  return nextState;
}
