import { useState } from 'react';
import {
  AlertCircle,
  Archive,
  CheckCircle2,
  ChevronDown,
  Coins,
  History,
  Pencil,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { formatRupiah } from '../data/initialData';
import { getDebtRemainingAmount, maskMoneyDisplay } from '../lib/financeMath';
import type { DebtItem, SavingsGoal } from '../types/finance';
import { CatQuestionNotebookSvg } from './PastelIllustrations';

interface GoalsTabProps {
  goals: SavingsGoal[];
  debts: DebtItem[];
  hideBalances: boolean;
  onAddGoal: () => void;
  onEditGoal: (goal: SavingsGoal) => void;
  onDeleteGoal: (goal: SavingsGoal) => void;
  onDepositGoal: (goal: SavingsGoal) => void;
  onAddDebt: () => void;
  onEditDebt: (debt: DebtItem) => void;
  onDeleteDebt: (debt: DebtItem) => void;
  onPartialPayDebt: (debt: DebtItem) => void;
  onToggleDebtPaid: (debt: DebtItem) => void;
}

export function GoalsTab({
  goals,
  debts,
  hideBalances,
  onAddGoal,
  onEditGoal,
  onDeleteGoal,
  onDepositGoal,
  onAddDebt,
  onEditDebt,
  onDeleteDebt,
  onPartialPayDebt,
  onToggleDebtPaid,
}: GoalsTabProps) {
  const todayIso = new Date().toISOString().slice(0, 10);
  const [expandedHistoryIds, setExpandedHistoryIds] = useState<Record<string, boolean>>({});
  const [goalSearch, setGoalSearch] = useState('');
  const [debtSearch, setDebtSearch] = useState('');
  const [showArchivedGoals, setShowArchivedGoals] = useState(false);
  const [showArchivedDebts, setShowArchivedDebts] = useState(false);
  const toggleHistory = (id: string) =>
    setExpandedHistoryIds((prev) => ({ ...prev, [id]: !prev[id] }));

  const qGoal = goalSearch.trim().toLowerCase();
  const filteredGoals = goals.filter((g) => !qGoal || g.name.toLowerCase().includes(qGoal));
  const activeGoals = filteredGoals.filter((g) => !(g.target > 0 && g.current >= g.target));
  const archivedGoals = filteredGoals.filter((g) => g.target > 0 && g.current >= g.target);

  const qDebt = debtSearch.trim().toLowerCase();
  const filteredDebts = debts.filter(
    (d) =>
      !qDebt ||
      d.person.toLowerCase().includes(qDebt) ||
      (d.note || '').toLowerCase().includes(qDebt),
  );
  const activeDebts = filteredDebts.filter((d) => !d.paid);
  const archivedDebts = filteredDebts.filter((d) => d.paid);

  const renderGoalCard = (g: SavingsGoal) => {
    const pct = g.target > 0 ? Math.min(100, Math.round((g.current / g.target) * 100)) : 0;
    return (
      <div key={g.id} className="p-3.5 rounded-2xl bg-slate-50/70 border border-sky-100 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="font-bold text-xs sm:text-sm text-[#1E3A5F] truncate">{g.name}</span>
          <div className="flex items-center gap-1.5 shrink-0">
            <span className="text-xs font-extrabold text-[#0369A1] bg-[#EBF5FF] px-2 py-0.5 rounded-full">
              {pct}%
            </span>
            <button
              type="button"
              onClick={() => onEditGoal(g)}
              title="Ubah Target"
              aria-label={`Ubah target ${g.name}`}
              className="w-6 h-6 rounded-lg bg-white border border-[#B8E0F6] text-[#0369A1] flex items-center justify-center"
            >
              <Pencil className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={() => onDeleteGoal(g)}
              title="Hapus Target"
              aria-label={`Hapus target ${g.name}`}
              className="w-6 h-6 rounded-lg bg-white border border-[#FFB7D5] text-[#DB2777] flex items-center justify-center"
            >
              <Trash2 className="w-3 h-3" />
            </button>
          </div>
        </div>
        <div className="w-full h-2.5 rounded-full bg-slate-200/70 overflow-hidden">
          <div className="h-full bg-sky-300 rounded-full transition-all" style={{ width: `${pct}%` }} />
        </div>
        <div className="flex items-center justify-between gap-2 pt-0.5">
          <span className="text-[11px] text-slate-500 tabular-nums whitespace-nowrap">
            {maskMoneyDisplay(formatRupiah(g.current), hideBalances)} /{' '}
            {maskMoneyDisplay(formatRupiah(g.target), hideBalances)}
          </span>
          <div className="flex items-center gap-1.5">
            {Array.isArray(g.history) && g.history.length > 0 && (
              <button
                type="button"
                onClick={() => toggleHistory(`goal-${g.id}`)}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-white border border-[#B8E0F6] text-[10px] font-bold text-[#0369A1]"
              >
                <History className="w-3 h-3" />
                <span>{g.history.length}</span>
                <ChevronDown
                  className={`w-3 h-3 transition-transform ${
                    expandedHistoryIds[`goal-${g.id}`] ? 'rotate-180' : ''
                  }`}
                />
              </button>
            )}
            <button
              type="button"
              onClick={() => onDepositGoal(g)}
              className="px-3 py-1 rounded-full bg-pink-300 hover:bg-pink-400 text-white font-bold text-[11px] transition border-b-2 border-pink-400 whitespace-nowrap"
            >
              Setor
            </button>
          </div>
        </div>
        {expandedHistoryIds[`goal-${g.id}`] && Array.isArray(g.history) && g.history.length > 0 && (
          <div className="mt-1.5 rounded-xl bg-white border border-[#B8E0F6]/80 p-2 space-y-1">
            <p className="text-[10px] font-extrabold text-[#0369A1]">Riwayat Setoran</p>
            {g.history.slice(0, 6).map((h) => (
              <div key={h.id} className="flex items-center justify-between text-[10px] text-slate-600">
                <span className="truncate">
                  {h.date} {h.walletName ? `• ${h.walletName}` : ''}
                </span>
                <span className="font-bold text-emerald-600 tabular-nums shrink-0">
                  +{maskMoneyDisplay(formatRupiah(h.amount), hideBalances)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  };

  const renderDebtCard = (d: DebtItem) => {
    const remaining = getDebtRemainingAmount(d);
    const isOverdue = !d.paid && Boolean(d.dueDate) && d.dueDate <= todayIso;
    return (
      <div
        key={d.id}
        className={`p-3 rounded-2xl border space-y-2 ${
          isOverdue
            ? 'bg-[#FFF0F6]/80 border-rose-300'
            : 'bg-slate-50/80 border-pink-100'
        }`}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <p className="font-semibold text-sm text-[#1E3A5F] truncate">
                {d.kind === 'receivable' ? `Piutang: ${d.person}` : `Utang: ${d.person}`}
              </p>
              {isOverdue && (
                <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 text-[10px] font-extrabold">
                  <AlertCircle className="w-3 h-3" />
                  Jatuh Tempo
                </span>
              )}
            </div>
            <p className="text-xs text-slate-400 whitespace-nowrap">
              Jatuh tempo: {d.dueDate || '-'}
            </p>
            {d.note && <p className="text-[11px] text-slate-500 mt-0.5 truncate">{d.note}</p>}
            {!d.paid && (d.paidAmount ?? 0) > 0 && (
              <p className="text-[11px] font-semibold text-[#0369A1] mt-0.5">
                Sudah dicicil {maskMoneyDisplay(formatRupiah(d.paidAmount || 0), hideBalances)} • Sisa{' '}
                {maskMoneyDisplay(formatRupiah(remaining), hideBalances)}
              </p>
            )}
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => onEditDebt(d)}
              title="Ubah Catatan"
              aria-label={`Ubah ${d.person}`}
              className="w-6 h-6 rounded-lg bg-white border border-[#B8E0F6] text-[#0369A1] flex items-center justify-center"
            >
              <Pencil className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={() => onDeleteDebt(d)}
              title="Hapus Catatan"
              aria-label={`Hapus ${d.person}`}
              className="w-6 h-6 rounded-lg bg-white border border-[#FFB7D5] text-[#DB2777] flex items-center justify-center"
            >
              <Trash2 className="w-3 h-3" />
            </button>
          </div>
        </div>

        <div className="flex items-center justify-end gap-1.5 flex-wrap">
          {Array.isArray(d.history) && d.history.length > 0 && (
            <button
              type="button"
              onClick={() => toggleHistory(`debt-${d.id}`)}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-white border border-[#B8E0F6] text-[10px] font-bold text-[#0369A1]"
            >
              <History className="w-3 h-3" />
              <span>{d.history.length}x</span>
              <ChevronDown
                className={`w-3 h-3 transition-transform ${
                  expandedHistoryIds[`debt-${d.id}`] ? 'rotate-180' : ''
                }`}
              />
            </button>
          )}
          {!d.paid && (
            <button
              type="button"
              onClick={() => onPartialPayDebt(d)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white hover:bg-amber-50 text-[#1E3A5F] border border-amber-200 text-[11px] font-bold transition"
            >
              <Coins className="w-3 h-3 text-amber-600" />
              Cicil
            </button>
          )}
          <button
            type="button"
            onClick={() => onToggleDebtPaid(d)}
            className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold whitespace-nowrap shrink-0 ${
              d.paid ? 'bg-[#EBF5FF] text-[#0369A1]' : 'bg-[#FFF0F6] text-[#BE185D]'
            }`}
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            {d.paid ? 'Lunas' : maskMoneyDisplay(formatRupiah(remaining), hideBalances)}
          </button>
        </div>
        {expandedHistoryIds[`debt-${d.id}`] && Array.isArray(d.history) && d.history.length > 0 && (
          <div className="mt-1 rounded-xl bg-white border border-[#FFB7D5]/80 p-2 space-y-1">
            <p className="text-[10px] font-extrabold text-[#9D174D]">Riwayat Pembayaran</p>
            {d.history.slice(0, 6).map((h) => (
              <div key={h.id} className="flex items-center justify-between text-[10px] text-slate-600">
                <span className="truncate">
                  {h.date} {h.walletName ? `• ${h.walletName}` : ''}
                </span>
                <span className="font-bold text-[#0369A1] tabular-nums shrink-0">
                  {maskMoneyDisplay(formatRupiah(h.amount), hideBalances)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  };

  return (
    <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
      <div
        data-tour="goals-section"
        className="relative rounded-3xl bg-white p-5 sm:p-6 border-2 border-[#B8E0F6] shadow-sm space-y-4 overflow-hidden"
      >
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-extrabold text-[#1E3A5F] text-lg">Target Tabungan</h3>
          <button
            type="button"
            onClick={onAddGoal}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#EBF5FF] hover:bg-sky-100 text-[#0369A1] border border-[#B8E0F6] font-bold text-xs transition whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            Tambah Target
          </button>
        </div>

        {goals.length > 0 && (
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Cari nama target..."
              value={goalSearch}
              onChange={(e) => setGoalSearch(e.target.value)}
              className="w-full pl-8 pr-3 py-1.5 rounded-2xl bg-[#F8FCFF] border border-[#B8E0F6] text-xs text-[#1E3A5F]"
            />
          </div>
        )}

        {goals.length === 0 ? (
          <div className="flex flex-col items-center text-center py-6 px-3">
            <CatQuestionNotebookSvg />
            <p className="text-xs font-bold text-[#1E3A5F] mt-2">Belum ada target tabungan.</p>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Buat target dana impianmu dan pantau progresnya!
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {activeGoals.map(renderGoalCard)}
            {archivedGoals.length > 0 && (
              <div className="pt-2 border-t border-slate-100 space-y-2">
                <button
                  type="button"
                  onClick={() => setShowArchivedGoals((v) => !v)}
                  className="w-full flex items-center justify-between px-3 py-2 rounded-2xl bg-[#F4FAFF] border border-[#B8E0F6] text-[11px] font-bold text-[#0369A1]"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <Archive className="w-3.5 h-3.5" />
                    Arsip Target Tercapai ({archivedGoals.length})
                  </span>
                  <ChevronDown className={`w-3.5 h-3.5 transition-transform ${showArchivedGoals || Boolean(qGoal) ? 'rotate-180' : ''}`} />
                </button>
                {(showArchivedGoals || Boolean(qGoal)) && (
                  <div className="space-y-3">{archivedGoals.map(renderGoalCard)}</div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      <div
        data-tour="debts-section"
        className="rounded-3xl bg-white p-5 sm:p-6 border-2 border-[#FFB7D5]/80 shadow-sm space-y-4"
      >
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            <h3 className="font-extrabold text-[#1E3A5F] text-lg">Utang &amp; Piutang</h3>
            <span className="text-[11px] font-bold text-[#BE185D] bg-[#FFF0F6] border border-[#FFB7D5] px-2.5 py-0.5 rounded-full whitespace-nowrap">
              {debts.filter((d) => !d.paid).length} Aktif
            </span>
          </div>
          <button
            type="button"
            onClick={onAddDebt}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#FFF0F6] hover:bg-pink-100 text-[#BE185D] border border-[#FFB7D5] font-bold text-xs transition whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            Catat Utang / Piutang
          </button>
        </div>

        {debts.length > 0 && (
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Cari nama orang atau catatan..."
              value={debtSearch}
              onChange={(e) => setDebtSearch(e.target.value)}
              className="w-full pl-8 pr-3 py-1.5 rounded-2xl bg-[#FFF0F6]/40 border border-[#FFB7D5] text-xs text-[#1E3A5F]"
            />
          </div>
        )}

        {debts.length === 0 ? (
          <div className="flex flex-col items-center text-center py-6 px-3">
            <CatQuestionNotebookSvg />
            <p className="text-xs font-bold text-[#1E3A5F] mt-2">
              Belum ada catatan utang atau piutang.
            </p>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Catat jika ada pinjaman agar tidak lupa!
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {activeDebts.map(renderDebtCard)}
            {archivedDebts.length > 0 && (
              <div className="pt-2 border-t border-slate-100 space-y-2">
                <button
                  type="button"
                  onClick={() => setShowArchivedDebts((v) => !v)}
                  className="w-full flex items-center justify-between px-3 py-2 rounded-2xl bg-[#FFF0F6] border border-[#FFB7D5] text-[11px] font-bold text-[#9D174D]"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <Archive className="w-3.5 h-3.5" />
                    Arsip Sudah Lunas ({archivedDebts.length})
                  </span>
                  <ChevronDown className={`w-3.5 h-3.5 transition-transform ${showArchivedDebts || Boolean(qDebt) ? 'rotate-180' : ''}`} />
                </button>
                {(showArchivedDebts || Boolean(qDebt)) && (
                  <div className="space-y-2.5">{archivedDebts.map(renderDebtCard)}</div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
