import type { Budget, DebtItem, QuickTemplate, SavingsGoal, Transaction, Wallet } from '../types/finance';

export const INITIAL_WALLETS: Wallet[] = [
  { id: 'w-bca', name: 'BCA', balance: 0, accent: 'sky' },
  { id: 'w-gopay', name: 'GoPay', balance: 0, accent: 'pink' },
  { id: 'w-tunai', name: 'Tunai', balance: 0, accent: 'slate' },
];

export const INITIAL_TRANSACTIONS: Transaction[] = [];

export const INITIAL_BUDGETS: Budget[] = [
  { id: 'b-1', category: 'Makan & Minum', limit: 1000000, accent: 'sky' },
  { id: 'b-2', category: 'Transportasi', limit: 300000, accent: 'pink' },
];

export const INITIAL_GOALS: SavingsGoal[] = [
  { id: 'g-1', name: 'Dana Darurat', target: 10000000, current: 4500000 },
  { id: 'g-2', name: 'Laptop Baru', target: 15000000, current: 3200000 },
];

export const INITIAL_DEBTS: DebtItem[] = [];

export const QUICK_TEMPLATES: QuickTemplate[] = [
  { id: 'q-1', title: 'Kopi Susu', amount: 22000, category: 'Minuman', icon: 'coffee' },
  { id: 'q-2', title: 'Parkir', amount: 5000, category: 'Transportasi', icon: 'bike' },
  { id: 'q-3', title: 'Makan Siang', amount: 25000, category: 'Makan', icon: 'utensils' },
  { id: 'q-4', title: 'Angkot/Ojek', amount: 12000, category: 'Transportasi', icon: 'bike' },
];

export function formatRupiah(value: number): string {
  return 'Rp ' + value.toLocaleString('id-ID');
}

export function formatNominalInput(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return '';
  return parseInt(digits, 10).toLocaleString('id-ID');
}

export function parseNominal(formatted: string): number {
  const digits = formatted.replace(/\D/g, '');
  return digits ? parseInt(digits, 10) : 0;
}

export function formatHariTanggal(isoDate: string, shortMonth = false): string {
  if (!isoDate) return '';
  const date = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(date.getTime())) return isoDate;
  return date.toLocaleDateString('id-ID', {
    weekday: 'long',
    day: shortMonth ? '2-digit' : 'numeric',
    month: shortMonth ? 'short' : 'long',
    year: 'numeric',
  });
}
