import { useMemo, useRef, useState } from 'react';
import {
  Calendar,
  Download,
  FileJson,
  Sparkles,
  Tag,
  TrendingDown,
  TrendingUp,
  Upload,
} from 'lucide-react';
import { formatRupiah } from '../data/initialData';
import {
  computeDailyCalendarMap,
  computeMonthlyCashflowSeries,
  computeMonthlyInsights,
  computeSavingsRate,
  computeYearInReview,
  filterTransactionsByDateRange,
  filterTransactionsByPeriod,
  getCurrentMonthKey,
  getPreviousMonthKey,
  maskMoneyDisplay,
} from '../lib/financeMath';
import type { ExportFormat } from '../lib/exportFiles';
import type { Transaction } from '../types/finance';
import { CatPieChartEmptySvg, CatQuestionNotebookSvg } from './PastelIllustrations';

interface ReportsTabProps {
  transactions: Transaction[];
  totalBalance?: number;
  hideBalances: boolean;
  onRequestExport: (format: ExportFormat, periodLabel: string, filteredTx: Transaction[]) => void;
  onExportBackupJson: () => void;
  onImportBackupJson: (file: File) => Promise<void>;
  onImportCsv?: (file: File) => Promise<void>;
}

type PeriodMode = 'this_month' | 'last_month' | 'all' | 'custom' | 'range';

export function ReportsTab({
  transactions,
  totalBalance = 0,
  hideBalances,
  onRequestExport,
  onExportBackupJson,
  onImportBackupJson,
  onImportCsv,
}: ReportsTabProps) {
  const [periodMode, setPeriodMode] = useState<PeriodMode>('this_month');
  const [customMonth, setCustomMonth] = useState<string>(() => getCurrentMonthKey());
  const [rangeStart, setRangeStart] = useState<string>(() => `${getCurrentMonthKey()}-01`);
  const [rangeEnd, setRangeEnd] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [tagFilter, setTagFilter] = useState<string>('all');
  const [selectedCalDate, setSelectedCalDate] = useState<string | null>(null);
  const [reviewYear, setReviewYear] = useState<string>(() => String(new Date().getFullYear()));
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const csvInputRef = useRef<HTMLInputElement | null>(null);

  const availableYears = useMemo(() => {
    const years = new Set<string>([String(new Date().getFullYear())]);
    for (const tx of transactions) {
      const y = (tx.date || '').slice(0, 4);
      if (/^\d{4}$/.test(y)) years.add(y);
    }
    return Array.from(years).sort((a, b) => b.localeCompare(a));
  }, [transactions]);

  const yearReview = useMemo(
    () => computeYearInReview(transactions, reviewYear),
    [transactions, reviewYear],
  );

  const downloadYearPosterPng = () => {
    const canvas = document.createElement('canvas');
    canvas.width = 900;
    canvas.height = 1120;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const grad = ctx.createLinearGradient(0, 0, 900, 1120);
    grad.addColorStop(0, '#EBF5FF');
    grad.addColorStop(0.55, '#FFF0F6');
    grad.addColorStop(1, '#FFF9E6');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 900, 1120);

    ctx.strokeStyle = '#1E3A5F';
    ctx.lineWidth = 8;
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.roundRect(54, 54, 792, 1012, 42);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#1E3A5F';
    ctx.font = '800 44px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(`Kilas Balik ${yearReview.year}`, 102, 148);
    ctx.fillStyle = '#DB2777';
    ctx.font = '700 22px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('Catatanku ID — Poster Ringkasan Keuangan Tahunan', 102, 192);

    const cards = [
      { label: 'Total Pemasukan', val: formatRupiah(yearReview.totalIncome), bg: '#EBF5FF', ink: '#0369A1', y: 245 },
      { label: 'Total Pengeluaran', val: formatRupiah(yearReview.totalExpense), bg: '#FFF0F6', ink: '#9D174D', y: 395 },
      { label: 'Selisih Tabungan Bersih', val: formatRupiah(yearReview.netSavings), bg: '#FFF9E6', ink: '#1E3A5F', y: 545 },
    ];
    for (const c of cards) {
      ctx.fillStyle = c.bg;
      ctx.beginPath();
      ctx.roundRect(102, c.y, 696, 122, 24);
      ctx.fill();
      ctx.strokeStyle = '#1E3A5F';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.fillStyle = c.ink;
      ctx.font = '700 20px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(c.label, 134, c.y + 44);
      ctx.font = '800 38px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(c.val, 134, c.y + 94);
    }

    ctx.fillStyle = '#1E3A5F';
    ctx.font = '700 24px "Plus Jakarta Sans", sans-serif';
    const metaLines = [
      `Total Transaksi: ${yearReview.txCount} catatan (${yearReview.activeDaysCount} hari aktif)`,
      `Rasio Tabungan: ${yearReview.savingsRate === null ? '-' : `${yearReview.savingsRate}%`}`,
      `Kategori Terbesar: ${
        yearReview.topExpenseCategory
          ? `${yearReview.topExpenseCategory.category} (${formatRupiah(yearReview.topExpenseCategory.amount)})`
          : '-'
      }`,
      `Bulan Teraktif: ${yearReview.busiestMonthLabel || '-'}`,
    ];
    metaLines.forEach((line, idx) => {
      ctx.fillText(line, 102, 745 + idx * 54);
    });

    ctx.fillStyle = '#64748B';
    ctx.font = '600 18px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('Dicatat rapi bersama Catatanku ID ✨', 102, 1018);

    const a = document.createElement('a');
    a.href = canvas.toDataURL('image/png');
    a.download = `catatanku-kilas-balik-${yearReview.year}.png`;
    a.click();
  };

  const availableTags = useMemo(() => {
    const set = new Set<string>();
    for (const tx of transactions) {
      for (const t of tx.tags || []) {
        if (t.trim()) set.add(t.trim());
      }
    }
    return Array.from(set);
  }, [transactions]);

  const activeMonthKey = useMemo(() => {
    if (periodMode === 'this_month') return getCurrentMonthKey();
    if (periodMode === 'last_month') return getPreviousMonthKey();
    if (periodMode === 'custom') return customMonth || getCurrentMonthKey();
    return 'all' as const;
  }, [periodMode, customMonth]);

  const calendarMonthKey = useMemo(() => {
    if (periodMode === 'last_month') return getPreviousMonthKey();
    if (periodMode === 'custom' && /^\d{4}-\d{2}$/.test(customMonth)) return customMonth;
    return getCurrentMonthKey();
  }, [periodMode, customMonth]);

  const periodLabel = useMemo(() => {
    if (periodMode === 'this_month') return 'Bulan Ini';
    if (periodMode === 'last_month') return 'Bulan Lalu';
    if (periodMode === 'all') return 'Semua Waktu';
    if (periodMode === 'range') return `${rangeStart} s/d ${rangeEnd}`;
    return customMonth;
  }, [periodMode, customMonth, rangeStart, rangeEnd]);

  const filteredTx = useMemo(() => {
    const base =
      periodMode === 'range'
        ? filterTransactionsByDateRange(transactions, rangeStart, rangeEnd)
        : filterTransactionsByPeriod(transactions, activeMonthKey);
    if (tagFilter === 'all') return base;
    return base.filter((t) => (t.tags || []).some((tg) => tg.toLowerCase() === tagFilter.toLowerCase()));
  }, [transactions, periodMode, activeMonthKey, rangeStart, rangeEnd, tagFilter]);

  const periodIncome = useMemo(
    () => filteredTx.filter((t) => t.type === 'income').reduce((a, c) => a + c.amount, 0),
    [filteredTx],
  );
  const periodExpense = useMemo(
    () => filteredTx.filter((t) => t.type === 'expense').reduce((a, c) => a + c.amount, 0),
    [filteredTx],
  );

  const cashflowSeries = useMemo(() => computeMonthlyCashflowSeries(transactions, 6), [transactions]);
  const insights = useMemo(
    () => computeMonthlyInsights(transactions, totalBalance),
    [transactions, totalBalance],
  );
  const savingsRate = useMemo(
    () => computeSavingsRate(periodIncome, periodExpense),
    [periodIncome, periodExpense],
  );
  const calendarMap = useMemo(
    () => computeDailyCalendarMap(transactions, calendarMonthKey),
    [transactions, calendarMonthKey],
  );
  const calendarDays = useMemo(() => {
    const [yy, mm] = calendarMonthKey.split('-').map((n) => parseInt(n, 10));
    if (!yy || !mm) return { leadingEmpty: 0, days: [] as string[] };
    const firstWeekday = new Date(yy, mm - 1, 1).getDay();
    const totalDays = new Date(yy, mm, 0).getDate();
    const days = Array.from({ length: totalDays }, (_, idx) =>
      `${calendarMonthKey}-${String(idx + 1).padStart(2, '0')}`,
    );
    return { leadingEmpty: firstWeekday, days };
  }, [calendarMonthKey]);
  const selectedDayTransactions = useMemo(
    () =>
      selectedCalDate
        ? transactions.filter((t) => (t.date || '').slice(0, 10) === selectedCalDate)
        : [],
    [transactions, selectedCalDate],
  );
  const maxCashflowVal = useMemo(
    () => Math.max(1, ...cashflowSeries.flatMap((m) => [m.income, m.expense])),
    [cashflowSeries],
  );

  const categoryEntries = useMemo(() => {
    const byCat: Record<string, number> = {};
    filteredTx
      .filter((t) => t.type === 'expense')
      .forEach((t) => {
        byCat[t.category] = (byCat[t.category] || 0) + t.amount;
      });
    return Object.entries(byCat).sort((a, b) => b[1] - a[1]);
  }, [filteredTx]);

  const colors = ['#7dd3fc', '#f9a8d4', '#bae6fd', '#fbcfe8', '#cbd5e1'];
  let donutOffset = 0;

  return (
    <section className="rounded-3xl bg-white p-5 sm:p-6 border-2 border-[#B8E0F6] shadow-sm space-y-5">
      <div data-tour="reports-section" className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="font-extrabold text-[#1E3A5F] text-lg">Laporan Keuangan</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Ringkasan arus kas ({periodLabel}) • {filteredTx.length} transaksi
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onRequestExport('csv', periodLabel, filteredTx)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-2xl bg-[#B8E0F6] hover:bg-sky-200 text-[#1E3A5F] border-2 border-[#1E3A5F] shadow-[0_2px_0_#1E3A5F] font-extrabold text-xs transition whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Ekspor CSV
            </button>
            <button
              type="button"
              onClick={() => onRequestExport('xlsx', periodLabel, filteredTx)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-2xl bg-[#FFB7D5] hover:bg-pink-300 text-[#1E3A5F] border-2 border-[#1E3A5F] shadow-[0_2px_0_#1E3A5F] font-extrabold text-xs transition whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Ekspor Excel
            </button>
            <button
              type="button"
              onClick={() => onRequestExport('pdf', periodLabel, filteredTx)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-2xl bg-[#FFF9E6] hover:bg-amber-100 text-[#1E3A5F] border-2 border-[#1E3A5F] shadow-[0_2px_0_#1E3A5F] font-extrabold text-xs transition whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Ekspor PDF
            </button>
          </div>
        </div>

        {/* Filter Periode */}
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'this_month', label: 'Bulan Ini' },
              { id: 'last_month', label: 'Bulan Lalu' },
              { id: 'all', label: 'Semua Waktu' },
              { id: 'custom', label: 'Pilih Bulan' },
              { id: 'range', label: 'Rentang Tanggal' },
            ] as Array<{ id: PeriodMode; label: string }>
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setPeriodMode(item.id)}
              className={`px-3 py-1.5 rounded-full text-xs font-bold border transition ${
                periodMode === item.id
                  ? 'bg-[#1E3A5F] text-white border-[#1E3A5F]'
                  : 'bg-[#F8FCFF] text-slate-600 border-[#B8E0F6] hover:bg-sky-50'
              }`}
            >
              {item.label}
            </button>
          ))}
          {periodMode === 'custom' && (
            <label className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#FFF0F6] border border-[#FFB7D5] text-xs font-bold text-[#1E3A5F]">
              <Calendar className="w-3.5 h-3.5 text-[#DB2777]" />
              <input
                type="month"
                value={customMonth}
                onChange={(e) => setCustomMonth(e.target.value)}
                className="bg-transparent text-xs font-bold text-[#1E3A5F] focus:outline-none"
              />
            </label>
          )}
          {periodMode === 'range' && (
            <div className="flex flex-wrap items-center gap-1.5">
              <label className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#EBF5FF] border border-[#B8E0F6] text-[11px] font-bold text-[#1E3A5F]">
                <span>Dari</span>
                <input
                  type="date"
                  value={rangeStart}
                  onChange={(e) => setRangeStart(e.target.value)}
                  className="bg-transparent text-[11px] font-bold text-[#1E3A5F] focus:outline-none"
                />
              </label>
              <label className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#FFF0F6] border border-[#FFB7D5] text-[11px] font-bold text-[#1E3A5F]">
                <span>Sampai</span>
                <input
                  type="date"
                  value={rangeEnd}
                  onChange={(e) => setRangeEnd(e.target.value)}
                  className="bg-transparent text-[11px] font-bold text-[#1E3A5F] focus:outline-none"
                />
              </label>
            </div>
          )}
        </div>

        {availableTags.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 text-[10.5px] font-bold text-slate-400">
              <Tag className="w-3 h-3" />
              Tag:
            </span>
            <button
              type="button"
              onClick={() => setTagFilter('all')}
              className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-bold border ${
                tagFilter === 'all'
                  ? 'bg-[#1E3A5F] text-white border-[#1E3A5F]'
                  : 'bg-[#F8FCFF] text-[#0369A1] border-[#B8E0F6]'
              }`}
            >
              Semua Tag
            </button>
            {availableTags.map((tg) => (
              <button
                key={tg}
                type="button"
                onClick={() => setTagFilter(tg)}
                className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-bold border ${
                  tagFilter === tg
                    ? 'bg-[#DB2777] text-white border-[#DB2777]'
                    : 'bg-[#FFF0F6] text-[#9D174D] border-[#FFB7D5]'
                }`}
              >
                #{tg}
              </button>
            ))}
          </div>
        )}

        <div className="grid grid-cols-2 gap-3">
          <div className="relative p-4 rounded-2xl bg-[#EBF5FF] border border-[#B8E0F6] overflow-hidden">
            <div className="flex items-center gap-1 text-xs font-semibold text-[#0369A1]">
              <span>Pemasukan</span>
              <TrendingUp className="w-3.5 h-3.5" />
            </div>
            <p className="text-base sm:text-xl font-extrabold text-[#1E3A5F] mt-1 tabular-nums break-words">
              {maskMoneyDisplay(formatRupiah(periodIncome), hideBalances)}
            </p>
          </div>

          <div className="relative p-3.5 sm:p-4 rounded-2xl bg-[#FFF0F6] border border-[#FFB7D5] overflow-hidden min-w-0">
            <div className="flex items-center gap-1 text-xs font-semibold text-[#BE185D]">
              <span>Pengeluaran</span>
              <TrendingDown className="w-3.5 h-3.5" />
            </div>
            <p className="text-base sm:text-xl font-extrabold text-[#1E3A5F] mt-1 tabular-nums break-words">
              {maskMoneyDisplay(formatRupiah(periodExpense), hideBalances)}
            </p>
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between p-4 rounded-2xl bg-[#FFF9E6] border border-amber-200/80 gap-3">
        <div>
          <p className="text-xs font-semibold text-amber-900/70">Selisih Bersih ({periodLabel})</p>
          <p className="text-xl font-extrabold text-[#1E3A5F] mt-1 tabular-nums">
            {maskMoneyDisplay(formatRupiah(periodIncome - periodExpense), hideBalances)}
          </p>
          <p className="text-[11px] font-bold text-[#0369A1] mt-1">
            Rasio Tabungan:{' '}
            {savingsRate === null
              ? 'Belum ada pemasukan'
              : `${savingsRate}% dari pemasukan tersimpan`}
          </p>
        </div>
        <CatQuestionNotebookSvg />
      </div>

      {/* Insight Pintar & Safe-to-Spend Harian */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <div className="p-3 rounded-2xl bg-[#F4FAFF] border border-[#B8E0F6] space-y-0.5 min-w-0">
          <p className="text-[10.5px] font-bold text-[#0369A1]">Batas Aman Harian</p>
          <p className="text-sm font-extrabold text-[#1E3A5F] tabular-nums break-words">
            {maskMoneyDisplay(formatRupiah(insights.dailySafeSpend), hideBalances)}
            <span className="text-[10px] font-semibold text-slate-500"> / hari</span>
          </p>
          <p className="text-[10px] text-slate-500">
            Estimasi untuk {insights.remainingDaysInMonth} hari tersisa bulan ini
          </p>
        </div>

        <div className="p-3 rounded-2xl bg-[#FFF0F6] border border-[#FFB7D5] space-y-0.5 min-w-0">
          <p className="text-[10.5px] font-bold text-[#BE185D]">Vs Bulan Lalu</p>
          <p className="text-sm font-extrabold text-[#1E3A5F] tabular-nums">
            {insights.expenseDeltaPercent === null
              ? 'Belum ada pembanding'
              : `${insights.expenseDeltaPercent > 0 ? '+' : ''}${insights.expenseDeltaPercent}% pengeluaran`}
          </p>
          <p className="text-[10px] text-slate-500">
            Bulan lalu: {maskMoneyDisplay(formatRupiah(insights.lastMonthExpense), hideBalances)}
          </p>
        </div>

        <div className="p-3 rounded-2xl bg-[#F8FCFF] border border-[#B8E0F6] space-y-0.5 min-w-0">
          <p className="text-[10.5px] font-bold text-[#0369A1]">Kategori Terbesar</p>
          <p className="text-sm font-extrabold text-[#1E3A5F] truncate">
            {insights.topCategory ? insights.topCategory.category : '-'}
          </p>
          <p className="text-[10px] text-slate-500 tabular-nums">
            {insights.topCategory
              ? maskMoneyDisplay(formatRupiah(insights.topCategory.amount), hideBalances)
              : 'Belum ada pengeluaran bulan ini'}
          </p>
        </div>
      </div>

      {/* Tren Arus Kas 6 Bulan Terakhir */}
      <div className="pt-4 border-t border-slate-100 space-y-3">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <h4 className="font-bold text-[#1E3A5F] text-sm">Tren 6 Bulan Terakhir</h4>
          <div className="flex items-center gap-3 text-[11px] font-semibold text-slate-500">
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-sm bg-sky-300 inline-block" />
              Masuk
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-sm bg-pink-300 inline-block" />
              Keluar
            </span>
          </div>
        </div>
        <div className="grid grid-cols-6 gap-2 items-end h-32 p-3 rounded-2xl bg-[#F8FCFF] border border-[#B8E0F6]/70">
          {cashflowSeries.map((m) => {
            const incH = Math.max(m.income > 0 ? 10 : 3, Math.round((m.income / maxCashflowVal) * 86));
            const expH = Math.max(m.expense > 0 ? 10 : 3, Math.round((m.expense / maxCashflowVal) * 86));
            return (
              <div key={m.monthKey} className="flex flex-col items-center gap-1.5 h-full justify-end">
                <div className="flex items-end gap-1 h-[90px]">
                  <div
                    className="w-3 sm:w-4 rounded-t-md bg-sky-300 transition-all"
                    style={{ height: `${incH}px` }}
                    title={`Masuk ${m.label}: ${formatRupiah(m.income)}`}
                  />
                  <div
                    className="w-3 sm:w-4 rounded-t-md bg-pink-300 transition-all"
                    style={{ height: `${expH}px` }}
                    title={`Keluar ${m.label}: ${formatRupiah(m.expense)}`}
                  />
                </div>
                <span className="text-[10px] font-bold text-[#1E3A5F]">{m.label}</span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Kategori Donut Chart (SVG) */}
      <div className="pt-4 border-t border-slate-100">
        <h4 className="font-bold text-[#1E3A5F] text-sm mb-3">
          Proporsi Pengeluaran per Kategori ({periodLabel})
        </h4>
        {categoryEntries.length === 0 ? (
          <div className="flex flex-col items-center text-center py-4">
            <CatPieChartEmptySvg />
            <p className="text-xs font-bold text-[#1E3A5F] mt-2">Belum ada data pengeluaran.</p>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Catat transaksi atau ubah filter periode untuk melihat grafik kategori!
            </p>
          </div>
        ) : (
          <div className="flex flex-col sm:flex-row items-center gap-6">
            <svg viewBox="0 0 36 36" className="w-36 h-36 -rotate-90 shrink-0">
              {categoryEntries.map(([cat, val], idx) => {
                const pct = periodExpense > 0 ? (val / periodExpense) * 100 : 0;
                const dash = `${pct} ${100 - pct}`;
                const el = (
                  <circle
                    key={cat}
                    cx="18"
                    cy="18"
                    r="15.915"
                    fill="transparent"
                    stroke={colors[idx % colors.length]}
                    strokeWidth="4.5"
                    strokeDasharray={dash}
                    strokeDashoffset={-donutOffset}
                  />
                );
                donutOffset += pct;
                return el;
              })}
            </svg>
            <div className="flex-1 w-full space-y-2">
              {categoryEntries.map(([cat, val], idx) => {
                const pct = periodExpense > 0 ? Math.round((val / periodExpense) * 100) : 0;
                return (
                  <div key={cat} className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2">
                      <span
                        className="w-3 h-3 rounded-full"
                        style={{ backgroundColor: colors[idx % colors.length] }}
                      />
                      <span className="font-medium text-slate-700">{cat}</span>
                    </div>
                    <span className="text-slate-500 tabular-nums">
                      {maskMoneyDisplay(formatRupiah(val), hideBalances)} ({pct}%)
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Kilas Balik Tahunan (Year-in-Review Poster Card) */}
      <div className="pt-4 border-t border-slate-100 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#DB2777]" />
            <h4 className="font-bold text-[#1E3A5F] text-sm">
              Poster Kilas Balik {yearReview.year}
            </h4>
            {availableYears.length > 1 && (
              <select
                value={reviewYear}
                onChange={(e) => setReviewYear(e.target.value)}
                aria-label="Pilih tahun kilas balik"
                className="px-2 py-0.5 rounded-full bg-[#F4FAFF] border border-[#B8E0F6] text-[11px] font-bold text-[#1E3A5F]"
              >
                {availableYears.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            )}
          </div>
          <button
            type="button"
            onClick={downloadYearPosterPng}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-2xl bg-[#FFF0F6] hover:bg-pink-100 text-[#9D174D] border-2 border-[#1E3A5F] shadow-[0_2px_0_#1E3A5F] text-xs font-extrabold transition"
          >
            <Download className="w-3.5 h-3.5" />
            Simpan Poster (.png)
          </button>
        </div>

        <div className="rounded-3xl bg-gradient-to-br from-[#EBF5FF] via-[#FFF0F6] to-[#FFF9E6] border-2 border-[#1E3A5F] p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-xs font-extrabold text-[#1E3A5F]">
                Year-in-Review {yearReview.year}
              </p>
              <p className="text-[10.5px] text-slate-600">
                {yearReview.txCount} catatan di {yearReview.activeDaysCount} hari aktif
                {yearReview.busiestMonthLabel ? ` • Teraktif: ${yearReview.busiestMonthLabel}` : ''}
              </p>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-white border border-[#1E3A5F] text-[11px] font-extrabold text-[#0369A1]">
              {yearReview.savingsRate === null ? 'Rasio -' : `Tabung ${yearReview.savingsRate}%`}
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
            <div className="rounded-2xl bg-white/90 border border-[#B8E0F6] p-2.5">
              <p className="text-[10px] font-bold text-[#0369A1]">Pemasukan {yearReview.year}</p>
              <p className="font-extrabold text-[#1E3A5F] tabular-nums">
                {maskMoneyDisplay(formatRupiah(yearReview.totalIncome), hideBalances)}
              </p>
            </div>
            <div className="rounded-2xl bg-white/90 border border-[#FFB7D5] p-2.5">
              <p className="text-[10px] font-bold text-[#9D174D]">Pengeluaran {yearReview.year}</p>
              <p className="font-extrabold text-[#1E3A5F] tabular-nums">
                {maskMoneyDisplay(formatRupiah(yearReview.totalExpense), hideBalances)}
              </p>
            </div>
            <div className="rounded-2xl bg-white/90 border border-amber-200 p-2.5">
              <p className="text-[10px] font-bold text-amber-900">Kategori Teratas</p>
              <p className="font-extrabold text-[#1E3A5F] truncate">
                {yearReview.topExpenseCategory
                  ? `${yearReview.topExpenseCategory.category} (${maskMoneyDisplay(formatRupiah(yearReview.topExpenseCategory.amount), hideBalances)})`
                  : '-'}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Backup & Restore JSON */}
      <div className="pt-4 border-t border-slate-100 space-y-3">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <h4 className="font-bold text-[#1E3A5F] text-sm">
            Kalender Keuangan ({calendarMonthKey})
          </h4>
          <div className="flex items-center gap-2 text-[10px] font-bold text-slate-500">
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-200 border border-emerald-400" />
              Hemat
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-full bg-pink-200 border border-pink-400" />
              Boros
            </span>
          </div>
        </div>
        <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-bold text-slate-400">
          {['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'].map((d) => (
            <span key={d}>{d}</span>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-1">
          {Array.from({ length: calendarDays.leadingEmpty }).map((_, i) => (
            <div key={`empty-${i}`} className="h-10 rounded-xl" />
          ))}
          {calendarDays.days.map((dayIso) => {
            const info = calendarMap[dayIso];
            const exp = info?.expense || 0;
            const inc = info?.income || 0;
            const dayNum = Number(dayIso.slice(-2));
            const selected = selectedCalDate === dayIso;
            const tone =
              exp >= 150_000
                ? 'bg-[#FFF0F6] border-[#FFB7D5] text-[#9D174D]'
                : exp > 0
                  ? 'bg-[#FFF9E6] border-amber-200 text-amber-900'
                  : inc > 0
                    ? 'bg-[#EBF5FF] border-[#B8E0F6] text-[#0369A1]'
                    : 'bg-[#F8FCFF] border-slate-100 text-slate-500';
            return (
              <button
                key={dayIso}
                type="button"
                onClick={() => setSelectedCalDate((prev) => (prev === dayIso ? null : dayIso))}
                className={`h-10 rounded-xl border flex flex-col items-center justify-center leading-tight transition ${tone} ${
                  selected ? 'ring-2 ring-[#1E3A5F]' : ''
                }`}
              >
                <span className="text-[11px] font-extrabold">{dayNum}</span>
                {info && (
                  <span className="text-[8px] font-bold truncate max-w-[92%]">
                    {exp > 0 ? `-${Math.round(exp / 1000)}rb` : `+${Math.round(inc / 1000)}rb`}
                  </span>
                )}
              </button>
            );
          })}
        </div>
        {selectedCalDate && (
          <div className="rounded-2xl bg-[#F8FCFF] border-2 border-[#B8E0F6] p-3 space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-xs font-extrabold text-[#1E3A5F]">
                Catatan Tanggal {selectedCalDate} ({selectedDayTransactions.length})
              </p>
              <button
                type="button"
                onClick={() => setSelectedCalDate(null)}
                className="text-[10px] font-bold text-[#0369A1]"
              >
                Tutup
              </button>
            </div>
            {selectedDayTransactions.length === 0 ? (
              <p className="text-[11px] text-emerald-700 font-semibold">
                Hari No-Spend! Tidak ada pengeluaran di tanggal ini 🎉
              </p>
            ) : (
              <div className="space-y-1.5">
                {selectedDayTransactions.map((tx) => (
                  <div
                    key={tx.id}
                    className="flex items-center justify-between text-[11px] bg-white rounded-xl px-2.5 py-1.5 border border-[#B8E0F6]/60"
                  >
                    <span className="font-semibold text-[#1E3A5F] truncate pr-2">
                      {tx.title} ({tx.category})
                    </span>
                    <span
                      className={`font-extrabold tabular-nums shrink-0 ${
                        tx.type === 'income' ? 'text-emerald-600' : 'text-rose-600'
                      }`}
                    >
                      {maskMoneyDisplay(
                        `${tx.type === 'income' ? '+' : tx.type === 'expense' ? '-' : ''}${formatRupiah(tx.amount)}`,
                        hideBalances,
                      )}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Kilas Balik Tahunan (Year-in-Review Poster Card) */}
      <div className="pt-4 border-t border-slate-100 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#DB2777]" />
            <h4 className="font-bold text-[#1E3A5F] text-sm">
              Poster Kilas Balik {yearReview.year}
            </h4>
            {availableYears.length > 1 && (
              <select
                value={reviewYear}
                onChange={(e) => setReviewYear(e.target.value)}
                aria-label="Pilih tahun kilas balik"
                className="px-2 py-0.5 rounded-full bg-[#F4FAFF] border border-[#B8E0F6] text-[11px] font-bold text-[#1E3A5F]"
              >
                {availableYears.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            )}
          </div>
          <button
            type="button"
            onClick={downloadYearPosterPng}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-2xl bg-[#FFF0F6] hover:bg-pink-100 text-[#9D174D] border-2 border-[#1E3A5F] shadow-[0_2px_0_#1E3A5F] text-xs font-extrabold transition"
          >
            <Download className="w-3.5 h-3.5" />
            Simpan Poster (.png)
          </button>
        </div>

        <div className="rounded-3xl bg-gradient-to-br from-[#EBF5FF] via-[#FFF0F6] to-[#FFF9E6] border-2 border-[#1E3A5F] p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-xs font-extrabold text-[#1E3A5F]">
                Year-in-Review {yearReview.year}
              </p>
              <p className="text-[10.5px] text-slate-600">
                {yearReview.txCount} catatan di {yearReview.activeDaysCount} hari aktif
                {yearReview.busiestMonthLabel ? ` • Teraktif: ${yearReview.busiestMonthLabel}` : ''}
              </p>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-white border border-[#1E3A5F] text-[11px] font-extrabold text-[#0369A1]">
              {yearReview.savingsRate === null ? 'Rasio -' : `Tabung ${yearReview.savingsRate}%`}
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
            <div className="rounded-2xl bg-white/90 border border-[#B8E0F6] p-2.5">
              <p className="text-[10px] font-bold text-[#0369A1]">Pemasukan {yearReview.year}</p>
              <p className="font-extrabold text-[#1E3A5F] tabular-nums">
                {maskMoneyDisplay(formatRupiah(yearReview.totalIncome), hideBalances)}
              </p>
            </div>
            <div className="rounded-2xl bg-white/90 border border-[#FFB7D5] p-2.5">
              <p className="text-[10px] font-bold text-[#9D174D]">Pengeluaran {yearReview.year}</p>
              <p className="font-extrabold text-[#1E3A5F] tabular-nums">
                {maskMoneyDisplay(formatRupiah(yearReview.totalExpense), hideBalances)}
              </p>
            </div>
            <div className="rounded-2xl bg-white/90 border border-amber-200 p-2.5">
              <p className="text-[10px] font-bold text-amber-900">Kategori Teratas</p>
              <p className="font-extrabold text-[#1E3A5F] truncate">
                {yearReview.topExpenseCategory
                  ? `${yearReview.topExpenseCategory.category} (${maskMoneyDisplay(formatRupiah(yearReview.topExpenseCategory.amount), hideBalances)})`
                  : '-'}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Backup & Restore JSON */}
      <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h4 className="font-bold text-[#1E3A5F] text-xs sm:text-sm">Cadangan &amp; Pulihkan Data (.json)</h4>
          <p className="text-[11px] text-slate-400">
            Simpan salinan lengkap dompet, transaksi, anggaran, target, &amp; utang atau impor kembali.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onExportBackupJson}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-2xl bg-[#F4FAFF] hover:bg-sky-100 text-[#0369A1] border border-[#B8E0F6] text-xs font-bold transition"
          >
            <FileJson className="w-3.5 h-3.5" />
            Backup JSON
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-2xl bg-[#FFF0F6] hover:bg-pink-100 text-[#9D174D] border border-[#FFB7D5] text-xs font-bold transition"
          >
            <Upload className="w-3.5 h-3.5" />
            Impor JSON
          </button>
          {onImportCsv && (
            <button
              type="button"
              onClick={() => csvInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-2xl bg-[#FFF9E6] hover:bg-amber-100 text-[#1E3A5F] border border-amber-300 text-xs font-bold transition"
            >
              <Upload className="w-3.5 h-3.5" />
              Impor CSV
            </button>
          )}
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (file) void onImportBackupJson(file);
            }}
          />
          {onImportCsv && (
            <input
              ref={csvInputRef}
              type="file"
              accept="text/csv,.csv"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (file) void onImportCsv(file);
              }}
            />
          )}
        </div>
      </div>
    </section>
  );
}
