import { useState } from 'react';
import { Copy, Plus, Trash2, Users, X } from 'lucide-react';
import { formatHariTanggal, formatNominalInput, formatRupiah, parseNominal } from '../data/initialData';
import type { SharedBookDoc } from '../lib/sharedBook';

interface SharedBookModalProps {
  open: boolean;
  onClose: () => void;
  book: SharedBookDoc | null;
  userId: string;
  userName: string;
  onCreateBook: (name: string) => Promise<void>;
  onJoinBook: (code: string) => Promise<void>;
  onLeaveBook: () => void;
  onAddEntry: (payload: {
    title: string;
    amount: number;
    type: 'income' | 'expense';
    category: string;
  }) => Promise<void>;
  onDeleteEntry: (entryId: string) => Promise<void>;
  onNotify: (msg: string) => void;
  onError: (msg: string) => void;
}

export function SharedBookModal({
  open,
  onClose,
  book,
  userId,
  onCreateBook,
  onJoinBook,
  onLeaveBook,
  onAddEntry,
  onDeleteEntry,
  onNotify,
  onError,
}: SharedBookModalProps) {
  const [newBookName, setNewBookName] = useState('');
  const [joinCode, setJoinCode] = useState('');
  const [busy, setBusy] = useState(false);

  const [entryType, setEntryType] = useState<'expense' | 'income'>('expense');
  const [entryTitle, setEntryTitle] = useState('');
  const [entryAmount, setEntryAmount] = useState('');
  const [entryCategory, setEntryCategory] = useState('Makan');

  if (!open) return null;

  const totalIncome = book
    ? book.entries.filter((e) => e.type === 'income').reduce((a, b) => a + b.amount, 0)
    : 0;
  const totalExpense = book
    ? book.entries.filter((e) => e.type === 'expense').reduce((a, b) => a + b.amount, 0)
    : 0;
  const sharedBalance = totalIncome - totalExpense;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[2px] flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white w-full max-w-md max-h-[88vh] overflow-y-auto rounded-3xl p-5 sm:p-6 border-2 border-[#B8E0F6] shadow-2xl space-y-4 animate-[fadeInUp_0.25s_ease-out]"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="w-9 h-9 rounded-2xl bg-[#FFF0F6] border border-[#FFB7D5] flex items-center justify-center">
              <Users className="w-4 h-4 text-[#DB2777]" />
            </span>
            <div>
              <h3 className="font-extrabold text-[#1E3A5F] text-base">
                {book ? book.name : 'Buku Kas Bersama'}
              </h3>
              <p className="text-[11px] text-slate-400">
                Catat bareng pasangan, keluarga, atau teman kos real-time
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full bg-slate-100 text-slate-500"
            aria-label="Tutup modal buku bersama"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {!book ? (
          <div className="space-y-4">
            <div className="rounded-2xl bg-[#EBF5FF]/70 border border-[#B8E0F6] p-3.5 space-y-2.5">
              <p className="text-xs font-extrabold text-[#1E3A5F]">Buat Buku Kas Baru</p>
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="Misal: Kas Keluarga / Kos Berdua"
                  value={newBookName}
                  onChange={(e) => setNewBookName(e.target.value)}
                  className="flex-1 px-3 py-2 rounded-xl bg-white border border-[#B8E0F6] text-xs font-semibold text-[#1E3A5F]"
                />
                <button
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    if (!newBookName.trim()) {
                      onError('Isi nama buku kas bersama dulu ya.');
                      return;
                    }
                    setBusy(true);
                    try {
                      await onCreateBook(newBookName.trim());
                      setNewBookName('');
                    } catch (err: unknown) {
                      onError(err instanceof Error ? err.message : 'Gagal membuat buku kas.');
                    } finally {
                      setBusy(false);
                    }
                  }}
                  className="px-3.5 py-2 rounded-xl bg-[#1E3A5F] text-white text-xs font-extrabold shrink-0"
                >
                  Buat
                </button>
              </div>
            </div>

            <div className="rounded-2xl bg-[#FFF0F6]/70 border border-[#FFB7D5] p-3.5 space-y-2.5">
              <p className="text-xs font-extrabold text-[#9D174D]">Gabung Pakai Kode</p>
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="Kode 6 huruf (mis. AB12CD)"
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                  className="flex-1 px-3 py-2 rounded-xl bg-white border border-[#FFB7D5] text-xs font-bold uppercase tracking-wider text-[#1E3A5F]"
                />
                <button
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    try {
                      await onJoinBook(joinCode);
                      setJoinCode('');
                    } catch (err: unknown) {
                      onError(err instanceof Error ? err.message : 'Kode tidak ditemukan.');
                    } finally {
                      setBusy(false);
                    }
                  }}
                  className="px-3.5 py-2 rounded-xl bg-[#DB2777] text-white text-xs font-extrabold shrink-0"
                >
                  Gabung
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Info Kode & Saldo Bersama */}
            <div className="rounded-2xl bg-gradient-to-br from-[#FFF0F6] to-[#EBF5FF] border-2 border-[#FFB7D5] p-3.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-[10px] font-bold text-slate-500">Saldo Kas Bersama</p>
                  <p className="text-lg font-black text-[#1E3A5F] tabular-nums">
                    {formatRupiah(sharedBalance)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(book.id).catch(() => {});
                    onNotify(`Kode "${book.id}" disalin! Bagikan ke pasangan/keluarga.`);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white border border-[#B8E0F6] text-[11px] font-extrabold text-[#0369A1]"
                >
                  <Copy className="w-3 h-3" />
                  Kode: {book.id}
                </button>
              </div>
              <div className="flex items-center justify-between text-[10px] text-slate-500 pt-1 border-t border-white/70">
                <span>Anggota ({book.memberUids.length}): {book.memberNames.slice(0, 3).join(', ')}</span>
                <button
                  type="button"
                  onClick={onLeaveBook}
                  className="font-bold text-[#DB2777] hover:underline"
                >
                  Ganti / Keluar
                </button>
              </div>
            </div>

            {/* Form Catat Bersama */}
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const amt = parseNominal(entryAmount);
                if (!amt || amt <= 0) {
                  onError('Masukkan nominal catatan bersama yang valid.');
                  return;
                }
                setBusy(true);
                try {
                  await onAddEntry({
                    title: entryTitle.trim() || entryCategory,
                    amount: amt,
                    type: entryType,
                    category: entryCategory,
                  });
                  setEntryTitle('');
                  setEntryAmount('');
                } catch (err: unknown) {
                  onError(err instanceof Error ? err.message : 'Gagal menambah catatan bersama.');
                } finally {
                  setBusy(false);
                }
              }}
              className="rounded-2xl bg-[#F8FCFF] border border-[#B8E0F6] p-3 space-y-2.5"
            >
              <div className="grid grid-cols-2 gap-1.5">
                {(['expense', 'income'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setEntryType(t)}
                    className={`py-1.5 rounded-xl text-[11px] font-bold border ${
                      entryType === t
                        ? t === 'expense'
                          ? 'bg-[#FFF0F6] border-[#DB2777] text-[#9D174D]'
                          : 'bg-[#EBF5FF] border-[#0369A1] text-[#0369A1]'
                        : 'bg-white border-slate-200 text-slate-500'
                    }`}
                  >
                    {t === 'expense' ? 'Pengeluaran' : 'Pemasukan / Setor'}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <input
                  type="text"
                  placeholder="Keterangan"
                  value={entryTitle}
                  onChange={(e) => setEntryTitle(e.target.value)}
                  className="px-3 py-1.5 rounded-xl bg-white border border-[#B8E0F6] text-xs text-[#1E3A5F]"
                />
                <input
                  type="text"
                  inputMode="numeric"
                  placeholder="Nominal Rp"
                  value={entryAmount}
                  onChange={(e) => setEntryAmount(formatNominalInput(e.target.value))}
                  className="px-3 py-1.5 rounded-xl bg-white border border-[#B8E0F6] text-xs font-bold text-[#1E3A5F]"
                />
              </div>
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  placeholder="Kategori (Makan/Belanja/Setoran)"
                  value={entryCategory}
                  onChange={(e) => setEntryCategory(e.target.value)}
                  className="flex-1 px-3 py-1.5 rounded-xl bg-white border border-[#B8E0F6] text-xs text-[#1E3A5F]"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-xl bg-[#1E3A5F] text-white text-xs font-extrabold shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Catat
                </button>
              </div>
            </form>

            {/* Daftar Transaksi Bersama */}
            <div className="space-y-2 max-h-56 overflow-y-auto pr-0.5">
              {book.entries.length === 0 ? (
                <p className="text-center text-[11px] text-slate-400 py-4">
                  Belum ada catatan di buku bersama ini.
                </p>
              ) : (
                book.entries.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-2 rounded-2xl bg-[#F8FCFF] border border-[#B8E0F6] p-2.5"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[#1E3A5F] truncate">{item.title}</p>
                      <p className="text-[10px] text-slate-400">
                        {item.category} • {formatHariTanggal(item.date, true)} • oleh {item.authorName}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span
                        className={`text-xs font-extrabold tabular-nums ${
                          item.type === 'income' ? 'text-emerald-600' : 'text-rose-600'
                        }`}
                      >
                        {item.type === 'income' ? '+' : '-'}
                        {formatRupiah(item.amount)}
                      </span>
                      {(item.authorUid === userId || book.ownerUid === userId) && (
                        <button
                          type="button"
                          onClick={() => void onDeleteEntry(item.id)}
                          className="w-6 h-6 rounded-lg bg-[#FFF0F6] text-[#DB2777] flex items-center justify-center"
                          title="Hapus"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
