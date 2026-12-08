import React, { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Coins,
  RotateCcw,
  ShoppingBag,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import {
  FinanceAppState,
  InvestmentPlanConfig,
  InvestmentPlanItem,
} from '../types/finance';
import {
  calculateInvestmentPlanSummary,
  calculatePlanSequentialYears,
  calculatePlanYearDetails,
  formatIDR,
  formatMonthLabel,
  formatPlanCompactIDR,
  PLAN_DROPDOWN_YEARS,
  PLAN_MILESTONE_YEARS,
} from '../utils/financeMath';
import { ActiveTab } from './HeaderBar';

interface RencanaViewProps {
  state: FinanceAppState;
  onUpdatePlan: (next: InvestmentPlanConfig) => void;
  onResetPlan: () => void;
  onExecutePlanItem: (item: InvestmentPlanItem, activeMonthlyAmountIdr: number) => void;
  onNavigate: (tab: ActiveTab) => void;
}

// Colorblind-safe Okabe-Ito palette
const PLAN_PALETTE = {
  nominal: '#0072B2', // Sapphire Blue
  nominalLight: '#38A3E0',
  nominalSide: '#004E7C',
  real: '#009E73', // Emerald Teal
  realLight: '#28C79B',
  realSide: '#006B4E',
  principal: '#E69F00', // Warm Gold
  sky: '#56B4E9',
  mauve: '#CC79A7',
};

const GLASS_CARD =
  'rounded-2xl border border-slate-200/90 dark:border-slate-800/90 bg-white/90 dark:bg-slate-900/85 backdrop-blur-md shadow-[0_12px_32px_-12px_rgba(15,23,42,0.12),inset_0_1px_0_rgba(255,255,255,0.8)] dark:shadow-[0_14px_34px_-12px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.06)]';

export const RencanaView: React.FC<RencanaViewProps> = ({
  state,
  onUpdatePlan,
  onResetPlan,
  onExecutePlanItem,
  onNavigate,
}) => {
  const plan = state.investmentPlan!;
  const currentMonthKey = new Date().toISOString().slice(0, 7);
  const currentCalendarYear = new Date().getFullYear();

  const summary = useMemo(
    () => calculateInvestmentPlanSummary(plan, state.transactions, state.market, currentMonthKey),
    [plan, state.transactions, state.market, currentMonthKey]
  );

  const [hoveredYear, setHoveredYear] = useState<number>(20);
  const [selectedProjectionYear, setSelectedProjectionYear] = useState<string>('milestones');

  const singleYearNumber = selectedProjectionYear.startsWith('year-')
    ? parseInt(selectedProjectionYear.replace('year-', ''), 10)
    : null;

  const singleYearDetail = useMemo(() => {
    if (singleYearNumber && singleYearNumber >= 1 && singleYearNumber <= 50) {
      return calculatePlanYearDetails(plan, singleYearNumber, currentCalendarYear);
    }
    return null;
  }, [plan, singleYearNumber, currentCalendarYear]);

  const sequentialYearRows = useMemo(() => {
    if (selectedProjectionYear === 'full_range') {
      return calculatePlanSequentialYears(plan, 20, currentCalendarYear);
    }
    return [];
  }, [plan, selectedProjectionYear, currentCalendarYear]);

  const handleUpdateParam = (
    field: 'stepUpBiennialPct' | 'inflationPct' | 'activePlanYear',
    rawVal: string
  ) => {
    const parsed = Number(rawVal);
    if (!Number.isFinite(parsed)) return;
    const bounded =
      field === 'stepUpBiennialPct'
        ? Math.min(100, Math.max(0, parsed))
        : field === 'inflationPct'
          ? Math.min(50, Math.max(0, parsed))
          : Math.min(50, Math.max(1, Math.round(parsed)));
    onUpdatePlan({
      ...plan,
      [field]: bounded,
    });
  };

  const handleUpdateItemField = (
    itemId: string,
    field: 'monthlyAmountIdr' | 'assumedCagrPct',
    rawVal: string
  ) => {
    const parsed = Number(rawVal);
    if (!Number.isFinite(parsed)) return;
    const bounded =
      field === 'monthlyAmountIdr'
        ? Math.max(0, Math.round(parsed))
        : Math.min(200, Math.max(-50, parsed));
    onUpdatePlan({
      ...plan,
      items: plan.items.map((it) => (it.id === itemId ? { ...it, [field]: bounded } : it)),
    });
  };

  const activeMultiplierPct =
    (Math.pow(1 + Math.max(0, plan.stepUpBiennialPct) / 100, Math.floor((Math.max(1, plan.activePlanYear) - 1) / 2)) -
      1) *
    100;

  const year10Nominal = summary.totalsNominal[10] ?? 0;
  const year10Real = summary.totalsReal[10] ?? 0;
  const year10Principal = summary.totalsPrincipal[10] ?? 0;

  const year20Nominal = summary.totalsNominal[20] ?? 0;
  const year20Real = summary.totalsReal[20] ?? 0;
  const year20Principal = summary.totalsPrincipal[20] ?? 0;
  const year20Multiplier = year20Principal > 0 ? year20Nominal / year20Principal : 1;

  // Lightweight 3D Isometric SVG Chart Geometry
  const chartWidth = 760;
  const chartHeight = 295;
  const padLeft = 64;
  const padRight = 28;
  const padTop = 34;
  const padBottom = 46;
  const plotW = chartWidth - padLeft - padRight;
  const plotH = chartHeight - padTop - padBottom;

  const maxChartVal = Math.max(1_000_000, ...PLAN_MILESTONE_YEARS.map((yr) => summary.totalsNominal[yr] ?? 0));
  const colSlotW = plotW / PLAN_MILESTONE_YEARS.length;

  const barCoords = PLAN_MILESTONE_YEARS.map((yr, idx) => {
    const cx = padLeft + idx * colSlotW + colSlotW / 2;
    const nom = summary.totalsNominal[yr] ?? 0;
    const real = summary.totalsReal[yr] ?? 0;
    const princ = summary.totalsPrincipal[yr] ?? 0;

    const nomH = Math.max(6, (nom / maxChartVal) * plotH);
    const realH = Math.max(6, (real / maxChartVal) * plotH);
    const princH = Math.max(4, (princ / maxChartVal) * plotH);

    return {
      yr,
      cx,
      nom,
      real,
      princ,
      gain: Math.max(0, nom - princ),
      nomH,
      realH,
      princH,
      nomY: padTop + plotH - nomH,
      realY: padTop + plotH - realH,
      princY: padTop + plotH - princH,
    };
  });

  const curvePath = barCoords
    .map((pt, i) => {
      const x = pt.cx - 12;
      const y = pt.nomY - 4;
      if (i === 0) return `M ${x} ${y}`;
      const prev = barCoords[i - 1];
      const px = prev.cx - 12;
      const py = prev.nomY - 4;
      const midX = (px + x) / 2;
      return `C ${midX} ${py}, ${midX} ${y}, ${x} ${y}`;
    })
    .join(' ');

  const activeHoverBar = barCoords.find((b) => b.yr === hoveredYear) ?? barCoords[barCoords.length - 1];

  return (
    <div className="space-y-8">
      {/* Header & Quick Cross-Module Links */}
      <section className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Alokasi Rutin Syariah · Step-Up +{plan.stepUpBiennialPct.toFixed(1)}% per 2 Tahun · Tahun ke-{plan.activePlanYear}
          </p>
          <h1 className="mt-1 font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Rencana Investasi &amp; Simulasi 20 Tahun
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-slate-600 dark:text-slate-300 max-w-2xl">
            Kelola 9 pos investasi bulanan Anda, pantau proyeksi compounding dengan penyesuaian inflasi, dan eksekusi pembelian langsung ke{' '}
            <button
              type="button"
              onClick={() => onNavigate('expenses')}
              className="font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
            >
              Pengeluaran
            </button>{' '}
            serta{' '}
            <button
              type="button"
              onClick={() => onNavigate('investments')}
              className="font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
            >
              Portofolio Investasi
            </button>
            .
          </p>
        </div>

        <button
          type="button"
          onClick={onResetPlan}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 shadow-sm hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors min-h-[38px]"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Reset Default 9 Pos</span>
        </button>
      </section>

      {/* Top 3 3D Glassmorphism Summary Cards */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {/* Card 1: Monthly Execution Progress */}
        <div className={`${GLASS_CARD} p-6 flex flex-col justify-between`}>
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Realisasi {formatMonthLabel(summary.monthKey)}
              </span>
              <span className="inline-flex items-center gap-1 text-xs font-semibold font-mono tabular-nums text-teal-700 dark:text-teal-400">
                <CheckCircle2 className="w-3.5 h-3.5" />
                {summary.completedCount}/{summary.totalItemsCount} Pos Selesai
              </span>
            </div>

            <div className="mt-2.5 flex items-baseline gap-2">
              <p className="font-display text-2xl sm:text-[26px] font-bold tracking-tight text-slate-900 dark:text-slate-100 font-mono tabular-nums">
                {formatIDR(summary.realizedThisMonthIdr)}
              </p>
              <span className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                / {formatIDR(summary.activeMonthlyTotalIdr)}
              </span>
            </div>
          </div>

          <div className="mt-5">
            <div className="flex items-center justify-between text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1.5">
              <span>Progres Setoran Bulan Ini</span>
              <span className="font-mono tabular-nums font-semibold text-slate-800 dark:text-slate-200">
                {summary.realizedPct.toFixed(1)}%
              </span>
            </div>
            <div className="h-3 w-full rounded-full bg-slate-100 dark:bg-slate-800 p-0.5 shadow-inner overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-500 shadow-[inset_0_1px_1px_rgba(255,255,255,0.45)]"
                style={{
                  width: `${Math.max(summary.realizedPct > 0 ? 4 : 0, Math.min(100, summary.realizedPct))}%`,
                  background: `linear-gradient(90deg, ${PLAN_PALETTE.nominal} 0%, ${PLAN_PALETTE.real} 100%)`,
                }}
              />
            </div>
          </div>
        </div>

        {/* Card 2: Year 10 Projection */}
        <div className={`${GLASS_CARD} p-6 flex flex-col justify-between`}>
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Proyeksi Tahun ke-10 (Nominal)
              </span>
              <TrendingUp className="w-4 h-4 text-[#0072B2] dark:text-[#38A3E0]" />
            </div>
            <p
              className="mt-2.5 font-display text-2xl sm:text-[26px] font-bold tracking-tight font-mono tabular-nums"
              style={{ color: PLAN_PALETTE.nominal }}
              title={formatIDR(year10Nominal)}
            >
              {formatPlanCompactIDR(year10Nominal)}
            </p>
          </div>

          <div className="mt-5 pt-3.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 text-xs">
            <span className="text-slate-500 dark:text-slate-400">
              Daya Beli Riil:{' '}
              <strong
                className="font-mono tabular-nums"
                style={{ color: PLAN_PALETTE.real }}
                title={formatIDR(year10Real)}
              >
                {formatPlanCompactIDR(year10Real)}
              </strong>
            </span>
            <span className="text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              Modal {formatPlanCompactIDR(year10Principal)}
            </span>
          </div>
        </div>

        {/* Card 3: Year 20 Projection */}
        <div className={`${GLASS_CARD} p-6 flex flex-col justify-between`}>
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Proyeksi Tahun ke-20 (Nominal)
              </span>
              <Sparkles className="w-4 h-4 text-[#009E73] dark:text-[#28C79B]" />
            </div>
            <p
              className="mt-2.5 font-display text-2xl sm:text-[26px] font-bold tracking-tight font-mono tabular-nums"
              style={{ color: PLAN_PALETTE.nominal }}
              title={formatIDR(year20Nominal)}
            >
              {formatPlanCompactIDR(year20Nominal)}
            </p>
          </div>

          <div className="mt-5 pt-3.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 text-xs">
            <span className="text-slate-500 dark:text-slate-400">
              Daya Beli Riil:{' '}
              <strong
                className="font-mono tabular-nums"
                style={{ color: PLAN_PALETTE.real }}
                title={formatIDR(year20Real)}
              >
                {formatPlanCompactIDR(year20Real)}
              </strong>
            </span>
            <span className="font-semibold font-mono tabular-nums text-amber-700 dark:text-amber-400">
              {year20Multiplier.toFixed(2)}× Modal
            </span>
          </div>
        </div>
      </section>

      {/* Parameters + 3D Projection Chart Split */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Simulation Parameters Panel */}
        <div className={`${GLASS_CARD} lg:col-span-4 p-6 flex flex-col justify-between`}>
          <div>
            <div className="flex items-center gap-2">
              <CalendarClock className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                Parameter Simulasi Berkala
              </h2>
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Total setoran Tahun ke-1 otomatis dihitung dari penjumlahan 9 pos di bawah.
            </p>

            <div className="mt-5 space-y-4">
              <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 p-3.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-500 dark:text-slate-400">Setoran Bulanan Tahun ke-1</span>
                  <span className="font-mono tabular-nums font-bold text-slate-900 dark:text-slate-100">
                    {formatIDR(summary.year1MonthlyTotalIdr)}
                  </span>
                </div>
                <div className="mt-2 pt-2 border-t border-slate-200/70 dark:border-slate-800 flex items-center justify-between text-xs">
                  <span className="text-slate-500 dark:text-slate-400">
                    Target Aktif Tahun ke-{plan.activePlanYear}
                  </span>
                  <span className="font-mono tabular-nums font-bold text-emerald-700 dark:text-emerald-400">
                    {formatIDR(summary.activeMonthlyTotalIdr)}
                  </span>
                </div>
              </div>

              <div>
                <label
                  htmlFor="rencana-step-up"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Kenaikan Setoran (Step-Up tiap 2 Tahun, %)
                </label>
                <input
                  id="rencana-step-up"
                  type="number"
                  min="0"
                  max="100"
                  step="0.5"
                  value={plan.stepUpBiennialPct}
                  onChange={(e) => handleUpdateParam('stepUpBiennialPct', e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100"
                />
              </div>

              <div>
                <label
                  htmlFor="rencana-inflation"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Asumsi Inflasi Tahunan (%)
                </label>
                <input
                  id="rencana-inflation"
                  type="number"
                  min="0"
                  max="50"
                  step="0.5"
                  value={plan.inflationPct}
                  onChange={(e) => handleUpdateParam('inflationPct', e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100"
                />
              </div>

              <div>
                <label
                  htmlFor="rencana-active-year"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Tahun Rencana Berjalan (Untuk Eksekusi Bulan Ini)
                </label>
                <select
                  id="rencana-active-year"
                  value={plan.activePlanYear}
                  onChange={(e) => handleUpdateParam('activePlanYear', e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                >
                  {Array.from({ length: 20 }, (_, i) => i + 1).map((yr) => {
                    const stepBlocks = Math.floor((yr - 1) / 2);
                    const pct = (Math.pow(1 + plan.stepUpBiennialPct / 100, stepBlocks) - 1) * 100;
                    return (
                      <option key={yr} value={yr}>
                        Tahun ke-{yr} (Step-Up +{pct.toFixed(1)}%)
                      </option>
                    );
                  })}
                </select>
              </div>
            </div>
          </div>

          <p className="mt-5 pt-3 border-t border-slate-100 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400">
            Penyesuaian Step-Up aktif saat ini: <strong className="font-mono">+{activeMultiplierPct.toFixed(1)}%</strong>{' '}
            dari nominal Tahun ke-1.
          </p>
        </div>

        {/* 3D Isometric SVG Milestone Chart */}
        <div className={`${GLASS_CARD} lg:col-span-8 p-6 flex flex-col justify-between`}>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                Grafik 3D Pertumbuhan Nominal vs Daya Beli Riil
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Sentuh atau arahkan kursor ke setiap tonggak tahun untuk melihat rincian akumulasi modal &amp; imbal hasil.
              </p>
            </div>

            {/* Colorblind-safe Legend */}
            <div className="flex flex-wrap items-center gap-3 text-[11px] font-medium text-slate-600 dark:text-slate-300">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: PLAN_PALETTE.nominal }} />
                Nilai Nominal
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: PLAN_PALETTE.real }} />
                Daya Beli Riil
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: PLAN_PALETTE.principal }} />
                Modal Disetor
              </span>
            </div>
          </div>

          {/* Interactive Readout Strip */}
          {activeHoverBar && (
            <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/85 dark:bg-slate-950/60 px-4 py-3 text-xs">
              <div>
                <span className="text-slate-500 dark:text-slate-400">Tonggak Tahun</span>
                <p className="mt-0.5 font-display font-bold text-slate-900 dark:text-slate-100">
                  Tahun ke-{activeHoverBar.yr}
                </p>
              </div>
              <div>
                <span className="text-slate-500 dark:text-slate-400">Nilai Nominal</span>
                <p
                  className="mt-0.5 font-mono tabular-nums font-bold"
                  style={{ color: PLAN_PALETTE.nominal }}
                >
                  {formatPlanCompactIDR(activeHoverBar.nom)}
                </p>
              </div>
              <div>
                <span className="text-slate-500 dark:text-slate-400">Daya Beli Riil</span>
                <p
                  className="mt-0.5 font-mono tabular-nums font-bold"
                  style={{ color: PLAN_PALETTE.real }}
                >
                  {formatPlanCompactIDR(activeHoverBar.real)}
                </p>
              </div>
              <div>
                <span className="text-slate-500 dark:text-slate-400">Modal · Imbal Hasil</span>
                <p className="mt-0.5 font-mono tabular-nums font-semibold text-slate-800 dark:text-slate-200">
                  {formatPlanCompactIDR(activeHoverBar.princ)} · +{formatPlanCompactIDR(activeHoverBar.gain)}
                </p>
              </div>
            </div>
          )}

          {/* Pure Lightweight 3D Extruded SVG Chart */}
          <div className="mt-4 w-full overflow-x-auto">
            <svg
              viewBox={`0 0 ${chartWidth} ${chartHeight}`}
              role="img"
              aria-label="Grafik 3D proyeksi investasi berkala 20 tahun"
              className="w-full min-w-[540px] h-auto select-none"
            >
              <defs>
                <linearGradient id="sarahNomFront" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={PLAN_PALETTE.nominalLight} />
                  <stop offset="100%" stopColor={PLAN_PALETTE.nominal} />
                </linearGradient>
                <linearGradient id="sarahRealFront" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={PLAN_PALETTE.realLight} />
                  <stop offset="100%" stopColor={PLAN_PALETTE.real} />
                </linearGradient>
                <filter id="sarahBarShadow" x="-15%" y="-10%" width="135%" height="135%">
                  <feDropShadow dx="0" dy="6" stdDeviation="4" floodColor="#0f172a" floodOpacity="0.16" />
                </filter>
              </defs>

              {/* Subtle Horizontal Grid Lines */}
              {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
                const y = padTop + plotH * (1 - ratio);
                const val = maxChartVal * ratio;
                return (
                  <g key={ratio}>
                    <line
                      x1={padLeft}
                      y1={y}
                      x2={chartWidth - padRight}
                      y2={y}
                      stroke="currentColor"
                      className="text-slate-200 dark:text-slate-800"
                      strokeDasharray={ratio === 0 ? undefined : '3 4'}
                      strokeWidth="1"
                    />
                    <text
                      x={padLeft - 8}
                      y={y + 3.5}
                      textAnchor="end"
                      className="fill-slate-400 dark:fill-slate-500 text-[10px] font-mono"
                    >
                      {ratio === 0 ? 'Rp 0' : formatPlanCompactIDR(val).replace('Rp ', '')}
                    </text>
                  </g>
                );
              })}

              {/* 3D Extruded Bars per Milestone */}
              {barCoords.map((pt) => {
                const isActive = pt.yr === hoveredYear;
                const barW = 24;
                const depth = 8;
                const nomX = pt.cx - 26;
                const realX = pt.cx + 4;
                const baseY = padTop + plotH;

                return (
                  <g
                    key={pt.yr}
                    className="cursor-pointer transition-opacity"
                    style={{ opacity: isActive ? 1 : 0.88 }}
                    onMouseEnter={() => setHoveredYear(pt.yr)}
                    onClick={() => {
                      setHoveredYear(pt.yr);
                      setSelectedProjectionYear(`year-${pt.yr}`);
                    }}
                  >
                    {/* Hover Pillar Highlight */}
                    {isActive && (
                      <rect
                        x={pt.cx - 38}
                        y={padTop - 8}
                        width={76}
                        height={plotH + 12}
                        rx={10}
                        fill="currentColor"
                        className="text-slate-100/70 dark:text-slate-800/45"
                      />
                    )}

                    {/* Nominal 3D Bar */}
                    <g filter="url(#sarahBarShadow)">
                      {/* Top Face */}
                      <polygon
                        points={`${nomX},${pt.nomY} ${nomX + depth},${pt.nomY - depth * 0.65} ${nomX + barW + depth},${pt.nomY - depth * 0.65} ${nomX + barW},${pt.nomY}`}
                        fill="#7DD3FC"
                        opacity={0.9}
                      />
                      {/* Right Extruded Face */}
                      <polygon
                        points={`${nomX + barW},${pt.nomY} ${nomX + barW + depth},${pt.nomY - depth * 0.65} ${nomX + barW + depth},${baseY - depth * 0.65} ${nomX + barW},${baseY}`}
                        fill={PLAN_PALETTE.nominalSide}
                      />
                      {/* Front Face */}
                      <rect
                        x={nomX}
                        y={pt.nomY}
                        width={barW}
                        height={pt.nomH}
                        rx={2}
                        fill="url(#sarahNomFront)"
                      />
                      {/* Principal Base Band inside Nominal Bar */}
                      <rect
                        x={nomX}
                        y={pt.princY}
                        width={barW}
                        height={pt.princH}
                        fill={PLAN_PALETTE.principal}
                        opacity={0.92}
                      />
                    </g>

                    {/* Real Purchasing Power 3D Bar */}
                    <g filter="url(#sarahBarShadow)">
                      <polygon
                        points={`${realX},${pt.realY} ${realX + depth},${pt.realY - depth * 0.65} ${realX + barW + depth},${pt.realY - depth * 0.65} ${realX + barW},${pt.realY}`}
                        fill="#6EE7B7"
                        opacity={0.9}
                      />
                      <polygon
                        points={`${realX + barW},${pt.realY} ${realX + barW + depth},${pt.realY - depth * 0.65} ${realX + barW + depth},${baseY - depth * 0.65} ${realX + barW},${baseY}`}
                        fill={PLAN_PALETTE.realSide}
                      />
                      <rect
                        x={realX}
                        y={pt.realY}
                        width={barW}
                        height={pt.realH}
                        rx={2}
                        fill="url(#sarahRealFront)"
                      />
                    </g>

                    {/* X-Axis Year Label */}
                    <text
                      x={pt.cx}
                      y={baseY + 22}
                      textAnchor="middle"
                      className={`text-[11px] font-semibold ${
                        isActive
                          ? 'fill-slate-900 dark:fill-slate-100'
                          : 'fill-slate-500 dark:fill-slate-400'
                      }`}
                    >
                      Thn {pt.yr}
                    </text>
                  </g>
                );
              })}

              {/* Smooth Compounding Curve Overlay */}
              <path
                d={curvePath}
                fill="none"
                stroke={PLAN_PALETTE.sky}
                strokeWidth="2.5"
                strokeLinecap="round"
                opacity="0.9"
              />
              {barCoords.map((pt) => (
                <circle
                  key={`dot-${pt.yr}`}
                  cx={pt.cx - 12}
                  cy={pt.nomY - 4}
                  r={pt.yr === hoveredYear ? 5 : 3.5}
                  fill="#ffffff"
                  stroke={PLAN_PALETTE.nominal}
                  strokeWidth="2.2"
                />
              ))}
            </svg>
          </div>
        </div>
      </section>

      {/* Interactive 9-Item Allocation & Direct Monthly Execution */}
      <section className={`${GLASS_CARD} p-6`}>
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
          <div>
            <h2 className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100">
              9 Pos Alokasi Rencana &amp; Eksekusi Bulan Ini
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Edit nominal setoran Tahun ke-1 atau asumsi return kapan saja. Klik{' '}
              <strong>Catat Beli</strong> untuk memotong dompet, mencatat di Pengeluaran, dan menambah portofolio Investasi sekaligus.
            </p>
          </div>

          <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
            <Coins className="w-4 h-4 text-[#E69F00]" />
            <span>
              Total Setoran Thn 1:{' '}
              <strong className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                {formatIDR(summary.year1MonthlyTotalIdr)}/bln
              </strong>
            </span>
          </div>
        </div>

        <div className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
          {summary.itemResults.map((row) => {
            const { item, activeMonthlyDepositIdr, realizedThisMonthIdr, isCompletedThisMonth, progressPct } =
              row;
            const sharePct =
              summary.year1MonthlyTotalIdr > 0
                ? (item.monthlyAmountIdr / summary.year1MonthlyTotalIdr) * 100
                : 0;

            return (
              <div
                key={item.id}
                className="py-4 first:pt-2 last:pb-1 grid grid-cols-1 lg:grid-cols-12 gap-4 items-center"
              >
                {/* Instrument Info */}
                <div className="lg:col-span-4 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold text-[#0072B2] dark:text-[#38A3E0]">
                      {item.code}
                    </span>
                    <span className="font-semibold text-sm text-slate-900 dark:text-slate-100 truncate">
                      {item.name}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 truncate">
                    {item.platform} · {item.categoryLabel} · Porsi {sharePct.toFixed(1)}%
                  </p>
                </div>

                {/* Editable Monthly Base & CAGR */}
                <div className="lg:col-span-4 grid grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor={`amt-${item.id}`}
                      className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1"
                    >
                      Setoran Thn 1 (Rp/bln)
                    </label>
                    <input
                      id={`amt-${item.id}`}
                      type="number"
                      min="0"
                      step="10000"
                      value={item.monthlyAmountIdr}
                      onChange={(e) => handleUpdateItemField(item.id, 'monthlyAmountIdr', e.target.value)}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs font-mono tabular-nums text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor={`cagr-${item.id}`}
                      className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1"
                    >
                      Asumsi Return (%/thn)
                    </label>
                    <input
                      id={`cagr-${item.id}`}
                      type="number"
                      min="-50"
                      max="200"
                      step="0.1"
                      value={item.assumedCagrPct}
                      onChange={(e) => handleUpdateItemField(item.id, 'assumedCagrPct', e.target.value)}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs font-mono tabular-nums text-slate-900 dark:text-slate-100"
                    />
                  </div>
                </div>

                {/* Execution Status & Progress */}
                <div className="lg:col-span-2">
                  <div className="flex items-center justify-between text-[11px]">
                    <span
                      className={`font-semibold ${
                        isCompletedThisMonth
                          ? 'text-[#009E73] dark:text-[#28C79B]'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {isCompletedThisMonth ? '✓ Selesai Bulan Ini' : 'Belum Dibeli'}
                    </span>
                    <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                      {progressPct.toFixed(0)}%
                    </span>
                  </div>
                  <div className="mt-1.5 h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{
                        width: `${Math.min(100, progressPct)}%`,
                        backgroundColor: isCompletedThisMonth
                          ? PLAN_PALETTE.real
                          : PLAN_PALETTE.nominal,
                      }}
                    />
                  </div>
                  <p className="mt-1 text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    {formatIDR(realizedThisMonthIdr)} / {formatIDR(activeMonthlyDepositIdr)}
                  </p>
                </div>

                {/* 3D Tactile Catat Beli Button */}
                <div className="lg:col-span-2 flex lg:justify-end">
                  <button
                    type="button"
                    onClick={() => onExecutePlanItem(item, activeMonthlyDepositIdr)}
                    className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold text-white transition-all min-h-[38px] w-full lg:w-auto whitespace-nowrap ${
                      isCompletedThisMonth
                        ? 'bg-[#009E73] hover:bg-[#008762] shadow-[0_3px_0_0_#006B4E] active:translate-y-[2px] active:shadow-none'
                        : 'bg-[#0072B2] hover:bg-[#005E94] shadow-[0_3px_0_0_#004A73] active:translate-y-[2px] active:shadow-none'
                    }`}
                  >
                    <ShoppingBag className="w-3.5 h-3.5" />
                    <span>{isCompletedThisMonth ? 'Tambah Beli' : 'Catat Beli'}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Complete Milestone & Per-Year Projection Section with Soft 3D Dropdown */}
      <section className={`${GLASS_CARD} overflow-hidden`}>
        {/* Section Header with 3D Dropdown & Quick Navigation */}
        <div className="p-6 pb-5 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-md bg-blue-50 dark:bg-blue-950/60 px-2 py-0.5 text-[11px] font-semibold text-[#0072B2] dark:text-[#38A3E0]">
                <CalendarClock className="w-3.5 h-3.5" />
                <span>Simulasi Pertumbuhan Interaktif</span>
              </span>
              <span className="text-xs text-slate-400">·</span>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Step-Up +{plan.stepUpBiennialPct.toFixed(1)}%/2thn
              </span>
            </div>
            <h2 className="mt-1 font-display text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100">
              {singleYearDetail
                ? `Rincian Proyeksi: Tahun ke-${singleYearDetail.year} (${singleYearDetail.calendarYear})`
                : selectedProjectionYear === 'full_range'
                  ? 'Buku Besar Proyeksi Bertingkat (Tahun 1 s/d 20)'
                  : 'Tabel Proyeksi Nilai Per Produk (Tahun ke-1 s/d 20)'}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {singleYearDetail
                ? `Rincian setoran bulanan, akumulasi modal, estimasi nilai nominal, dan daya beli riil untuk seluruh 9 pos investasi pada Tahun ke-${singleYearDetail.year}.`
                : selectedProjectionYear === 'full_range'
                  ? 'Perjalanan akumulasi portofolio setiap tahun dari tahun ke-1 hingga tahun ke-20 secara berurutan.'
                  : `Simulasi compounding bulanan dengan kenaikan setoran berkala +${plan.stepUpBiennialPct.toFixed(1)}% setiap 2 tahun mulai Tahun ke-3.`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Soft 3D Dropdown Selector */}
            <div className="relative">
              <label htmlFor="plan-projection-year-select" className="sr-only">
                Pilih Periode Proyeksi
              </label>
              <div className="relative inline-flex items-center">
                <select
                  id="plan-projection-year-select"
                  value={selectedProjectionYear}
                  onChange={(e) => setSelectedProjectionYear(e.target.value)}
                  className="appearance-none rounded-xl border-2 border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 pl-3.5 pr-9 py-2 text-xs font-bold text-slate-900 dark:text-slate-100 shadow-[0_3px_0_0_rgba(0,0,0,0.08),inset_0_1px_0_rgba(255,255,255,0.9)] dark:shadow-[0_3px_0_0_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.08)] cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#0072B2] transition-all hover:border-[#0072B2] dark:hover:border-[#38A3E0]"
                >
                  <option value="milestones">
                    Semua Milestone Utama (Thn 1, 3, 5, 10, 17, 20)
                  </option>
                  <option value="full_range">
                    Tampilkan Tabel Lengkap (Tahun 1 – 20)
                  </option>
                  <optgroup label="Pilih Rincian Tahun Tertentu (1 – 25)">
                    {PLAN_DROPDOWN_YEARS.map((yr) => {
                      const calYear = currentCalendarYear + yr;
                      return (
                        <option key={yr} value={`year-${yr}`}>
                          Tahun ke-{yr} ({calYear})
                        </option>
                      );
                    })}
                  </optgroup>
                </select>
                <div className="pointer-events-none absolute right-3 flex items-center text-slate-500 dark:text-slate-400">
                  <ChevronDown className="w-4 h-4" />
                </div>
              </div>
            </div>

            {/* Quick Link to Proyeksi Tab */}
            <button
              type="button"
              onClick={() => onNavigate('projection')}
              className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 dark:border-blue-900/60 bg-blue-50/70 dark:bg-blue-950/40 px-3 py-2 text-xs font-semibold text-[#0072B2] dark:text-[#38A3E0] hover:bg-blue-100 dark:hover:bg-blue-900/60 transition-colors shadow-sm"
            >
              <span>Buka Simulator FIRE Lengkap</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* 1. VIEW MODE A: SINGLE YEAR DETAIL (5 Highlight Cards + 9 Instruments Detail Table) */}
        {singleYearDetail && (
          <div className="p-6 space-y-6">
            {/* Quick Year Navigation Switcher */}
            <div className="flex items-center justify-between text-xs bg-slate-50 dark:bg-slate-950/50 p-2.5 rounded-xl border border-slate-200/80 dark:border-slate-800">
              <button
                type="button"
                disabled={singleYearDetail.year <= 1}
                onClick={() => setSelectedProjectionYear(`year-${singleYearDetail.year - 1}`)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg font-medium text-slate-700 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800 disabled:opacity-30 disabled:pointer-events-none transition-colors"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>Tahun ke-{singleYearDetail.year - 1}</span>
              </button>

              <div className="flex items-center gap-2">
                <span className="font-bold text-slate-900 dark:text-slate-100">
                  Tahun ke-{singleYearDetail.year} ({singleYearDetail.calendarYear})
                </span>
                <span className="text-slate-400">·</span>
                <button
                  type="button"
                  onClick={() => setSelectedProjectionYear('milestones')}
                  className="text-xs font-semibold text-[#0072B2] dark:text-[#38A3E0] hover:underline"
                >
                  Kembali ke Milestone
                </button>
              </div>

              <button
                type="button"
                disabled={singleYearDetail.year >= 25}
                onClick={() => setSelectedProjectionYear(`year-${singleYearDetail.year + 1}`)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg font-medium text-slate-700 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800 disabled:opacity-30 disabled:pointer-events-none transition-colors"
              >
                <span>Tahun ke-{singleYearDetail.year + 1}</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            {/* 5 Highlight Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
              {/* Card 1: Setoran Bulanan Aktif */}
              <div className="rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white/95 dark:bg-slate-900/90 p-4 shadow-sm">
                <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  Setoran Bulanan Aktif
                </p>
                <p className="mt-1 font-mono text-lg font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                  {formatIDR(singleYearDetail.totalActiveMonthlyIdr)}
                  <span className="text-xs font-normal text-slate-500">/bln</span>
                </p>
                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                  Step-Up +
                  {(
                    (Math.pow(
                      1 + Math.max(0, plan.stepUpBiennialPct) / 100,
                      Math.floor((singleYearDetail.year - 1) / 2)
                    ) -
                      1) *
                    100
                  ).toFixed(1)}
                  % dari Thn 1
                </p>
              </div>

              {/* Card 2: Akumulasi Modal Disetor */}
              <div className="rounded-xl border border-amber-200/80 dark:border-amber-900/50 bg-amber-50/40 dark:bg-amber-950/20 p-4 shadow-sm">
                <p className="text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                  Akumulasi Modal Disetor
                </p>
                <p className="mt-1 font-mono text-lg font-bold text-amber-950 dark:text-amber-200 tabular-nums">
                  {formatIDR(singleYearDetail.totalPrincipalIdr)}
                </p>
                <p className="mt-1 text-[11px] text-amber-700/80 dark:text-amber-400">
                  Total {singleYearDetail.year * 12} bulan setoran
                </p>
              </div>

              {/* Card 3: Estimasi Nilai Nominal */}
              <div className="rounded-xl border border-blue-200/90 dark:border-blue-900/60 bg-blue-50/50 dark:bg-blue-950/25 p-4 shadow-sm">
                <p className="text-[11px] font-semibold text-[#0072B2] dark:text-[#38A3E0]">
                  Estimasi Nilai Nominal
                </p>
                <p className="mt-1 font-mono text-lg font-bold text-[#0072B2] dark:text-[#38A3E0] tabular-nums">
                  {formatIDR(singleYearDetail.totalNominalIdr)}
                </p>
                <p className="mt-1 text-[11px] text-blue-700/80 dark:text-blue-300">
                  {formatPlanCompactIDR(singleYearDetail.totalNominalIdr)} (compounding)
                </p>
              </div>

              {/* Card 4: Keuntungan Majemuk */}
              <div className="rounded-xl border border-emerald-200/90 dark:border-emerald-900/60 bg-emerald-50/50 dark:bg-emerald-950/25 p-4 shadow-sm">
                <p className="text-[11px] font-semibold text-[#009E73] dark:text-[#28C79B]">
                  Keuntungan Majemuk
                </p>
                <p className="mt-1 font-mono text-lg font-bold text-[#009E73] dark:text-[#28C79B] tabular-nums">
                  +{formatIDR(singleYearDetail.totalGainIdr)}
                </p>
                <p className="mt-1 text-[11px] font-semibold text-[#009E73] dark:text-[#28C79B]">
                  ▲ +{singleYearDetail.totalGainPct.toFixed(1)}% dari modal
                </p>
              </div>

              {/* Card 5: Daya Beli Riil */}
              <div className="rounded-xl border border-teal-200/90 dark:border-teal-900/60 bg-teal-50/50 dark:bg-teal-950/25 p-4 shadow-sm">
                <p className="text-[11px] font-semibold text-[#009E73] dark:text-[#28C79B]">
                  Daya Beli Riil (Inflasi {plan.inflationPct.toFixed(1)}%)
                </p>
                <p className="mt-1 font-mono text-lg font-bold text-[#009E73] dark:text-[#28C79B] tabular-nums">
                  {formatIDR(singleYearDetail.totalRealIdr)}
                </p>
                <p className="mt-1 text-[11px] text-teal-700/80 dark:text-teal-300">
                  {formatPlanCompactIDR(singleYearDetail.totalRealIdr)} ekuivalen hari ini
                </p>
              </div>
            </div>

            {/* 9 Instruments Detail Table for this Year */}
            <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
              <table className="w-full text-left border-collapse min-w-[760px]">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-950/80 text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                    <th className="py-3 px-4">Instrumen &amp; Platform</th>
                    <th className="py-3 px-3 text-right">Setoran Thn ke-{singleYearDetail.year}</th>
                    <th className="py-3 px-3 text-right">CAGR</th>
                    <th className="py-3 px-3 text-right">Total Modal Pokok</th>
                    <th className="py-3 px-3 text-right">Estimasi Saldo Nominal</th>
                    <th className="py-3 px-3 text-right">Daya Beli Riil</th>
                    <th className="py-3 px-3 text-right">Porsi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
                  {singleYearDetail.items.map((row) => (
                    <tr
                      key={row.item.id}
                      className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900 dark:text-slate-100">
                          <span className="font-mono text-[#0072B2] dark:text-[#38A3E0] mr-1.5">
                            {row.item.code}
                          </span>
                          {row.item.name}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {row.item.platform} · {row.item.categoryLabel}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        {formatIDR(row.activeMonthlyDepositIdr)}/bln
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        {row.item.assumedCagrPct.toFixed(1)}%
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-amber-800 dark:text-amber-300">
                        {formatIDR(row.principalIdr)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-[#0072B2] dark:text-[#38A3E0]">
                        {formatIDR(row.nominalIdr)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-[#009E73] dark:text-[#28C79B]">
                        {formatIDR(row.realIdr)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums font-medium text-slate-700 dark:text-slate-300">
                        {row.sharePct.toFixed(1)}%
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="border-t-2 border-slate-200 dark:border-slate-700 text-xs font-bold bg-slate-50/80 dark:bg-slate-950/70">
                  <tr>
                    <td className="py-3.5 px-4 text-slate-900 dark:text-slate-100">
                      TOTAL TAHUN KE-{singleYearDetail.year} ({singleYearDetail.calendarYear})
                    </td>
                    <td className="py-3.5 px-3 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100">
                      {formatIDR(singleYearDetail.totalActiveMonthlyIdr)}/bln
                    </td>
                    <td className="py-3.5 px-3 text-right font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      —
                    </td>
                    <td className="py-3.5 px-3 text-right font-mono tabular-nums text-amber-800 dark:text-amber-300">
                      {formatIDR(singleYearDetail.totalPrincipalIdr)}
                    </td>
                    <td className="py-3.5 px-3 text-right font-mono tabular-nums text-[#0072B2] dark:text-[#38A3E0]">
                      {formatIDR(singleYearDetail.totalNominalIdr)}
                    </td>
                    <td className="py-3.5 px-3 text-right font-mono tabular-nums text-[#009E73] dark:text-[#28C79B]">
                      {formatIDR(singleYearDetail.totalRealIdr)}
                    </td>
                    <td className="py-3.5 px-3 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100">
                      100.0%
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        )}

        {/* 2. VIEW MODE B: SEQUENTIAL FULL 1 - 20 YEARS LEDGER */}
        {selectedProjectionYear === 'full_range' && (
          <div className="p-6">
            <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
              <table className="w-full text-left border-collapse min-w-[760px]">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-950/80 text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                    <th className="py-3 px-4">Tahun (Kalender)</th>
                    <th className="py-3 px-3 text-right">Setoran / Bulan</th>
                    <th className="py-3 px-3 text-right">Total Modal Pokok</th>
                    <th className="py-3 px-3 text-right">Nilai Nominal Portofolio</th>
                    <th className="py-3 px-3 text-right">Keuntungan Majemuk</th>
                    <th className="py-3 px-3 text-right">Daya Beli Riil</th>
                    <th className="py-3 px-3 text-center">Rincian</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
                  {sequentialYearRows.map((row) => (
                    <tr
                      key={row.year}
                      className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="py-3 px-4 font-semibold text-slate-900 dark:text-slate-100">
                        Tahun ke-{row.year}{' '}
                        <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
                          ({row.calendarYear})
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        {formatIDR(row.activeMonthlyIdr)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-amber-800 dark:text-amber-300">
                        {formatIDR(row.principalIdr)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-[#0072B2] dark:text-[#38A3E0]">
                        {formatIDR(row.nominalIdr)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-[#009E73] dark:text-[#28C79B]">
                        +{formatIDR(row.gainIdr)}{' '}
                        <span className="text-[11px] font-semibold ml-1">
                          (+{row.gainPct.toFixed(0)}%)
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums font-medium text-teal-700 dark:text-teal-300">
                        {formatIDR(row.realIdr)}
                      </td>
                      <td className="py-3 px-3 text-center">
                        <button
                          type="button"
                          onClick={() => setSelectedProjectionYear(`year-${row.year}`)}
                          className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold text-[#0072B2] dark:text-[#38A3E0] hover:bg-blue-50 dark:hover:bg-blue-950/50 border border-blue-200 dark:border-blue-900/60"
                        >
                          <span>Buka</span>
                          <ArrowUpRight className="w-3 h-3" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* 3. VIEW MODE C: DEFAULT ALL MAIN MILESTONES (Years 1, 3, 5, 10, 17, 20) */}
        {selectedProjectionYear === 'milestones' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[820px]">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                  <th className="py-3 px-4">Instrumen &amp; Platform</th>
                  <th className="py-3 px-3 text-right">Setoran Thn 1</th>
                  <th className="py-3 px-3 text-right">Return</th>
                  {PLAN_MILESTONE_YEARS.map((yr) => (
                    <th key={yr} className="py-3 px-3 text-right">
                      Thn {yr}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
                {summary.itemResults.map((row) => (
                  <tr
                    key={row.item.id}
                    className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900 dark:text-slate-100">
                        <span className="font-mono text-[#0072B2] dark:text-[#38A3E0] mr-1.5">
                          {row.item.code}
                        </span>
                        {row.item.name}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {row.item.platform} · {row.item.categoryLabel}
                      </div>
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {formatIDR(row.item.monthlyAmountIdr)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {row.item.assumedCagrPct.toFixed(1)}%
                    </td>
                    {PLAN_MILESTONE_YEARS.map((yr) => {
                      const val = row.milestonesNominal[yr] ?? 0;
                      return (
                        <td
                          key={yr}
                          title={formatIDR(val)}
                          className="py-3 px-3 text-right font-mono tabular-nums font-medium text-slate-800 dark:text-slate-200"
                        >
                          {formatPlanCompactIDR(val)}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
              <tfoot className="border-t-2 border-slate-200 dark:border-slate-700 text-xs">
                <tr className="bg-sky-50/70 dark:bg-sky-950/30 font-bold">
                  <td className="py-3.5 px-4 text-slate-900 dark:text-slate-100">
                    TOTAL NILAI NOMINAL
                  </td>
                  <td className="py-3.5 px-3 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100">
                    {formatIDR(summary.year1MonthlyTotalIdr)}
                  </td>
                  <td className="py-3.5 px-3 text-right font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    —
                  </td>
                  {PLAN_MILESTONE_YEARS.map((yr) => {
                    const val = summary.totalsNominal[yr] ?? 0;
                    return (
                      <td
                        key={yr}
                        title={formatIDR(val)}
                        className="py-3.5 px-3 text-right font-mono tabular-nums cursor-pointer hover:underline"
                        style={{ color: PLAN_PALETTE.nominal }}
                        onClick={() => setSelectedProjectionYear(`year-${yr}`)}
                      >
                        {formatPlanCompactIDR(val)}
                      </td>
                    );
                  })}
                </tr>
                <tr className="bg-emerald-50/70 dark:bg-emerald-950/30 font-bold">
                  <td colSpan={3} className="py-3.5 px-4 text-slate-900 dark:text-slate-100">
                    DAYA BELI RIIL (Setelah Inflasi {plan.inflationPct.toFixed(1)}%/Thn)
                  </td>
                  {PLAN_MILESTONE_YEARS.map((yr) => {
                    const val = summary.totalsReal[yr] ?? 0;
                    return (
                      <td
                        key={yr}
                        title={formatIDR(val)}
                        className="py-3.5 px-3 text-right font-mono tabular-nums"
                        style={{ color: PLAN_PALETTE.real }}
                      >
                        {formatPlanCompactIDR(val)}
                      </td>
                    );
                  })}
                </tr>
                <tr className="bg-slate-50/80 dark:bg-slate-950/60 text-[11px] text-slate-600 dark:text-slate-400">
                  <td colSpan={3} className="py-2.5 px-4">
                    Total Akumulasi Modal Disetor (Pokok)
                  </td>
                  {PLAN_MILESTONE_YEARS.map((yr) => {
                    const val = summary.totalsPrincipal[yr] ?? 0;
                    return (
                      <td
                        key={yr}
                        title={formatIDR(val)}
                        className="py-2.5 px-3 text-right font-mono tabular-nums text-amber-800 dark:text-amber-300"
                      >
                        {formatPlanCompactIDR(val)}
                      </td>
                    );
                  })}
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </section>

      {/* Sync Card to Proyeksi Tab */}
      <section className={`${GLASS_CARD} p-5 border-l-4 border-l-[#0072B2] flex flex-wrap items-center justify-between gap-4`}>
        <div className="flex items-start gap-3">
          <div className="p-2 rounded-xl bg-blue-50 dark:bg-blue-950/50 text-[#0072B2] dark:text-[#38A3E0] mt-0.5">
            <Sparkles className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-semibold text-sm text-slate-900 dark:text-slate-100">
              Sinkronisasi Rencana DCA Rutin &amp; Simulator Proyeksi Lengkap
            </h3>
            <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300 max-w-2xl">
              Rencana ini memfokuskan alokasi bulanan Rp 1.500.000 (9 pos Syariah). Untuk menggabungkan seluruh portofolio Anda saat ini (termasuk saldo awal portofolio yang sudah ada, saham individual, emas, dan valas) ke dalam proyeksi FIRE multi-dekade, buka tab <strong>Proyeksi</strong>.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('projection')}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#0072B2] hover:bg-[#005E94] px-4 py-2.5 text-xs font-semibold text-white shadow-[0_3px_0_0_#004A73] active:translate-y-[2px] active:shadow-none transition-all whitespace-nowrap"
        >
          <span>Buka Tab Proyeksi</span>
          <ArrowUpRight className="w-4 h-4" />
        </button>
      </section>
    </div>
  );
};
