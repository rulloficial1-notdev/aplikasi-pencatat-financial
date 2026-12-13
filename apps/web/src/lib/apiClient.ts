/// <reference types="vite/client" />
import { auth } from './firebase';
import type {
  Budget,
  CustomCategoriesConfig,
  DebtItem,
  QuickTemplate,
  RecurringRule,
  SavingsGoal,
  Transaction,
  UiPreferencesConfig,
  Wallet,
} from '../types/finance';

const API_BASE = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');

export interface RemoteFinanceState {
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

async function request<T>(path: string, options: RequestInit = {}): Promise<T | null> {
  if (!API_BASE) return null;

  const currentUser = auth.currentUser;
  const token = currentUser ? await currentUser.getIdToken().catch(() => null) : null;
  const headers = new Headers(options.headers);
  headers.set('Content-Type', 'application/json');
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (currentUser?.uid) {
    headers.set('X-User-Id', currentUser.uid);
  }

  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, { ...options, headers });
  } catch {
    throw new Error('Tidak dapat terhubung ke server pencatatan. Periksa koneksi internet Anda.');
  }

  if (!res.ok) {
    let serverMsg = '';
    try {
      const errBody = (await res.json()) as { error?: string };
      if (errBody?.error) serverMsg = errBody.error;
    } catch {
      // Ignore non-JSON error body
    }
    throw new Error(serverMsg || `Permintaan ke server gagal (${res.status}). Silakan coba lagi.`);
  }

  if (res.status === 204) return null;
  return res.json() as Promise<T>;
}

export const apiClient = {
  isConfigured: () => Boolean(API_BASE),

  // State keuangan lengkap per user
  getFinanceState: () => request<RemoteFinanceState>('/api/finance/state'),
  saveFinanceState: (payload: RemoteFinanceState) =>
    request<RemoteFinanceState>('/api/finance/state', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  // Dompet
  listWallets: () => request<Wallet[]>('/api/wallets'),
  createWallet: (payload: Wallet) =>
    request<Wallet>('/api/wallets', { method: 'POST', body: JSON.stringify(payload) }),
  updateWalletBalance: (id: string, balance: number) =>
    request<Wallet>(`/api/wallets/${encodeURIComponent(id)}/balance`, {
      method: 'PATCH',
      body: JSON.stringify({ balance }),
    }),
  updateWallet: (id: string, payload: { name?: string; balance?: number }) =>
    request<Wallet>(`/api/wallets/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  // Transaksi
  listTransactions: () => request<Transaction[]>('/api/transactions'),
  createTransaction: (payload: Transaction) =>
    request<{ transaction: Transaction; wallets: Wallet[]; updatedAt: number }>('/api/transactions', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateTransaction: (id: string, payload: Transaction) =>
    request<{ transaction: Transaction; wallets: Wallet[]; updatedAt: number }>(
      `/api/transactions/${encodeURIComponent(id)}`,
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      },
    ),
  deleteTransaction: (id: string) =>
    request<{ deletedId: string; wallets: Wallet[]; updatedAt: number }>(
      `/api/transactions/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
    ),

  // Anggaran
  listBudgets: () => request<Budget[]>('/api/budgets'),
  createBudget: (payload: Budget) =>
    request<Budget>('/api/budgets', { method: 'POST', body: JSON.stringify(payload) }),

  // Target Tabungan
  listGoals: () => request<SavingsGoal[]>('/api/goals'),
  createGoal: (payload: SavingsGoal) =>
    request<SavingsGoal>('/api/goals', { method: 'POST', body: JSON.stringify(payload) }),
  depositGoal: (id: string, amount: number) =>
    request<SavingsGoal>(`/api/goals/${encodeURIComponent(id)}/deposit`, {
      method: 'PATCH',
      body: JSON.stringify({ amount }),
    }),

  // Utang & Piutang
  listDebts: () => request<DebtItem[]>('/api/debts'),
  createDebt: (payload: DebtItem) =>
    request<DebtItem>('/api/debts', { method: 'POST', body: JSON.stringify(payload) }),
  toggleDebtPaid: (id: string, paid: boolean) =>
    request<DebtItem>(`/api/debts/${encodeURIComponent(id)}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ paid }),
    }),

  // FCM Token + Preferensi Pengingat Harian
  registerFcmToken: (payload: {
    token: string;
    timezone: string;
    reminderTime: string;
    userName: string;
  }) =>
    request('/api/notifications/register-token', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // Admin
  adminLogin: (email: string, password: string) =>
    request('/api/admin/login', { method: 'POST', body: JSON.stringify({ email, password }) }),
  adminListUsers: () => request('/api/admin/users'),
  adminToggleUser: (id: string, active: boolean) =>
    request(`/api/admin/users/${encodeURIComponent(id)}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ active }),
    }),
  adminBroadcastFcm: (payload: {
    title: string;
    body: string;
    target: 'all' | 'fcm' | 'user';
    targetUserId?: string | null;
    templateSlot?: string;
    soundMode?: string;
    audioId?: string | null;
    audioLabel?: string | null;
  }) =>
    request('/api/admin/notifications/broadcast', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getAdminNotificationConfig: () => request<Record<string, unknown>>('/api/admin/notifications/config'),
  saveAdminNotificationConfig: (payload: unknown) =>
    request('/api/admin/notifications/config', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
};
