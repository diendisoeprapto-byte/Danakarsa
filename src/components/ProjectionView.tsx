import React, { useMemo, useState } from 'react';
import { ArrowUpRight, Download, RefreshCw, RotateCcw, Sparkles } from 'lucide-react';
import { AssetClass, FinanceAppState, ProjectionConfig } from '../types/finance';
import {
  ASSET_CLASS_LIST,
  buildHoldingsAllocationSnapshot,
  calculateExpenseSummary,
  calculateMultiDecadeProjection,
  calculatePortfolioTotals,
  formatCompactIDR,
  formatIDR,
  formatMonthLabel,
  getDefaultExpenseMonth,
  isDefaultCustomAllocation,
} from '../utils/financeMath';
import { ActiveTab } from './HeaderBar';

interface ProjectionViewProps {
  state: FinanceAppState;
  onNavigate?: (tab: ActiveTab) => void;
  onUpdateProjection: (next: ProjectionConfig) => void;
  onResetProjectionDefaults: () => void;
}

const HORIZON_PRESETS = [10, 20, 30, 40, 50];

export const ProjectionView: React.FC<ProjectionViewProps> = ({
  state,
  onNavigate,
  onUpdateProjection,
  onResetProjectionDefaults,
}) => {
  const cfg = state.projection;
  const summary = useMemo(() => calculateMultiDecadeProjection(state, cfg), [state, cfg]);
  const activeExpenseMonth = useMemo(() => getDefaultExpenseMonth(state), [state]);
  const expenseSummary = useMemo(
    () => calculateExpenseSummary(state, activeExpenseMonth),
    [state, activeExpenseMonth]
  );
  const actualMonthlyExpense = Math.round(expenseSummary.effectiveMonthlyExpenseIdr);
  const actualMonthlySurplus = Math.max(0, Math.round(expenseSummary.netCashflowIdr));

  const [hoveredYear, setHoveredYear] = useState<number | null>(null);
  const [tableCadence, setTableCadence] = useState<'yearly' | '5year'>('5year');
  const [showAllClasses, setShowAllClasses] = useState(false);

  const portfolioTotals = useMemo(() => calculatePortfolioTotals(state), [state]);
  const holdingsSnapshot = useMemo(() => buildHoldingsAllocationSnapshot(state), [state]);

  const effectiveCustomAlloc = useMemo(() => {
    if (
      state.holdings.length > 0 &&
      portfolioTotals.totalInvestmentValueIdr > 0 &&
      isDefaultCustomAllocation(cfg.customAllocationPct)
    ) {
      return holdingsSnapshot.allocationPct;
    }
    return cfg.customAllocationPct;
  }, [
    state.holdings.length,
    portfolioTotals.totalInvestmentValueIdr,
    cfg.customAllocationPct,
    holdingsSnapshot.allocationPct,
  ]);

  const visibleAssetClasses = useMemo(() => {
    if (showAllClasses) return ASSET_CLASS_LIST;
    return ASSET_CLASS_LIST.filter((ac) => portfolioTotals.byAssetClass[ac.id].count > 0);
  }, [showAllClasses, portfolioTotals.byAssetClass]);

  const activePoint =
    summary.points.find((p) => p.year === (hoveredYear ?? cfg.years)) ??
    summary.points[summary.points.length - 1];

  const updateField = <K extends keyof ProjectionConfig>(key: K, value: ProjectionConfig[K]) => {
    onUpdateProjection({ ...cfg, [key]: value });
  };

  const updateAssetCagr = (assetClass: AssetClass, val: number) => {
    onUpdateProjection({
      ...cfg,
      assetClassCagr: {
        ...cfg.assetClassCagr,
        [assetClass]: val,
      },
    });
  };

  const updateCustomAlloc = (assetClass: AssetClass, val: number) => {
    onUpdateProjection({
      ...cfg,
      customAllocationPct: {
        ...effectiveCustomAlloc,
        [assetClass]: Math.max(0, Math.min(100, val)),
      },
    });
  };

  const handleSyncFromInvestments = () => {
    onUpdateProjection({
      ...cfg,
      assetClassCagr: {
        ...cfg.assetClassCagr,
        ...holdingsSnapshot.assetClassCagr,
      },
      customAllocationPct: holdingsSnapshot.allocationPct,
    });
  };

  const totalCustomAlloc = ASSET_CLASS_LIST.reduce(
    (s, ac) => s + (effectiveCustomAlloc[ac.id] ?? 0),
    0
  );

  // SVG Chart dimensions
  const width = 880;
  const height = 340;
  const padLeft = 76;
  const padRight = 24;
  const padTop = 24;
  const padBottom = 42;
  const chartW = width - padLeft - padRight;
  const chartH = height - padTop - padBottom;

  const maxY = useMemo(() => {
    let peak = 1_000_000;
    for (const p of summary.points) {
      if (p.nominalOptimistic > peak) peak = p.nominalOptimistic;
    }
    return peak * 1.06;
  }, [summary.points]);

  const getX = (year: number) => padLeft + (year / Math.max(1, cfg.years)) * chartW;
  const getY = (val: number) => padTop + chartH - (Math.max(0, val) / maxY) * chartH;

  const toPath = (getter: (p: (typeof summary.points)[number]) => number) =>
    summary.points
      .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${getX(p.year).toFixed(1)} ${getY(getter(p)).toFixed(1)}`)
      .join(' ');

  const bandPath = useMemo(() => {
    const upper = summary.points
      .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${getX(p.year).toFixed(1)} ${getY(p.nominalOptimistic).toFixed(1)}`)
      .join(' ');
    const lower = [...summary.points]
      .reverse()
      .map((p) => `L ${getX(p.year).toFixed(1)} ${getY(p.nominalConservative).toFixed(1)}`)
      .join(' ');
    return `${upper} ${lower} Z`;
  }, [summary.points, maxY, cfg.years]);

  const principalAreaPath = useMemo(() => {
    const top = toPath((p) => p.totalPrincipal);
    const lastX = getX(cfg.years).toFixed(1);
    const firstX = getX(0).toFixed(1);
    const baseY = (padTop + chartH).toFixed(1);
    return `${top} L ${lastX} ${baseY} L ${firstX} ${baseY} Z`;
  }, [summary.points, maxY, cfg.years]);

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((ratio) => ({
    val: maxY * ratio,
    y: getY(maxY * ratio),
  }));

  const xStep = cfg.years <= 15 ? 3 : cfg.years <= 30 ? 5 : 10;
  const xTicks = summary.points.filter((p) => p.year % xStep === 0 || p.year === cfg.years);

  const decadeMilestones = [10, 20, 30, 40, 50]
    .filter((yr) => yr <= cfg.years)
    .map((yr) => summary.points.find((p) => p.year === yr)!)
    .filter(Boolean);

  const visibleTablePoints = useMemo(() => {
    if (tableCadence === 'yearly') return summary.points;
    return summary.points.filter((p) => p.year === 0 || p.year % 5 === 0 || p.year === cfg.years);
  }, [summary.points, tableCadence, cfg.years]);

  const handleExportCSV = () => {
    const header = [
      'Tahun_Ke',
      'Tahun_Kalender',
      'Setoran_Tahunan_IDR',
      'Total_Modal_Disetor_IDR',
      'Proyeksi_Konservatif_IDR',
      'Proyeksi_Dasar_Nominal_IDR',
      'Proyeksi_Optimis_IDR',
      'Nilai_Riil_Setelah_Inflasi_IDR',
      'Bunga_Majemuk_IDR',
      'Pendapatan_Pasif_Bulanan_Riil_IDR',
    ];
    const rows = summary.points.map((p) =>
      [
        p.year,
        p.calendarYear,
        Math.round(p.annualContribution),
        Math.round(p.totalPrincipal),
        Math.round(p.nominalConservative),
        Math.round(p.nominalBase),
        Math.round(p.nominalOptimistic),
        Math.round(p.realBase),
        Math.round(p.compoundingGains),
        Math.round(p.passiveMonthlyReal),
      ].join(',')
    );
    const csv = [header.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `proyeksi-keuangan-${cfg.years}-tahun.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (state.wallets.length === 0 && state.holdings.length === 0) {
    return (
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-12 text-center space-y-4">
        <h2 className="font-display text-xl font-bold text-slate-900 dark:text-slate-100">
          Simulator Proyeksi Membutuhkan Data Dompet &amp; Investasi
        </h2>
        <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
          Belum ada data dompet maupun aset investasi yang tercatat. Silakan buat dompet kas dan tambahkan aset portofolio terlebih dahulu agar proyeksi kekayaan puluhan tahun dapat disesuaikan.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          {onNavigate && (
            <>
              <button
                type="button"
                onClick={() => onNavigate('wallet')}
                className="rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                Buka Dompet
              </button>
              <button
                type="button"
                onClick={() => onNavigate('investments')}
                className="rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
              >
                Tambah Aset Investasi
              </button>
            </>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Synchronization Banner to Rencana (DCA Rp 1.5M/mo 9 pos Syariah) */}
      {onNavigate && (
        <section className="rounded-xl border border-blue-200 dark:border-blue-900/60 bg-gradient-to-r from-blue-50/80 via-indigo-50/50 to-emerald-50/60 dark:from-blue-950/40 dark:via-indigo-950/30 dark:to-emerald-950/30 p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4 shadow-sm">
          <div className="flex items-start gap-3">
            <div className="p-2 rounded-xl bg-white dark:bg-slate-900 border border-blue-200 dark:border-blue-800 text-[#0072B2] dark:text-[#38A3E0] shadow-sm mt-0.5">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-[#0072B2] dark:text-[#38A3E0] uppercase tracking-wider">
                  Rencana Rutin Syariah Terhubung
                </span>
                <span className="text-xs text-slate-400">·</span>
                <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                  Rp 1.500.000 / Bulan (+4%/2thn)
                </span>
              </div>
              <p className="mt-0.5 text-xs sm:text-sm text-slate-700 dark:text-slate-200 max-w-2xl">
                Tersedia modul <strong>Rencana Investasi 9 Pos Syariah</strong> (RDPU Bibit &amp; BSI, RDPO, RDPT, Sukuk, Saham ID/US, Emas &amp; Valas). Anda dapat memeriksa simulasi per tahun ke-1 hingga ke-25 serta mengeksekusi pembelian bulanan.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('plan')}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0072B2] hover:bg-[#005E94] px-4 py-2.5 text-xs font-semibold text-white shadow-[0_3px_0_0_#004A73] active:translate-y-[2px] active:shadow-none transition-all whitespace-nowrap"
          >
            <span>Buka Rencana Rutin Syariah</span>
            <ArrowUpRight className="w-4 h-4" />
          </button>
        </section>
      )}

      {/* Top Header & Horizon Controls */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 border-b border-slate-100 dark:border-slate-800">
          <div>
            <h1 className="font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100">
              Simulator Proyeksi Keuangan Puluhan Tahun
            </h1>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              CAGR Tertimbang: <strong className="font-mono text-slate-800 dark:text-slate-200">{summary.weightedCagrPct.toFixed(2)}%</strong>/thn ·
              {(cfg.dripEnabled ?? true) && summary.portfolioDividendYieldPct > 0 && (
                <>
                  {' '}DRIP Yield: <strong className="font-mono text-emerald-700 dark:text-emerald-400">+{summary.portfolioDividendYieldPct.toFixed(2)}%</strong>/thn ·
                </>
              )}{' '}
              Net setelah biaya/pajak: <strong className="font-mono text-emerald-700 dark:text-emerald-400">{summary.effectiveNetCagrPct.toFixed(2)}%</strong>/thn ·
              Inflasi: <strong className="font-mono text-slate-800 dark:text-slate-200">{cfg.inflationPct}%</strong>/thn
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
              {HORIZON_PRESETS.map((yr) => (
                <button
                  key={yr}
                  type="button"
                  onClick={() => updateField('years', yr)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    cfg.years === yr
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  {yr} Thn
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={onResetProjectionDefaults}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Asumsi</span>
            </button>
          </div>
        </div>

        {/* Summary KPI Strip for Selected Horizon */}
        <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-4 bg-slate-50/50 dark:bg-slate-950/40">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Estimasi Kekayaan Tahun ke-{cfg.years} ({activePoint.calendarYear})
            </p>
            <p className="mt-1 text-xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
              {formatCompactIDR(summary.finalNominalBase)}
            </p>
            <p className="mt-0.5 text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
              Rentang: {formatCompactIDR(summary.finalConservative)} – {formatCompactIDR(summary.finalOptimistic)}
            </p>
          </div>

          <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-4 bg-slate-50/50 dark:bg-slate-950/40">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Nilai Riil (Daya Beli Hari Ini)
            </p>
            <p className="mt-1 text-xl font-bold font-mono tabular-nums text-sky-700 dark:text-sky-400">
              {formatCompactIDR(summary.finalRealBase)}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              Disesuaikan inflasi {cfg.inflationPct}%/thn
            </p>
          </div>

          <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-4 bg-slate-50/50 dark:bg-slate-950/40">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Hasil Bunga Majemuk vs Modal
            </p>
            <p className="mt-1 text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {formatCompactIDR(summary.totalCompoundingGains)}
            </p>
            <p className="mt-0.5 text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
              Modal: {formatCompactIDR(summary.totalPrincipal)} ({summary.multiplierOnPrincipal.toFixed(1)}x)
            </p>
          </div>

          <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-4 bg-slate-50/50 dark:bg-slate-950/40">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Pendapatan Pasif ({cfg.safeWithdrawalRatePct}% SWR)
            </p>
            <p className="mt-1 text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {formatCompactIDR(summary.points[summary.points.length - 1].passiveMonthlyReal)} / bln
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              {summary.fireYearReached !== null
                ? `Kemandirian finansial tercapai di tahun ke-${summary.fireYearReached}`
                : 'Belum mencapai target FIRE dalam horizon ini'}
            </p>
          </div>
        </div>

        {/* Interactive Multi-Decade SVG Chart */}
        <div className="mt-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-950/50 p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-slate-600 dark:text-slate-300">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-0.5 bg-emerald-600 inline-block" />
                Proyeksi Dasar (Nominal)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-0.5 bg-sky-500 border-b border-dashed border-sky-500 inline-block" />
                Nilai Riil (Setelah Inflasi)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-2 bg-emerald-500/15 border border-emerald-500/30 inline-block" />
                Rentang Konservatif – Optimis (±2.5%)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-2 bg-slate-400/30 inline-block" />
                Total Modal Disetor
              </span>
            </div>

            <div className="text-xs font-mono tabular-nums text-slate-700 dark:text-slate-200">
              Tahun ke-{activePoint.year} ({activePoint.calendarYear}):{' '}
              <strong className="text-emerald-700 dark:text-emerald-400">
                {formatCompactIDR(activePoint.nominalBase)}
              </strong>{' '}
              · Riil {formatCompactIDR(activePoint.realBase)}
            </div>
          </div>

          <div className="w-full overflow-x-auto">
            <svg
              viewBox={`0 0 ${width} ${height}`}
              className="w-full min-w-[600px] h-auto select-none"
              role="img"
              aria-label="Grafik proyeksi kekayaan multi-dekade"
              onMouseLeave={() => setHoveredYear(null)}
            >
              {/* Grid Y lines */}
              {yTicks.map((t, idx) => (
                <g key={idx}>
                  <line
                    x1={padLeft}
                    y1={t.y}
                    x2={width - padRight}
                    y2={t.y}
                    stroke="currentColor"
                    className="text-slate-200 dark:text-slate-800"
                    strokeDasharray="3 3"
                  />
                  <text
                    x={padLeft - 8}
                    y={t.y + 4}
                    textAnchor="end"
                    className="fill-slate-500 dark:fill-slate-400 text-[10px] font-mono"
                  >
                    {formatCompactIDR(t.val).replace('Rp ', '')}
                  </text>
                </g>
              ))}

              {/* Principal area */}
              <path d={principalAreaPath} fill="#64748b" fillOpacity="0.14" />

              {/* Conservative-Optimistic envelope */}
              <path d={bandPath} fill="#10b981" fillOpacity="0.14" />

              {/* Principal line */}
              <path
                d={toPath((p) => p.totalPrincipal)}
                fill="none"
                stroke="#64748b"
                strokeWidth="1.75"
              />

              {/* Real inflation-adjusted line */}
              <path
                d={toPath((p) => p.realBase)}
                fill="none"
                stroke="#0284c7"
                strokeWidth="2"
                strokeDasharray="6 4"
              />

              {/* Base nominal line */}
              <path
                d={toPath((p) => p.nominalBase)}
                fill="none"
                stroke="#059669"
                strokeWidth="2.75"
              />

              {/* X-axis ticks */}
              {xTicks.map((p) => (
                <text
                  key={p.year}
                  x={getX(p.year)}
                  y={height - 14}
                  textAnchor="middle"
                  className="fill-slate-500 dark:fill-slate-400 text-[10px] font-mono"
                >
                  Th {p.year}
                </text>
              ))}

              {/* Active crosshair */}
              <line
                x1={getX(activePoint.year)}
                y1={padTop}
                x2={getX(activePoint.year)}
                y2={padTop + chartH}
                stroke="#059669"
                strokeWidth="1"
                strokeDasharray="3 3"
              />
              <circle
                cx={getX(activePoint.year)}
                cy={getY(activePoint.nominalBase)}
                r="5"
                fill="#059669"
                stroke="#ffffff"
                strokeWidth="2"
              />
              <circle
                cx={getX(activePoint.year)}
                cy={getY(activePoint.realBase)}
                r="4"
                fill="#0284c7"
                stroke="#ffffff"
                strokeWidth="1.5"
              />

              {/* Interactive vertical hover hit strips per year */}
              {summary.points.map((p) => {
                const sliceW = chartW / Math.max(1, cfg.years);
                return (
                  <rect
                    key={p.year}
                    x={getX(p.year) - sliceW / 2}
                    y={padTop}
                    width={sliceW}
                    height={chartH}
                    fill="transparent"
                    className="cursor-crosshair"
                    onMouseEnter={() => setHoveredYear(p.year)}
                    onClick={() => setHoveredYear(p.year)}
                  />
                );
              })}
            </svg>
          </div>
        </div>
      </section>

      {/* Parameter Configuration & Asset Class CAGR Matrix */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Contribution & Macro Parameters */}
        <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              Parameter Simulasi Keuangan
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Ubah setoran bulanan, inflasi, dan horizon untuk menguji skenario masa depan
            </p>
          </div>

          <div className="space-y-4">
            <div>
              <div className="flex items-center justify-between text-xs mb-1">
                <label className="font-medium text-slate-700 dark:text-slate-300">
                  Horizon Waktu Simulasi
                </label>
                <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                  {cfg.years} Tahun ({new Date().getFullYear() + cfg.years})
                </span>
              </div>
              <input
                type="range"
                min="5"
                max="50"
                step="1"
                value={cfg.years}
                onChange={(e) => updateField('years', Number(e.target.value))}
                className="w-full"
              />
            </div>

            <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
              <label className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={cfg.useCurrentPortfolio}
                  onChange={(e) => updateField('useCurrentPortfolio', e.target.checked)}
                  className="rounded border-slate-300"
                />
                <span>
                  Gunakan total kekayaan dompet &amp; portofolio saat ini ({formatIDR(summary.initialCapital)})
                </span>
              </label>

              {!cfg.useCurrentPortfolio && (
                <div className="mt-2.5">
                  <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                    Modal Awal Kustom (IDR)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="5000000"
                    value={cfg.customInitialCapitalIdr}
                    onChange={(e) =>
                      updateField('customInitialCapitalIdr', Math.max(0, Number(e.target.value) || 0))
                    }
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono text-slate-900 dark:text-slate-100"
                  />
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Investasi Rutin Bulanan (DCA) — IDR
              </label>
              <input
                type="number"
                min="0"
                step="500000"
                value={cfg.monthlyContributionIdr}
                onChange={(e) =>
                  updateField('monthlyContributionIdr', Math.max(0, Number(e.target.value) || 0))
                }
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono text-slate-900 dark:text-slate-100"
              />
              <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                <span>
                  Surplus kas ({formatMonthLabel(activeExpenseMonth)}):{' '}
                  <span className="font-mono tabular-nums">{formatIDR(actualMonthlySurplus)}</span>
                </span>
                {actualMonthlySurplus > 0 && (
                  <button
                    type="button"
                    onClick={() => updateField('monthlyContributionIdr', actualMonthlySurplus)}
                    className="inline-flex items-center gap-1 font-medium text-emerald-700 dark:text-emerald-400 hover:underline whitespace-nowrap shrink-0"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>Pakai Surplus</span>
                  </button>
                )}
                {onNavigate && (
                  <button
                    type="button"
                    onClick={() => onNavigate('income')}
                    className="font-medium text-slate-600 dark:text-slate-300 hover:underline whitespace-nowrap shrink-0"
                  >
                    Buka Pendapatan
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Kenaikan Setoran / Thn (%)
                </label>
                <input
                  type="number"
                  min="0"
                  max="25"
                  step="0.5"
                  value={cfg.annualStepUpPct}
                  onChange={(e) =>
                    updateField('annualStepUpPct', Math.max(0, Number(e.target.value) || 0))
                  }
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Asumsi Inflasi / Thn (%)
                </label>
                <input
                  type="number"
                  min="0"
                  max="15"
                  step="0.5"
                  value={cfg.inflationPct}
                  onChange={(e) =>
                    updateField('inflationPct', Math.max(0, Number(e.target.value) || 0))
                  }
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Biaya &amp; Pajak Drag (%)
                </label>
                <input
                  type="number"
                  min="0"
                  max="5"
                  step="0.1"
                  value={cfg.feeAndTaxDragPct}
                  onChange={(e) =>
                    updateField('feeAndTaxDragPct', Math.max(0, Number(e.target.value) || 0))
                  }
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Safe Withdrawal Rate (%)
                </label>
                <input
                  type="number"
                  min="1"
                  max="10"
                  step="0.5"
                  value={cfg.safeWithdrawalRatePct}
                  onChange={(e) =>
                    updateField('safeWithdrawalRatePct', Math.max(1, Number(e.target.value) || 4))
                  }
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono text-slate-900 dark:text-slate-100"
                />
              </div>
            <div className="pt-1 border-t border-slate-100 dark:border-slate-800">
              <label className="flex items-start gap-2.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={cfg.dripEnabled ?? true}
                  onChange={(e) => updateField('dripEnabled', e.target.checked)}
                  className="mt-0.5 rounded border-slate-300"
                />
                <span>
                  <strong className="font-medium text-slate-900 dark:text-slate-100">
                    Reinvestasi Dividen &amp; Kupon (DRIP)
                  </strong>
                  <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                    Otomatis menggulung rata-rata dividend yield portofolio ({summary.portfolioDividendYieldPct.toFixed(2)}%/thn) ke pertumbuhan majemuk.
                  </span>
                </span>
              </label>
            </div>
          </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Kebutuhan Hidup Bulanan Saat Ini (Acuan Target FIRE)
              </label>
              <input
                type="number"
                min="1000000"
                step="500000"
                value={cfg.monthlyExpenseBaseIdr}
                onChange={(e) =>
                  updateField('monthlyExpenseBaseIdr', Math.max(0, Number(e.target.value) || 0))
                }
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono text-slate-900 dark:text-slate-100"
              />
              <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                <span>
                  Target FIRE hari ini:{' '}
                  <span className="font-mono tabular-nums">{formatIDR(summary.fireTargetToday)}</span>
                </span>
                {actualMonthlyExpense > 0 && (
                  <button
                    type="button"
                    onClick={() => updateField('monthlyExpenseBaseIdr', actualMonthlyExpense)}
                    className="inline-flex items-center gap-1 font-medium text-emerald-700 dark:text-emerald-400 hover:underline whitespace-nowrap shrink-0"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>Pakai Pengeluaran Aktual ({formatIDR(actualMonthlyExpense)})</span>
                  </button>
                )}
                {onNavigate && (
                  <button
                    type="button"
                    onClick={() => onNavigate('expenses')}
                    className="font-medium text-slate-600 dark:text-slate-300 hover:underline whitespace-nowrap shrink-0"
                  >
                    Buka Rincian
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Right: Return Assumptions synced with Menu Investasi */}
        <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                Asumsi Return Tahunan (CAGR) per Instrumen
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {holdingsSnapshot.heldClasses.length > 0
                  ? `${holdingsSnapshot.heldClasses.length} kelas aset aktif sesuai data di Menu Investasi`
                  : 'Menampilkan data portofolio dari Menu Investasi'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {holdingsSnapshot.heldClasses.length > 0 && (
                <button
                  type="button"
                  onClick={handleSyncFromInvestments}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Samakan dengan Investasi</span>
                </button>
              )}

              <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
                <button
                  type="button"
                  onClick={() => updateField('simulationMode', 'portfolio')}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    cfg.simulationMode === 'portfolio'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Bobot Portofolio Saya
                </button>
                <button
                  type="button"
                  onClick={() => updateField('simulationMode', 'custom_allocation')}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    cfg.simulationMode === 'custom_allocation'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Alokasi Target ({totalCustomAlloc}%)
                </button>
              </div>
            </div>
          </div>

          {visibleAssetClasses.length === 0 ? (
            <div className="py-10 text-center space-y-3">
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Belum ada aset investasi di Menu Investasi. Tambahkan instrumen terlebih dahulu atau
                tampilkan semua kelas aset untuk simulasi target.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2">
                {onNavigate && (
                  <button
                    type="button"
                    onClick={() => onNavigate('investments')}
                    className="rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
                  >
                    Buka Menu Investasi
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowAllClasses(true)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  Tampilkan Semua Kelas Aset
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
                {visibleAssetClasses.map((ac) => {
                  const cagrVal = cfg.assetClassCagr[ac.id] ?? holdingsSnapshot.assetClassCagr[ac.id] ?? ac.defaultCagr;
                  const allocVal = effectiveCustomAlloc[ac.id] ?? 0;
                  const bucket = portfolioTotals.byAssetClass[ac.id];
                  const tickers = holdingsSnapshot.tickersByClass[ac.id] ?? [];
                  const actualPct = holdingsSnapshot.exactPct[ac.id] ?? 0;
                  return (
                    <div
                      key={ac.id}
                      className="py-2.5 grid grid-cols-1 sm:grid-cols-12 gap-3 items-center"
                    >
                      <div className="sm:col-span-5 flex items-center gap-2.5 min-w-0">
                        <span
                          aria-hidden="true"
                          className="w-2.5 h-2.5 rounded-xs shrink-0"
                          style={{ backgroundColor: ac.color }}
                        />
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                            {ac.label}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate font-mono tabular-nums">
                            {bucket.count > 0
                              ? `${tickers.join(', ')} · ${formatCompactIDR(bucket.valueIdr)}`
                              : `${ac.group} · Belum dimiliki`}
                          </p>
                        </div>
                      </div>

                      <div className="sm:col-span-4 flex items-center gap-2">
                        <input
                          type="range"
                          min="1"
                          max="25"
                          step="0.5"
                          value={cagrVal}
                          onChange={(e) => updateAssetCagr(ac.id, Number(e.target.value))}
                          className="flex-1"
                        />
                        <span className="w-14 text-right text-xs font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                          {cagrVal.toFixed(1)}%
                        </span>
                      </div>

                      <div className="sm:col-span-3 flex items-center justify-end gap-1.5">
                        {cfg.simulationMode === 'custom_allocation' ? (
                          <>
                            <input
                              type="number"
                              min="0"
                              max="100"
                              value={allocVal}
                              onChange={(e) => updateCustomAlloc(ac.id, Number(e.target.value) || 0)}
                              className="w-16 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 text-right text-xs font-mono text-slate-900 dark:text-slate-100"
                            />
                            <span className="text-xs text-slate-500">%</span>
                          </>
                        ) : (
                          <span className="text-xs font-mono tabular-nums font-semibold text-slate-700 dark:text-slate-200">
                            {actualPct.toFixed(1)}%
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {ASSET_CLASS_LIST.length > holdingsSnapshot.heldClasses.length && (
                <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                  <span>
                    {showAllClasses
                      ? `Menampilkan semua ${ASSET_CLASS_LIST.length} kelas instrumen`
                      : `Menampilkan ${visibleAssetClasses.length} kelas aset yang dimiliki di Menu Investasi`}
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowAllClasses((v) => !v)}
                    className="font-medium text-emerald-700 dark:text-emerald-400 hover:underline whitespace-nowrap"
                  >
                    {showAllClasses
                      ? `Hanya Aset Dimiliki (${holdingsSnapshot.heldClasses.length})`
                      : `Tampilkan Semua (${ASSET_CLASS_LIST.length})`}
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </section>

      {/* Decade Milestone Cards */}
      {decadeMilestones.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
            Ringkasan Tonggak per Dekade
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            {decadeMilestones.map((m) => (
              <div
                key={m.year}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"
              >
                <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                  Tahun ke-{m.year} · {m.calendarYear}
                </p>
                <p className="mt-1.5 text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {formatCompactIDR(m.nominalBase)}
                </p>
                <div className="mt-2 space-y-1 text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                  <p>Riil: {formatCompactIDR(m.realBase)}</p>
                  <p>Pasif: {formatCompactIDR(m.passiveMonthlyReal)}/bln</p>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Year-by-Year / 5-Year Ledger Table */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              Tabel Proyeksi Pertumbuhan Kekayaan
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Rincian akumulasi modal, imbal hasil majemuk, dan daya beli riil
            </p>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
              <button
                type="button"
                onClick={() => setTableCadence('5year')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors ${
                  tableCadence === '5year'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Per 5 Tahun
              </button>
              <button
                type="button"
                onClick={() => setTableCadence('yearly')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors ${
                  tableCadence === 'yearly'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Tiap Tahun
              </button>
            </div>

            <button
              type="button"
              onClick={handleExportCSV}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Unduh CSV</span>
            </button>
          </div>
        </div>

        <div className="mt-2 overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                <th className="py-3 pr-4">Tahun</th>
                <th className="py-3 px-3 text-right">Total Modal</th>
                <th className="py-3 px-3 text-right">Konservatif</th>
                <th className="py-3 px-3 text-right">Proyeksi Dasar</th>
                <th className="py-3 px-3 text-right">Optimis</th>
                <th className="py-3 px-3 text-right">Nilai Riil (Inflasi)</th>
                <th className="py-3 pl-3 text-right">Pasif / Bln (Riil)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm font-mono tabular-nums">
              {visibleTablePoints.map((p) => (
                <tr
                  key={p.year}
                  className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                >
                  <td className="py-2.5 pr-4 text-xs text-slate-700 dark:text-slate-300 whitespace-nowrap">
                    Th {p.year} ({p.calendarYear})
                  </td>
                  <td className="py-2.5 px-3 text-right text-slate-600 dark:text-slate-400 whitespace-nowrap">
                    {formatCompactIDR(p.totalPrincipal)}
                  </td>
                  <td className="py-2.5 px-3 text-right text-slate-600 dark:text-slate-300 whitespace-nowrap">
                    {formatCompactIDR(p.nominalConservative)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-semibold text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                    {formatCompactIDR(p.nominalBase)}
                  </td>
                  <td className="py-2.5 px-3 text-right text-slate-700 dark:text-slate-200 whitespace-nowrap">
                    {formatCompactIDR(p.nominalOptimistic)}
                  </td>
                  <td className="py-2.5 px-3 text-right text-sky-700 dark:text-sky-400 whitespace-nowrap">
                    {formatCompactIDR(p.realBase)}
                  </td>
                  <td className="py-2.5 pl-3 text-right text-slate-800 dark:text-slate-200 whitespace-nowrap">
                    {formatCompactIDR(p.passiveMonthlyReal)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
