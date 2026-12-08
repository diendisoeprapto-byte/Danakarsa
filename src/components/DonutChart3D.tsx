import React, { useId, useMemo, useState } from 'react';
import { FinanceAppState } from '../types/finance';
import {
  ASSET_CLASS_LIST,
  calculatePortfolioTotals,
  formatCompactIDR,
  formatIDR,
} from '../utils/financeMath';

interface DonutChart3DProps {
  state: FinanceAppState;
}

interface GlassColorToken {
  base: string;
  light: string;
  dark: string;
  rim: string;
  glow: string;
}

// Colorblind-safe (Okabe-Ito) jewel glass palette matching isometric 3D translucent glass aesthetic
const GLASS_PALETTE: GlassColorToken[] = [
  {
    base: '#009E73',
    light: '#34D399',
    dark: '#047857',
    rim: '#A7F3D0',
    glow: 'rgba(0, 158, 115, 0.45)',
  },
  {
    base: '#E69F00',
    light: '#FCD34D',
    dark: '#B45309',
    rim: '#FEF3C7',
    glow: 'rgba(230, 159, 0, 0.45)',
  },
  {
    base: '#0072B2',
    light: '#60A5FA',
    dark: '#1D4ED8',
    rim: '#BFDBFE',
    glow: 'rgba(0, 114, 178, 0.48)',
  },
  {
    base: '#56B4E9',
    light: '#67E8F9',
    dark: '#0284C7',
    rim: '#CFFAFE',
    glow: 'rgba(86, 180, 233, 0.45)',
  },
  {
    base: '#CC79A7',
    light: '#F472B6',
    dark: '#9D174D',
    rim: '#FBCFE8',
    glow: 'rgba(204, 121, 167, 0.42)',
  },
  {
    base: '#D55E00',
    light: '#FB923C',
    dark: '#9A3412',
    rim: '#FED7AA',
    glow: 'rgba(213, 94, 0, 0.42)',
  },
  {
    base: '#6366F1',
    light: '#A5B4FC',
    dark: '#4338CA',
    rim: '#E0E7FF',
    glow: 'rgba(99, 102, 241, 0.42)',
  },
  {
    base: '#14B8A6',
    light: '#5EEAD4',
    dark: '#0F766E',
    rim: '#CCFBF1',
    glow: 'rgba(20, 184, 166, 0.42)',
  },
  {
    base: '#F59E0B',
    light: '#FDE68A',
    dark: '#B45309',
    rim: '#FEF9C3',
    glow: 'rgba(245, 158, 11, 0.42)',
  },
  {
    base: '#3B82F6',
    light: '#93C5FD',
    dark: '#1E40AF',
    rim: '#DBEAFE',
    glow: 'rgba(59, 130, 246, 0.42)',
  },
];

const DEG2RAD = Math.PI / 180;

function pt(cx: number, cy: number, rx: number, ry: number, deg: number, zOffset = 0) {
  const rad = deg * DEG2RAD;
  return {
    x: cx + rx * Math.cos(rad),
    y: cy + ry * Math.sin(rad) + zOffset,
  };
}

function fmt(n: number) {
  return n.toFixed(2);
}

/**
 * Intersects interval [a, b] with periodic visibility windows [k*360 + wStart, k*360 + wEnd]
 */
function intersectPeriodicIntervals(
  a: number,
  b: number,
  wStart: number,
  wEnd: number
): Array<[number, number]> {
  const res: Array<[number, number]> = [];
  for (let k = -2; k <= 2; k++) {
    const ws = k * 360 + wStart;
    const we = k * 360 + wEnd;
    const s = Math.max(a, ws);
    const e = Math.min(b, we);
    if (e - s > 0.2) {
      res.push([s, e]);
    }
  }
  return res;
}

/**
 * Builds top annular sector path between startDeg and endDeg
 */
function buildAnnularFacePath(
  cx: number,
  cy: number,
  Rx: number,
  Ry: number,
  rx: number,
  ry: number,
  startDeg: number,
  endDeg: number,
  zOffset = 0
): string {
  const sweep = endDeg - startDeg;
  if (sweep >= 359.5) {
    // Full ring using two 180-deg arcs with evenodd rule
    return [
      `M ${fmt(cx + Rx)} ${fmt(cy + zOffset)}`,
      `A ${Rx} ${Ry} 0 1 1 ${fmt(cx - Rx)} ${fmt(cy + zOffset)}`,
      `A ${Rx} ${Ry} 0 1 1 ${fmt(cx + Rx)} ${fmt(cy + zOffset)} Z`,
      `M ${fmt(cx + rx)} ${fmt(cy + zOffset)}`,
      `A ${rx} ${ry} 0 1 0 ${fmt(cx - rx)} ${fmt(cy + zOffset)}`,
      `A ${rx} ${ry} 0 1 0 ${fmt(cx + rx)} ${fmt(cy + zOffset)} Z`,
    ].join(' ');
  }

  const p1 = pt(cx, cy, Rx, Ry, startDeg, zOffset);
  const p2 = pt(cx, cy, Rx, Ry, endDeg, zOffset);
  const p3 = pt(cx, cy, rx, ry, endDeg, zOffset);
  const p4 = pt(cx, cy, rx, ry, startDeg, zOffset);
  const largeArc = sweep > 180 ? 1 : 0;

  return [
    `M ${fmt(p1.x)} ${fmt(p1.y)}`,
    `A ${Rx} ${Ry} 0 ${largeArc} 1 ${fmt(p2.x)} ${fmt(p2.y)}`,
    `L ${fmt(p3.x)} ${fmt(p3.y)}`,
    `A ${rx} ${ry} 0 ${largeArc} 0 ${fmt(p4.x)} ${fmt(p4.y)}`,
    'Z',
  ].join(' ');
}

/**
 * Builds curved cylindrical wall ribbon (either outer or inner) from aDeg to bDeg
 */
function buildCurvedWallPath(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  aDeg: number,
  bDeg: number,
  depth: number
): string {
  const sweep = bDeg - aDeg;
  const largeArc = sweep > 180 ? 1 : 0;
  const t1 = pt(cx, cy, rx, ry, aDeg, 0);
  const t2 = pt(cx, cy, rx, ry, bDeg, 0);
  const b2 = pt(cx, cy, rx, ry, bDeg, depth);
  const b1 = pt(cx, cy, rx, ry, aDeg, depth);

  return [
    `M ${fmt(t1.x)} ${fmt(t1.y)}`,
    `A ${rx} ${ry} 0 ${largeArc} 1 ${fmt(t2.x)} ${fmt(t2.y)}`,
    `L ${fmt(b2.x)} ${fmt(b2.y)}`,
    `A ${rx} ${ry} 0 ${largeArc} 0 ${fmt(b1.x)} ${fmt(b1.y)}`,
    'Z',
  ].join(' ');
}

/**
 * Builds radial end-cap wall at a given angle
 */
function buildRadialCapPath(
  cx: number,
  cy: number,
  Rx: number,
  Ry: number,
  rx: number,
  ry: number,
  deg: number,
  depth: number
): string {
  const outTop = pt(cx, cy, Rx, Ry, deg, 0);
  const inTop = pt(cx, cy, rx, ry, deg, 0);
  const inBot = pt(cx, cy, rx, ry, deg, depth);
  const outBot = pt(cx, cy, Rx, Ry, deg, depth);

  return [
    `M ${fmt(outTop.x)} ${fmt(outTop.y)}`,
    `L ${fmt(inTop.x)} ${fmt(inTop.y)}`,
    `L ${fmt(inBot.x)} ${fmt(inBot.y)}`,
    `L ${fmt(outBot.x)} ${fmt(outBot.y)}`,
    'Z',
  ].join(' ');
}

/**
 * Builds a sleek top specular highlight arc near the outer-top edge
 */
function buildSpecularArcPath(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  startDeg: number,
  endDeg: number
): string {
  const sweep = endDeg - startDeg;
  if (sweep <= 2 || sweep >= 359.5) return '';
  const insetStart = startDeg + Math.min(2.5, sweep * 0.12);
  const insetEnd = endDeg - Math.min(2.5, sweep * 0.12);
  const s = pt(cx, cy, rx, ry, insetStart, 0);
  const e = pt(cx, cy, rx, ry, insetEnd, 0);
  const largeArc = insetEnd - insetStart > 180 ? 1 : 0;
  return `M ${fmt(s.x)} ${fmt(s.y)} A ${rx} ${ry} 0 ${largeArc} 1 ${fmt(e.x)} ${fmt(e.y)}`;
}

export const DonutChart3D: React.FC<DonutChart3DProps> = ({ state }) => {
  const uid = useId().replace(/:/g, '');
  const [chartMode, setChartMode] = useState<'asset_classes' | 'invest_vs_cash'>('asset_classes');
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);

  const totals = useMemo(() => calculatePortfolioTotals(state), [state]);

  const activeAssetClasses = useMemo(() => {
    return ASSET_CLASS_LIST.map((meta) => {
      const bucket = totals.byAssetClass[meta.id];
      const pct =
        totals.totalInvestmentValueIdr > 0
          ? (bucket.valueIdr / totals.totalInvestmentValueIdr) * 100
          : 0;
      return { meta, ...bucket, pct };
    })
      .filter((row) => row.valueIdr > 0)
      .sort((a, b) => b.valueIdr - a.valueIdr);
  }, [totals]);

  const chartData = useMemo(() => {
    if (chartMode === 'invest_vs_cash') {
      const totalCash = totals.totalCashIdr;
      const totalInvest = totals.totalInvestmentValueIdr;
      const emergencyCash = totals.emergencyCashIdr;
      const rdpuCash = totals.byAssetClass.rdpu?.valueIdr ?? 0;
      const nonRdpuInvest = Math.max(0, totalInvest - rdpuCash);
      const operationalCash = Math.max(0, totalCash - emergencyCash);
      const totalEmergencyAndRdpu = emergencyCash + rdpuCash;

      return [
        {
          label: 'Portofolio Investasi',
          value: nonRdpuInvest,
          palette: GLASS_PALETTE[0], // Emerald Teal
        },
        {
          label: 'Dana Darurat & RDPU',
          value: totalEmergencyAndRdpu,
          palette: GLASS_PALETTE[1], // Warm Gold
        },
        {
          label: 'Kas & Rekening Operasional',
          value: operationalCash,
          palette: GLASS_PALETTE[2], // Sapphire Blue
        },
      ]
        .filter((item) => item.value > 0)
        .sort((a, b) => b.value - a.value);
    }

    return activeAssetClasses.map((item, idx) => ({
      label: item.meta.label,
      value: item.valueIdr,
      palette: GLASS_PALETTE[idx % GLASS_PALETTE.length],
    }));
  }, [chartMode, totals, activeAssetClasses]);

  const totalValue = useMemo(
    () => chartData.reduce((acc, cur) => acc + cur.value, 0),
    [chartData]
  );

  // Isometric SVG dimensions
  const viewW = 460;
  const viewH = 310;
  const cx = 230;
  const cy = 132;
  const Rx = 128;
  const Ry = 72;
  const rx = 74;
  const ry = 41.6;
  const depth = 27;

  const slices = useMemo(() => {
    if (totalValue <= 0 || chartData.length === 0) return [];

    // Start at -86 deg (just past 12 o'clock) so largest segment looks balanced like the reference
    let cursorDeg = -86;
    const hasMultiple = chartData.length > 1;

    const rawSlices = chartData.map((item, idx) => {
      const share = item.value / totalValue;
      const spanDeg = share * 360;
      // Leave crisp gap between glass segments while ensuring tiny segments remain visible
      const gapDeg = hasMultiple ? Math.min(5.2, Math.max(1.8, spanDeg * 0.25)) : 0;
      const sDeg = cursorDeg + gapDeg / 2;
      const eDeg = cursorDeg + spanDeg - gapDeg / 2;
      cursorDeg += spanDeg;

      const safeEnd = Math.max(sDeg + 1.2, eDeg);
      const midDeg = (sDeg + safeEnd) / 2;
      const midRad = midDeg * DEG2RAD;

      // Determine front-facing visibility for radial end-caps
      const startCapVisible = Math.cos(sDeg * DEG2RAD) < 0;
      const endCapVisible = Math.cos(safeEnd * DEG2RAD) > 0;

      // Intersect with outer-visible [0..180] and inner-visible [180..360]
      const outerWalls = intersectPeriodicIntervals(sDeg, safeEnd, 0, 180).map(([a, b]) =>
        buildCurvedWallPath(cx, cy, Rx, Ry, a, b, depth)
      );
      const innerWalls = intersectPeriodicIntervals(sDeg, safeEnd, 180, 360).map(([a, b]) =>
        buildCurvedWallPath(cx, cy, rx, ry, a, b, depth)
      );

      const topFace = buildAnnularFacePath(cx, cy, Rx, Ry, rx, ry, sDeg, safeEnd, 0);
      const bottomFace = buildAnnularFacePath(cx, cy, Rx, Ry, rx, ry, sDeg, safeEnd, depth);
      const startCap = buildRadialCapPath(cx, cy, Rx, Ry, rx, ry, sDeg, depth);
      const endCap = buildRadialCapPath(cx, cy, Rx, Ry, rx, ry, safeEnd, depth);

      const outerHighlight = buildSpecularArcPath(cx, cy, Rx - 2.5, Ry - 1.5, sDeg, safeEnd);
      const innerHighlight = buildSpecularArcPath(cx, cy, rx + 2.5, ry + 1.5, sDeg, safeEnd);

      const isHovered = hoveredIndex === idx;
      const popDist = isHovered ? 11 : 0;
      const dx = popDist * Math.cos(midRad);
      const dy = popDist * 0.65 * Math.sin(midRad) - (isHovered ? 6 : 0);

      // Painter's depth key: smaller sin(mid) is further back, larger sin(mid) is closer to front
      const depthSortKey = Math.sin(midRad);

      return {
        idx,
        label: item.label,
        value: item.value,
        percentage: share * 100,
        palette: item.palette,
        topFace,
        bottomFace,
        outerWalls,
        innerWalls,
        startCap,
        endCap,
        startCapVisible,
        endCapVisible,
        outerHighlight,
        innerHighlight,
        isHovered,
        transform: `translate(${dx.toFixed(2)}, ${dy.toFixed(2)})`,
        depthSortKey,
        isFullCircle: !hasMultiple,
      };
    });

    // Sort back-to-front for crisp 3D painter's occlusion, bringing hovered slice slightly forward if needed
    return [...rawSlices].sort((a, b) => a.depthSortKey - b.depthSortKey);
  }, [chartData, totalValue, hoveredIndex]);

  const activeHoverItem =
    hoveredIndex !== null && chartData[hoveredIndex]
      ? {
          ...chartData[hoveredIndex],
          percentage: totalValue > 0 ? (chartData[hoveredIndex].value / totalValue) * 100 : 0,
        }
      : null;

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 shadow-md shadow-slate-900/5 dark:shadow-black/40 relative overflow-hidden transition-transform duration-200">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
        <div>
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
            Alokasi &amp; Porsi Investasi (3D)
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Komposisi aset terdistribusi secara real-time berdasarkan nilai pasar
          </p>
        </div>

        {/* Mode Toggle Switch */}
        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl shrink-0">
          <button
            type="button"
            onClick={() => {
              setChartMode('asset_classes');
              setHoveredIndex(null);
            }}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all whitespace-nowrap shrink-0 ${
              chartMode === 'asset_classes'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
            }`}
          >
            Kelas Aset
          </button>
          <button
            type="button"
            onClick={() => {
              setChartMode('invest_vs_cash');
              setHoveredIndex(null);
            }}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all whitespace-nowrap shrink-0 ${
              chartMode === 'invest_vs_cash'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
            }`}
          >
            Investasi vs Kas
          </button>
        </div>
      </div>

      <div className="mt-5 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
        {/* Left: Deep Obsidian 3D Isometric Glass Stage */}
        <div className="lg:col-span-7">
          <div className="relative rounded-2xl border border-slate-800/90 bg-[radial-gradient(ellipse_at_50%_46%,_#111e38_0%,_#09101f_62%,_#050914_100%)] p-3 sm:p-4 overflow-hidden shadow-inner">
            {/* Top-left HUD readout */}
            <div className="relative z-10 flex items-start justify-between gap-3 px-1 pt-0.5 pointer-events-none">
              <div>
                <p className="text-[11px] font-medium text-slate-400">
                  {chartMode === 'asset_classes' ? 'Total Portofolio' : 'Kekayaan Bersih'}
                </p>
                <p className="font-display text-lg sm:text-xl font-bold font-mono tabular-nums text-white">
                  {formatIDR(totalValue)}
                </p>
              </div>
              <div className="text-right">
                {activeHoverItem ? (
                  <div>
                    <p
                      className="text-xs font-semibold truncate max-w-[170px]"
                      style={{ color: activeHoverItem.palette.light }}
                    >
                      {activeHoverItem.label}
                    </p>
                    <p className="text-xs font-mono tabular-nums font-bold text-white">
                      {formatCompactIDR(activeHoverItem.value)} · {activeHoverItem.percentage.toFixed(1)}%
                    </p>
                  </div>
                ) : (
                  <p className="text-[11px] font-mono tabular-nums text-slate-400">
                    {chartData.length} Segmen Aktif
                  </p>
                )}
              </div>
            </div>

            {totalValue <= 0 ? (
              <div className="h-[240px] flex flex-col items-center justify-center text-center px-4">
                <p className="text-sm font-medium text-slate-300">
                  Belum ada nilai aset untuk ditampilkan pada grafik 3D.
                </p>
                <p className="mt-1 text-xs text-slate-400">
                  Tambahkan aset investasi atau saldo rekening untuk melihat visualisasi porsi.
                </p>
              </div>
            ) : (
              <div className="relative w-full flex items-center justify-center">
                <svg
                  viewBox={`0 0 ${viewW} ${viewH}`}
                  className="w-full max-w-[480px] h-auto select-none overflow-visible"
                  role="img"
                  aria-label="Grafik Lingkaran 3D Alokasi Investasi"
                >
                  <defs>
                    {/* Ambient stage radial halo */}
                    <radialGradient id={`${uid}-stage-halo`} cx="50%" cy="48%" r="50%">
                      <stop offset="0%" stopColor="#1E3A5F" stopOpacity="0.45" />
                      <stop offset="55%" stopColor="#0F172A" stopOpacity="0.15" />
                      <stop offset="100%" stopColor="#050914" stopOpacity="0" />
                    </radialGradient>

                    {/* Subtle glass tile gradient for corner isometric diamonds */}
                    <linearGradient id={`${uid}-tile-glass`} x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stopColor="#94A3B8" stopOpacity="0.28" />
                      <stop offset="50%" stopColor="#475569" stopOpacity="0.14" />
                      <stop offset="100%" stopColor="#CBD5E1" stopOpacity="0.24" />
                    </linearGradient>

                    <linearGradient id={`${uid}-ring-cyan`} x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.85" />
                      <stop offset="100%" stopColor="#10B981" stopOpacity="0.55" />
                    </linearGradient>

                    {/* Under-donut soft drop shadow */}
                    <filter id={`${uid}-floor-shadow`} x="-30%" y="-30%" width="160%" height="160%">
                      <feGaussianBlur stdDeviation="10" />
                    </filter>

                    <filter id={`${uid}-slice-glow`} x="-25%" y="-25%" width="150%" height="150%">
                      <feDropShadow dx="0" dy="8" stdDeviation="6" floodColor="#000000" floodOpacity="0.55" />
                    </filter>

                    {/* Per-color translucent 3D glass gradients */}
                    {GLASS_PALETTE.map((token, idx) => (
                      <React.Fragment key={idx}>
                        <linearGradient
                          id={`${uid}-top-${idx}`}
                          x1="15%"
                          y1="0%"
                          x2="85%"
                          y2="100%"
                        >
                          <stop offset="0%" stopColor={token.light} stopOpacity="0.88" />
                          <stop offset="52%" stopColor={token.base} stopOpacity="0.78" />
                          <stop offset="100%" stopColor={token.dark} stopOpacity="0.88" />
                        </linearGradient>
                        <linearGradient
                          id={`${uid}-wall-${idx}`}
                          x1="0%"
                          y1="0%"
                          x2="0%"
                          y2="100%"
                        >
                          <stop offset="0%" stopColor={token.base} stopOpacity="0.76" />
                          <stop offset="65%" stopColor={token.dark} stopOpacity="0.88" />
                          <stop offset="100%" stopColor={token.light} stopOpacity="0.55" />
                        </linearGradient>
                        <linearGradient
                          id={`${uid}-inner-${idx}`}
                          x1="0%"
                          y1="0%"
                          x2="0%"
                          y2="100%"
                        >
                          <stop offset="0%" stopColor={token.dark} stopOpacity="0.72" />
                          <stop offset="55%" stopColor={token.base} stopOpacity="0.82" />
                          <stop offset="100%" stopColor={token.light} stopOpacity="0.62" />
                        </linearGradient>
                      </React.Fragment>
                    ))}
                  </defs>

                  {/* Deep Radial Ambient Halo */}
                  <ellipse cx={cx} cy={cy + 14} rx={210} ry={125} fill={`url(#${uid}-stage-halo)`} />

                  {/* Concentric Isometric Orbit Rings (matching reference atmosphere) */}
                  <g className="pointer-events-none" opacity="0.55">
                    <ellipse
                      cx={cx}
                      cy={cy + 20}
                      rx={155}
                      ry={88}
                      fill="none"
                      stroke="#38BDF8"
                      strokeOpacity="0.14"
                      strokeWidth="1"
                    />
                    <ellipse
                      cx={cx}
                      cy={cy + 20}
                      rx={185}
                      ry={106}
                      fill="none"
                      stroke="#38BDF8"
                      strokeOpacity="0.1"
                      strokeWidth="1"
                    />
                    <ellipse
                      cx={cx}
                      cy={cy + 20}
                      rx={218}
                      ry={125}
                      fill="none"
                      stroke="#64748B"
                      strokeOpacity="0.12"
                      strokeWidth="0.9"
                    />
                  </g>

                  {/* Floating Translucent Isometric Glass Diamond & Ring Accents */}
                  <g className="pointer-events-none">
                    {/* Top-right 3D frosted diamond */}
                    <g transform="translate(362, 54)">
                      <path
                        d="M 0 -11 L 19 0 L 0 11 L -19 0 Z"
                        fill={`url(#${uid}-tile-glass)`}
                        stroke="#CBD5E1"
                        strokeOpacity="0.45"
                        strokeWidth="1"
                      />
                      <path
                        d="M -19 0 L 0 11 L 0 17 L -19 6 Z"
                        fill="#475569"
                        fillOpacity="0.38"
                      />
                      <path
                        d="M 19 0 L 0 11 L 0 17 L 19 6 Z"
                        fill="#64748B"
                        fillOpacity="0.28"
                      />
                    </g>

                    {/* Top-left small 3D frosted diamond */}
                    <g transform="translate(86, 76)">
                      <path
                        d="M 0 -8 L 14 0 L 0 8 L -14 0 Z"
                        fill={`url(#${uid}-tile-glass)`}
                        stroke="#CBD5E1"
                        strokeOpacity="0.4"
                        strokeWidth="0.9"
                      />
                      <path
                        d="M -14 0 L 0 8 L 0 12.5 L -14 4.5 Z"
                        fill="#475569"
                        fillOpacity="0.34"
                      />
                      <path
                        d="M 14 0 L 0 8 L 0 12.5 L 14 4.5 Z"
                        fill="#64748B"
                        fillOpacity="0.24"
                      />
                    </g>

                    {/* Bottom-right 3D frosted diamond */}
                    <g transform="translate(384, 240)">
                      <path
                        d="M 0 -11 L 20 0 L 0 11 L -20 0 Z"
                        fill={`url(#${uid}-tile-glass)`}
                        stroke="#CBD5E1"
                        strokeOpacity="0.45"
                        strokeWidth="1"
                      />
                      <path
                        d="M -20 0 L 0 11 L 0 17 L -20 6 Z"
                        fill="#475569"
                        fillOpacity="0.38"
                      />
                      <path
                        d="M 20 0 L 0 11 L 0 17 L 20 6 Z"
                        fill="#64748B"
                        fillOpacity="0.28"
                      />
                    </g>

                    {/* Bottom-left glowing cyan-emerald isometric ring */}
                    <ellipse
                      cx={80}
                      cy={242}
                      rx={18}
                      ry={10.5}
                      fill="none"
                      stroke={`url(#${uid}-ring-cyan)`}
                      strokeWidth="2.4"
                    />
                    <ellipse
                      cx={80}
                      cy={244.5}
                      rx={18}
                      ry={10.5}
                      fill="none"
                      stroke="#38BDF8"
                      strokeOpacity="0.25"
                      strokeWidth="4"
                    />

                    {/* Mid-right small glowing isometric ring */}
                    <ellipse
                      cx={404}
                      cy={106}
                      rx={12}
                      ry={7}
                      fill="none"
                      stroke={`url(#${uid}-ring-cyan)`}
                      strokeWidth="1.8"
                    />
                  </g>

                  {/* Soft Ground Contact Shadow under the 3D Ring */}
                  <ellipse
                    cx={cx}
                    cy={cy + depth + 15}
                    rx={Rx + 6}
                    ry={Ry + 2}
                    fill="#020617"
                    fillOpacity="0.72"
                    filter={`url(#${uid}-floor-shadow)`}
                  />

                  {/* Isometric 3D Translucent Glass Donut Slices */}
                  {slices.map((slice) => {
                    const paletteIndex = GLASS_PALETTE.indexOf(slice.palette);
                    const gradIdx = paletteIndex >= 0 ? paletteIndex : 0;

                    return (
                      <g
                        key={slice.idx}
                        transform={slice.transform}
                        className="cursor-pointer transition-transform duration-200 ease-out"
                        style={{
                          filter: slice.isHovered
                            ? `drop-shadow(0 10px 14px ${slice.palette.glow})`
                            : `url(#${uid}-slice-glow)`,
                        }}
                        onMouseEnter={() => setHoveredIndex(slice.idx)}
                        onMouseLeave={() => setHoveredIndex(null)}
                        onClick={() =>
                          setHoveredIndex((prev) => (prev === slice.idx ? null : slice.idx))
                        }
                      >
                        <title>
                          {`${slice.label}: ${formatIDR(slice.value)} (${slice.percentage.toFixed(1)}%)`}
                        </title>

                        {/* 1. Bottom base refraction glow */}
                        <path
                          d={slice.bottomFace}
                          fill={slice.palette.base}
                          fillOpacity={slice.isHovered ? 0.36 : 0.22}
                          fillRule={slice.isFullCircle ? 'evenodd' : undefined}
                        />

                        {/* 2. Inner curved glass wall (visible on upper/back segments) */}
                        {slice.innerWalls.map((wallPath, wIdx) => (
                          <path
                            key={`in-${wIdx}`}
                            d={wallPath}
                            fill={`url(#${uid}-inner-${gradIdx})`}
                            stroke={slice.palette.rim}
                            strokeOpacity={0.32}
                            strokeWidth="0.9"
                          />
                        ))}

                        {/* 3. Subtle back radial cut faces (visible through translucent glass) */}
                        {!slice.isFullCircle && !slice.startCapVisible && (
                          <path
                            d={slice.startCap}
                            fill={slice.palette.dark}
                            fillOpacity={0.35}
                            stroke={slice.palette.rim}
                            strokeOpacity={0.22}
                            strokeWidth="0.75"
                          />
                        )}
                        {!slice.isFullCircle && !slice.endCapVisible && (
                          <path
                            d={slice.endCap}
                            fill={slice.palette.dark}
                            fillOpacity={0.35}
                            stroke={slice.palette.rim}
                            strokeOpacity={0.22}
                            strokeWidth="0.75"
                          />
                        )}

                        {/* 4. Outer curved glass wall (visible on front segments) */}
                        {slice.outerWalls.map((wallPath, wIdx) => (
                          <path
                            key={`out-${wIdx}`}
                            d={wallPath}
                            fill={`url(#${uid}-wall-${gradIdx})`}
                            stroke={slice.palette.rim}
                            strokeOpacity={0.45}
                            strokeWidth="1"
                          />
                        ))}

                        {/* 5. Front-facing radial cut end-caps */}
                        {!slice.isFullCircle && slice.startCapVisible && (
                          <path
                            d={slice.startCap}
                            fill={`url(#${uid}-wall-${gradIdx})`}
                            fillOpacity={0.9}
                            stroke={slice.palette.rim}
                            strokeOpacity={0.55}
                            strokeWidth="1"
                          />
                        )}
                        {!slice.isFullCircle && slice.endCapVisible && (
                          <path
                            d={slice.endCap}
                            fill={`url(#${uid}-wall-${gradIdx})`}
                            fillOpacity={0.9}
                            stroke={slice.palette.rim}
                            strokeOpacity={0.55}
                            strokeWidth="1"
                          />
                        )}

                        {/* 6. Top Translucent Crystal Glass Face */}
                        <path
                          d={slice.topFace}
                          fill={`url(#${uid}-top-${gradIdx})`}
                          fillRule={slice.isFullCircle ? 'evenodd' : undefined}
                          stroke={slice.palette.rim}
                          strokeOpacity={slice.isHovered ? 0.95 : 0.65}
                          strokeWidth={slice.isHovered ? 1.6 : 1.15}
                        />

                        {/* 7. Crisp Glossy Specular Edge Highlights */}
                        {slice.outerHighlight && (
                          <path
                            d={slice.outerHighlight}
                            fill="none"
                            stroke="#FFFFFF"
                            strokeOpacity={slice.isHovered ? 0.68 : 0.45}
                            strokeWidth="1.8"
                            strokeLinecap="round"
                          />
                        )}
                        {slice.innerHighlight && (
                          <path
                            d={slice.innerHighlight}
                            fill="none"
                            stroke="#FFFFFF"
                            strokeOpacity={slice.isHovered ? 0.5 : 0.28}
                            strokeWidth="1.2"
                            strokeLinecap="round"
                          />
                        )}
                      </g>
                    );
                  })}
                </svg>
              </div>
            )}

            <p className="mt-1 text-[11px] text-slate-400 text-center">
              Sentuh atau arahkan kursor ke balok kaca 3D untuk mengangkat segmen &amp; melihat rincian
            </p>
          </div>
        </div>

        {/* Right: Interactive Colorblind-Safe Legend */}
        <div className="lg:col-span-5 space-y-2.5 max-h-[340px] overflow-y-auto pr-1">
          {chartData.length === 0 ? (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-6 text-center text-xs text-slate-500 dark:text-slate-400">
              Belum ada porsi aset aktif.
            </div>
          ) : (
            chartData.map((item, idx) => {
              const pct = totalValue > 0 ? (item.value / totalValue) * 100 : 0;
              const isHighlighted = hoveredIndex === idx;
              return (
                <button
                  key={item.label}
                  type="button"
                  onMouseEnter={() => setHoveredIndex(idx)}
                  onMouseLeave={() => setHoveredIndex(null)}
                  onClick={() => setHoveredIndex((prev) => (prev === idx ? null : idx))}
                  className={`w-full text-left flex items-center justify-between gap-3 p-3 rounded-xl border transition-all duration-150 ${
                    isHighlighted
                      ? 'border-emerald-500 bg-emerald-50/80 dark:bg-emerald-950/40 shadow-sm -translate-y-0.5'
                      : 'border-slate-200/80 dark:border-slate-800/80 bg-slate-50/70 dark:bg-slate-950/40 hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      aria-hidden="true"
                      className="w-3.5 h-3.5 rounded-sm shrink-0 shadow-sm border border-white/40"
                      style={{
                        background: `linear-gradient(135deg, ${item.palette.light}, ${item.palette.dark})`,
                      }}
                    />
                    <span className="text-xs font-medium text-slate-800 dark:text-slate-200 truncate">
                      {item.label}
                    </span>
                  </div>

                  <div className="text-right shrink-0">
                    <p className="text-xs font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                      {formatIDR(item.value)}
                    </p>
                    <p className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {pct.toFixed(1)}%
                    </p>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
