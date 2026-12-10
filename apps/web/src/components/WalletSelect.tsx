import { useEffect, useRef, useState } from 'react';
import {
  Banknote,
  Check,
  ChevronDown,
  CreditCard,
  Smartphone,
  Wallet as WalletIcon,
} from 'lucide-react';
import { formatRupiah } from '../data/initialData';
import type { Wallet } from '../types/finance';

interface WalletSelectProps {
  wallets: Wallet[];
  value: string;
  onChange: (walletId: string) => void;
  allowEmpty?: boolean;
  emptyLabel?: string;
  prefixLabel?: string;
}

function getWalletVisual(wallet: Wallet | null) {
  if (!wallet) {
    return {
      Icon: WalletIcon,
      badgeCls: 'bg-slate-100 text-slate-500 border-slate-200',
    };
  }
  const lower = wallet.name.toLowerCase();
  if (lower.includes('tunai') || lower.includes('cash') || wallet.accent === 'slate') {
    return {
      Icon: Banknote,
      badgeCls: 'bg-[#FFF9E6] text-amber-800 border-amber-200',
    };
  }
  if (
    lower.includes('gopay') ||
    lower.includes('ovo') ||
    lower.includes('dana') ||
    lower.includes('shopee') ||
    wallet.accent === 'pink'
  ) {
    return {
      Icon: Smartphone,
      badgeCls: 'bg-[#FFF0F6] text-[#BE185D] border-[#FFB7D5]',
    };
  }
  return {
    Icon: CreditCard,
    badgeCls: 'bg-[#EBF5FF] text-[#0369A1] border-[#B8E0F6]',
  };
}

export function WalletSelect({
  wallets,
  value,
  onChange,
  allowEmpty = false,
  emptyLabel = 'Tanpa Dompet',
  prefixLabel = '',
}: WalletSelectProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const selected = wallets.find((w) => w.id === value) ?? null;
  const { Icon: SelectedIcon, badgeCls: selectedBadgeCls } = getWalletVisual(selected);

  useEffect(() => {
    if (!open) return;
    function handleOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [open]);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full px-2.5 py-2 rounded-2xl bg-slate-50 hover:bg-[#F4FAFF] border border-slate-200 focus:outline-none focus:border-sky-300 flex items-center justify-between gap-1.5 text-left transition"
      >
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <span
            className={`w-6 h-6 rounded-lg border flex items-center justify-center shrink-0 ${selectedBadgeCls}`}
          >
            <SelectedIcon className="w-3.5 h-3.5" />
          </span>
          <div className="min-w-0 flex-1 leading-tight">
            <p className="text-[11px] font-bold text-[#1E3A5F] truncate">
              {selected ? `${prefixLabel}${selected.name}` : emptyLabel}
            </p>
            {selected && (
              <p className="text-[10px] font-semibold text-[#0369A1] tabular-nums truncate">
                {formatRupiah(selected.balance)}
              </p>
            )}
          </div>
        </div>
        <ChevronDown
          className={`w-3.5 h-3.5 text-slate-400 shrink-0 transition-transform ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && (
        <div className="absolute left-0 right-0 bottom-full mb-1.5 z-50 bg-white rounded-2xl border-2 border-[#1E3A5F] shadow-xl p-1.5 space-y-1 max-h-56 overflow-y-auto animate-[fadeInUp_0.15s_ease-out]">
          {allowEmpty && (
            <button
              type="button"
              onClick={() => {
                onChange('');
                setOpen(false);
              }}
              className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-left transition ${
                value === ''
                  ? 'bg-[#EBF5FF] text-[#1E3A5F]'
                  : 'hover:bg-slate-50 text-slate-600'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-6 h-6 rounded-lg bg-slate-100 border border-slate-200 text-slate-500 flex items-center justify-center shrink-0">
                  <WalletIcon className="w-3.5 h-3.5" />
                </span>
                <span className="text-xs font-bold truncate">{emptyLabel}</span>
              </div>
              {value === '' && <Check className="w-3.5 h-3.5 text-[#0369A1] shrink-0" />}
            </button>
          )}

          {wallets.map((w) => {
            const { Icon, badgeCls } = getWalletVisual(w);
            const active = w.id === value;
            return (
              <button
                key={w.id}
                type="button"
                onClick={() => {
                  onChange(w.id);
                  setOpen(false);
                }}
                className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-left transition ${
                  active
                    ? 'bg-[#EBF5FF] border border-[#B8E0F6]'
                    : 'hover:bg-[#F8FCFF] border border-transparent'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  <span
                    className={`w-6 h-6 rounded-lg border flex items-center justify-center shrink-0 ${badgeCls}`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                  </span>
                  <div className="min-w-0 flex-1 leading-tight">
                    <p className="text-xs font-bold text-[#1E3A5F] truncate">
                      {prefixLabel}
                      {w.name}
                    </p>
                    <p
                      className={`text-[10.5px] font-extrabold tabular-nums truncate ${
                        w.balance > 0 ? 'text-emerald-600' : 'text-slate-400'
                      }`}
                    >
                      {formatRupiah(w.balance)}
                    </p>
                  </div>
                </div>
                {active && <Check className="w-3.5 h-3.5 text-[#0369A1] shrink-0" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
