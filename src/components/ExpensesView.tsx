import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { FinanceAppState } from '../types/finance';
import {
  calculateExpenseSummary,
  calculatePortfolioTotals,
  EXPENSE_CATEGORY_PRESETS,
  formatCompactIDR,
  formatCurrency,
  formatIDR,
  formatMonthLabel,
  getAvailableExpenseMonths,
  getDefaultExpenseMonth,
  txAmountToIDR,
} from '../utils/financeMath';
import { ActiveTab } from './HeaderBar';

interface ExpensesViewProps {
  state: FinanceAppState;
  onNavigate: (tab: ActiveTab) => void;
  onOpenNewExpense: () => void;
  onOpenQuickInvest: () => void;
  onDeleteTransaction: (txId: string) => void;
  onUpdateTransactionMeta: (txId: string, category: string, note: string) => void;
  onApplyExpenseToProjection: (monthlyExpenseIdr: number) => void;
  onApplySurplusToContribution: (monthlyContributionIdr: number) => void;
}

export const ExpensesView: React.FC<ExpensesViewProps> = ({
  state,
  onNavigate,
  onOpenNewExpense,
  onOpenQuickInvest,
  onDeleteTransaction,
  onUpdateTransactionMeta,
  onApplyExpenseToProjection,
  onApplySurplusToContribution,
}) => {
  const availableMonths = useMemo(() => {
    const currentMonth = new Date().toISOString().slice(0, 7);
    const months = getAvailableExpenseMonths(state);
    if (!months.includes(currentMonth)) {
      return [currentMonth, ...months].sort((a, b) => b.localeCompare(a));
    }
    return months;
  }, [state]);

  const [selectedMonth, setSelectedMonth] = useState<string>(() => getDefaultExpenseMonth(state));
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedWalletId, setSelectedWalletId] = useState<string>('all');
  const [search, setSearch] = useState('');

  // Inline edit state for category & note
  const [editingTxId, setEditingTxId] = useState<string | null>(null);
  const [editCategory, setEditCategory] = useState('');
  const [editNote, setEditNote] = useState('');

  // Brief sync feedback states
  const [syncedProjectionFeedback, setSyncedProjectionFeedback] = useState(false);
  const [syncedDcaFeedback, setSyncedDcaFeedback] = useState(false);

  // If selectedMonth has no expenses yet after a cloud load, switch to latest month with expenses
  useEffect(() => {
    if (selectedMonth === 'all') return;
    const hasForSelected = state.transactions.some(
      (t) =>
        (t.type === 'expense' ||
          (t.type === 'buy_investment' &&
            t.category.trim().toLowerCase() === 'pembelian investasi')) &&
        t.date.startsWith(selectedMonth)
    );
    if (!hasForSelected) {
      const fallback = getDefaultExpenseMonth(state);
      if (fallback !== selectedMonth) {
        setSelectedMonth(fallback);
      }
    }
  }, [state.transactions]); // eslint-disable-line react-hooks/exhaustive-deps

  const totals = useMemo(() => calculatePortfolioTotals(state), [state]);
  const summary = useMemo(
    () => calculateExpenseSummary(state, selectedMonth),
    [state, selectedMonth]
  );

  const filteredExpenses = useMemo(() => {
    const q = search.trim().toLowerCase();
    return summary.expenses.filter((tx) => {
      if (selectedCategory !== 'all' && (tx.category.trim() || 'Lainnya') !== selectedCategory) {
        return false;
      }
      if (selectedWalletId !== 'all' && tx.walletId !== selectedWalletId) {
        return false;
      }
      if (!q) return true;
      const walletName = state.wallets.find((w) => w.id === tx.walletId)?.name ?? '';
      return (
        tx.category.toLowerCase().includes(q) ||
        tx.note.toLowerCase().includes(q) ||
        walletName.toLowerCase().includes(q)
      );
    });
  }, [summary.expenses, selectedCategory, selectedWalletId, search, state.wallets]);

  const effectiveExpenseBase =
    summary.effectiveMonthlyExpenseIdr > 0
      ? summary.effectiveMonthlyExpenseIdr
      : state.projection.monthlyExpenseBaseIdr;
  const emergencyMonthsActual =
    effectiveExpenseBase > 0 ? totals.totalEmergencyFundIdr / effectiveExpenseBase : 0;
  const zakatSharePct =
    summary.totalExpenseIdr > 0 ? (summary.zakatAndSedekahIdr / summary.totalExpenseIdr) * 100 : 0;

  const roundedMonthlyExpense = Math.round(summary.effectiveMonthlyExpenseIdr);
  const isProjectionAlreadySynced =
    roundedMonthlyExpense > 0 &&
    Math.abs(state.projection.monthlyExpenseBaseIdr - roundedMonthlyExpense) < 1000;

  const roundedSurplus = Math.max(0, Math.round(summary.netCashflowIdr));
  const isDcaAlreadySynced =
    roundedSurplus > 0 && Math.abs(state.projection.monthlyContributionIdr - roundedSurplus) < 1000;

  const handleStartEdit = (txId: string, category: string, note: string) => {
    setEditingTxId(txId);
    setEditCategory(category);
    setEditNote(note);
  };

  const handleSaveEdit = (txId: string) => {
    if (!editCategory.trim()) return;
    onUpdateTransactionMeta(txId, editCategory.trim(), editNote.trim());
    setEditingTxId(null);
  };

  const handleApplyProjection = () => {
    if (roundedMonthlyExpense <= 0) return;
    onApplyExpenseToProjection(roundedMonthlyExpense);
    setSyncedProjectionFeedback(true);
    window.setTimeout(() => setSyncedProjectionFeedback(false), 2500);
  };

  const handleApplyDca = () => {
    if (roundedSurplus <= 0) return;
    onApplySurplusToContribution(roundedSurplus);
    setSyncedDcaFeedback(true);
    window.setTimeout(() => setSyncedDcaFeedback(false), 2500);
  };

  return (
    <div className="space-y-8">
      {/* Header & Period KPI Summary */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-100 dark:border-slate-800">
          <div>
            <h1 className="font-display text-xl font-bold text-slate-900 dark:text-slate-100">
              Rincian Pengeluaran
            </h1>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Periode {formatMonthLabel(selectedMonth)} · {summary.expenses.length} transaksi keluar
              · Terhubung langsung ke Dompet, Ringkasan &amp; Proyeksi
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <select
              aria-label="Pilih periode pengeluaran"
              value={selectedMonth}
              onChange={(e) => {
                setSelectedMonth(e.target.value);
                setSelectedCategory('all');
              }}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-medium text-slate-800 dark:text-slate-100 min-h-[40px]"
            >
              <option value="all">Semua Periode</option>
              {availableMonths.map((m) => (
                <option key={m} value={m}>
                  {formatMonthLabel(m)}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={onOpenNewExpense}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 dark:bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800 dark:hover:bg-emerald-500 transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
            >
              <Plus className="w-4 h-4" />
              <span>Catat Pengeluaran</span>
            </button>
          </div>
        </div>

        {/* 4-Column KPI Strip */}
        <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 p-4">
            <p className="text-xs text-slate-500 dark:text-slate-400">Total Pengeluaran</p>
            <p className="mt-1.5 text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {formatIDR(summary.totalExpenseIdr)}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              {selectedMonth === 'all'
                ? `Rata-rata ${formatIDR(summary.effectiveMonthlyExpenseIdr)} / bln`
                : `${summary.byCategory.length} kategori pengeluaran`}
            </p>
          </div>

          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs text-slate-500 dark:text-slate-400">Pemasukan &amp; Rasio Keluar</p>
              <button
                type="button"
                onClick={() => onNavigate('income')}
                className="text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline whitespace-nowrap shrink-0"
              >
                Pendapatan
              </button>
            </div>
            <p className="mt-1.5 text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {formatIDR(summary.totalIncomeIdr)}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {!totals.hasSavingsData
                ? 'Belum ada saldo tabungan (0%)'
                : summary.totalIncomeIdr > 0
                  ? `Rasio belanja: ${summary.expenseRatioPct.toFixed(1)}% dari pemasukan`
                  : 'Belum ada pemasukan periode ini'}
            </p>
          </div>

          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 p-4">
            <p className="text-xs text-slate-500 dark:text-slate-400">Ketahanan Dana Darurat</p>
            <p className="mt-1.5 text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {emergencyMonthsActual.toFixed(1)} Bulan
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              Kas + RDPU: {formatCompactIDR(totals.totalEmergencyFundIdr)}
            </p>
          </div>

          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 p-4">
            <p className="text-xs text-slate-500 dark:text-slate-400">Zakat, Infak &amp; Sedekah</p>
            <p className="mt-1.5 text-xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
              {formatIDR(summary.zakatAndSedekahIdr)}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              {zakatSharePct.toFixed(1)}% dari total pengeluaran
            </p>
          </div>
        </div>
      </section>

      {/* Breakdown & Cross-Menu Sync Section */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Category Breakdown */}
        <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
          <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                Komposisi per Kategori
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Klik kategori untuk menyaring daftar transaksi di bawah
              </p>
            </div>
            {selectedCategory !== 'all' && (
              <button
                type="button"
                onClick={() => setSelectedCategory('all')}
                className="text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline whitespace-nowrap shrink-0"
              >
                Tampilkan Semua
              </button>
            )}
          </div>

          {summary.byCategory.length === 0 ? (
            <div className="py-10 text-center">
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Belum ada pengeluaran tercatat untuk periode ini.
              </p>
              <button
                type="button"
                onClick={onOpenNewExpense}
                className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
              >
                <Plus className="w-4 h-4" />
                <span>Catat Pengeluaran Pertama</span>
              </button>
            </div>
          ) : (
            <div className="mt-4 space-y-4">
              {/* Stacked Horizontal Composition Bar */}
              <div className="h-3 w-full rounded-md overflow-hidden flex bg-slate-100 dark:bg-slate-800">
                {summary.byCategory.map((cat) => (
                  <div
                    key={cat.category}
                    style={{
                      width: `${Math.max(1.5, cat.pct)}%`,
                      backgroundColor: cat.color,
                    }}
                    title={`${cat.category}: ${cat.pct.toFixed(1)}%`}
                  />
                ))}
              </div>

              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {summary.byCategory.map((cat) => {
                  const isActive = selectedCategory === cat.category;
                  return (
                    <button
                      key={cat.category}
                      type="button"
                      onClick={() =>
                        setSelectedCategory((prev) => (prev === cat.category ? 'all' : cat.category))
                      }
                      className={`w-full py-3 px-2 rounded-lg flex items-center justify-between gap-4 text-left transition-colors ${
                        isActive
                          ? 'bg-emerald-50/70 dark:bg-emerald-950/30'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          aria-hidden="true"
                          className="w-2.5 h-2.5 rounded-sm shrink-0"
                          style={{ backgroundColor: cat.color }}
                        />
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                            {cat.category}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                            {cat.count} transaksi · {cat.pct.toFixed(1)}%
                          </p>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <p className="text-sm font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                          {formatIDR(cat.totalIdr)}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Right: Cross-Menu Synchronization & Wallet Sources */}
        <div className="lg:col-span-5 space-y-6">
          {/* Sync to Projection & Investments */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
            <div className="pb-3 border-b border-slate-100 dark:border-slate-800">
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                Hubungkan ke Menu Lain
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Sinkronkan data pengeluaran aktual ke target FIRE, Dana Darurat &amp; Investasi
              </p>
            </div>

            <div className="space-y-3 text-xs">
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-slate-700 dark:text-slate-200">
                    Basis Pengeluaran Proyeksi (FIRE)
                  </span>
                  <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                    {formatIDR(state.projection.monthlyExpenseBaseIdr)}/bln
                  </span>
                </div>
                <p className="text-slate-500 dark:text-slate-400">
                  Pengeluaran aktual periode ini:{' '}
                  <strong className="font-mono tabular-nums text-slate-800 dark:text-slate-200">
                    {formatIDR(roundedMonthlyExpense)}/bln
                  </strong>
                </p>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    disabled={roundedMonthlyExpense <= 0}
                    onClick={handleApplyProjection}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 dark:hover:bg-emerald-500 disabled:opacity-50 transition-colors"
                  >
                    {syncedProjectionFeedback || isProjectionAlreadySynced ? (
                      <Check className="w-3.5 h-3.5" />
                    ) : (
                      <RefreshCw className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {syncedProjectionFeedback
                        ? 'Diterapkan ke Proyeksi'
                        : isProjectionAlreadySynced
                          ? 'Sudah Sinkron dengan Proyeksi'
                          : 'Gunakan di Proyeksi'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('projection')}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                  >
                    <span>Buka Proyeksi</span>
                    <ArrowRight className="w-3 h-3" />
                  </button>
                </div>
              </div>

              <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-slate-700 dark:text-slate-200">
                    Surplus Kas untuk Investasi Syariah
                  </span>
                  <span
                    className={`font-mono tabular-nums font-semibold ${
                      summary.netCashflowIdr >= 0
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {formatIDR(summary.netCashflowIdr, true)}
                  </span>
                </div>
                <p className="text-slate-500 dark:text-slate-400">
                  Target DCA di Proyeksi:{' '}
                  <strong className="font-mono tabular-nums text-slate-800 dark:text-slate-200">
                    {formatIDR(state.projection.monthlyContributionIdr)}/bln
                  </strong>
                </p>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {roundedSurplus > 0 && (
                    <button
                      type="button"
                      onClick={handleApplyDca}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-700/40 bg-emerald-50 dark:bg-emerald-950/30 px-3 py-1.5 text-xs font-semibold text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-950/50 transition-colors"
                    >
                      {syncedDcaFeedback || isDcaAlreadySynced ? (
                        <Check className="w-3.5 h-3.5" />
                      ) : (
                        <RefreshCw className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {syncedDcaFeedback
                          ? 'Target DCA Diperbarui'
                          : isDcaAlreadySynced
                            ? 'DCA Sesuai Surplus'
                            : 'Pakai sebagai Target DCA'}
                      </span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onOpenQuickInvest}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                  >
                    <span>Beli Aset Investasi</span>
                    <ArrowRight className="w-3 h-3" />
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Wallet Source Breakdown */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
            <div className="flex items-center justify-between gap-4 pb-3 border-b border-slate-100 dark:border-slate-800">
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                Sumber Dompet Pengeluaran
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('wallet')}
                className="text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline whitespace-nowrap shrink-0"
              >
                Kelola Dompet
              </button>
            </div>

            {summary.byWallet.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                Belum ada arus keluar dari dompet pada periode ini.
              </p>
            ) : (
              <div className="mt-2 divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                {summary.byWallet.map((w) => (
                  <div key={w.walletId} className="py-2.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-medium text-slate-900 dark:text-slate-100 truncate">
                        {w.walletName}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {w.institution} · {w.count} transaksi
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                        {formatIDR(w.totalIdr)}
                      </p>
                      <p className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        {w.pct.toFixed(1)}%
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Detailed Expense Ledger */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              Daftar Transaksi Pengeluaran
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {filteredExpenses.length} transaksi ditampilkan
              {selectedCategory !== 'all' ? ` · Kategori: ${selectedCategory}` : ''}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari kategori atau catatan..."
                className="pl-9 pr-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100 min-h-[36px]"
              />
            </div>

            <select
              aria-label="Filter sumber dompet"
              value={selectedWalletId}
              onChange={(e) => setSelectedWalletId(e.target.value)}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100 min-h-[36px]"
            >
              <option value="all">Semua Dompet</option>
              {state.wallets.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <datalist id="sarah-expense-categories">
          {EXPENSE_CATEGORY_PRESETS.map((cat) => (
            <option key={cat} value={cat} />
          ))}
        </datalist>

        {filteredExpenses.length === 0 ? (
          <div className="py-12 text-center">
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Tidak ada catatan pengeluaran yang sesuai filter.
            </p>
          </div>
        ) : (
          <div className="mt-2 overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th className="py-3 pr-4">Tanggal</th>
                  <th className="py-3 px-3">Kategori &amp; Catatan</th>
                  <th className="py-3 px-3">Sumber Dompet</th>
                  <th className="py-3 px-3 text-right">Nominal</th>
                  <th className="py-3 pl-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                {filteredExpenses.map((tx) => {
                  const wallet = state.wallets.find((w) => w.id === tx.walletId);
                  const isEditing = editingTxId === tx.id;
                  return (
                    <tr
                      key={tx.id}
                      className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="py-3 pr-4 font-mono tabular-nums text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap align-top">
                        {tx.date}
                      </td>
                      <td className="py-3 px-3 align-top">
                        {isEditing ? (
                          <div className="space-y-2 max-w-sm">
                            <input
                              type="text"
                              list="sarah-expense-categories"
                              value={editCategory}
                              onChange={(e) => setEditCategory(e.target.value)}
                              className="w-full rounded border border-emerald-600 bg-white dark:bg-slate-950 px-2.5 py-1 text-xs text-slate-900 dark:text-slate-100"
                              placeholder="Kategori pengeluaran"
                            />
                            <input
                              type="text"
                              value={editNote}
                              onChange={(e) => setEditNote(e.target.value)}
                              className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1 text-xs text-slate-900 dark:text-slate-100"
                              placeholder="Catatan pengeluaran"
                            />
                          </div>
                        ) : (
                          <>
                            <p className="font-medium text-slate-900 dark:text-slate-100">
                              {tx.category}
                            </p>
                            {tx.note && (
                              <p className="text-xs text-slate-500 dark:text-slate-400 truncate max-w-md">
                                {tx.note}
                              </p>
                            )}
                          </>
                        )}
                      </td>
                      <td className="py-3 px-3 text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap align-top">
                        {wallet?.name ?? 'Eksternal'}
                      </td>
                      <td className="py-3 px-3 text-right whitespace-nowrap align-top">
                        <p className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                          -{formatCurrency(tx.amount, tx.currency)}
                        </p>
                        {tx.currency !== 'IDR' && (
                          <p className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                            ≈ {formatIDR(txAmountToIDR(tx, state.market))}
                          </p>
                        )}
                      </td>
                      <td className="py-3 pl-3 text-right whitespace-nowrap align-top">
                        {isEditing ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleSaveEdit(tx.id)}
                              aria-label="Simpan perubahan pengeluaran"
                              className="p-1.5 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 rounded"
                            >
                              <Check className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingTxId(null)}
                              aria-label="Batal ubah pengeluaran"
                              className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleStartEdit(tx.id, tx.category, tx.note)}
                              aria-label={`Ubah rincian ${tx.category}`}
                              className="p-1.5 text-slate-400 hover:text-emerald-700 dark:hover:text-emerald-400 transition-colors"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteTransaction(tx.id)}
                              aria-label={`Hapus transaksi ${tx.category}`}
                              className="p-1.5 text-slate-400 hover:text-rose-600 transition-colors"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
