/// <reference types="vite/client" />
import type { Wallet } from '../types/finance';

const API_BASE = import.meta.env.VITE_API_URL || '';

export async function fetchWallets(): Promise<Wallet[] | null> {
  if (!API_BASE) return null;
  const res = await fetch(`${API_BASE}/api/wallets`);
  if (!res.ok) throw new Error('Gagal memuat daftar dompet dari server.');
  return res.json();
}

export async function createWalletApi(name: string, balance: number): Promise<Wallet | null> {
  if (!name.trim()) throw new Error('Nama dompet tidak boleh kosong.');
  if (Number.isNaN(balance) || balance < 0) throw new Error('Saldo awal tidak valid.');
  if (!API_BASE) return null;
  const res = await fetch(`${API_BASE}/api/wallets`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: name.trim(), balance }),
  });
  if (!res.ok) throw new Error('Gagal menambahkan dompet ke server.');
  return res.json();
}

export async function updateWalletBalanceApi(id: string, balance: number): Promise<void> {
  if (Number.isNaN(balance)) throw new Error('Nominal saldo tidak valid.');
  if (!API_BASE) return;
  const res = await fetch(`${API_BASE}/api/wallets/${encodeURIComponent(id)}/balance`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ balance }),
  });
  if (!res.ok) throw new Error('Gagal memperbarui saldo dompet di server.');
}
