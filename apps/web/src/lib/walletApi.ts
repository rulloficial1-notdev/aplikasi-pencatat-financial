/// <reference types="vite/client" />
import type { Wallet } from '../types/finance';
import { apiClient } from './apiClient';

export async function fetchWallets(): Promise<Wallet[] | null> {
  return apiClient.listWallets();
}

export async function createWalletApi(
  name: string,
  balance: number,
  options?: { id?: string; accent?: 'sky' | 'pink' | 'slate' },
): Promise<Wallet | null> {
  if (!name.trim()) throw new Error('Nama dompet tidak boleh kosong.');
  if (Number.isNaN(balance) || balance < 0) throw new Error('Saldo awal tidak valid.');
  return apiClient.createWallet({
    id: options?.id || `w-${Date.now()}`,
    name: name.trim(),
    balance,
    accent: options?.accent || 'sky',
  });
}

export async function updateWalletBalanceApi(id: string, balance: number): Promise<void> {
  if (Number.isNaN(balance)) throw new Error('Nominal saldo tidak valid.');
  await apiClient.updateWalletBalance(id, balance);
}
