/// <reference types="vite/client" />
import { auth } from './firebase';

const API_BASE = import.meta.env.VITE_API_URL || '';

async function request<T>(path: string, options: RequestInit = {}): Promise<T | null> {
  if (!API_BASE) return null;

  const token = auth.currentUser ? await auth.currentUser.getIdToken().catch(() => null) : null;
  const headers = new Headers(options.headers);
  headers.set('Content-Type', 'application/json');
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const res = await fetch(`${API_BASE}${path}`, { ...options, headers });
  if (!res.ok) {
    throw new Error('Permintaan ke server gagal. Silakan coba lagi.');
  }
  if (res.status === 204) return null;
  return res.json() as Promise<T>;
}

export const apiClient = {
  // Transaksi
  listTransactions: () => request('/api/transactions'),
  createTransaction: (payload: Record<string, unknown>) =>
    request('/api/transactions', { method: 'POST', body: JSON.stringify(payload) }),
  deleteTransaction: (id: string) =>
    request(`/api/transactions/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  // Target Tabungan
  createGoal: (payload: { name: string; target: number; current: number }) =>
    request('/api/goals', { method: 'POST', body: JSON.stringify(payload) }),
  depositGoal: (id: string, amount: number) =>
    request(`/api/goals/${encodeURIComponent(id)}/deposit`, {
      method: 'PATCH',
      body: JSON.stringify({ amount }),
    }),

  // Utang & Piutang
  createDebt: (payload: Record<string, unknown>) =>
    request('/api/debts', { method: 'POST', body: JSON.stringify(payload) }),
  toggleDebtPaid: (id: string, paid: boolean) =>
    request(`/api/debts/${encodeURIComponent(id)}/status`, {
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
