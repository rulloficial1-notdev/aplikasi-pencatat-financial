export type TransactionType = 'income' | 'expense' | 'transfer';

export type ThemeAccentPalette = 'sky' | 'sakura' | 'matcha' | 'lavender';

export interface UiPreferencesConfig {
  darkMode: boolean;
  themeAccent: ThemeAccentPalette;
  soundMuted: boolean;
  hideBalances: boolean;
}

export interface Wallet {
  id: string;
  name: string;
  balance: number;
  accent: 'sky' | 'pink' | 'slate';
  locked?: boolean;
}

export interface Transaction {
  id: string;
  title: string;
  amount: number;
  type: TransactionType;
  category: string;
  walletId: string;
  toWalletId?: string;
  date: string;
  note?: string;
  tags?: string[];
  receiptImage?: string;
}

export interface Budget {
  id: string;
  category: string;
  limit: number;
  accent: 'sky' | 'pink';
}

export interface ContributionLogEntry {
  id: string;
  date: string;
  amount: number;
  walletId?: string;
  walletName?: string;
}

export interface SavingsGoal {
  id: string;
  name: string;
  target: number;
  current: number;
  history?: ContributionLogEntry[];
}

export interface DebtItem {
  id: string;
  person: string;
  amount: number;
  kind: 'debt' | 'receivable'; // debt = kita berutang, receivable = piutang
  paid: boolean;
  paidAmount?: number;
  dueDate: string;
  note?: string;
  walletId?: string;
  history?: ContributionLogEntry[];
}

export interface QuickTemplate {
  id: string;
  title: string;
  amount: number;
  category: string;
  icon: 'coffee' | 'bike' | 'utensils';
  type?: 'expense' | 'income';
}

export interface CustomCategoriesConfig {
  expense: string[];
  income: string[];
}

export type RecurringFrequency = 'daily' | 'weekly' | 'monthly' | 'yearly';

export interface RecurringRule {
  id: string;
  title: string;
  amount: number;
  type: 'income' | 'expense';
  category: string;
  walletId: string;
  frequency: RecurringFrequency;
  nextRunDate: string; // YYYY-MM-DD
  active: boolean;
  note?: string;
  lastRunDate?: string;
}
