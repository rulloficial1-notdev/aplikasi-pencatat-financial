import { Banknote, CreditCard, Lock, Pencil, Plus, Smartphone, Trash2, Unlock, Users } from 'lucide-react';
import { formatRupiah } from '../data/initialData';
import { maskMoneyDisplay } from '../lib/financeMath';
import type { Wallet } from '../types/finance';

interface WalletsTabProps {
  wallets: Wallet[];
  hideBalances: boolean;
  onAddWallet: () => void;
  onTransferFromWallet: (walletId: string) => void;
  onAdjustWalletBalance: (wallet: Wallet) => void;
  onEditWallet: (wallet: Wallet) => void;
  onDeleteWallet: (wallet: Wallet) => void;
  onToggleWalletLock?: (wallet: Wallet) => void;
  onOpenSharedBook?: () => void;
}

export function WalletsTab({
  wallets,
  hideBalances,
  onAddWallet,
  onTransferFromWallet,
  onAdjustWalletBalance,
  onEditWallet,
  onDeleteWallet,
  onToggleWalletLock,
  onOpenSharedBook,
}: WalletsTabProps) {
  return (
    <section
      data-tour="wallets-section"
      className="relative rounded-3xl bg-white p-5 sm:p-6 border-2 border-[#B8E0F6] shadow-sm space-y-5 overflow-hidden"
    >
      <svg className="absolute bottom-2 right-3 w-14 opacity-45 pointer-events-none" viewBox="0 0 140 80" aria-hidden="true">
        <path d="M35 64h70a18 18 0 004-35.5A24 24 0 0062 20a20 20 0 00-31 15A16 16 0 0035 64z" fill="#E0F2FE" stroke="#1E3A5F" strokeWidth="2.5" strokeLinejoin="round" />
      </svg>

      <div className="flex items-center justify-between gap-2 flex-wrap sm:flex-nowrap relative z-10">
        <div className="flex items-center gap-2">
          <h3 className="whitespace-nowrap text-base sm:text-lg font-extrabold text-[#1E3A5F]">Daftar Dompet</h3>
          <span className="shrink-0 whitespace-nowrap text-[11px] font-bold text-[#0369A1] bg-[#EBF5FF] border border-[#B8E0F6] px-2.5 py-0.5 rounded-full">
            {wallets.length} Dompet
          </span>
        </div>
        <div className="flex items-center gap-1.5 flex-wrap">
          {onOpenSharedBook && (
            <button
              type="button"
              onClick={onOpenSharedBook}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#EBF5FF] hover:bg-sky-100 text-[#0369A1] border border-[#B8E0F6] font-bold text-xs transition whitespace-nowrap shrink-0"
            >
              <Users className="w-3.5 h-3.5" />
              Buku Bersama
            </button>
          )}
          <button
            type="button"
            onClick={onAddWallet}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-pink-300 hover:bg-pink-400 text-white font-bold text-xs transition border-b-2 border-pink-400 whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            Tambah Dompet
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 relative z-10">
        {wallets.map((w) => {
          const Icon = w.accent === 'sky' ? CreditCard : w.accent === 'pink' ? Smartphone : Banknote;
          return (
            <div
              key={w.id}
              className={`relative p-4 rounded-2xl border-2 transition ${
                w.accent === 'sky'
                  ? 'bg-[#EBF5FF] border-[#B8E0F6]'
                  : w.accent === 'pink'
                    ? 'bg-[#FFF0F6] border-[#FFB7D5]'
                    : 'bg-[#FFF9E6] border-amber-200'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-8 h-8 rounded-xl bg-white border border-[#1E3A5F]/20 flex items-center justify-center text-[#1E3A5F] shrink-0">
                    <Icon className="w-4 h-4" />
                  </span>
                  <p className="text-sm font-bold text-[#1E3A5F] truncate">{w.name}</p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => onEditWallet(w)}
                    title="Ubah Dompet"
                    aria-label={`Ubah dompet ${w.name}`}
                    className="w-7 h-7 rounded-xl bg-white/90 hover:bg-white text-[#0369A1] border border-[#B8E0F6] flex items-center justify-center transition"
                  >
                    <Pencil className="w-3 h-3" />
                  </button>
                  {wallets.length > 1 && (
                    <button
                      type="button"
                      onClick={() => onDeleteWallet(w)}
                      title="Hapus Dompet"
                      aria-label={`Hapus dompet ${w.name}`}
                      className="w-7 h-7 rounded-xl bg-white/90 hover:bg-white text-[#DB2777] border border-[#FFB7D5] flex items-center justify-center transition"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>
              <p className="text-base sm:text-xl font-extrabold text-[#1E3A5F] mt-3 tabular-nums break-words">
                {maskMoneyDisplay(formatRupiah(w.balance), hideBalances)}
              </p>
              {onToggleWalletLock && (
                <button
                  type="button"
                  onClick={() => onToggleWalletLock(w)}
                  className={`mt-2 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold border transition ${
                    w.locked
                      ? 'bg-amber-100/90 border-amber-300 text-amber-900'
                      : 'bg-white/80 border-[#B8E0F6] text-[#0369A1]'
                  }`}
                >
                  {w.locked ? <Lock className="w-2.5 h-2.5" /> : <Unlock className="w-2.5 h-2.5" />}
                  {w.locked ? 'Dana Terkunci' : 'Saldo Harian'}
                </button>
              )}
              <div className="flex items-center gap-2 mt-3 pt-2.5 border-t border-white/70">
                <button
                  type="button"
                  onClick={() => onTransferFromWallet(w.id)}
                  className="flex-1 py-1.5 rounded-xl bg-white hover:bg-slate-50 text-[#1E3A5F] font-semibold text-[11px] border border-slate-200 transition"
                >
                  Transfer
                </button>
                <button
                  type="button"
                  onClick={() => onAdjustWalletBalance(w)}
                  className="flex-1 py-1.5 rounded-xl bg-white hover:bg-slate-50 text-slate-600 font-semibold text-[11px] border border-slate-200 transition"
                >
                  Sesuaikan
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
