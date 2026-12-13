import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  onSnapshot,
  setDoc,
} from 'firebase/firestore';
import { db } from './firebase';
import { apiClient, type RemoteFinanceState } from './apiClient';
import {
  INITIAL_BUDGETS,
  INITIAL_DEBTS,
  INITIAL_GOALS,
  INITIAL_TRANSACTIONS,
  INITIAL_WALLETS,
} from '../data/initialData';
import type {
  Budget,
  CustomCategoriesConfig,
  DebtItem,
  QuickTemplate,
  RecurringRule,
  SavingsGoal,
  Transaction,
  Wallet,
} from '../types/finance';

export type UserFinanceSnapshot = RemoteFinanceState;

const SCOPED_STORAGE_PREFIX = 'catatku_finance_state_v4_';
const PENDING_SYNC_STORAGE_PREFIX = 'catatku_pending_sync_v1_';
const LAST_HYDRATED_PREFIX = 'catatku_last_hydrated_v1_';
const REMOTE_SYNC_TIMEOUT_MS = 5000;
const REMOTE_WRITE_DEBOUNCE_MS = 3000; // Gabung perubahan cepat dalam 3 detik jadi 1x write
const HYDRATE_CACHE_TTL_MS = 15 * 1000; // 15 detik dedup; sinkronisasi real-time antar perangkat via onSnapshot

interface QueuedRemoteWrite {
  userId: string;
  state: UserFinanceSnapshot;
  apiOperation?: () => Promise<unknown>;
}

let queuedRemoteWrite: QueuedRemoteWrite | null = null;
let remoteWriteTimer: ReturnType<typeof setTimeout> | null = null;
let flushListenersAttached = false;

function getLastHydratedKey(userId: string): string {
  return `${LAST_HYDRATED_PREFIX}${userId}`;
}

function markHydratedNow(userId: string): void {
  try {
    localStorage.setItem(getLastHydratedKey(userId), String(Date.now()));
  } catch {
    // Ignore
  }
}

function wasHydratedRecently(userId: string): boolean {
  try {
    const ts = Number(localStorage.getItem(getLastHydratedKey(userId)) || '0');
    return ts > 0 && Date.now() - ts < HYDRATE_CACHE_TTL_MS;
  } catch {
    return false;
  }
}

export async function flushPendingFinanceWrite(): Promise<void> {
  await flushQueuedRemoteWrite();
}

async function flushQueuedRemoteWrite(): Promise<void> {
  if (remoteWriteTimer !== null) {
    clearTimeout(remoteWriteTimer);
    remoteWriteTimer = null;
  }
  const job = queuedRemoteWrite;
  if (!job) return;
  queuedRemoteWrite = null;

  const remoteSynced = await pushFinanceSnapshotToRemote(job.userId, job.state, job.apiOperation);
  if (remoteSynced) {
    clearPendingFinanceSync(job.userId);
    markHydratedNow(job.userId);
  } else {
    markPendingFinanceSync(job.userId);
  }
}

function ensureFlushListeners(): void {
  if (flushListenersAttached || typeof window === 'undefined') return;
  flushListenersAttached = true;

  const triggerFlush = () => {
    if (queuedRemoteWrite) {
      void flushQueuedRemoteWrite();
    }
  };

  window.addEventListener('pagehide', triggerFlush);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      triggerFlush();
    }
  });
}

export function createEmptyFinanceSnapshot(): UserFinanceSnapshot {
  return {
    wallets: INITIAL_WALLETS.map((w) => ({ ...w })),
    transactions: [...INITIAL_TRANSACTIONS],
    budgets: [...INITIAL_BUDGETS],
    goals: [...INITIAL_GOALS],
    debts: [...INITIAL_DEBTS],
    recurring: [],
    updatedAt: 0,
  };
}

export { applyTransactionToWallets, mergeFinanceSnapshots } from './financeMath';
import { mergeFinanceSnapshots } from './financeMath';

export function hasMeaningfulFinanceData(state: UserFinanceSnapshot | null | undefined): boolean {
  if (!state) return false;
  if (
    state.transactions.length > 0 ||
    state.budgets.length > 0 ||
    state.goals.length > 0 ||
    state.debts.length > 0 ||
    (Array.isArray(state.recurring) && state.recurring.length > 0)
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
  const rawCats = obj.customCategories;
  const customCategories: CustomCategoriesConfig | undefined =
    rawCats && typeof rawCats === 'object'
      ? {
          expense: Array.isArray(rawCats.expense)
            ? rawCats.expense.filter((c): c is string => typeof c === 'string')
            : [],
          income: Array.isArray(rawCats.income)
            ? rawCats.income.filter((c): c is string => typeof c === 'string')
            : [],
        }
      : undefined;
  const quickTemplates: QuickTemplate[] | undefined = Array.isArray(obj.quickTemplates)
    ? (obj.quickTemplates as QuickTemplate[])
    : undefined;
  const deletedIds: Record<string, number> | undefined =
    obj.deletedIds && typeof obj.deletedIds === 'object'
      ? (obj.deletedIds as Record<string, number>)
      : undefined;

  return {
    wallets:
      Array.isArray(obj.wallets) && obj.wallets.length > 0 ? (obj.wallets as Wallet[]) : base.wallets,
    transactions: Array.isArray(obj.transactions) ? (obj.transactions as Transaction[]) : [],
    budgets: Array.isArray(obj.budgets) ? (obj.budgets as Budget[]) : [],
    goals: Array.isArray(obj.goals) ? (obj.goals as SavingsGoal[]) : [],
    debts: Array.isArray(obj.debts) ? (obj.debts as DebtItem[]) : [],
    recurring: Array.isArray(obj.recurring) ? (obj.recurring as RecurringRule[]) : [],
    ...(customCategories ? { customCategories } : {}),
    ...(quickTemplates ? { quickTemplates } : {}),
    ...(deletedIds ? { deletedIds } : {}),
    ...(obj.uiPreferences && typeof obj.uiPreferences === 'object'
      ? { uiPreferences: obj.uiPreferences }
      : {}),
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

export function estimateSnapshotBytes(state: Omit<UserFinanceSnapshot, 'updatedAt'> | UserFinanceSnapshot): number {
  try {
    const json = JSON.stringify(state);
    return typeof TextEncoder !== 'undefined' ? new TextEncoder().encode(json).length : json.length;
  } catch {
    return 0;
  }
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
    // Keep legacy keys mirrored for backward compatibility without duplicating heavy base64 receipt images
    const lightweightTx = state.transactions.map(({ receiptImage: _img, ...rest }) => rest);
    localStorage.setItem('catatku_wallets_v2', JSON.stringify(state.wallets));
    localStorage.setItem('catatku_transactions_v2', JSON.stringify(lightweightTx));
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

const syncedReceiptMap = new Map<string, string>();

function toFirestoreSnapshot(state: UserFinanceSnapshot): UserFinanceSnapshot {
  // Pisahkan receiptImage ke subkoleksi user_finance/{uid}/receipts/{txId} agar dokumen utama bebas limit 1 MiB
  const lightweightTxs = state.transactions.map(({ receiptImage: _img, ...rest }) => rest);
  return stripUndefinedDeep({
    ...state,
    transactions: lightweightTxs,
  });
}

async function syncReceiptsSubcollection(userId: string, state: UserFinanceSnapshot): Promise<void> {
  const withReceipts = state.transactions.filter(
    (tx) => typeof tx.receiptImage === 'string' && tx.receiptImage.startsWith('data:image/'),
  );
  const ops: Promise<unknown>[] = [];

  for (const tx of withReceipts) {
    const cacheKey = `${userId}:${tx.id}`;
    const img = tx.receiptImage as string;
    if (syncedReceiptMap.get(cacheKey) === img) continue;
    ops.push(
      setDoc(doc(db, 'user_finance', userId, 'receipts', tx.id), {
        dataUrl: img,
        updatedAt: Date.now(),
      })
        .then(() => {
          syncedReceiptMap.set(cacheKey, img);
        })
        .catch(() => {}),
    );
  }

  if (state.deletedIds) {
    for (const delId of Object.keys(state.deletedIds)) {
      const cacheKey = `${userId}:${delId}`;
      if (syncedReceiptMap.has(cacheKey)) {
        syncedReceiptMap.delete(cacheKey);
        ops.push(deleteDoc(doc(db, 'user_finance', userId, 'receipts', delId)).catch(() => {}));
      }
    }
  }

  if (ops.length > 0) {
    await Promise.allSettled(ops);
  }
}

async function hydrateReceiptsIntoSnapshot(
  userId: string,
  snap: UserFinanceSnapshot,
): Promise<UserFinanceSnapshot> {
  try {
    const receiptCol = collection(db, 'user_finance', userId, 'receipts');
    const querySnap = await withRemoteTimeout(getDocs(receiptCol), 'Memuat foto struk');
    if (querySnap.empty) return snap;
    const byId = new Map<string, string>();
    querySnap.forEach((docSnap) => {
      const data = docSnap.data() as { dataUrl?: unknown };
      if (typeof data?.dataUrl === 'string' && data.dataUrl.startsWith('data:image/')) {
        byId.set(docSnap.id, data.dataUrl);
        syncedReceiptMap.set(`${userId}:${docSnap.id}`, data.dataUrl);
      }
    });
    if (byId.size === 0) return snap;
    return {
      ...snap,
      transactions: snap.transactions.map((tx) => {
        if (tx.receiptImage) return tx;
        const remoteImg = byId.get(tx.id);
        return remoteImg ? { ...tx, receiptImage: remoteImg } : tx;
      }),
    };
  } catch {
    return snap;
  }
}

export async function wipeUserAccountCloudData(userId: string): Promise<void> {
  try {
    const receiptsSnap = await getDocs(collection(db, 'user_finance', userId, 'receipts')).catch(
      () => null,
    );
    if (receiptsSnap && !receiptsSnap.empty) {
      await Promise.allSettled(receiptsSnap.docs.map((d) => deleteDoc(d.ref)));
    }
  } catch {
    // Ignore subcollection cleanup failure
  }
  await Promise.allSettled([
    deleteDoc(doc(db, 'user_finance', userId)),
    deleteDoc(doc(db, 'users', userId)),
  ]);
  try {
    localStorage.removeItem(getScopedStorageKey(userId));
    clearPendingFinanceSync(userId);
    localStorage.removeItem(getLastHydratedKey(userId));
  } catch {
    // Ignore
  }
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

  remoteWrites.push(syncReceiptsSubcollection(userId, state));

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
  options?: { force?: boolean },
): Promise<{ snapshot: UserFinanceSnapshot; warning?: string }> {
  if (options?.force && userId && queuedRemoteWrite?.userId === userId) {
    await flushQueuedRemoteWrite();
  }

  const localSnap = loadLocalFinanceSnapshot(userId);
  if (!userId) {
    return { snapshot: localSnap };
  }

  const pendingSync = hasPendingFinanceSync(userId);
  const localHasRealData = hasMeaningfulFinanceData(localSnap);

  // Hemat kuota baca ekstrem (1 user = 1 request/15d): pakai cache lokal kecuali dipaksa refresh
  if (!options?.force && !pendingSync && wasHydratedRecently(userId)) {
    return { snapshot: localSnap };
  }

  let apiSnap: UserFinanceSnapshot | null = null;
  let firestoreSnap: UserFinanceSnapshot | null = null;
  let remoteError: string | undefined;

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
    const financeRef = doc(db, 'user_finance', userId);
    const docSnap = await withRemoteTimeout(
      getDocFromServer(financeRef).catch(() => getDoc(financeRef)),
      'Memuat Firestore pencatatan',
    );
    if (docSnap.exists()) {
      firestoreSnap = await hydrateReceiptsIntoSnapshot(userId, normalizeSnapshot(docSnap.data()));
    }
  } catch {
    remoteError ??= 'Gagal memuat sinkronisasi cloud. Menampilkan data terakhir di perangkat.';
  }

  const bestRemote = pickNewerSnapshot(apiSnap, firestoreSnap);
  const remoteHasRealData = hasMeaningfulFinanceData(bestRemote);

  // Never let an empty/stale local cache overwrite real remote records,
  // and merge offline local changes with remote data instead of blind overwrite.
  let winner: UserFinanceSnapshot;
  let mergedConflict = false;
  if (pendingSync && localHasRealData && bestRemote && remoteHasRealData) {
    winner = mergeFinanceSnapshots(localSnap, bestRemote);
    mergedConflict = true;
  } else if (bestRemote && (remoteHasRealData || bestRemote.updatedAt >= localSnap.updatedAt)) {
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

  // Retry locally persisted changes when remote data is empty, older, merged, or unavailable.
  if (
    mergedConflict ||
    ((localHasRealData || pendingSync) &&
      (!bestRemote || winner.updatedAt > bestRemote.updatedAt))
  ) {
    const remoteSynced = await pushFinanceSnapshotToRemote(userId, winner);
    if (remoteSynced) {
      clearPendingFinanceSync(userId);
      markHydratedNow(userId);
    } else {
      markPendingFinanceSync(userId);
      remoteError ??= 'Pencatatan tersimpan lokal dan akan disinkronkan ulang.';
    }
  } else if (!remoteError) {
    markHydratedNow(userId);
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
    ensureFlushListeners();

    // Gabungkan beberapa pencatatan cepat dalam 2,5 detik menjadi 1 request write ke cloud
    // sehingga kuota backend/Firestore jauh lebih hemat saat dipakai banyak pengguna.
    queuedRemoteWrite = {
      userId,
      state: nextState,
      // Jika sudah ada beberapa mutasi berturut-turut, sinkronkan state penuh agar tidak ketinggalan
      apiOperation: queuedRemoteWrite ? undefined : apiOperation,
    };

    if (remoteWriteTimer !== null) {
      clearTimeout(remoteWriteTimer);
    }
    remoteWriteTimer = setTimeout(() => {
      void flushQueuedRemoteWrite();
    }, REMOTE_WRITE_DEBOUNCE_MS);
  }

  return nextState;
}

export function subscribeFinanceSnapshot(
  userId: string | null,
  onRemoteUpdate: (snapshot: UserFinanceSnapshot) => void,
): () => void {
  if (!userId) return () => {};
  const financeDoc = doc(db, 'user_finance', userId);
  return onSnapshot(
    financeDoc,
    (snap) => {
      if (!snap.exists()) return;
      // Jangan timpa mutasi lokal yang sedang mengantre untuk dikirim ke cloud
      if (queuedRemoteWrite?.userId === userId || hasPendingFinanceSync(userId)) return;
      const remoteRaw = normalizeSnapshot(snap.data());
      const local = loadLocalFinanceSnapshot(userId);
      if (remoteRaw.updatedAt > local.updatedAt) {
        // Pertahankan receiptImage lokal yang sudah ada di memori + muat struk baru bila perlu
        const localReceipts = new Map<string, string>();
        for (const tx of local.transactions) {
          if (tx.receiptImage) localReceipts.set(tx.id, tx.receiptImage);
        }
        const mergedWithLocalReceipts: UserFinanceSnapshot = {
          ...remoteRaw,
          transactions: remoteRaw.transactions.map((tx) =>
            tx.receiptImage || !localReceipts.has(tx.id)
              ? tx
              : { ...tx, receiptImage: localReceipts.get(tx.id) },
          ),
        };
        saveLocalFinanceSnapshot(userId, mergedWithLocalReceipts);
        markHydratedNow(userId);
        onRemoteUpdate(mergedWithLocalReceipts);
        void hydrateReceiptsIntoSnapshot(userId, mergedWithLocalReceipts).then((fullSnap) => {
          if (fullSnap !== mergedWithLocalReceipts) {
            saveLocalFinanceSnapshot(userId, fullSnap);
            onRemoteUpdate(fullSnap);
          }
        });
      }
    },
    () => {
      // Abaikan error listener sementara (offline)
    },
  );
}
