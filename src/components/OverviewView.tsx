import React from 'react';
import { ArrowDownLeft, ArrowUpRight, Plus, TrendingUp } from 'lucide-react';
import { FinanceAppState } from '../types/finance';
import {
  ASSET_CLASS_LIST,
  ASSET_CLASS_MAP,
  calculateDjpTaxSummary,
  calculateExpenseSummary,
  calculateIncomeSummary,
  calculateMultiDecadeProjection,
  calculatePortfolioTotals,
  formatCompactIDR,
  formatCurrency,
  formatIDR,
  formatMonthLabel,
  formatPct,
  txAmountToIDR,
} from '../utils/financeMath';
import { ActiveTab } from './HeaderBar';

import { DonutChart3D } from './DonutChart3D';

interface OverviewViewProps {
  state: FinanceAppState;
  onNavigate: (tab: ActiveTab) => void;
  onQuickBuy: () => void;
  onOpenAssetModal: () => void;
}

export const OverviewView: React.FC<OverviewViewProps> = ({
  state,
  onNavigate,
  onQuickBuy,
  onOpenAssetModal,
}) => {
  const totals = calculatePortfolioTotals(state);
  const djp = calculateDjpTaxSummary(state);
  const proj = calculateMultiDecadeProjection(state, state.projection);
  const expenseSummary = calculateExpenseSummary(state, totals.activeCashflowMonth);
  const incomeSummary = calculateIncomeSummary(state, totals.activeCashflowMonth);
  const topExpenseCategory = expenseSummary.byCategory[0];
  const topIncomeCategory = incomeSummary.byCategory[0];

  const savingsRate =
    totals.monthlyIncomeIdr > 0
      ? ((totals.monthlyIncomeIdr - totals.monthlyExpenseIdr) / totals.monthlyIncomeIdr) * 100
      : 0;
  const effectiveEmergencyBase =
    totals.monthlyExpenseIdr > 0
      ? totals.monthlyExpenseIdr
      : state.projection.monthlyExpenseBaseIdr;
  const emergencyMonths =
    effectiveEmergencyBase > 0 ? totals.totalEmergencyFundIdr / effectiveEmergencyBase : 0;

  const cashPct =
    totals.totalNetWorthIdr > 0 ? (totals.totalCashIdr / totals.totalNetWorthIdr) * 100 : 0;
  const investPct =
    totals.totalNetWorthIdr > 0
      ? (totals.totalInvestmentValueIdr / totals.totalNetWorthIdr) * 100
      : 0;

  const activeAssetClasses = ASSET_CLASS_LIST.map((meta) => {
    const bucket = totals.byAssetClass[meta.id];
    const pct =
      totals.totalInvestmentValueIdr > 0
        ? (bucket.valueIdr / totals.totalInvestmentValueIdr) * 100
        : 0;
    const gain = bucket.valueIdr - bucket.costIdr;
    const gainPct = bucket.costIdr > 0 ? (gain / bucket.costIdr) * 100 : 0;
    return { meta, ...bucket, pct, gain, gainPct };
  }).filter((row) => row.valueIdr > 0 || row.count > 0);

  const recentTxs = [...state.transactions]
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 6);

  // Pick 30-year point or max horizon point
  const milestone30 =
    proj.points.find((p) => p.year === 30) ?? proj.points[proj.points.length - 1];

  return (
    <div className="space-y-8">
      {/* Primary Net Worth Hero Split */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 flex flex-col justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Total Kekayaan Bersih · Kurs 1 USD = {formatIDR(state.market.usdIdrRate)}
            </p>
            <h1 className="mt-2 font-display text-3xl sm:text-4xl lg:text-[42px] font-bold tracking-tight text-slate-900 dark:text-slate-100 font-mono tabular-nums">
              {formatIDR(totals.totalNetWorthIdr)}
            </h1>
            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-600 dark:text-slate-300">
              <span>
                Kas &amp; Dompet:{' '}
                <strong className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {formatIDR(totals.totalCashIdr)}
                </strong>{' '}
                ({cashPct.toFixed(1)}%)
              </span>
              <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
                ·
              </span>
              <span>
                Portofolio Investasi:{' '}
                <strong className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {formatIDR(totals.totalInvestmentValueIdr)}
                </strong>{' '}
                ({investPct.toFixed(1)}%)
              </span>
            </div>
          </div>

          <div className="mt-6 pt-6 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-6">
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">Imbal Hasil Portofolio</p>
                <p
                  className={`mt-0.5 text-base font-semibold font-mono tabular-nums ${
                    totals.totalUnrealizedGainIdr >= 0
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-rose-600 dark:text-rose-400'
                  }`}
                >
                  {formatIDR(totals.totalUnrealizedGainIdr, true)} (
                  {formatPct(totals.totalUnrealizedGainPct, true)})
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">CAGR Aktual / Historis</p>
                <p className="mt-0.5 text-base font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {totals.portfolioActualCagr.toFixed(2)}%{' '}
                  <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
                    (Hist {totals.portfolioHistoricalCagr.toFixed(1)}% · Yield {totals.portfolioWeightedDividendYieldPct.toFixed(2)}%)
                  </span>
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onOpenAssetModal}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 dark:bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800 dark:hover:bg-emerald-500 transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
              >
                <Plus className="w-4 h-4" />
                <span>+ Tambah Aset / Investasi</span>
              </button>
              <button
                type="button"
                onClick={onQuickBuy}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
              >
                <span>Beli (Transaksi)</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('investments')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
              >
                <span>Lihat Portofolio</span>
              </button>
            </div>
          </div>
        </div>

        {/* Multi-Decade Projection Preview Card */}
        <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-900 dark:bg-slate-900 text-slate-100 p-6 sm:p-8 flex flex-col justify-between">
          <div>
            <p className="text-xs font-medium text-emerald-400">
              Proyeksi Jangka Panjang · {milestone30.year} Tahun ({milestone30.calendarYear})
            </p>
            <h2 className="mt-2 font-display text-2xl sm:text-3xl font-bold font-mono tabular-nums text-white">
              {formatCompactIDR(milestone30.nominalBase)}
            </h2>
            <p className="mt-1 text-xs text-slate-300">
              Setara daya beli hari ini:{' '}
              <span className="font-mono tabular-nums font-medium text-white">
                {formatCompactIDR(milestone30.realBase)}
              </span>{' '}
              (asumsi inflasi {state.projection.inflationPct}%/thn)
            </p>
          </div>

          <div className="mt-6 space-y-3 border-t border-slate-800 pt-5 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-slate-400">Setoran Rutin Bulanan</span>
              <span className="font-mono tabular-nums font-medium text-slate-100">
                {formatIDR(state.projection.monthlyContributionIdr)} / bln
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-400">Estimasi Pendapatan Pasif (4% SWR)</span>
              <span className="font-mono tabular-nums font-medium text-emerald-400">
                {formatCompactIDR(milestone30.passiveMonthlyReal)} / bln (riil)
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-400">Target Kemandirian Finansial (FIRE)</span>
              <span className="font-mono tabular-nums font-medium text-slate-100">
                {proj.fireYearReached !== null
                  ? `Tercapai di Tahun ke-${proj.fireYearReached}`
                  : `Progres ${milestone30.fireProgressPct.toFixed(0)}%`}
              </span>
            </div>
          </div>

          <div className="mt-6">
            <button
              type="button"
              onClick={() => onNavigate('projection')}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-500 transition-colors min-h-[40px]"
            >
              <TrendingUp className="w-4 h-4" />
              <span>Buka Simulator Proyeksi 10–50 Tahun</span>
            </button>
          </div>
        </div>
      </section>

      {/* 4-Column Financial Health Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs text-slate-500 dark:text-slate-400">Pemasukan Tercatat</p>
            <button
              type="button"
              onClick={() => onNavigate('income')}
              className="text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline whitespace-nowrap shrink-0"
            >
              Rincian
            </button>
          </div>
          <p className="mt-1.5 text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {formatIDR(totals.monthlyIncomeIdr)}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 truncate">
            {!totals.hasSavingsData
              ? 'Belum ada data tabungan'
              : topIncomeCategory
                ? `Terbesar: ${topIncomeCategory.category} · ${formatMonthLabel(totals.activeCashflowMonth)}`
                : `Periode ${formatMonthLabel(totals.activeCashflowMonth)}`}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs text-slate-500 dark:text-slate-400">Pengeluaran Bulanan</p>
            <button
              type="button"
              onClick={() => onNavigate('expenses')}
              className="text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline whitespace-nowrap shrink-0"
            >
              Rincian
            </button>
          </div>
          <p className="mt-1.5 text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {formatIDR(totals.monthlyExpenseIdr)}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 truncate">
            {topExpenseCategory
              ? `Terbesar: ${topExpenseCategory.category} · Savings ${savingsRate.toFixed(0)}%`
              : `Savings Rate: ${savingsRate.toFixed(1)}% (ideal ≥ 20%)`}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">Ketahanan Dana Darurat</p>
          <p className="mt-1.5 text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {emergencyMonths.toFixed(1)} Bulan
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Total Dana Darurat (Kas + RDPU): {formatCompactIDR(totals.totalEmergencyFundIdr)}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">Estimasi Dividen / Yield Tahunan</p>
          <p className="mt-1.5 text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {formatIDR(totals.totalAnnualYieldIdr)}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Rata-rata {formatIDR(totals.totalAnnualYieldIdr / 12)} / bln
          </p>
        </div>
      </section>

      {/* 3D Glassmorphism Donut Chart Widget */}
      <DonutChart3D state={state} />

      {/* Asset Allocation & Recent Activity */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Asset Class Allocation Breakdown */}
        <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
          <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                Alokasi Instrumen Investasi
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Distribusi Saham ID, Saham US, ETF, Valas, RDPU, RDPO, RDPT, Sukuk, Emas &amp; e-Emas
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('investments')}
              className="text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline whitespace-nowrap shrink-0"
            >
              Kelola Aset
            </button>
          </div>

          {activeAssetClasses.length === 0 ? (
            <div className="py-10 text-center">
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Belum ada instrumen investasi tercatat.
              </p>
              <button
                type="button"
                onClick={onQuickBuy}
                className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
              >
                <Plus className="w-4 h-4" />
                <span>Tambah Investasi Pertama</span>
              </button>
            </div>
          ) : (
            <div className="mt-4 space-y-3.5">
              {/* Stacked Horizontal Bar */}
              <div className="h-3 w-full rounded-md overflow-hidden flex bg-slate-100 dark:bg-slate-800">
                {activeAssetClasses.map((row) => (
                  <div
                    key={row.meta.id}
                    style={{ width: `${Math.max(1.5, row.pct)}%`, backgroundColor: row.meta.color }}
                    title={`${row.meta.label}: ${row.pct.toFixed(1)}%`}
                  />
                ))}
              </div>

              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {activeAssetClasses.map((row) => (
                  <div
                    key={row.meta.id}
                    className="py-2.5 flex items-center justify-between gap-4 text-sm"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        aria-hidden="true"
                        className="w-2.5 h-2.5 rounded-sm shrink-0"
                        style={{ backgroundColor: row.meta.color }}
                      />
                      <div className="min-w-0">
                        <p className="font-medium text-slate-900 dark:text-slate-100 truncate">
                          {row.meta.label}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {row.count} aset · Target {row.meta.defaultCagr}%/thn
                        </p>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <p className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                        {formatIDR(row.valueIdr)}
                      </p>
                      <p className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        {row.pct.toFixed(1)}% ·{' '}
                        <span
                          className={
                            row.gain >= 0
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-rose-600 dark:text-rose-400'
                          }
                        >
                          {formatPct(row.gainPct, true)}
                        </span>
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Recent Transactions */}
        <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
          <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                Aktivitas Keuangan Terbaru
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Pemasukan, pengeluaran &amp; pembelian aset
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('wallet')}
              className="text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline whitespace-nowrap shrink-0"
            >
              Semua Transaksi
            </button>
          </div>

          {recentTxs.length === 0 ? (
            <p className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
              Belum ada transaksi tercatat.
            </p>
          ) : (
            <div className="mt-2 divide-y divide-slate-100 dark:divide-slate-800">
              {recentTxs.map((tx) => {
                const isInflow = tx.type === 'income' || tx.type === 'sell_investment';
                const assetLabel = tx.assetClass ? ASSET_CLASS_MAP[tx.assetClass]?.shortLabel : null;
                return (
                  <div key={tx.id} className="py-3 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center shrink-0 text-slate-600 dark:text-slate-300">
                        {isInflow ? (
                          <ArrowDownLeft className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                        ) : (
                          <ArrowUpRight className="w-4 h-4 text-slate-600 dark:text-slate-300" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                          {tx.ticker ? `${tx.category} (${tx.ticker})` : tx.category}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          {tx.date}
                          {assetLabel ? ` · ${assetLabel}` : ''}
                        </p>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <p
                        className={`text-sm font-mono tabular-nums font-semibold ${
                          isInflow
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-slate-900 dark:text-slate-100'
                        }`}
                      >
                        {isInflow ? '+' : '-'}
                        {formatCurrency(tx.amount, tx.currency)}
                      </p>
                      {tx.currency !== 'IDR' && (
                        <p className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                          ≈ {formatIDR(txAmountToIDR(tx, state.market))}
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Zakat Maal 2.5% & Pajak Investasi DJP Summary Pair */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 flex flex-col justify-between gap-4">
          <div>
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                Estimasi Zakat Maal (2,5%)
              </h2>
              <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                Nisab 85g Emas: {formatCompactIDR(djp.zakatMaalNisabIdr)}
              </span>
            </div>
            <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
              {djp.zakatMaalEligible ? formatIDR(djp.zakatMaalAmountIdr) : 'Belum Mencapai Nisab'}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Dihitung 2,5% atas total kekayaan bersih ({formatIDR(totals.totalNetWorthIdr)}) apabila telah memenuhi haul 1 tahun hijriah.
            </p>
          </div>
          <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800">
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Status: {djp.zakatMaalEligible ? 'Wajib Zakat Maal' : 'Di Bawah Nisab'}
            </span>
            <button
              type="button"
              onClick={() => onNavigate('wallet')}
              className="text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline"
            >
              Kelola Pos Zakat
            </button>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 flex flex-col justify-between gap-4">
          <div>
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                Pajak Investasi DJP ({djp.taxYear})
              </h2>
              <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                {djp.sptAssets.length} Item Harta SPT
              </span>
            </div>
            <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {formatIDR(djp.totalEstimatedTaxIdr)}
            </p>
            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-300">
              <span>
                Dipotong Final:{' '}
                <strong className="font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                  {formatIDR(djp.totalWithheldFinalIdr)}
                </strong>
              </span>
              <span>
                Setor Mandiri (SPT):{' '}
                <strong className="font-mono tabular-nums text-amber-700 dark:text-amber-400">
                  {formatIDR(djp.totalSelfPaidSptIdr)}
                </strong>
              </span>
            </div>
          </div>
          <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800">
            <span className="text-xs text-slate-500 dark:text-slate-400">
              PPh Final, Ps. 17 &amp; Ps. 22
            </span>
            <button
              type="button"
              onClick={() => onNavigate('investments')}
              className="text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline"
            >
              Rincian Pajak &amp; Daftar Harta SPT
            </button>
          </div>
        </div>
      </section>
    </div>
  );
};
