import {
  AssetClass,
  AssetClassMeta,
  CurrencyCode,
  FinanceAppState,
  InvestmentHolding,
  MarketAssumptions,
  ProjectionConfig,
  ProjectionSummary,
  ProjectionYearPoint,
  WalletAccount,
} from '../types/finance';

export const ASSET_CLASS_LIST: AssetClassMeta[] = [
  {
    id: 'saham_idx',
    label: 'Saham Indonesia (IDX)',
    shortLabel: 'Saham ID',
    group: 'Saham & ETF',
    defaultCagr: 11.5,
    defaultUnitLabel: 'lembar',
    defaultCurrency: 'IDR',
    color: '#059669',
    description: 'Ekuitas emiten Bursa Efek Indonesia (blue-chip & dividen)',
  },
  {
    id: 'saham_us',
    label: 'Saham US',
    shortLabel: 'Saham US',
    group: 'Saham & ETF',
    defaultCagr: 12.0,
    defaultUnitLabel: 'share',
    defaultCurrency: 'USD',
    color: '#0284c7',
    description: 'Ekuitas pasar Amerika Serikat (NYSE / NASDAQ) dalam USD',
  },
  {
    id: 'saham',
    label: 'Saham (Umum/Global)',
    shortLabel: 'Saham',
    group: 'Saham & ETF',
    defaultCagr: 10.5,
    defaultUnitLabel: 'lembar',
    defaultCurrency: 'IDR',
    color: '#0d9488',
    description: 'Kepemilikan saham individual atau ekuitas khusus lainnya',
  },
  {
    id: 'etf',
    label: 'ETF (Exchange-Traded Fund)',
    shortLabel: 'ETF',
    group: 'Saham & ETF',
    defaultCagr: 10.0,
    defaultUnitLabel: 'share',
    defaultCurrency: 'USD',
    color: '#2563eb',
    description: 'Reksa dana indeks yang diperdagangkan di bursa (S&P 500, IDX30)',
  },
  {
    id: 'rdpu',
    label: 'RDPU (Pasar Uang)',
    shortLabel: 'RDPU',
    group: 'Reksa Dana',
    defaultCagr: 5.2,
    defaultUnitLabel: 'unit',
    defaultCurrency: 'IDR',
    color: '#475569',
    description: 'Reksa Dana Pasar Uang: likuiditas tinggi, fluktuasi minimal',
  },
  {
    id: 'rdpo',
    label: 'RDPO (Obligasi/Proteksi)',
    shortLabel: 'RDPO',
    group: 'Reksa Dana',
    defaultCagr: 7.4,
    defaultUnitLabel: 'unit',
    defaultCurrency: 'IDR',
    color: '#6366f1',
    description: 'Reksa Dana Pendapatan Obligasi / Terproteksi berimbal hasil stabil',
  },
  {
    id: 'rdpt',
    label: 'RDPT (Pendapatan Tetap)',
    shortLabel: 'RDPT',
    group: 'Reksa Dana',
    defaultCagr: 6.8,
    defaultUnitLabel: 'unit',
    defaultCurrency: 'IDR',
    color: '#7c3aed',
    description: 'Reksa Dana Pendapatan Tetap berbasis surat utang negara & korporasi',
  },
  {
    id: 'emas',
    label: 'Emas Fisik',
    shortLabel: 'Emas Fisik',
    group: 'Emas',
    defaultCagr: 8.2,
    defaultUnitLabel: 'gram',
    defaultCurrency: 'IDR',
    color: '#d97706',
    description: 'Logam mulia batangan (Antam / UBS) pelindung nilai inflasi jangka panjang',
  },
  {
    id: 'e_emas',
    label: 'e-Emas / Tabungan Emas',
    shortLabel: 'e-Emas',
    group: 'Emas',
    defaultCagr: 8.0,
    defaultUnitLabel: 'gram',
    defaultCurrency: 'IDR',
    color: '#b45309',
    description: 'Tabungan emas digital pecahan gram yang mudah dicicil rutin',
  },
];

export const ASSET_CLASS_MAP: Record<AssetClass, AssetClassMeta> = ASSET_CLASS_LIST.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<AssetClass, AssetClassMeta>
);

export function formatIDR(amount: number, showSign = false): string {
  const abs = Math.abs(amount);
  const formatted = new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(abs);
  if (amount < 0) return `-${formatted}`;
  if (showSign && amount > 0) return `+${formatted}`;
  return formatted;
}

export function formatCompactIDR(amount: number): string {
  const sign = amount < 0 ? '-' : '';
  const abs = Math.abs(amount);
  if (abs >= 1_000_000_000_000) {
    return `${sign}Rp ${(abs / 1_000_000_000_000).toLocaleString('id-ID', { maximumFractionDigits: 2 })} T`;
  }
  if (abs >= 1_000_000_000) {
    return `${sign}Rp ${(abs / 1_000_000_000).toLocaleString('id-ID', { maximumFractionDigits: 2 })} M`;
  }
  if (abs >= 1_000_000) {
    return `${sign}Rp ${(abs / 1_000_000).toLocaleString('id-ID', { maximumFractionDigits: 1 })} Jt`;
  }
  if (abs >= 1_000) {
    return `${sign}Rp ${(abs / 1_000).toLocaleString('id-ID', { maximumFractionDigits: 0 })} Rb`;
  }
  return formatIDR(amount);
}

export function formatUSD(amount: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

export function formatCurrency(amount: number, currency: CurrencyCode): string {
  return currency === 'USD' ? formatUSD(amount) : formatIDR(amount);
}

export function formatPct(value: number, showSign = false): string {
  const formatted = `${Math.abs(value).toFixed(2)}%`;
  if (value < 0) return `-${formatted}`;
  if (showSign && value > 0) return `+${formatted}`;
  return formatted;
}

export function toIDR(amount: number, currency: CurrencyCode, usdIdrRate: number): number {
  return currency === 'USD' ? amount * usdIdrRate : amount;
}

export function getWalletBalanceIDR(wallet: WalletAccount, market: MarketAssumptions): number {
  return toIDR(wallet.balance, wallet.currency, market.usdIdrRate);
}

export function getHoldingMetrics(holding: InvestmentHolding, market: MarketAssumptions) {
  const multiplier = holding.unitLabel === 'lot' ? 100 : 1;
  const effectiveUnits = holding.units * multiplier;
  const costBasisNative = effectiveUnits * holding.avgBuyPrice;
  const marketValueNative = effectiveUnits * holding.currentPrice;
  const costBasisIdr = toIDR(costBasisNative, holding.currency, market.usdIdrRate);
  const marketValueIdr = toIDR(marketValueNative, holding.currency, market.usdIdrRate);
  const gainIdr = marketValueIdr - costBasisIdr;
  const gainPct = costBasisIdr > 0 ? (gainIdr / costBasisIdr) * 100 : 0;
  const estimatedAnnualIncomeIdr = marketValueIdr * (holding.dividendYield / 100);

  return {
    effectiveUnits,
    costBasisNative,
    marketValueNative,
    costBasisIdr,
    marketValueIdr,
    gainIdr,
    gainPct,
    estimatedAnnualIncomeIdr,
  };
}

export function calculatePortfolioTotals(state: FinanceAppState) {
  const totalCashIdr = state.wallets.reduce(
    (sum, w) => sum + getWalletBalanceIDR(w, state.market),
    0
  );
  const emergencyCashIdr = state.wallets
    .filter((w) => w.type === 'emergency')
    .reduce((sum, w) => sum + getWalletBalanceIDR(w, state.market), 0);

  let totalInvestmentCostIdr = 0;
  let totalInvestmentValueIdr = 0;
  let totalAnnualYieldIdr = 0;
  let weightedCagrNumerator = 0;

  const byAssetClass: Record<AssetClass, { valueIdr: number; costIdr: number; count: number }> = {
    saham_idx: { valueIdr: 0, costIdr: 0, count: 0 },
    saham_us: { valueIdr: 0, costIdr: 0, count: 0 },
    saham: { valueIdr: 0, costIdr: 0, count: 0 },
    etf: { valueIdr: 0, costIdr: 0, count: 0 },
    rdpu: { valueIdr: 0, costIdr: 0, count: 0 },
    rdpo: { valueIdr: 0, costIdr: 0, count: 0 },
    rdpt: { valueIdr: 0, costIdr: 0, count: 0 },
    emas: { valueIdr: 0, costIdr: 0, count: 0 },
    e_emas: { valueIdr: 0, costIdr: 0, count: 0 },
  };

  for (const holding of state.holdings) {
    const m = getHoldingMetrics(holding, state.market);
    totalInvestmentCostIdr += m.costBasisIdr;
    totalInvestmentValueIdr += m.marketValueIdr;
    totalAnnualYieldIdr += m.estimatedAnnualIncomeIdr;
    weightedCagrNumerator += m.marketValueIdr * holding.expectedCagr;
    byAssetClass[holding.assetClass].valueIdr += m.marketValueIdr;
    byAssetClass[holding.assetClass].costIdr += m.costBasisIdr;
    byAssetClass[holding.assetClass].count += 1;
  }

  const totalNetWorthIdr = totalCashIdr + totalInvestmentValueIdr;
  const totalUnrealizedGainIdr = totalInvestmentValueIdr - totalInvestmentCostIdr;
  const totalUnrealizedGainPct =
    totalInvestmentCostIdr > 0 ? (totalUnrealizedGainIdr / totalInvestmentCostIdr) * 100 : 0;
  const portfolioWeightedCagr =
    totalInvestmentValueIdr > 0 ? weightedCagrNumerator / totalInvestmentValueIdr : 9.0;

  // Monthly cashflow (latest 30 days / current month or average from recorded tx)
  const monthlyIncomeIdr = state.transactions
    .filter((t) => t.type === 'income')
    .reduce((sum, t) => sum + toIDR(t.amount, t.currency, state.market.usdIdrRate), 0);
  const monthlyExpenseIdr = state.transactions
    .filter((t) => t.type === 'expense')
    .reduce((sum, t) => sum + toIDR(t.amount, t.currency, state.market.usdIdrRate), 0);
  const monthlyInvestedIdr = state.transactions
    .filter((t) => t.type === 'buy_investment')
    .reduce((sum, t) => sum + toIDR(t.amount, t.currency, state.market.usdIdrRate), 0);

  return {
    totalCashIdr,
    emergencyCashIdr,
    totalInvestmentCostIdr,
    totalInvestmentValueIdr,
    totalNetWorthIdr,
    totalUnrealizedGainIdr,
    totalUnrealizedGainPct,
    totalAnnualYieldIdr,
    portfolioWeightedCagr,
    byAssetClass,
    monthlyIncomeIdr,
    monthlyExpenseIdr,
    monthlyInvestedIdr,
  };
}

export function computeWeightedCagrFromConfig(
  state: FinanceAppState,
  config: ProjectionConfig
): number {
  const totals = calculatePortfolioTotals(state);
  if (config.simulationMode === 'portfolio' && totals.totalInvestmentValueIdr > 0) {
    let weightedSum = 0;
    for (const ac of ASSET_CLASS_LIST) {
      const val = totals.byAssetClass[ac.id].valueIdr;
      if (val > 0) {
        weightedSum += val * (config.assetClassCagr[ac.id] ?? ac.defaultCagr);
      }
    }
    return weightedSum / totals.totalInvestmentValueIdr;
  }

  let pctTotal = 0;
  let weighted = 0;
  for (const ac of ASSET_CLASS_LIST) {
    const w = config.customAllocationPct[ac.id] ?? 0;
    pctTotal += w;
    weighted += w * (config.assetClassCagr[ac.id] ?? ac.defaultCagr);
  }
  return pctTotal > 0 ? weighted / pctTotal : 8.5;
}

export function calculateMultiDecadeProjection(
  state: FinanceAppState,
  config: ProjectionConfig
): ProjectionSummary {
  const totals = calculatePortfolioTotals(state);
  const initialCapital = config.useCurrentPortfolio
    ? totals.totalInvestmentValueIdr + totals.totalCashIdr
    : config.customInitialCapitalIdr;

  const weightedCagrPct = computeWeightedCagrFromConfig(state, config);
  const effectiveNetCagrPct = Math.max(-5, weightedCagrPct - config.feeAndTaxDragPct);

  const conservativeAnnualPct = Math.max(0.5, effectiveNetCagrPct - 2.5);
  const optimisticAnnualPct = effectiveNetCagrPct + 2.5;

  const monthlyRateBase = Math.pow(1 + effectiveNetCagrPct / 100, 1 / 12) - 1;
  const monthlyRateCons = Math.pow(1 + conservativeAnnualPct / 100, 1 / 12) - 1;
  const monthlyRateOpt = Math.pow(1 + optimisticAnnualPct / 100, 1 / 12) - 1;

  const currentYear = new Date().getFullYear();
  const swr = Math.max(1, config.safeWithdrawalRatePct) / 100;
  const fireTargetToday = (config.monthlyExpenseBaseIdr * 12) / swr;

  let valBase = initialCapital;
  let valCons = initialCapital;
  let valOpt = initialCapital;
  let principal = initialCapital;
  let monthlyContrib = config.monthlyContributionIdr;
  let fireYearReached: number | null = initialCapital >= fireTargetToday && fireTargetToday > 0 ? 0 : null;

  const points: ProjectionYearPoint[] = [
    {
      year: 0,
      calendarYear: currentYear,
      nominalBase: initialCapital,
      nominalConservative: initialCapital,
      nominalOptimistic: initialCapital,
      realBase: initialCapital,
      totalPrincipal: initialCapital,
      compoundingGains: 0,
      annualContribution: 0,
      passiveMonthlyNominal: (initialCapital * swr) / 12,
      passiveMonthlyReal: (initialCapital * swr) / 12,
      fireTargetNominal: fireTargetToday,
      fireProgressPct: fireTargetToday > 0 ? Math.min(999, (initialCapital / fireTargetToday) * 100) : 0,
    },
  ];

  for (let yr = 1; yr <= config.years; yr++) {
    let yearContribution = 0;
    for (let m = 0; m < 12; m++) {
      valBase = valBase * (1 + monthlyRateBase) + monthlyContrib;
      valCons = valCons * (1 + monthlyRateCons) + monthlyContrib;
      valOpt = valOpt * (1 + monthlyRateOpt) + monthlyContrib;
      principal += monthlyContrib;
      yearContribution += monthlyContrib;
    }

    const inflationFactor = Math.pow(1 + config.inflationPct / 100, yr);
    const realBase = valBase / inflationFactor;
    const fireTargetNominal = fireTargetToday * inflationFactor;
    const fireProgressPct =
      fireTargetNominal > 0 ? Math.min(999, (valBase / fireTargetNominal) * 100) : 0;

    if (fireYearReached === null && fireTargetNominal > 0 && valBase >= fireTargetNominal) {
      fireYearReached = yr;
    }

    points.push({
      year: yr,
      calendarYear: currentYear + yr,
      nominalBase: valBase,
      nominalConservative: valCons,
      nominalOptimistic: valOpt,
      realBase,
      totalPrincipal: principal,
      compoundingGains: Math.max(0, valBase - principal),
      annualContribution: yearContribution,
      passiveMonthlyNominal: (valBase * swr) / 12,
      passiveMonthlyReal: (realBase * swr) / 12,
      fireTargetNominal,
      fireProgressPct,
    });

    monthlyContrib = monthlyContrib * (1 + config.annualStepUpPct / 100);
  }

  const last = points[points.length - 1];
  return {
    points,
    initialCapital,
    weightedCagrPct,
    effectiveNetCagrPct,
    finalNominalBase: last.nominalBase,
    finalRealBase: last.realBase,
    finalConservative: last.nominalConservative,
    finalOptimistic: last.nominalOptimistic,
    totalPrincipal: last.totalPrincipal,
    totalCompoundingGains: last.compoundingGains,
    multiplierOnPrincipal: last.totalPrincipal > 0 ? last.nominalBase / last.totalPrincipal : 1,
    fireTargetToday,
    fireYearReached,
  };
}
