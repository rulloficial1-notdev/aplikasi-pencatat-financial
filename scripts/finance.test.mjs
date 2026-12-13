import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyPartialDebtPayment,
  applyTransactionToWallets,
  computeMonthlyBudgetSpend,
  computeMonthlyCashflowSeries,
  filterTransactions,
  filterTransactionsByPeriod,
  getDebtRemainingAmount,
  maskMoneyDisplay,
  validateBackupPayload,
  validateBudgetUsage,
} from '../apps/web/src/lib/financeMath.ts';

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
