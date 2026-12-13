import type {
  Budget,
  ContributionLogEntry,
  CustomCategoriesConfig,
  DebtItem,
  QuickTemplate,
  RecurringFrequency,
  RecurringRule,
  SavingsGoal,
  Transaction,
  TransactionType,
  UiPreferencesConfig,
  Wallet,
} from '../types/finance';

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

export function getMonthKey(isoDate: string): string {
  if (!isoDate || isoDate.length < 7) return '';
  return isoDate.slice(0, 7);
}

export function getCurrentMonthKey(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function getPreviousMonthKey(now = new Date()): string {
  const d = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  return getCurrentMonthKey(d);
}

export function filterTransactionsByPeriod(
  transactions: Transaction[],
  monthKey: string | 'all',
): Transaction[] {
  if (!monthKey || monthKey === 'all') return transactions;
  return transactions.filter((t) => getMonthKey(t.date) === monthKey);
}

export function filterTransactionsByDateRange(
  transactions: Transaction[],
  startDate?: string,
  endDate?: string,
): Transaction[] {
  const cleanStart = (startDate || '').trim().slice(0, 10);
  const cleanEnd = (endDate || '').trim().slice(0, 10);
  if (!cleanStart && !cleanEnd) return transactions;
  const [minDate, maxDate] =
    cleanStart && cleanEnd && cleanStart > cleanEnd
      ? [cleanEnd, cleanStart]
      : [cleanStart, cleanEnd];
  return transactions.filter((tx) => {
    const day = (tx.date || '').slice(0, 10);
    if (!day) return false;
    if (minDate && day < minDate) return false;
    if (maxDate && day > maxDate) return false;
    return true;
  });
}

export function computeMonthlyBudgetSpend(
  transactions: Transaction[],
  category: string,
  monthKey = getCurrentMonthKey(),
): number {
  return transactions
    .filter(
      (t) =>
        t.type === 'expense' &&
        t.category === category &&
        getMonthKey(t.date) === monthKey,
    )
    .reduce((sum, t) => sum + t.amount, 0);
}

export function computeMonthlyCashflowSeries(
  transactions: Transaction[],
  monthsCount = 6,
  now = new Date(),
): Array<{ monthKey: string; label: string; income: number; expense: number }> {
  const result: Array<{ monthKey: string; label: string; income: number; expense: number }> = [];
  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

  for (let i = monthsCount - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = getCurrentMonthKey(d);
    const label = monthNames[d.getMonth()] || key;
    let income = 0;
    let expense = 0;
    for (const tx of transactions) {
      if (getMonthKey(tx.date) !== key) continue;
      if (tx.type === 'income') income += tx.amount;
      else if (tx.type === 'expense') expense += tx.amount;
    }
    result.push({ monthKey: key, label, income, expense });
  }
  return result;
}

export function getDebtRemainingAmount(debt: DebtItem): number {
  if (debt.paid) return 0;
  const paidAmt = typeof debt.paidAmount === 'number' && debt.paidAmount > 0 ? debt.paidAmount : 0;
  return Math.max(0, debt.amount - paidAmt);
}

export function applyPartialDebtPayment(debt: DebtItem, payAmount: number): DebtItem {
  const safePay = Math.max(0, Math.round(payAmount));
  const currentPaid = typeof debt.paidAmount === 'number' && debt.paidAmount > 0 ? debt.paidAmount : 0;
  const nextPaidAmount = Math.min(debt.amount, currentPaid + safePay);
  return {
    ...debt,
    paidAmount: nextPaidAmount,
    paid: nextPaidAmount >= debt.amount,
  };
}

export function filterTransactions(
  transactions: Transaction[],
  criteria: {
    query?: string;
    type?: TransactionType | 'all';
    walletId?: string | 'all';
    monthKey?: string | 'all';
    tag?: string | 'all';
  },
): Transaction[] {
  const q = (criteria.query || '').trim().toLowerCase();
  const targetTag = (criteria.tag || '').trim().toLowerCase();
  return transactions.filter((tx) => {
    if (criteria.type && criteria.type !== 'all' && tx.type !== criteria.type) return false;
    if (
      criteria.walletId &&
      criteria.walletId !== 'all' &&
      tx.walletId !== criteria.walletId &&
      tx.toWalletId !== criteria.walletId
    ) {
      return false;
    }
    if (criteria.monthKey && criteria.monthKey !== 'all' && getMonthKey(tx.date) !== criteria.monthKey) {
      return false;
    }
    if (targetTag && targetTag !== 'all') {
      const txTags = (tx.tags || []).map((t) => t.toLowerCase());
      if (!txTags.includes(targetTag)) return false;
    }
    if (q) {
      const hay = `${tx.title} ${tx.category} ${tx.note || ''} ${(tx.tags || []).join(' ')}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

export function validateBudgetUsage(budget: Budget, spent: number): {
  percent: number;
  status: 'safe' | 'warning' | 'over';
} {
  const pct = budget.limit > 0 ? Math.round((spent / budget.limit) * 100) : 0;
  if (spent > budget.limit) return { percent: pct, status: 'over' };
  if (pct >= 80) return { percent: pct, status: 'warning' };
  return { percent: pct, status: 'safe' };
}

export function maskMoneyDisplay(formatted: string, hidden: boolean): string {
  return hidden ? 'Rp ••••••' : formatted;
}

export function validateBackupPayload(raw: unknown): {
  wallets: Wallet[];
  transactions: Transaction[];
  budgets: Budget[];
  goals: Array<{ id: string; name: string; target: number; current: number }>;
  debts: DebtItem[];
  recurring: RecurringRule[];
} | null {
  if (!raw || typeof raw !== 'object') return null;
  const root = raw as Record<string, unknown>;
  const data =
    root.data && typeof root.data === 'object' ? (root.data as Record<string, unknown>) : root;

  if (!Array.isArray(data.wallets) || !Array.isArray(data.transactions)) {
    return null;
  }

  const wallets: Wallet[] = data.wallets
    .filter(
      (w): w is Wallet =>
        Boolean(w && typeof w === 'object' && typeof (w as Wallet).id === 'string' && typeof (w as Wallet).name === 'string'),
    )
    .map((w) => ({
      id: w.id,
      name: w.name.trim() || 'Dompet',
      balance: Number.isFinite(Number(w.balance)) ? Number(w.balance) : 0,
      accent: w.accent === 'pink' || w.accent === 'slate' ? w.accent : 'sky',
      ...(w.locked ? { locked: true } : {}),
    }));

  if (wallets.length === 0) return null;

  const transactions: Transaction[] = data.transactions
    .filter(
      (t): t is Transaction =>
        Boolean(
          t &&
            typeof t === 'object' &&
            typeof (t as Transaction).id === 'string' &&
            typeof (t as Transaction).amount === 'number',
        ),
    )
    .map((t) => ({
      id: t.id,
      title: String(t.title || t.category || 'Transaksi'),
      amount: Math.max(0, Number(t.amount) || 0),
      type: t.type === 'income' || t.type === 'transfer' ? t.type : 'expense',
      category: String(t.category || 'Lainnya'),
      walletId: String(t.walletId || wallets[0].id),
      ...(t.toWalletId ? { toWalletId: String(t.toWalletId) } : {}),
      date: String(t.date || new Date().toISOString().slice(0, 10)),
      ...(t.note ? { note: String(t.note) } : {}),
      ...(Array.isArray(t.tags)
        ? {
            tags: t.tags
              .filter((tag): tag is string => typeof tag === 'string' && tag.trim().length > 0)
              .map((tag) => tag.trim().replace(/^#/, '').slice(0, 24))
              .slice(0, 6),
          }
        : {}),
      ...(typeof t.receiptImage === 'string' && t.receiptImage.startsWith('data:image/')
        ? { receiptImage: t.receiptImage }
        : {}),
    }));

  const budgets: Budget[] = Array.isArray(data.budgets)
    ? data.budgets
        .filter((b): b is Budget => Boolean(b && typeof b === 'object' && typeof (b as Budget).category === 'string'))
        .map((b) => ({
          id: String(b.id || 'b-' + Date.now()),
          category: String(b.category),
          limit: Math.max(0, Number(b.limit) || 0),
          accent: b.accent === 'pink' ? 'pink' : 'sky',
        }))
    : [];

  const goals: SavingsGoal[] = Array.isArray(data.goals)
    ? data.goals
        .filter((g): g is SavingsGoal =>
          Boolean(g && typeof g === 'object' && typeof (g as { name?: unknown }).name === 'string'),
        )
        .map((g) => ({
          id: String(g.id || 'g-' + Date.now()),
          name: String(g.name),
          target: Math.max(1, Number(g.target) || 1),
          current: Math.max(0, Number(g.current) || 0),
          ...(Array.isArray(g.history) ? { history: g.history as ContributionLogEntry[] } : {}),
        }))
    : [];

  const debts: DebtItem[] = Array.isArray(data.debts)
    ? data.debts
        .filter((d): d is DebtItem => Boolean(d && typeof d === 'object' && typeof (d as DebtItem).person === 'string'))
        .map((d) => ({
          id: String(d.id || 'd-' + Date.now()),
          person: String(d.person),
          amount: Math.max(0, Number(d.amount) || 0),
          kind: d.kind === 'receivable' ? 'receivable' : 'debt',
          paid: Boolean(d.paid),
          dueDate: String(d.dueDate || ''),
          ...(typeof d.paidAmount === 'number' ? { paidAmount: Math.max(0, d.paidAmount) } : {}),
          ...(d.note ? { note: String(d.note) } : {}),
          ...(d.walletId ? { walletId: String(d.walletId) } : {}),
          ...(Array.isArray(d.history) ? { history: d.history as ContributionLogEntry[] } : {}),
        }))
    : [];

  const recurring: RecurringRule[] = Array.isArray(data.recurring)
    ? data.recurring
        .filter((r): r is RecurringRule =>
          Boolean(r && typeof r === 'object' && typeof (r as RecurringRule).title === 'string'),
        )
        .map((r) => ({
          id: String(r.id || 'rec-' + Date.now()),
          title: String(r.title),
          amount: Math.max(1, Number(r.amount) || 1),
          type: r.type === 'income' ? 'income' : 'expense',
          category: String(r.category || 'Lainnya'),
          walletId: String(r.walletId || wallets[0].id),
          frequency:
            r.frequency === 'daily' ||
            r.frequency === 'weekly' ||
            r.frequency === 'yearly'
              ? r.frequency
              : 'monthly',
          nextRunDate: String(r.nextRunDate || new Date().toISOString().slice(0, 10)),
          active: r.active !== false,
          ...(r.note ? { note: String(r.note) } : {}),
          ...(r.lastRunDate ? { lastRunDate: String(r.lastRunDate) } : {}),
        }))
    : [];

  return { wallets, transactions, budgets, goals, debts, recurring };
}

export function advanceRecurringDate(isoDate: string, frequency: RecurringFrequency): string {
  const parts = isoDate.split('-').map((n) => parseInt(n, 10));
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) {
    return isoDate;
  }
  const [y, m, d] = parts;
  const pad = (n: number) => String(n).padStart(2, '0');
  const format = (dt: Date) =>
    `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(dt.getUTCDate())}`;

  if (frequency === 'daily') {
    const dt = new Date(Date.UTC(y, m - 1, d + 1));
    return format(dt);
  }
  if (frequency === 'weekly') {
    const dt = new Date(Date.UTC(y, m - 1, d + 7));
    return format(dt);
  }
  if (frequency === 'yearly') {
    const targetYear = y + 1;
    const lastDay = new Date(Date.UTC(targetYear, m, 0)).getUTCDate();
    return format(new Date(Date.UTC(targetYear, m - 1, Math.min(d, lastDay))));
  }
  // monthly: clamp day-of-month to end of target month (e.g., Jan 31 -> Feb 28/29)
  const targetMonthIndex = m; // m is 1-based, so Date.UTC(y, m, 1) is next month
  const temp = new Date(Date.UTC(y, targetMonthIndex, 1));
  const ty = temp.getUTCFullYear();
  const tm = temp.getUTCMonth();
  const lastDay = new Date(Date.UTC(ty, tm + 1, 0)).getUTCDate();
  return format(new Date(Date.UTC(ty, tm, Math.min(d, lastDay))));
}

export function processDueRecurringRules(
  state: {
    wallets: Wallet[];
    transactions: Transaction[];
    recurring: RecurringRule[];
  },
  todayIso: string,
): {
  wallets: Wallet[];
  transactions: Transaction[];
  recurring: RecurringRule[];
  generatedCount: number;
} {
  if (!todayIso || state.recurring.length === 0) {
    return { ...state, generatedCount: 0 };
  }

  let nextWallets = state.wallets;
  const generatedTxs: Transaction[] = [];
  let generatedCount = 0;

  const nextRules = state.recurring.map((rule) => {
    if (!rule.active || !rule.nextRunDate || rule.nextRunDate > todayIso) {
      return rule;
    }

    let cursorDate = rule.nextRunDate;
    let lastRun = rule.lastRunDate;
    let guard = 0;

    while (cursorDate <= todayIso && guard < 12) {
      const txId = `t-rec-${rule.id}-${cursorDate}`;
      const alreadyExists =
        state.transactions.some((t) => t.id === txId) ||
        generatedTxs.some((t) => t.id === txId);
      if (!alreadyExists) {
        const tx: Transaction = {
          id: txId,
          title: rule.title,
          amount: rule.amount,
          type: rule.type,
          category: rule.category,
          walletId: nextWallets.some((w) => w.id === rule.walletId)
            ? rule.walletId
            : nextWallets[0]?.id || rule.walletId,
          date: cursorDate,
          note: rule.note ? `${rule.note} (Rutin)` : 'Transaksi rutin otomatis',
        };
        nextWallets = applyTransactionToWallets(nextWallets, tx, false);
        generatedTxs.push(tx);
        generatedCount += 1;
      }
      lastRun = cursorDate;
      cursorDate = advanceRecurringDate(cursorDate, rule.frequency);
      guard += 1;
    }

    return {
      ...rule,
      nextRunDate: cursorDate,
      ...(lastRun ? { lastRunDate: lastRun } : {}),
    };
  });

  if (generatedCount === 0) {
    return { ...state, generatedCount: 0 };
  }

  const nextTransactions = [...generatedTxs.reverse(), ...state.transactions].sort((a, b) =>
    b.date.localeCompare(a.date),
  );

  return {
    wallets: nextWallets,
    transactions: nextTransactions,
    recurring: nextRules,
    generatedCount,
  };
}

export interface FinanceSnapshotData {
  wallets: Wallet[];
  transactions: Transaction[];
  budgets: Budget[];
  goals: SavingsGoal[];
  debts: DebtItem[];
  recurring?: RecurringRule[];
  customCategories?: CustomCategoriesConfig;
  quickTemplates?: QuickTemplate[];
  deletedIds?: Record<string, number>;
  uiPreferences?: UiPreferencesConfig;
  updatedAt: number;
}

function mergeListById<T extends { id: string }>(
  preferred: T[],
  secondary: T[],
  tombstones?: Record<string, number>,
  secondaryUpdatedAt = 0,
): T[] {
  const seen = new Set(preferred.map((item) => item.id));
  const extras = secondary.filter((item) => {
    if (seen.has(item.id)) return false;
    const deletedAt = tombstones?.[item.id];
    if (typeof deletedAt === 'number' && deletedAt >= secondaryUpdatedAt) {
      return false;
    }
    return true;
  });
  return [...preferred, ...extras].filter((item) => {
    const deletedAt = tombstones?.[item.id];
    return typeof deletedAt !== 'number' || deletedAt < secondaryUpdatedAt;
  });
}

function mergeTombstones(
  a?: Record<string, number>,
  b?: Record<string, number>,
  now = Date.now(),
): Record<string, number> {
  const maxAgeMs = 30 * 24 * 60 * 60 * 1000;
  const out: Record<string, number> = {};
  for (const src of [a, b]) {
    if (!src) continue;
    for (const [id, ts] of Object.entries(src)) {
      if (typeof ts === 'number' && Number.isFinite(ts) && now - ts <= maxAgeMs) {
        out[id] = Math.max(out[id] || 0, ts);
      }
    }
  }
  return out;
}

/**
 * Menggabungkan perubahan offline lokal dengan snapshot cloud (mendukung tombstone deletedIds).
 */
export function mergeFinanceSnapshots(
  localSnap: FinanceSnapshotData,
  remoteSnap: FinanceSnapshotData,
): FinanceSnapshotData {
  const now = Date.now();
  const localIsNewer = localSnap.updatedAt >= remoteSnap.updatedAt;
  const newer = localIsNewer ? localSnap : remoteSnap;
  const older = localIsNewer ? remoteSnap : localSnap;
  const tombstones = mergeTombstones(localSnap.deletedIds, remoteSnap.deletedIds, now);

  const newerTxFiltered = newer.transactions.filter((t) => {
    const delAt = tombstones[t.id];
    return typeof delAt !== 'number' || delAt <= newer.updatedAt;
  });
  const newerTxIds = new Set(newerTxFiltered.map((t) => t.id));
  const olderOnlyTxs = older.transactions.filter((t) => {
    if (newerTxIds.has(t.id)) return false;
    const delAt = tombstones[t.id];
    return typeof delAt !== 'number';
  });

  let mergedWallets = mergeListById(newer.wallets, older.wallets, tombstones, older.updatedAt);
  for (const extraTx of olderOnlyTxs) {
    mergedWallets = applyTransactionToWallets(mergedWallets, extraTx, false);
  }

  const mergedTransactions = [...newerTxFiltered, ...olderOnlyTxs]
    .filter((t) => typeof tombstones[t.id] !== 'number')
    .sort((a, b) => (b.date || '').localeCompare(a.date || ''));

  const mergedCustomCategories: CustomCategoriesConfig | undefined =
    newer.customCategories || older.customCategories
      ? {
          expense: Array.from(
            new Set([
              ...(newer.customCategories?.expense || []),
              ...(older.customCategories?.expense || []),
            ]),
          ),
          income: Array.from(
            new Set([
              ...(newer.customCategories?.income || []),
              ...(older.customCategories?.income || []),
            ]),
          ),
        }
      : undefined;

  const mergedTemplates =
    newer.quickTemplates || older.quickTemplates
      ? mergeListById(
          newer.quickTemplates || [],
          older.quickTemplates || [],
          tombstones,
          older.updatedAt,
        )
      : undefined;

  return {
    wallets: mergedWallets,
    transactions: mergedTransactions,
    budgets: mergeListById(newer.budgets, older.budgets, tombstones, older.updatedAt),
    goals: mergeListById(newer.goals, older.goals, tombstones, older.updatedAt),
    debts: mergeListById(newer.debts, older.debts, tombstones, older.updatedAt),
    recurring: mergeListById(newer.recurring || [], older.recurring || [], tombstones, older.updatedAt),
    ...(mergedCustomCategories ? { customCategories: mergedCustomCategories } : {}),
    ...(mergedTemplates ? { quickTemplates: mergedTemplates } : {}),
    ...(Object.keys(tombstones).length > 0 ? { deletedIds: tombstones } : {}),
    ...(newer.uiPreferences || older.uiPreferences
      ? { uiPreferences: newer.uiPreferences || older.uiPreferences }
      : {}),
    updatedAt: Math.max(localSnap.updatedAt, remoteSnap.updatedAt, now),
  };
}

export type NotificationRouteTarget =
  | 'home'
  | 'transactions'
  | 'budget'
  | 'recurring'
  | 'reports'
  | 'wallets'
  | 'goals'
  | 'debts'
  | 'inbox'
  | 'security'
  | 'add_transaction';

const VALID_ROUTE_TARGETS = new Set<NotificationRouteTarget>([
  'home',
  'transactions',
  'budget',
  'recurring',
  'reports',
  'wallets',
  'goals',
  'debts',
  'inbox',
  'security',
  'add_transaction',
]);

export function resolveNotificationRoute(input: {
  routeTarget?: unknown;
  id?: number;
  title?: string;
  body?: string;
}): NotificationRouteTarget {
  if (
    typeof input.routeTarget === 'string' &&
    VALID_ROUTE_TARGETS.has(input.routeTarget as NotificationRouteTarget)
  ) {
    return input.routeTarget as NotificationRouteTarget;
  }

  const id = typeof input.id === 'number' ? input.id : -1;
  if (id >= 201 && id <= 203) return 'add_transaction';
  if (id === 901) return 'home';
  if (id >= 3000 && id < 3500) return 'transactions';
  if (id >= 3500 && id < 4000) return 'wallets';
  if (id >= 4000 && id < 4500) return 'budget';
  if (id >= 4500 && id < 5000) return 'goals';
  if ((id >= 5000 && id < 5500) || (id >= 7000 && id < 7500)) return 'debts';
  if ((id >= 5500 && id < 6000) || (id >= 7500 && id < 8000)) return 'recurring';
  if (id >= 6000 && id < 6500) return 'reports';
  if (id >= 6500 && id < 7000) return 'security';
  if (id >= 9000 && id < 9500) return 'inbox';

  const haystack = `${input.title || ''} ${input.body || ''}`.toLowerCase();
  if (/(utang|piutang|jatuh tempo|cicil|lunas)/.test(haystack)) return 'debts';
  if (/(target tabungan|wishlist|tabungan)/.test(haystack)) return 'goals';
  if (/(anggaran|budget|batas belanja)/.test(haystack)) return 'budget';
  if (/(dompet|saldo|transfer)/.test(haystack)) return 'wallets';
  if (/(transaksi rutin|berulang|jadwal rutin)/.test(haystack)) return 'recurring';
  if (/(ekspor|laporan|pdf|excel|xlsx|csv|backup|impor)/.test(haystack)) return 'reports';
  if (/(pin|keamanan|profil|biometrik)/.test(haystack)) return 'security';
  if (/(kotak masuk|admin|pengumuman|balasan|pesan baru|saran)/.test(haystack)) return 'inbox';
  if (/(transaksi|catat)/.test(haystack)) return 'transactions';
  return 'home';
}

export interface MonthlyInsightSummary {
  thisMonthExpense: number;
  lastMonthExpense: number;
  expenseDeltaPercent: number | null;
  topCategory: { category: string; amount: number } | null;
  remainingDaysInMonth: number;
  dailySafeSpend: number;
}

export function computeMonthlyInsights(
  transactions: Transaction[],
  totalBalance = 0,
  now = new Date(),
): MonthlyInsightSummary {
  const thisMonth = getCurrentMonthKey(now);
  const lastMonth = getPreviousMonthKey(now);

  let thisMonthExpense = 0;
  let lastMonthExpense = 0;
  const byCategory: Record<string, number> = {};

  for (const tx of transactions) {
    if (tx.type !== 'expense') continue;
    const mk = getMonthKey(tx.date);
    if (mk === thisMonth) {
      thisMonthExpense += tx.amount;
      byCategory[tx.category] = (byCategory[tx.category] || 0) + tx.amount;
    } else if (mk === lastMonth) {
      lastMonthExpense += tx.amount;
    }
  }

  const topEntry = Object.entries(byCategory).sort((a, b) => b[1] - a[1])[0];
  const expenseDeltaPercent =
    lastMonthExpense > 0
      ? Math.round(((thisMonthExpense - lastMonthExpense) / lastMonthExpense) * 100)
      : null;

  const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const remainingDaysInMonth = Math.max(1, daysInMonth - now.getDate() + 1);
  const dailySafeSpend = Math.max(0, Math.round(totalBalance / remainingDaysInMonth));

  return {
    thisMonthExpense,
    lastMonthExpense,
    expenseDeltaPercent,
    topCategory: topEntry ? { category: topEntry[0], amount: topEntry[1] } : null,
    remainingDaysInMonth,
    dailySafeSpend,
  };
}

export type ForeignCurrencyCode = 'USD' | 'SGD' | 'MYR' | 'JPY' | 'EUR';

export const FOREIGN_CURRENCY_RATES: Record<ForeignCurrencyCode, { label: string; defaultRate: number }> = {
  USD: { label: 'US Dollar ($)', defaultRate: 16200 },
  SGD: { label: 'Singapore Dollar (S$)', defaultRate: 12050 },
  MYR: { label: 'Ringgit Malaysia (RM)', defaultRate: 3650 },
  JPY: { label: 'Yen Jepang (¥)', defaultRate: 108 },
  EUR: { label: 'Euro (€)', defaultRate: 17500 },
};

export function convertForeignToIdr(foreignAmount: number, rateIdr: number): number {
  if (!Number.isFinite(foreignAmount) || !Number.isFinite(rateIdr) || foreignAmount <= 0 || rateIdr <= 0) {
    return 0;
  }
  return Math.round(foreignAmount * rateIdr);
}

export function computeSplitBill(
  totalAmount: number,
  participantCount: number,
): { sharePerPerson: number; receivableTotal: number } {
  const safeTotal = Math.max(0, Math.round(totalAmount));
  const count = Math.max(2, Math.floor(participantCount || 2));
  const sharePerPerson = Math.round(safeTotal / count);
  const receivableTotal = Math.max(0, safeTotal - sharePerPerson);
  return { sharePerPerson, receivableTotal };
}

/**
 * Parser aritmetika aman (tanpa eval) untuk kalkulator cepat seperti "50000+15000*2" atau "75000/3".
 */
export function evaluateQuickCalculator(expression: string): number | null {
  let cleaned = expression
    .replace(/x/gi, '*')
    .replace(/:/g, '/')
    .replace(/\s+/g, '');
  // Dukung pemisah ribuan format Indonesia (mis. 15.000 atau 1.500.000) tanpa merusak desimal seperti 1.5
  while (/\d\.\d{3}(?!\d)/.test(cleaned)) {
    cleaned = cleaned.replace(/(\d)\.(\d{3})(?!\d)/g, '$1$2');
  }
  cleaned = cleaned.replace(/,/g, '.');
  if (!cleaned || !/^[0-9+\-*/().]+$/.test(cleaned)) return null;

  let pos = 0;

  function parseExpression(): number | null {
    let val = parseTerm();
    if (val === null) return null;
    while (pos < cleaned.length) {
      const op = cleaned[pos];
      if (op !== '+' && op !== '-') break;
      pos++;
      const rhs = parseTerm();
      if (rhs === null) return null;
      val = op === '+' ? val + rhs : val - rhs;
    }
    return val;
  }

  function parseTerm(): number | null {
    let val = parseFactor();
    if (val === null) return null;
    while (pos < cleaned.length) {
      const op = cleaned[pos];
      if (op !== '*' && op !== '/') break;
      pos++;
      const rhs = parseFactor();
      if (rhs === null) return null;
      if (op === '/' && rhs === 0) return null;
      val = op === '*' ? val * rhs : val / rhs;
    }
    return val;
  }

  function parseFactor(): number | null {
    if (cleaned[pos] === '+') {
      pos++;
      return parseFactor();
    }
    if (cleaned[pos] === '-') {
      pos++;
      const inner = parseFactor();
      return inner === null ? null : -inner;
    }
    if (cleaned[pos] === '(') {
      pos++;
      const inner = parseExpression();
      if (inner === null || cleaned[pos] !== ')') return null;
      pos++;
      return inner;
    }
    const start = pos;
    let sawDot = false;
    while (pos < cleaned.length && (/[0-9]/.test(cleaned[pos]) || cleaned[pos] === '.')) {
      if (cleaned[pos] === '.') {
        if (sawDot) return null;
        sawDot = true;
      }
      pos++;
    }
    if (pos === start) return null;
    const num = Number(cleaned.slice(start, pos));
    return Number.isFinite(num) ? num : null;
  }

  const res = parseExpression();
  if (res === null || pos !== cleaned.length || !Number.isFinite(res) || res < 0) return null;
  return Math.round(res);
}

/**
 * Menghitung saldo dompet harian yang tidak terkunci; bila semua terkunci, kembalikan total semua saldo.
 */
export function computeUnlockedBalance(wallets: Wallet[]): {
  unlockedBalance: number;
  lockedBalance: number;
  hasLocked: boolean;
} {
  let unlockedBalance = 0;
  let lockedBalance = 0;
  let hasLocked = false;
  for (const w of wallets) {
    if (w.locked) {
      hasLocked = true;
      lockedBalance += w.balance;
    } else {
      unlockedBalance += w.balance;
    }
  }
  return {
    unlockedBalance: hasLocked ? unlockedBalance : lockedBalance + unlockedBalance,
    lockedBalance,
    hasLocked,
  };
}

/**
 * Menghitung persentase tabungan bersih dari pemasukan dan pengeluaran periode.
 */
export function computeSavingsRate(income: number, expense: number): number | null {
  if (!Number.isFinite(income) || income <= 0) return null;
  return Math.round(((income - Math.max(0, expense)) / income) * 100);
}

export interface DailyCalendarSummary {
  date: string;
  income: number;
  expense: number;
  count: number;
}

/**
 * Ringkasan pemasukan & pengeluaran per tanggal dalam 1 bulan (YYYY-MM) untuk Kalender Keuangan.
 */
export function computeDailyCalendarMap(
  transactions: Transaction[],
  monthKey: string,
): Record<string, DailyCalendarSummary> {
  const out: Record<string, DailyCalendarSummary> = {};
  for (const tx of transactions) {
    if (getMonthKey(tx.date) !== monthKey) continue;
    const dayKey = tx.date.slice(0, 10);
    if (!out[dayKey]) {
      out[dayKey] = { date: dayKey, income: 0, expense: 0, count: 0 };
    }
    out[dayKey].count += 1;
    if (tx.type === 'income') out[dayKey].income += tx.amount;
    else if (tx.type === 'expense') out[dayKey].expense += tx.amount;
  }
  return out;
}

export interface KawaiiBadgeItem {
  id: string;
  title: string;
  description: string;
  unlocked: boolean;
}

export interface StreakAndBadgeSummary {
  currentStreak: number;
  longestStreak: number;
  activeDaysCount: number;
  badges: KawaiiBadgeItem[];
}

function shiftIsoDate(isoDate: string, deltaDays: number): string {
  const dt = new Date(`${isoDate.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(dt.getTime())) return isoDate;
  dt.setUTCDate(dt.getUTCDate() + deltaDays);
  return dt.toISOString().slice(0, 10);
}

/**
 * Menghitung streak harian pencatatan dan daftar lencana kawaii yang sudah terbuka.
 */
export function computeStreakAndBadges(
  transactions: Transaction[],
  budgets: Budget[],
  goals: SavingsGoal[],
  todayIso = new Date().toISOString().slice(0, 10),
): StreakAndBadgeSummary {
  const uniqueDays = Array.from(
    new Set(
      transactions
        .map((t) => (typeof t.date === 'string' ? t.date.slice(0, 10) : ''))
        .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)),
    ),
  ).sort();
  const daySet = new Set(uniqueDays);

  let currentStreak = 0;
  let cursor = daySet.has(todayIso) ? todayIso : shiftIsoDate(todayIso, -1);
  if (daySet.has(cursor)) {
    while (daySet.has(cursor)) {
      currentStreak += 1;
      cursor = shiftIsoDate(cursor, -1);
    }
  }

  let longestStreak = 0;
  let run = 0;
  let prevDay = '';
  for (const d of uniqueDays) {
    if (prevDay && shiftIsoDate(prevDay, 1) === d) {
      run += 1;
    } else {
      run = 1;
    }
    if (run > longestStreak) longestStreak = run;
    prevDay = d;
  }

  const currentMonth = todayIso.slice(0, 7);
  const allBudgetsSafe =
    budgets.length > 0 &&
    budgets.every((b) => computeMonthlyBudgetSpend(transactions, b.category, currentMonth) <= b.limit);
  const hasGoalCompleted = goals.some((g) => g.target > 0 && g.current >= g.target);

  const badges: KawaiiBadgeItem[] = [
    {
      id: 'first-note',
      title: 'Langkah Pertama',
      description: 'Mencatat minimal 1 transaksi',
      unlocked: transactions.length >= 1,
    },
    {
      id: 'streak-3',
      title: 'Kucing Rajin 3 Hari',
      description: 'Mencatat 3 hari berturut-turut',
      unlocked: longestStreak >= 3,
    },
    {
      id: 'streak-7',
      title: 'Master Streak 7 Hari',
      description: 'Mencatat 7 hari tanpa putus',
      unlocked: longestStreak >= 7,
    },
    {
      id: 'budget-guardian',
      title: 'Penjaga Anggaran',
      description: 'Semua anggaran bulan ini aman',
      unlocked: allBudgetsSafe,
    },
    {
      id: 'goal-achiever',
      title: 'Target Tercapai!',
      description: 'Minimal 1 target tabungan 100%',
      unlocked: hasGoalCompleted,
    },
    {
      id: 'collector-25',
      title: 'Kolektor 25 Catatan',
      description: 'Sudah menyimpan 25+ transaksi',
      unlocked: transactions.length >= 25,
    },
  ];

  return {
    currentStreak,
    longestStreak,
    activeDaysCount: uniqueDays.length,
    badges,
  };
}

export interface ParsedBankDraft {
  id?: string;
  title: string;
  amount: number;
  type: 'expense' | 'income';
  category: string;
  channel: string;
  rawText: string;
}

/**
 * Mengurai teks notifikasi mutasi bank / e-wallet / QRIS Indonesia menjadi draf transaksi otomatis.
 */
export function parseBankNotificationText(title: string, body: string): ParsedBankDraft | null {
  const combined = `${title} ${body}`.replace(/\s+/g, ' ').trim();
  if (!combined) return null;
  if (/(otp|kode rahasia|pin |verifikasi|promo|diskon|cashback s\.d|voucher)/i.test(combined)) {
    return null;
  }

  const amountMatches = combined.match(/(?:rp\.?|idr)\s*([\d.,]{3,18})/i);
  if (!amountMatches) return null;
  const rawNum = amountMatches[1]
    .replace(/\./g, '')
    .replace(/,(\d{2})$/, '')
    .replace(/,/g, '');
  const amount = Math.round(Number(rawNum));
  if (!Number.isFinite(amount) || amount < 500 || amount > 500_000_000) return null;

  const isIncome =
    /(dana masuk|uang masuk|transfer masuk|menerima|top up berhasil ke saldo|credited|kredit rekening|masuk sebesar)/i.test(
      combined,
    );
  const isExpense =
    /(pembayaran|bayar|qris|debit|keluar|berhasil transfer ke|trx di|transaksi di|belanja di|pemakaian)/i.test(
      combined,
    );
  if (!isIncome && !isExpense) return null;

  const type: 'income' | 'expense' = isIncome && !/(pembayaran qris|bayar di)/i.test(combined) ? 'income' : 'expense';
  const channelMatch = /(qris|gopay|ovo|dana|shopeepay|bca|bri|mandiri|bni|seabank|jago|bsi)/i.exec(combined);
  const channel = channelMatch ? channelMatch[1].toUpperCase() : 'Bank/QRIS';

  const merchantMatch =
    /(?:di|ke|merchant|dari)\s+([A-Za-z0-9 .&'/-]{3,35}?)(?:\s+(?:sebesar|senilai|rp|idr|pada|berhasil|$))/i.exec(
      combined,
    );
  const cleanMerchant = merchantMatch ? merchantMatch[1].trim() : '';

  const draftTitle = cleanMerchant
    ? `${type === 'income' ? 'Masuk' : 'Bayar'} ${cleanMerchant} (${channel})`
    : `${type === 'income' ? 'Dana Masuk' : 'Transaksi'} ${channel}`;

  const category =
    type === 'income'
      ? 'Lainnya'
      : /(kopi|starbucks|chatime|mixue|kenangan)/i.test(combined)
        ? 'Jajan'
        : /(grab|gojek|pertamina|spbu|parkir|tol)/i.test(combined)
          ? 'Transport'
          : /(indo|alfa|mart|resto|warung|makan|food)/i.test(combined)
            ? 'Makan'
            : 'Keperluan';

  return {
    title: draftTitle.slice(0, 60),
    amount,
    type,
    category,
    channel,
    rawText: combined.slice(0, 140),
  };
}

export interface YearInReviewSummary {
  year: string;
  totalIncome: number;
  totalExpense: number;
  netSavings: number;
  savingsRate: number | null;
  txCount: number;
  activeDaysCount: number;
  topExpenseCategory: { category: string; amount: number } | null;
  biggestExpenseDay: { date: string; amount: number } | null;
  busiestMonthLabel: string | null;
}

const MONTH_FULL_NAMES_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

/**
 * Ringkasan kilas balik tahunan (Year-in-Review) untuk poster & laporan tahunan.
 */
export function computeYearInReview(
  transactions: Transaction[],
  year = String(new Date().getFullYear()),
): YearInReviewSummary {
  let totalIncome = 0;
  let totalExpense = 0;
  let txCount = 0;
  const activeDays = new Set<string>();
  const expenseByCat: Record<string, number> = {};
  const expenseByDay: Record<string, number> = {};
  const countByMonth: Record<string, number> = {};

  for (const tx of transactions) {
    if (!tx.date || !tx.date.startsWith(year)) continue;
    txCount += 1;
    const dayKey = tx.date.slice(0, 10);
    activeDays.add(dayKey);
    const mon = tx.date.slice(5, 7);
    countByMonth[mon] = (countByMonth[mon] || 0) + 1;
    if (tx.type === 'income') {
      totalIncome += tx.amount;
    } else if (tx.type === 'expense') {
      totalExpense += tx.amount;
      expenseByCat[tx.category] = (expenseByCat[tx.category] || 0) + tx.amount;
      expenseByDay[dayKey] = (expenseByDay[dayKey] || 0) + tx.amount;
    }
  }

  const topCatEntry = Object.entries(expenseByCat).sort((a, b) => b[1] - a[1])[0];
  const biggestDayEntry = Object.entries(expenseByDay).sort((a, b) => b[1] - a[1])[0];
  const busiestMonEntry = Object.entries(countByMonth).sort((a, b) => b[1] - a[1])[0];
  const monIdx = busiestMonEntry ? parseInt(busiestMonEntry[0], 10) - 1 : -1;

  return {
    year,
    totalIncome,
    totalExpense,
    netSavings: totalIncome - totalExpense,
    savingsRate: computeSavingsRate(totalIncome, totalExpense),
    txCount,
    activeDaysCount: activeDays.size,
    topExpenseCategory: topCatEntry ? { category: topCatEntry[0], amount: topCatEntry[1] } : null,
    biggestExpenseDay: biggestDayEntry ? { date: biggestDayEntry[0], amount: biggestDayEntry[1] } : null,
    busiestMonthLabel: monIdx >= 0 && monIdx < 12 ? MONTH_FULL_NAMES_ID[monIdx] : null,
  };
}
