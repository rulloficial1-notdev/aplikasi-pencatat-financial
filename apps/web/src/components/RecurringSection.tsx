import { useState } from 'react';
import { CalendarClock, Pause, Pencil, Play, Plus, RefreshCw, Search, Trash2, X } from 'lucide-react';
import { formatNominalInput, formatRupiah, parseNominal } from '../data/initialData';
import type {
  CustomCategoriesConfig,
  RecurringFrequency,
  RecurringRule,
  Wallet,
} from '../types/finance';
import { WalletSelect } from './WalletSelect';

interface RecurringSectionProps {
  rules: RecurringRule[];
  wallets: Wallet[];
  customCategories: CustomCategoriesConfig;
  hideBalances: boolean;
  onSaveRule: (rule: RecurringRule, isEdit: boolean) => Promise<void>;
  onToggleRuleActive: (rule: RecurringRule) => Promise<void>;
  onRunRuleNow: (rule: RecurringRule) => Promise<void>;
  onDeleteRule: (rule: RecurringRule) => void;
  onError: (msg: string) => void;
}

const FREQ_LABELS: Record<RecurringFrequency, string> = {
  daily: 'Harian',
  weekly: 'Mingguan',
  monthly: 'Bulanan',
  yearly: 'Tahunan',
};

export function RecurringSection({
  rules,
  wallets,
  customCategories,
  hideBalances,
  onSaveRule,
  onToggleRuleActive,
  onRunRuleNow,
  onDeleteRule,
  onError,
}: RecurringSectionProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [editingRule, setEditingRule] = useState<RecurringRule | null>(null);
  const [type, setType] = useState<'expense' | 'income'>('expense');
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState('Keperluan');
  const [walletId, setWalletId] = useState(wallets[0]?.id || '');
  const [frequency, setFrequency] = useState<RecurringFrequency>('monthly');
  const [nextRunDate, setNextRunDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [note, setNote] = useState('');
  const [ruleSearch, setRuleSearch] = useState('');

  const qRule = ruleSearch.trim().toLowerCase();
  const filteredRules = rules.filter(
    (r) =>
      !qRule ||
      r.title.toLowerCase().includes(qRule) ||
      r.category.toLowerCase().includes(qRule) ||
      (r.note || '').toLowerCase().includes(qRule),
  );

  const openCreate = () => {
    setEditingRule(null);
    setType('expense');
    setTitle('');
    setAmount('');
    setCategory('Keperluan');
    setWalletId(wallets[0]?.id || '');
    setFrequency('monthly');
    setNextRunDate(new Date().toISOString().slice(0, 10));
    setNote('');
    setModalOpen(true);
  };

  const openEdit = (rule: RecurringRule) => {
    setEditingRule(rule);
    setType(rule.type);
    setTitle(rule.title);
    setAmount(formatNominalInput(String(rule.amount)));
    setCategory(rule.category);
    setWalletId(rule.walletId);
    setFrequency(rule.frequency);
    setNextRunDate(rule.nextRunDate);
    setNote(rule.note || '');
    setModalOpen(true);
  };

  const categoryOptions =
    type === 'income'
      ? Array.from(new Set(['Gaji', 'Bonus', 'Freelance', 'Lainnya', ...customCategories.income]))
      : Array.from(
          new Set(['Makan', 'Transport', 'Jajan', 'Keperluan', 'Game', ...customCategories.expense]),
        );

  return (
    <>
      <div
        data-tour="recurring-section"
        className="rounded-3xl bg-white p-5 sm:p-6 border border-slate-100 shadow-sm space-y-3.5"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <CalendarClock className="w-4 h-4 text-[#0369A1] shrink-0" />
            <h3 className="font-bold text-[#1E3A5F] truncate">Transaksi Berulang</h3>
          </div>
          <button
            type="button"
            onClick={openCreate}
            className="text-xs font-bold text-[#9D174D] bg-[#FFF0F6] hover:bg-pink-100 px-2.5 py-1 rounded-full border border-[#FFB7D5] shrink-0 transition"
          >
            + Tambah Rutin
          </button>
        </div>

        {rules.length > 0 && (
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Cari jadwal rutin..."
              value={ruleSearch}
              onChange={(e) => setRuleSearch(e.target.value)}
              className="w-full pl-8 pr-3 py-1.5 rounded-2xl bg-[#F8FCFF] border border-[#B8E0F6] text-xs text-[#1E3A5F]"
            />
          </div>
        )}

        {rules.length === 0 ? (
          <div className="text-center py-3 px-2 rounded-2xl bg-[#F8FCFF] border border-dashed border-[#B8E0F6]">
            <p className="text-xs font-semibold text-slate-600">Belum ada jadwal rutin.</p>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Otomatis catat gaji, kos, WiFi, atau langganan tiap bulan!
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {filteredRules.map((rule) => {
              const walletName = wallets.find((w) => w.id === rule.walletId)?.name || 'Dompet';
              return (
                <div
                  key={rule.id}
                  className={`p-3 rounded-2xl border space-y-2 transition ${
                    rule.active
                      ? 'bg-[#F8FCFF] border-[#B8E0F6]/80'
                      : 'bg-slate-50 border-slate-200 opacity-75'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-xs font-bold text-[#1E3A5F] truncate">{rule.title}</span>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                            rule.type === 'income'
                              ? 'bg-[#EBF5FF] text-[#0369A1]'
                              : 'bg-[#FFF0F6] text-[#BE185D]'
                          }`}
                        >
                          {FREQ_LABELS[rule.frequency]}
                        </span>
                        {!rule.active && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-200 text-slate-600">
                            Dijeda
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-400 mt-0.5 truncate">
                        {rule.category} • {walletName} • Berikutnya: {rule.nextRunDate}
                      </p>
                    </div>
                    <span
                      className={`text-xs font-extrabold tabular-nums whitespace-nowrap ${
                        rule.type === 'income' ? 'text-emerald-600' : 'text-rose-600'
                      }`}
                    >
                      {hideBalances
                        ? 'Rp ••••'
                        : `${rule.type === 'income' ? '+' : '-'}${formatRupiah(rule.amount)}`}
                    </span>
                  </div>

                  <div className="flex items-center justify-end gap-1.5">
                    <button
                      type="button"
                      onClick={() => void onRunRuleNow(rule)}
                      title="Catat sekarang juga"
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-white hover:bg-sky-50 text-[#0369A1] border border-[#B8E0F6] text-[10.5px] font-bold transition"
                    >
                      <RefreshCw className="w-3 h-3" />
                      Catat 1x
                    </button>
                    <button
                      type="button"
                      onClick={() => void onToggleRuleActive(rule)}
                      title={rule.active ? 'Jeda jadwal' : 'Aktifkan kembali'}
                      aria-label={rule.active ? 'Jeda jadwal' : 'Aktifkan kembali'}
                      className="w-7 h-7 rounded-xl bg-white hover:bg-amber-50 text-[#1E3A5F] border border-slate-200 flex items-center justify-center"
                    >
                      {rule.active ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => openEdit(rule)}
                      title="Ubah jadwal"
                      aria-label={`Ubah jadwal ${rule.title}`}
                      className="w-7 h-7 rounded-xl bg-[#EBF5FF] text-[#0369A1] border border-[#B8E0F6] flex items-center justify-center"
                    >
                      <Pencil className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteRule(rule)}
                      title="Hapus jadwal"
                      aria-label={`Hapus jadwal ${rule.title}`}
                      className="w-7 h-7 rounded-xl bg-[#FFF0F6] text-[#DB2777] border border-[#FFB7D5] flex items-center justify-center"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {modalOpen && (
        <div
          onClick={() => setModalOpen(false)}
          className="fixed inset-0 z-50 bg-slate-900/35 flex items-end sm:items-center justify-center p-3 sm:p-4"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={async (e) => {
              e.preventDefault();
              const parsedAmt = parseNominal(amount);
              if (!title.trim() || !parsedAmt || parsedAmt <= 0) {
                onError('Isi nama transaksi rutin dan nominal yang valid ya!');
                return;
              }
              const rule: RecurringRule = {
                id: editingRule ? editingRule.id : 'rec-' + Date.now(),
                title: title.trim(),
                amount: parsedAmt,
                type,
                category: category.trim() || 'Lainnya',
                walletId: walletId || wallets[0]?.id || 'w-bca',
                frequency,
                nextRunDate: nextRunDate || new Date().toISOString().slice(0, 10),
                active: editingRule ? editingRule.active : true,
                ...(note.trim() ? { note: note.trim() } : {}),
                ...(editingRule?.lastRunDate ? { lastRunDate: editingRule.lastRunDate } : {}),
              };
              await onSaveRule(rule, Boolean(editingRule));
              setModalOpen(false);
            }}
            className="bg-white w-full max-w-md max-h-[90vh] overflow-y-auto rounded-3xl p-5 sm:p-6 border-2 border-[#B8E0F6] shadow-2xl space-y-3.5 animate-[fadeInUp_0.25s_ease-out]"
          >
            <div className="flex items-center justify-between">
              <h4 className="font-extrabold text-[#1E3A5F] text-base">
                {editingRule ? 'Ubah Transaksi Berulang' : 'Tambah Transaksi Berulang'}
              </h4>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-full bg-slate-100 text-slate-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {(['expense', 'income'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => {
                    setType(t);
                    setCategory(t === 'income' ? 'Gaji' : 'Keperluan');
                  }}
                  className={`py-2 rounded-2xl text-xs font-bold border transition ${
                    type === t
                      ? t === 'expense'
                        ? 'bg-[#FFF0F6] border-[#FFB7D5] text-[#9D174D]'
                        : 'bg-[#EBF5FF] border-[#B8E0F6] text-[#0369A1]'
                      : 'bg-slate-50 border-slate-100 text-slate-400'
                  }`}
                >
                  {t === 'expense' ? 'Pengeluaran Rutin' : 'Pemasukan Rutin'}
                </button>
              ))}
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-500 mb-1">Nama Transaksi</label>
              <input
                type="text"
                required
                placeholder="Misal: WiFi Kos / Gaji Bulanan"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full px-4 py-2.5 rounded-2xl bg-slate-50 border border-slate-200 text-sm text-[#1E3A5F]"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-500 mb-1">Nominal (Rp)</label>
                <div className="relative">
                  <span className="absolute left-3 top-2.5 text-xs font-bold text-slate-400">Rp</span>
                  <input
                    type="text"
                    inputMode="numeric"
                    required
                    placeholder="250.000"
                    value={amount}
                    onChange={(e) => setAmount(formatNominalInput(e.target.value))}
                    className="w-full pl-8 pr-3 py-2.5 rounded-2xl bg-slate-50 border border-slate-200 text-sm font-semibold text-[#1E3A5F]"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-500 mb-1">Frekuensi</label>
                <select
                  value={frequency}
                  onChange={(e) => setFrequency(e.target.value as RecurringFrequency)}
                  className="w-full px-3 py-2.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs font-semibold text-[#1E3A5F]"
                >
                  <option value="daily">Harian</option>
                  <option value="weekly">Mingguan</option>
                  <option value="monthly">Bulanan</option>
                  <option value="yearly">Tahunan</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-500 mb-1">Kategori</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs font-semibold text-[#1E3A5F]"
                >
                  {categoryOptions.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-500 mb-1">Dompet</label>
                <WalletSelect wallets={wallets} value={walletId} onChange={setWalletId} />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-500 mb-1">Jadwal Berikutnya</label>
                <input
                  type="date"
                  required
                  value={nextRunDate}
                  onChange={(e) => setNextRunDate(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs font-medium text-[#1E3A5F]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-500 mb-1">Catatan (Opsional)</label>
                <input
                  type="text"
                  placeholder="Misal: Jatuh tempo tgl 5"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs text-[#1E3A5F]"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="py-2.5 rounded-2xl bg-sky-300 hover:bg-sky-400 text-white font-bold text-xs border-b-2 border-sky-400"
              >
                Batal
              </button>
              <button
                type="submit"
                className="py-2.5 rounded-2xl bg-pink-300 hover:bg-pink-400 text-white font-bold text-xs border-b-2 border-pink-400 inline-flex items-center justify-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                {editingRule ? 'Simpan Perubahan' : 'Simpan Jadwal'}
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
