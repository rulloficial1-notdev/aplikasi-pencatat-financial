import test from 'node:test';
import assert from 'node:assert/strict';
import {
  advanceRecurringDate,
  applyPartialDebtPayment,
  applyTransactionToWallets,
  computeDailyCalendarMap,
  computeMonthlyBudgetSpend,
  computeMonthlyCashflowSeries,
  computeMonthlyInsights,
  computeSavingsRate,
  computeSplitBill,
  computeStreakAndBadges,
  computeUnlockedBalance,
  convertForeignToIdr,
  filterTransactions,
  filterTransactionsByDateRange,
  filterTransactionsByPeriod,
  getDebtRemainingAmount,
  maskMoneyDisplay,
  mergeFinanceSnapshots,
  parseBankNotificationText,
  processDueRecurringRules,
  resolveNotificationRoute,
  validateBackupPayload,
  validateBudgetUsage,
} from '../apps/web/src/lib/financeMath.ts';
import { buildPdfBytes, parseCsvTransactions } from '../apps/web/src/lib/exportBuilders.ts';
import {
  buildSplitItems,
  guessWalletId,
  normalizeAiReceipt,
  parseIndonesianAmount,
  parseReceiptText,
  prepareReceiptItems,
  receiptItemCoverage,
  summarizeReceiptItems,
} from '../apps/web/src/lib/receiptParser.ts';

test('computeMonthlyBudgetSpend only counts expenses in the target month', () => {
  const txs = [
    { id: '1', title: 'Makan Siang', amount: 30000, type: 'expense', category: 'Makan', walletId: 'w1', date: '2026-12-05' },
    { id: '2', title: 'Makan Bulan Lalu', amount: 50000, type: 'expense', category: 'Makan', walletId: 'w1', date: '2026-11-28' },
    { id: '3', title: 'Gaji', amount: 5000000, type: 'income', category: 'Gaji', walletId: 'w1', date: '2026-12-01' },
  ];
  assert.equal(computeMonthlyBudgetSpend(txs, 'Makan', '2026-12'), 30000);
  assert.equal(computeMonthlyBudgetSpend(txs, 'Makan', '2026-11'), 50000);
});

test('validateBudgetUsage classifies safe, warning (>=80%), and over (>limit)', () => {
  const budget = { id: 'b1', category: 'Makan', limit: 100000, accent: 'sky' };
  assert.deepEqual(validateBudgetUsage(budget, 50000), { percent: 50, status: 'safe' });
  assert.deepEqual(validateBudgetUsage(budget, 80000), { percent: 80, status: 'warning' });
  assert.deepEqual(validateBudgetUsage(budget, 120000), { percent: 120, status: 'over' });
});

test('filterTransactions filters by query, type, wallet, and month', () => {
  const txs = [
    { id: '1', title: 'Es Matcha', amount: 25000, type: 'expense', category: 'Jajan', walletId: 'gopay', date: '2026-12-10', note: 'bareng teman' },
    { id: '2', title: 'Topup', amount: 100000, type: 'transfer', category: 'Transfer', walletId: 'bca', toWalletId: 'gopay', date: '2026-12-11' },
    { id: '3', title: 'Bonus', amount: 500000, type: 'income', category: 'Bonus', walletId: 'bca', date: '2026-11-20' },
  ];

  assert.equal(filterTransactions(txs, { query: 'teman' }).length, 1);
  assert.equal(filterTransactions(txs, { type: 'income' }).length, 1);
  assert.equal(filterTransactions(txs, { walletId: 'gopay' }).length, 2);
  assert.equal(filterTransactions(txs, { monthKey: '2026-12' }).length, 2);
});

test('filterTransactionsByPeriod and computeMonthlyCashflowSeries summarize monthly cashflow', () => {
  const txs = [
    { id: '1', title: 'Gaji', amount: 1000000, type: 'income', category: 'Gaji', walletId: 'w1', date: '2026-12-01' },
    { id: '2', title: 'Makan', amount: 200000, type: 'expense', category: 'Makan', walletId: 'w1', date: '2026-12-02' },
    { id: '3', title: 'Lama', amount: 50000, type: 'expense', category: 'Makan', walletId: 'w1', date: '2026-10-15' },
  ];
  assert.equal(filterTransactionsByPeriod(txs, '2026-12').length, 2);
  assert.equal(filterTransactionsByPeriod(txs, 'all').length, 3);

  const series = computeMonthlyCashflowSeries(txs, 3, new Date('2026-12-13T00:00:00Z'));
  assert.equal(series.length, 3);
  assert.deepEqual(series[2], { monthKey: '2026-12', label: 'Des', income: 1000000, expense: 200000 });
  assert.deepEqual(series[0], { monthKey: '2026-10', label: 'Okt', income: 0, expense: 50000 });
});

test('applyPartialDebtPayment reduces remaining amount and marks paid when full', () => {
  const debt = { id: 'd1', person: 'Raka', amount: 100000, kind: 'debt', paid: false, dueDate: '2026-12-20' };
  const afterFirst = applyPartialDebtPayment(debt, 40000);
  assert.equal(afterFirst.paid, false);
  assert.equal(getDebtRemainingAmount(afterFirst), 60000);

  const afterSecond = applyPartialDebtPayment(afterFirst, 80000);
  assert.equal(afterSecond.paid, true);
  assert.equal(afterSecond.paidAmount, 100000);
  assert.equal(getDebtRemainingAmount(afterSecond), 0);
});

test('applyTransactionToWallets mutates and reverses income, expense, and transfer accurately', () => {
  const wallets = [
    { id: 'bca', name: 'BCA', balance: 500000, accent: 'sky' },
    { id: 'gopay', name: 'GoPay', balance: 100000, accent: 'pink' },
  ];
  const transfer = {
    id: 't1',
    title: 'Topup',
    amount: 150000,
    type: 'transfer',
    category: 'Transfer',
    walletId: 'bca',
    toWalletId: 'gopay',
    date: '2026-12-13',
  };
  const after = applyTransactionToWallets(wallets, transfer, false);
  assert.equal(after[0].balance, 350000);
  assert.equal(after[1].balance, 250000);

  const reverted = applyTransactionToWallets(after, transfer, true);
  assert.equal(reverted[0].balance, 500000);
  assert.equal(reverted[1].balance, 100000);
});

test('validateBackupPayload rejects malformed JSON and normalizes valid backup', () => {
  assert.equal(validateBackupPayload({ foo: 'bar' }), null);
  const valid = validateBackupPayload({
    data: {
      wallets: [{ id: 'w1', name: 'Tunai', balance: 50000, accent: 'slate' }],
      transactions: [{ id: 't1', title: 'Bakso', amount: 15000, type: 'expense', category: 'Makan', walletId: 'w1', date: '2026-12-13' }],
    },
  });
  assert.ok(valid);
  assert.equal(valid.wallets.length, 1);
  assert.equal(valid.transactions.length, 1);
  assert.equal(maskMoneyDisplay('Rp 50.000', true), 'Rp ••••••');
  assert.equal(maskMoneyDisplay('Rp 50.000', false), 'Rp 50.000');
});

test('advanceRecurringDate handles daily, weekly, monthly clamping, and yearly', () => {
  assert.equal(advanceRecurringDate('2026-12-13', 'daily'), '2026-12-14');
  assert.equal(advanceRecurringDate('2026-12-13', 'weekly'), '2026-12-20');
  assert.equal(advanceRecurringDate('2026-01-31', 'monthly'), '2026-02-28');
  assert.equal(advanceRecurringDate('2024-02-29', 'yearly'), '2025-02-28');
});

test('processDueRecurringRules creates due transactions, updates wallets, and skips paused rules', () => {
  const wallets = [{ id: 'bca', name: 'BCA', balance: 1000000, accent: 'sky' }];
  const rules = [
    {
      id: 'r1',
      title: 'WiFi Kos',
      amount: 300000,
      type: 'expense',
      category: 'Keperluan',
      walletId: 'bca',
      frequency: 'monthly',
      nextRunDate: '2026-12-01',
      active: true,
    },
    {
      id: 'r2',
      title: 'Langganan Dijeda',
      amount: 50000,
      type: 'expense',
      category: 'Game',
      walletId: 'bca',
      frequency: 'monthly',
      nextRunDate: '2026-12-01',
      active: false,
    },
  ];
  const res = processDueRecurringRules({ wallets, transactions: [], recurring: rules }, '2026-12-13');
  assert.equal(res.generatedCount, 1);
  assert.equal(res.transactions.length, 1);
  assert.equal(res.transactions[0].title, 'WiFi Kos');
  assert.equal(res.wallets[0].balance, 700000);
  assert.equal(res.recurring[0].nextRunDate, '2027-01-01');
  assert.equal(res.recurring[1].nextRunDate, '2026-12-01');
});

test('filterTransactionsByDateRange handles normal and swapped date bounds', () => {
  const txs = [
    { id: '1', title: 'A', amount: 10000, type: 'expense', category: 'Makan', walletId: 'w1', date: '2026-11-24' },
    { id: '2', title: 'B', amount: 20000, type: 'expense', category: 'Makan', walletId: 'w1', date: '2026-11-25' },
    { id: '3', title: 'C', amount: 30000, type: 'income', category: 'Gaji', walletId: 'w1', date: '2026-12-10' },
    { id: '4', title: 'D', amount: 40000, type: 'expense', category: 'Jajan', walletId: 'w1', date: '2026-12-25' },
  ];
  assert.equal(filterTransactionsByDateRange(txs, '2026-11-25', '2026-12-10').length, 2);
  assert.equal(filterTransactionsByDateRange(txs, '2026-12-10', '2026-11-25').length, 2);
});

test('buildPdfBytes generates a valid PDF 1.4 document with summary and rows', () => {
  const wallets = [{ id: 'w1', name: 'BCA', balance: 500000, accent: 'sky' }];
  const txs = [
    { id: '1', title: 'Gaji Bulanan', amount: 5000000, type: 'income', category: 'Gaji', walletId: 'w1', date: '2026-12-01' },
    { id: '2', title: 'Kopi Matcha', amount: 35000, type: 'expense', category: 'Jajan', walletId: 'w1', date: '2026-12-13' },
  ];
  const bytes = buildPdfBytes(txs, wallets, { periodLabel: '2026-12-01 s/d 2026-12-13' });
  const text = new TextDecoder('latin1').decode(bytes);
  assert.ok(text.startsWith('%PDF-1.4\n'));
  assert.ok(text.includes('xref\n'));
  assert.ok(text.endsWith('%%EOF\n'));
  assert.ok(text.includes('Catatanku ID - Laporan Keuangan'));
  assert.ok(text.includes('Kopi Matcha'));
});

test('parseCsvTransactions parses Indonesian CSV rows and matches wallets', () => {
  const wallets = [
    { id: 'bca', name: 'Bank BCA', balance: 1000000, accent: 'sky' },
    { id: 'gopay', name: 'GoPay', balance: 200000, accent: 'pink' },
  ];
  const csv = [
    'Tanggal,Judul,Tipe,Kategori,Dompet,Nominal (Rp)',
    '2026-12-12,"Matcha Latte, Ice",Pengeluaran,Jajan,GoPay,28000',
    '13/12/2026,Gaji Freelance,Pemasukan,Gaji,Bank BCA,1500000',
    '2026-12-13,Baris Kosong,Pengeluaran,Makan,GoPay,0',
  ].join('\n');
  const res = parseCsvTransactions(csv, wallets, 'bca');
  assert.equal(res.transactions.length, 2);
  assert.equal(res.skippedRows, 1);
  assert.equal(res.transactions[0].title, 'Matcha Latte, Ice');
  assert.equal(res.transactions[0].walletId, 'gopay');
  assert.equal(res.transactions[0].type, 'expense');
  assert.equal(res.transactions[1].date, '2026-12-13');
  assert.equal(res.transactions[1].type, 'income');

  const transferCsv = [
    'Tanggal,Judul,Tipe,Kategori,Dompet,Nominal (Rp)',
    '2026-12-13,Topup GoPay,Transfer,Transfer,Bank BCA -> GoPay,150000',
    '2026-12-13,Transfer Tanpa Tujuan,Transfer,Transfer,Bank BCA,50000',
  ].join('\n');
  const tRes = parseCsvTransactions(transferCsv, wallets, 'bca');
  assert.equal(tRes.transactions[0].type, 'transfer');
  assert.equal(tRes.transactions[0].walletId, 'bca');
  assert.equal(tRes.transactions[0].toWalletId, 'gopay');
  assert.equal(tRes.transactions[1].type, 'expense');
});

test('mergeFinanceSnapshots preserves offline edits across two devices and reconciles balances', () => {
  const localSnap = {
    wallets: [{ id: 'bca', name: 'BCA', balance: 80000, accent: 'sky' }],
    transactions: [
      { id: 'tx-local', title: 'Bakso', amount: 20000, type: 'expense', category: 'Makan', walletId: 'bca', date: '2026-12-13' },
    ],
    budgets: [{ id: 'b1', category: 'Makan', limit: 300000, accent: 'sky' }],
    goals: [],
    debts: [],
    recurring: [],
    updatedAt: 2000,
  };
  const remoteSnap = {
    wallets: [{ id: 'bca', name: 'BCA', balance: 70000, accent: 'sky' }],
    transactions: [
      { id: 'tx-remote', title: 'Kopi', amount: 30000, type: 'expense', category: 'Jajan', walletId: 'bca', date: '2026-12-13' },
    ],
    budgets: [],
    goals: [{ id: 'g1', name: 'Laptop', target: 5000000, current: 100000 }],
    debts: [],
    recurring: [],
    updatedAt: 1500,
  };
  const merged = mergeFinanceSnapshots(localSnap, remoteSnap);
  assert.equal(merged.transactions.length, 2);
  assert.equal(merged.wallets[0].balance, 50000);
  assert.equal(merged.budgets.length, 1);
  assert.equal(merged.goals.length, 1);
});

test('resolveNotificationRoute maps explicit targets, notification IDs, and text keywords accurately', () => {
  assert.equal(resolveNotificationRoute({ routeTarget: 'wallets' }), 'wallets');
  assert.equal(resolveNotificationRoute({ id: 201 }), 'add_transaction');
  assert.equal(resolveNotificationRoute({ id: 7002 }), 'debts');
  assert.equal(resolveNotificationRoute({ id: 7501 }), 'recurring');
  assert.equal(resolveNotificationRoute({ id: 9003 }), 'inbox');
  assert.equal(
    resolveNotificationRoute({ title: 'Anggaran Bulanan Hampir Penuh', body: 'Sudah 85%' }),
    'budget',
  );
  assert.equal(
    resolveNotificationRoute({ title: 'Balasan Admin Baru', body: 'Cek pesan kamu' }),
    'inbox',
  );
});

test('computeMonthlyInsights computes delta vs last month, top category, and daily safe spend', () => {
  const txs = [
    { id: '1', title: 'Makan', amount: 150000, type: 'expense', category: 'Makan', walletId: 'w1', date: '2026-12-05' },
    { id: '2', title: 'Kopi', amount: 50000, type: 'expense', category: 'Jajan', walletId: 'w1', date: '2026-12-10' },
    { id: '3', title: 'Lama', amount: 100000, type: 'expense', category: 'Makan', walletId: 'w1', date: '2026-11-15' },
  ];
  const res = computeMonthlyInsights(txs, 950000, new Date('2026-12-13T00:00:00Z'));
  assert.equal(res.thisMonthExpense, 200000);
  assert.equal(res.lastMonthExpense, 100000);
  assert.equal(res.expenseDeltaPercent, 100);
  assert.deepEqual(res.topCategory, { category: 'Makan', amount: 150000 });
  assert.equal(res.remainingDaysInMonth, 19);
  assert.equal(res.dailySafeSpend, 50000);
});

test('convertForeignToIdr and computeSplitBill compute accurate values', () => {
  assert.equal(convertForeignToIdr(10, 16200), 162000);
  assert.equal(convertForeignToIdr(0, 12050), 0);

  const split = computeSplitBill(120000, 3);
  assert.deepEqual(split, {
    sharePerPerson: 40000,
    receivableTotal: 80000,
  });
});

test('mergeFinanceSnapshots honors deletedIds tombstones and prevents resurrection of deleted items', () => {
  const nowTs = Date.now();
  const localSnap = {
    wallets: [{ id: 'bca', name: 'BCA', balance: 100000, accent: 'sky' }],
    transactions: [],
    budgets: [],
    goals: [],
    debts: [],
    recurring: [],
    deletedIds: { 'tx-del': nowTs },
    updatedAt: nowTs,
  };
  const remoteSnap = {
    wallets: [{ id: 'bca', name: 'BCA', balance: 80000, accent: 'sky' }],
    transactions: [
      { id: 'tx-del', title: 'Sudah Dihapus', amount: 20000, type: 'expense', category: 'Makan', walletId: 'bca', date: '2026-12-13' },
      { id: 'tx-keep', title: 'Baru', amount: 15000, type: 'expense', category: 'Jajan', walletId: 'bca', date: '2026-12-13' },
    ],
    budgets: [],
    goals: [],
    debts: [],
    recurring: [],
    updatedAt: nowTs - 10_000,
  };
  const merged = mergeFinanceSnapshots(localSnap, remoteSnap);
  assert.deepEqual(
    merged.transactions.map((t) => t.id),
    ['tx-keep'],
  );
  assert.equal(merged.deletedIds['tx-del'], nowTs);
});

test('parseIndonesianAmount handles rupiah separators and decimals', () => {
  assert.equal(parseIndonesianAmount('Rp 25.000'), 25000);
  assert.equal(parseIndonesianAmount('25.000,50'), 25000.5);
  assert.equal(parseIndonesianAmount('1,250.75'), 1250.75);
  assert.equal(parseIndonesianAmount('45000'), 45000);
  assert.equal(parseIndonesianAmount('-12.500'), -12500);
  assert.equal(parseIndonesianAmount('tidak ada angka'), null);
});

test('normalizeAiReceipt clamps Gemini output into a usable draft', () => {
  const result = normalizeAiReceipt(
    {
      isReceipt: true,
      merchant: '  Indomaret   Sudirman ',
      date: '2026-11-30',
      total: 'Rp 78.500',
      paymentMethod: 'QRIS GoPay',
      confidence: 'high',
      items: [
        { name: 'Indomie Goreng', qty: 2, price: '7.500' },
        { name: 'Air Mineral', qty: 1, price: '5.000' },
      ],
    },
    ['Makan', 'Jajan', 'Keperluan'],
    'Makan',
    '2026-12-13',
  );
  assert.equal(result.source, 'ai');
  assert.equal(result.merchant, 'Indomaret Sudirman');
  assert.equal(result.date, '2026-11-30');
  assert.equal(result.total, 78500);
  assert.equal(result.currency, 'IDR');
  assert.equal(result.items.length, 2);
  assert.equal(result.items[0].price, 7500);
  assert.equal(result.category, 'Keperluan');
  assert.equal(result.isReceipt, true);
});

test('normalizeAiReceipt falls back to item sum and flags low confidence', () => {
  const result = normalizeAiReceipt(
    {
      isReceipt: true,
      merchant: 'Warung Bu Tin',
      date: '2027-01-01',
      total: 0,
      items: [{ name: 'Nasi Goreng', price: 20000 }],
    },
    ['Makan', 'Jajan'],
    'Makan',
    '2026-12-13',
  );
  assert.equal(result.total, 20000);
  assert.equal(result.confidence, 'low');
  assert.ok(result.warnings.some((w) => w.toLowerCase().includes('total')));
});

test('normalizeAiReceipt rejects non-receipt photos, bad dates and unknown currencies', () => {
  const result = normalizeAiReceipt(
    { isReceipt: false, date: '31-12-2026', total: 0 },
    ['Makan'],
    'Makan',
    '2026-12-13',
  );
  assert.equal(result.isReceipt, false);
  assert.equal(result.date, '');
  const unsupported = normalizeAiReceipt({ currency: 'GBP', total: 10 }, ['Makan'], 'Makan', '2026-12-13');
  assert.equal(unsupported.currency, 'IDR');
});

test('parseReceiptText reads an Indonesian receipt with tax line', () => {
  const text = [
    'INDOMARET SUDIRMAN',
    'Jl. Jenderal Sudirman No. 12',
    '30/11/2026 14:22',
    'INDOMIE GORENG 2 x 7.500 15.000',
    'AIR MINERAL 5.000',
    'SUBTOTAL 20.000',
    'PPN 11% 2.200',
    'TOTAL 22.200',
    'TUNAI 25.000',
    'KEMBALI 2.800',
    'TERIMA KASIH',
  ].join('\n');
  const result = parseReceiptText(text, ['Makan', 'Jajan', 'Keperluan'], 'Makan', '2026-12-13');
  assert.equal(result.source, 'ocr');
  assert.equal(result.isReceipt, true);
  assert.equal(result.total, 22200);
  assert.equal(result.date, '2026-11-30');
  assert.equal(result.paymentMethod, 'Tunai');
  assert.equal(result.category, 'Keperluan');
});

test('buildSplitItems distributes tax proportionally and keeps the exact total', () => {
  const items = [
    { name: 'Nasi Goreng', qty: 1, price: 25000, category: 'Makan' },
    { name: 'Es Teh', qty: 2, price: 10000, category: 'Jajan' },
    { name: 'Kerupuk', qty: 1, price: 5000, category: 'Jajan' },
  ];
  const split = buildSplitItems({ items, total: 44000 });
  assert.equal(split.length, 3);
  assert.equal(split.reduce((a, c) => a + c.price, 0), 44000);
  assert.deepEqual(buildSplitItems({ items: [], total: 1000 }), []);
});

test('prepareReceiptItems keeps the receipt total exact for all or a subset of items', () => {
  const items = [
    { name: 'Nasi Goreng', qty: 1, price: 25000, category: 'Makan' },
    { name: 'Es Teh', qty: 2, price: 10000, category: 'Jajan' },
    { name: 'Kerupuk', qty: 1, price: 5000, category: 'Jajan' },
  ];

  const all = prepareReceiptItems(items, 44000);
  assert.equal(all.length, 3);
  assert.equal(all.reduce((a, c) => a + c.price, 0), 44000);

  // Hanya 2 item dipilih: selisih total dibagi proporsional ke item itu saja,
  // dan jumlahnya tetap sama dengan total struk.
  const picked = prepareReceiptItems(items, 44000, [0, 1]);
  assert.equal(picked.length, 2);
  assert.equal(picked.reduce((a, c) => a + c.price, 0), 44000);

  assert.deepEqual(prepareReceiptItems([], 1000), []);
  assert.deepEqual(prepareReceiptItems(items, 0), []);
});

test('receiptItemCoverage flags whether the read items add up to the receipt total', () => {
  const items = [{ price: 25000 }, { price: 15000 }];

  const exact = receiptItemCoverage(items, 40000);
  assert.equal(exact.itemsTotal, 40000);
  assert.equal(exact.diff, 0);
  assert.equal(exact.matches, true);

  const withTax = receiptItemCoverage(items, 44000);
  assert.equal(withTax.diff, 4000);
  assert.equal(withTax.matches, true);

  const broken = receiptItemCoverage(items, 90000);
  assert.equal(broken.matches, false);
  assert.ok(broken.ratio < 0.5);

  const empty = receiptItemCoverage([], 0);
  assert.equal(empty.matches, false);
});

test('guessWalletId maps payment methods to the closest wallet', () => {
  const wallets = [
    { id: 'w-bca', name: 'BCA' },
    { id: 'w-gopay', name: 'GoPay' },
    { id: 'w-tunai', name: 'Tunai' },
  ];
  assert.equal(guessWalletId('QRIS GoPay', wallets), 'w-gopay');
  assert.equal(guessWalletId('Debit BCA', wallets), 'w-bca');
  assert.equal(guessWalletId('Pembayaran Tunai', wallets), 'w-tunai');
  assert.equal(guessWalletId('', wallets), null);
  assert.equal(guessWalletId('Kartu Kredit', wallets), null);
});

test('summarizeReceiptItems keeps qty and trims long lists', () => {
  const many = Array.from({ length: 8 }, (_, i) => ({
    name: `Item ${i + 1}`,
    qty: i === 0 ? 2 : 1,
    price: 1000,
    category: 'Jajan',
  }));
  assert.equal(summarizeReceiptItems([]), '');
  assert.equal(summarizeReceiptItems(many.slice(0, 2)), 'Item 1 \u00d72, Item 2');
  assert.ok(summarizeReceiptItems(many).endsWith('+2 lainnya'));
});

test('computeUnlockedBalance, computeSavingsRate, and computeDailyCalendarMap work accurately', () => {
  const wallets = [
    { id: 'w1', name: 'Harian', balance: 200000, accent: 'sky' },
    { id: 'w2', name: 'Darurat', balance: 1000000, accent: 'pink', locked: true },
  ];
  assert.deepEqual(computeUnlockedBalance(wallets), {
    unlockedBalance: 200000,
    lockedBalance: 1000000,
    hasLocked: true,
  });

  assert.equal(computeSavingsRate(1000000, 250000), 75);
  assert.equal(computeSavingsRate(0, 100000), null);

  const cal = computeDailyCalendarMap(
    [
      { id: 't1', title: 'Gaji', amount: 1000000, type: 'income', category: 'Gaji', walletId: 'w1', date: '2026-12-01', tags: ['kerja'] },
      { id: 't2', title: 'Kopi', amount: 25000, type: 'expense', category: 'Jajan', walletId: 'w1', date: '2026-12-01', tags: ['hobi'] },
    ],
    '2026-12',
  );
  assert.deepEqual(cal['2026-12-01'], {
    date: '2026-12-01',
    income: 1000000,
    expense: 25000,
    count: 2,
  });
});

test('computeStreakAndBadges calculates daily streak and badge unlock flags', () => {
  const txs = [
    { id: '1', title: 'A', amount: 10000, type: 'expense', category: 'Makan', walletId: 'w1', date: '2026-12-11', tags: ['wajib'] },
    { id: '2', title: 'B', amount: 10000, type: 'expense', category: 'Makan', walletId: 'w1', date: '2026-12-12' },
    { id: '3', title: 'C', amount: 10000, type: 'expense', category: 'Makan', walletId: 'w1', date: '2026-12-13' },
  ];
  const streak = computeStreakAndBadges(
    txs,
    [{ id: 'b1', category: 'Makan', limit: 100000, accent: 'sky' }],
    [{ id: 'g1', name: 'Sepatu', target: 100000, current: 100000 }],
    '2026-12-13',
  );
  assert.equal(streak.currentStreak, 3);
  assert.equal(streak.longestStreak, 3);
  assert.equal(streak.badges.find((b) => b.id === 'streak-3')?.unlocked, true);
  assert.equal(streak.badges.find((b) => b.id === 'budget-guardian')?.unlocked, true);
  assert.equal(streak.badges.find((b) => b.id === 'goal-achiever')?.unlocked, true);
  assert.equal(filterTransactions(txs, { tag: 'wajib' }).length, 1);
});

test('parseBankNotificationText parses Indonesian QRIS/bank alerts and ignores OTP/promo', () => {
  const qris = parseBankNotificationText(
    'GoPay',
    'Pembayaran QRIS di Kopi Kenangan sebesar Rp 28.000 berhasil.',
  );
  assert.ok(qris);
  assert.equal(qris.amount, 28000);
  assert.equal(qris.type, 'expense');

  const income = parseBankNotificationText(
    'BCA Mobile',
    'Transfer masuk sebesar Rp 500.000 berhasil ke rekening Anda.',
  );
  assert.ok(income);
  assert.equal(income.amount, 500000);
  assert.equal(income.type, 'income');

  assert.equal(
    parseBankNotificationText('BRI', 'Jangan berikan kode OTP 123456 senilai Rp 100.000 ke siapapun'),
    null,
  );
});
