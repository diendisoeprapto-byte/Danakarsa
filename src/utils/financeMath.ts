import {
  AssetClass,
  AssetClassMeta,
  CurrencyCode,
  DjpTaxRow,
  DjpTaxSummary,
  FinanceAppState,
  InvestmentHolding,
  InvestmentPlanConfig,
  InvestmentPlanItem,
  MarketAssumptions,
  ProjectionConfig,
  ProjectionSummary,
  ProjectionYearPoint,
  SptAssetEntry,
  TaxSettings,
  TransactionRecord,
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
    id: 'valas',
    label: 'Tabungan Valas (Multi-Currency)',
    shortLabel: 'Valas',
    group: 'Valas',
    defaultCagr: 3.5,
    defaultUnitLabel: 'unit',
    defaultCurrency: 'USD',
    color: '#0891b2',
    description: 'Simpanan valuta asing USD, SGD, dan SAR pelindung nilai',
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
    group: 'Reksa Dana & Sukuk',
    defaultCagr: 5.15,
    defaultUnitLabel: 'unit',
    defaultCurrency: 'IDR',
    color: '#475569',
    description: 'Reksa Dana Pasar Uang: likuiditas tinggi, fluktuasi minimal',
  },
  {
    id: 'rdpo',
    label: 'RDPO (Obligasi/Proteksi)',
    shortLabel: 'RDPO',
    group: 'Reksa Dana & Sukuk',
    defaultCagr: 6.55,
    defaultUnitLabel: 'unit',
    defaultCurrency: 'IDR',
    color: '#6366f1',
    description: 'Reksa Dana Pendapatan Obligasi / Terproteksi berimbal hasil stabil',
  },
  {
    id: 'rdpt',
    label: 'RDPT (Pendapatan Tetap)',
    shortLabel: 'RDPT',
    group: 'Reksa Dana & Sukuk',
    defaultCagr: 6.55,
    defaultUnitLabel: 'unit',
    defaultCurrency: 'IDR',
    color: '#7c3aed',
    description: 'Reksa Dana Pendapatan Tetap berbasis surat utang negara & korporasi',
  },
  {
    id: 'sukuk',
    label: 'Sukuk Negara / Korporasi',
    shortLabel: 'Sukuk',
    group: 'Reksa Dana & Sukuk',
    defaultCagr: 6.4,
    defaultUnitLabel: 'unit',
    defaultCurrency: 'IDR',
    color: '#0d9488',
    description: 'Surat Berharga Syariah Negara (SR/ST) & Sukuk berkupon tetap bulanan',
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

export function formatSGD(amount: number): string {
  return `S$ ${new Intl.NumberFormat('en-SG', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount)}`;
}

export function formatSAR(amount: number): string {
  return `SAR ${new Intl.NumberFormat('ar-SA', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount)}`;
}

export function formatCurrency(amount: number, currency: CurrencyCode): string {
  if (currency === 'USD') return formatUSD(amount);
  if (currency === 'SGD') return formatSGD(amount);
  if (currency === 'SAR') return formatSAR(amount);
  return formatIDR(amount);
}

export function isMutualFundNavAsset(assetClass?: AssetClass): boolean {
  return assetClass === 'rdpu' || assetClass === 'rdpt' || assetClass === 'rdpo';
}

export function formatUnitPrice(
  amount: number,
  currency: CurrencyCode,
  assetClass?: AssetClass
): string {
  if (assetClass === 'valas') {
    return formatIDR(amount);
  }
  if (currency === 'IDR' && isMutualFundNavAsset(assetClass)) {
    const abs = Math.abs(amount);
    const formatted = new Intl.NumberFormat('id-ID', {
      style: 'currency',
      currency: 'IDR',
      minimumFractionDigits: 4,
      maximumFractionDigits: 4,
    }).format(abs);
    return amount < 0 ? `-${formatted}` : formatted;
  }
  return formatCurrency(amount, currency);
}

export interface MutualFundPresetSpec {
  id: string;
  assetClass: 'rdpu' | 'rdpt' | 'rdpo' | 'sukuk';
  ticker: string;
  name: string;
  nab: number;
  cagr: number;
  dividendYield: number;
  tag: string;
}

export const MUTUAL_FUND_PRESETS: MutualFundPresetSpec[] = [
  {
    id: 'rdpu-majoris-bibit',
    assetClass: 'rdpu',
    ticker: 'MPUSI',
    name: 'Majoris Pasar Uang Syariah Indonesia',
    nab: 1511.4829,
    cagr: 4.66,
    dividendYield: 0,
    tag: 'Bibit • Pencairan Instan',
  },
  {
    id: 'rdpu-sucor-bsi',
    assetClass: 'rdpu',
    ticker: 'SSMMF',
    name: 'Sucorinvest Sharia Money Market Fund',
    nab: 1511.45,
    cagr: 5.15,
    dividendYield: 0,
    tag: 'BSI / BYOND',
  },
  {
    id: 'rdpt-sucor-bsi',
    assetClass: 'rdpt',
    ticker: 'SSSF-BSI',
    name: 'Sucorinvest Sharia Sukuk Fund Kelas A',
    nab: 1302.91,
    cagr: 6.55,
    dividendYield: 0,
    tag: 'BSI / BYOND',
  },
  {
    id: 'rdpo-sucor-bibit',
    assetClass: 'rdpo',
    ticker: 'SSSF-BIBIT',
    name: 'Sucorinvest Sharia Sukuk Fund Kelas A',
    nab: 1302.14,
    cagr: 6.55,
    dividendYield: 0,
    tag: 'Bibit',
  },
  {
    id: 'sukuk-sr019',
    assetClass: 'sukuk',
    ticker: 'SR019',
    name: 'Sukuk Ritel Negara SR019',
    nab: 1000000,
    cagr: 6.4,
    dividendYield: 6.4,
    tag: 'SBN Ritel',
  },
];

export function resolveMutualFundUpdate(
  h: InvestmentHolding
): Partial<InvestmentHolding> | null {
  const haystack = `${h.ticker} ${h.name}`.toLowerCase();

  if (h.assetClass === 'rdpu') {
    if (haystack.includes('majoris') || haystack.includes('mpusi')) {
      const targetName = 'Majoris Pasar Uang Syariah Indonesia';
      const targetPrice = 1511.4829;
      if (
        h.name === targetName &&
        Math.abs(h.currentPrice - targetPrice) < 0.00005 &&
        h.expectedCagr === 4.66
      ) {
        return null;
      }
      return {
        name: targetName,
        currentPrice: targetPrice,
        expectedCagr: 4.66,
        historicalCagr: 4.66,
        dividendYield: 0,
      };
    }
    if (haystack.includes('sucor') || haystack.includes('smmf') || haystack.includes('ssmmf')) {
      const targetName = 'Sucorinvest Sharia Money Market Fund';
      const targetPrice = 1511.45;
      if (
        h.name === targetName &&
        Math.abs(h.currentPrice - targetPrice) < 0.00005 &&
        h.expectedCagr === 5.15
      ) {
        return null;
      }
      return {
        name: targetName,
        currentPrice: targetPrice,
        expectedCagr: 5.15,
        historicalCagr: 5.15,
        dividendYield: 0,
      };
    }
  }

  if (h.assetClass === 'rdpt') {
    const targetName = 'Sucorinvest Sharia Sukuk Fund Kelas A';
    const targetPrice = 1302.91;
    if (
      h.name === targetName &&
      Math.abs(h.currentPrice - targetPrice) < 0.00005 &&
      h.expectedCagr === 6.55 &&
      h.dividendYield === 0
    ) {
      return null;
    }
    return {
      name: targetName,
      currentPrice: targetPrice,
      expectedCagr: 6.55,
      historicalCagr: 6.55,
      dividendYield: 0,
    };
  }

  if (h.assetClass === 'rdpo') {
    const targetName = 'Sucorinvest Sharia Sukuk Fund Kelas A';
    const targetPrice = 1302.14;
    if (
      h.name === targetName &&
      Math.abs(h.currentPrice - targetPrice) < 0.00005 &&
      h.expectedCagr === 6.55 &&
      h.dividendYield === 0
    ) {
      return null;
    }
    return {
      name: targetName,
      currentPrice: targetPrice,
      expectedCagr: 6.55,
      historicalCagr: 6.55,
      dividendYield: 0,
    };
  }

  return null;
}

export function migrateMutualFundHoldings(holdings: InvestmentHolding[]): {
  holdings: InvestmentHolding[];
  changed: boolean;
} {
  let changed = false;
  const today = new Date().toISOString().slice(0, 10);
  const next = holdings.map((h) => {
    const patch = resolveMutualFundUpdate(h);
    if (!patch) return h;
    changed = true;
    return {
      ...h,
      ...patch,
      updatedAt: today,
    };
  });
  return { holdings: next, changed };
}

export function formatPct(value: number, showSign = false): string {
  const formatted = `${Math.abs(value).toFixed(2)}%`;
  if (value < 0) return `-${formatted}`;
  if (showSign && value > 0) return `+${formatted}`;
  return formatted;
}

export function deriveBsiFxRates(midUsd: number, midSgd: number) {
  const safeUsd = midUsd > 0 ? midUsd : 16000;
  const safeSgd = midSgd > 0 ? midSgd : 11900;
  return {
    bsiUsdBuyRateIdr: Math.round(safeUsd * 1.0045),
    bsiUsdSellRateIdr: Math.round(safeUsd * 0.9955),
    bsiSgdBuyRateIdr: Math.round(safeSgd * 1.0045),
    bsiSgdSellRateIdr: Math.round(safeSgd * 0.9955),
  };
}

export function getValasBuyRateIdr(currency: CurrencyCode, market: MarketAssumptions): number {
  const derived = deriveBsiFxRates(market.usdIdrRate || 16000, market.sgdIdrRate || 11900);
  if (currency === 'USD') return market.bsiUsdBuyRateIdr || derived.bsiUsdBuyRateIdr;
  if (currency === 'SGD') return market.bsiSgdBuyRateIdr || derived.bsiSgdBuyRateIdr;
  if (currency === 'SAR') return market.sarIdrRate || 4250;
  return 1;
}

export function getValasSellRateIdr(currency: CurrencyCode, market: MarketAssumptions): number {
  const derived = deriveBsiFxRates(market.usdIdrRate || 16000, market.sgdIdrRate || 11900);
  if (currency === 'USD') return market.bsiUsdSellRateIdr || derived.bsiUsdSellRateIdr;
  if (currency === 'SGD') return market.bsiSgdSellRateIdr || derived.bsiSgdSellRateIdr;
  if (currency === 'SAR') return market.sarIdrRate || 4250;
  return 1;
}

export interface BsiValasSpec {
  currency: CurrencyCode;
  productName: string;
  akadLabel: string;
  akadBadge: string;
  buyRate: number;
  sellRate: number;
  defaultYieldPct: number;
  isYieldEditable: boolean;
}

export function getBsiDefaultValasSpec(
  currency: CurrencyCode,
  market: MarketAssumptions
): BsiValasSpec {
  const buyRate = getValasBuyRateIdr(currency, market);
  const sellRate = getValasSellRateIdr(currency, market);
  if (currency === 'USD') {
    return {
      currency: 'USD',
      productName: 'Tabungan Multicurrency Mudharabah USD (BSI)',
      akadLabel: 'Akad Mudharabah',
      akadBadge: 'Akad Mudharabah • Bagi Hasil dihitung dari Total Saldo (Tersedia + Blokir)',
      buyRate,
      sellRate,
      defaultYieldPct: 0.5,
      isYieldEditable: true,
    };
  }
  if (currency === 'SGD') {
    return {
      currency: 'SGD',
      productName: 'Tabungan Multicurrency Wadiah SGD (BSI)',
      akadLabel: 'Akad Wadiah',
      akadBadge: 'Akad Wadiah • Imbal Hasil 0%',
      buyRate,
      sellRate,
      defaultYieldPct: 0,
      isYieldEditable: false,
    };
  }
  return {
    currency,
    productName: `Tabungan Valas ${currency}`,
    akadLabel: 'Akad Wadiah',
    akadBadge: `Simpanan Valas ${currency} • Imbal Hasil 0%`,
    buyRate,
    sellRate,
    defaultYieldPct: 0,
    isYieldEditable: false,
  };
}

export function toIDR(
  amount: number,
  currency: CurrencyCode,
  usdIdrRate: number,
  sgdIdrRate = 11900,
  sarIdrRate = 4250
): number {
  if (currency === 'USD') return amount * usdIdrRate;
  if (currency === 'SGD') return amount * sgdIdrRate;
  if (currency === 'SAR') return amount * sarIdrRate;
  return amount;
}

export function getWalletBalanceIDR(wallet: WalletAccount, market: MarketAssumptions): number {
  return toIDR(
    wallet.balance,
    wallet.currency,
    market.usdIdrRate,
    market.sgdIdrRate ?? 11900,
    market.sarIdrRate ?? 4250
  );
}

export function txAmountToIDR(tx: TransactionRecord, market: MarketAssumptions): number {
  return toIDR(
    tx.amount,
    tx.currency,
    market.usdIdrRate,
    market.sgdIdrRate ?? 11900,
    market.sarIdrRate ?? 4250
  );
}

export function isDividendOrYieldTransaction(tx: TransactionRecord): boolean {
  if (tx.type !== 'income') return false;
  if (tx.holdingId) return true;
  const cat = (tx.category || '').toLowerCase();
  return (
    cat.includes('dividen') ||
    cat.includes('bagi hasil') ||
    cat.includes('kupon') ||
    cat.includes('imbal hasil') ||
    cat.includes('yield')
  );
}

export function getHoldingRealizedDividendsIdr(
  holding: InvestmentHolding,
  transactions: TransactionRecord[],
  market: MarketAssumptions
): number {
  let sum = 0;
  for (const tx of transactions) {
    if (!isDividendOrYieldTransaction(tx)) continue;
    const matchesHolding =
      tx.holdingId === holding.id ||
      (tx.ticker && tx.ticker.toUpperCase() === holding.ticker.toUpperCase());
    if (matchesHolding) {
      sum += txAmountToIDR(tx, market);
    }
  }
  return sum;
}

export function computeHoldingYears(holding: InvestmentHolding): number {
  const startStr = holding.firstPurchasedAt || holding.updatedAt;
  if (!startStr) return 0;
  const startMs = Date.parse(startStr);
  if (Number.isNaN(startMs)) return 0;
  const diffDays = Math.max(0, (Date.now() - startMs) / (1000 * 60 * 60 * 24));
  return diffDays / 365.25;
}

export interface ValasBalanceBreakdown {
  availableUnits: number;
  blockedUnits: number;
  totalUnits: number;
  blockedNote: string;
}

export function getValasBalanceBreakdown(
  holding: Pick<
    InvestmentHolding,
    'assetClass' | 'units' | 'availableUnits' | 'blockedUnits' | 'blockedNote'
  >
): ValasBalanceBreakdown {
  const rawTotal = Math.max(0, Number.isFinite(holding.units) ? holding.units : 0);
  if (holding.assetClass !== 'valas') {
    return {
      availableUnits: rawTotal,
      blockedUnits: 0,
      totalUnits: rawTotal,
      blockedNote: '',
    };
  }

  const hasExplicitAvail =
    typeof holding.availableUnits === 'number' && Number.isFinite(holding.availableUnits);
  const hasExplicitBlocked =
    typeof holding.blockedUnits === 'number' && Number.isFinite(holding.blockedUnits);

  let availableUnits = rawTotal;
  let blockedUnits = 0;

  if (hasExplicitAvail && hasExplicitBlocked) {
    availableUnits = Math.max(0, holding.availableUnits!);
    blockedUnits = Math.max(0, holding.blockedUnits!);
  } else if (hasExplicitBlocked) {
    blockedUnits = Math.min(rawTotal, Math.max(0, holding.blockedUnits!));
    availableUnits = Math.max(0, rawTotal - blockedUnits);
  } else if (hasExplicitAvail) {
    availableUnits = Math.min(rawTotal, Math.max(0, holding.availableUnits!));
    blockedUnits = Math.max(0, rawTotal - availableUnits);
  }

  const totalUnits =
    hasExplicitAvail && hasExplicitBlocked ? availableUnits + blockedUnits : rawTotal;

  return {
    availableUnits,
    blockedUnits,
    totalUnits,
    blockedNote: holding.blockedNote?.trim() || '',
  };
}

export function getHoldingMetrics(
  holding: InvestmentHolding,
  market: MarketAssumptions,
  transactions: TransactionRecord[] = []
) {
  const multiplier = holding.unitLabel === 'lot' ? 100 : 1;
  const isValas = holding.assetClass === 'valas';
  const baseUnits = isValas ? getValasBalanceBreakdown(holding).totalUnits : holding.units;
  const effectiveUnits = baseUnits * multiplier;
  const activeCurrentPrice = holding.currentPrice > 0 ? holding.currentPrice : holding.avgBuyPrice;

  const costBasisNative = effectiveUnits * holding.avgBuyPrice;
  const marketValueNative = effectiveUnits * activeCurrentPrice;

  let costBasisIdr = 0;
  let marketValueIdr = 0;

  if (isValas) {
    const buyRate =
      holding.avgBuyPrice > 100
        ? holding.avgBuyPrice
        : toIDR(
            holding.avgBuyPrice,
            holding.currency,
            market.usdIdrRate,
            market.sgdIdrRate ?? 11900,
            market.sarIdrRate ?? 4250
          );
    const currentRate =
      activeCurrentPrice > 100
        ? activeCurrentPrice
        : toIDR(
            activeCurrentPrice,
            holding.currency,
            market.usdIdrRate,
            market.sgdIdrRate ?? 11900,
            market.sarIdrRate ?? 4250
          );
    costBasisIdr = effectiveUnits * buyRate;
    marketValueIdr = effectiveUnits * currentRate;
  } else {
    const costBasisNative = effectiveUnits * holding.avgBuyPrice;
    const marketValueNative = effectiveUnits * activeCurrentPrice;
    costBasisIdr = toIDR(
      costBasisNative,
      holding.currency,
      market.usdIdrRate,
      market.sgdIdrRate ?? 11900,
      market.sarIdrRate ?? 4250
    );
    marketValueIdr = toIDR(
      marketValueNative,
      holding.currency,
      market.usdIdrRate,
      market.sgdIdrRate ?? 11900,
      market.sarIdrRate ?? 4250
    );
  }

  const gainIdr = marketValueIdr - costBasisIdr;
  const gainPct = costBasisIdr > 0 ? (gainIdr / costBasisIdr) * 100 : 0;
  const effectiveValasYieldPct =
    isValas && holding.currency !== 'USD' ? 0 : Math.max(0, holding.dividendYield || 0);
  const estimatedAnnualIncomeIdr = marketValueIdr * (effectiveValasYieldPct / 100);
  const realizedDividendsIdr =
    isValas && holding.currency !== 'USD'
      ? 0
      : getHoldingRealizedDividendsIdr(holding, transactions, market);

  const holdingYears = computeHoldingYears(holding);
  const isUnderOneYear = holdingYears < 1;
  const historicalCagrPct = isValas
    ? 0
    : holding.historicalCagr ??
      holding.expectedCagr ??
      ASSET_CLASS_MAP[holding.assetClass]?.defaultCagr ??
      8.5;

  const totalReturnWithDivRatio =
    costBasisIdr > 0 ? (marketValueIdr + realizedDividendsIdr) / costBasisIdr : 1;

  // Actual CAGR formula: ((MV + RealizedDiv) / CostBasis)^(1/n) - 1
  const actualCagrPct =
    isValas || isUnderOneYear || costBasisIdr <= 0 || totalReturnWithDivRatio <= 0
      ? null
      : (Math.pow(totalReturnWithDivRatio, 1 / holdingYears) - 1) * 100;

  // For < 1 year positions, compute simple total return % (with realized dividends)
  const simpleTotalReturnPct =
    costBasisIdr > 0 ? ((marketValueIdr + realizedDividendsIdr - costBasisIdr) / costBasisIdr) * 100 : 0;

  return {
    effectiveUnits,
    costBasisNative,
    marketValueNative,
    costBasisIdr,
    marketValueIdr,
    gainIdr,
    gainPct,
    estimatedAnnualIncomeIdr,
    realizedDividendsIdr,
    holdingYears,
    isUnderOneYear,
    actualCagrPct,
    simpleTotalReturnPct,
    historicalCagrPct,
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
  let totalRealizedDividendsIdr = 0;
  let weightedCagrNumerator = 0;
  let weightedActualCagrNumerator = 0;
  let weightedActualCagrDenominator = 0;
  let weightedHistoricalCagrNumerator = 0;

  const byAssetClass: Record<AssetClass, { valueIdr: number; costIdr: number; count: number }> = {
    saham_idx: { valueIdr: 0, costIdr: 0, count: 0 },
    saham_us: { valueIdr: 0, costIdr: 0, count: 0 },
    valas: { valueIdr: 0, costIdr: 0, count: 0 },
    etf: { valueIdr: 0, costIdr: 0, count: 0 },
    rdpu: { valueIdr: 0, costIdr: 0, count: 0 },
    rdpo: { valueIdr: 0, costIdr: 0, count: 0 },
    rdpt: { valueIdr: 0, costIdr: 0, count: 0 },
    sukuk: { valueIdr: 0, costIdr: 0, count: 0 },
    emas: { valueIdr: 0, costIdr: 0, count: 0 },
    e_emas: { valueIdr: 0, costIdr: 0, count: 0 },
  };

  for (const holding of state.holdings) {
    const m = getHoldingMetrics(holding, state.market, state.transactions);
    totalInvestmentCostIdr += m.costBasisIdr;
    totalInvestmentValueIdr += m.marketValueIdr;
    totalAnnualYieldIdr += m.estimatedAnnualIncomeIdr;
    totalRealizedDividendsIdr += m.realizedDividendsIdr;
    weightedCagrNumerator += m.marketValueIdr * holding.expectedCagr;
    weightedHistoricalCagrNumerator += m.marketValueIdr * m.historicalCagrPct;
    const effectiveCagrForItem = m.actualCagrPct ?? m.historicalCagrPct;
    weightedActualCagrNumerator += m.marketValueIdr * effectiveCagrForItem;
    weightedActualCagrDenominator += m.marketValueIdr;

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
  const portfolioActualCagr =
    weightedActualCagrDenominator > 0
      ? weightedActualCagrNumerator / weightedActualCagrDenominator
      : 9.0;
  const portfolioHistoricalCagr =
    totalInvestmentValueIdr > 0 ? weightedHistoricalCagrNumerator / totalInvestmentValueIdr : 9.0;
  const portfolioWeightedDividendYieldPct =
    totalInvestmentValueIdr > 0 ? (totalAnnualYieldIdr / totalInvestmentValueIdr) * 100 : 0;

  const isExpenseOrPlanInvest = (t: TransactionRecord) =>
    t.type === 'expense' ||
    (t.type === 'buy_investment' && t.category.trim().toLowerCase() === 'pembelian investasi');

  // Monthly cashflow scoped to the latest active income/expense month when available
  const cashflowMonths = state.transactions
    .filter((t) => (t.type === 'income' || isExpenseOrPlanInvest(t)) && t.date.length >= 7)
    .map((t) => t.date.slice(0, 7))
    .sort((a, b) => b.localeCompare(a));
  const activeCashflowMonth = cashflowMonths[0] ?? new Date().toISOString().slice(0, 7);

  // Ensure pemasukan is strictly 0 when there is no tabungan/savings balance yet
  const hasSavingsData = state.wallets.length > 0 && totalCashIdr > 0;

  const monthlyIncomeIdr = hasSavingsData
    ? state.transactions
        .filter((t) => t.type === 'income' && t.date.startsWith(activeCashflowMonth))
        .reduce((sum, t) => sum + txAmountToIDR(t, state.market), 0)
    : 0;
  const monthlyExpenseIdr = state.transactions
    .filter((t) => isExpenseOrPlanInvest(t) && t.date.startsWith(activeCashflowMonth))
    .reduce((sum, t) => sum + txAmountToIDR(t, state.market), 0);
  const monthlyInvestedIdr = state.transactions
    .filter((t) => t.type === 'buy_investment' && t.date.startsWith(activeCashflowMonth))
    .reduce((sum, t) => sum + txAmountToIDR(t, state.market), 0);

  const rdpuEmergencyIdr = byAssetClass.rdpu.valueIdr;
  const totalEmergencyFundIdr = emergencyCashIdr + rdpuEmergencyIdr;

  return {
    totalCashIdr,
    emergencyCashIdr,
    rdpuEmergencyIdr,
    totalEmergencyFundIdr,
    totalInvestmentCostIdr,
    totalInvestmentValueIdr,
    totalNetWorthIdr,
    totalUnrealizedGainIdr,
    totalUnrealizedGainPct,
    totalAnnualYieldIdr,
    totalRealizedDividendsIdr,
    portfolioWeightedCagr,
    portfolioActualCagr,
    portfolioHistoricalCagr,
    portfolioWeightedDividendYieldPct,
    byAssetClass,
    hasSavingsData,
    activeCashflowMonth,
    monthlyIncomeIdr,
    monthlyExpenseIdr,
    monthlyInvestedIdr,
  };
}

export const EXPENSE_CATEGORY_PRESETS: string[] = [
  'Pembelian Investasi',
  'Kebutuhan Rumah Tangga',
  'Pendidikan Anak',
  'Zakat, Infak & Sedekah',
  'Kesehatan & Proteksi',
  'Transportasi & Utilitas',
  'Keluarga & Gaya Hidup',
  'Cicilan & Kewajiban',
  'Lainnya',
];

const EXPENSE_COLOR_PALETTE = [
  '#059669',
  '#0284c7',
  '#d97706',
  '#4f46e5',
  '#0d9488',
  '#e11d48',
  '#475569',
  '#7c3aed',
];

export function formatMonthLabel(monthKey: string): string {
  if (monthKey === 'all') return 'Semua Periode';
  const parts = monthKey.split('-');
  if (parts.length !== 2) return monthKey;
  const year = Number(parts[0]);
  const monthIdx = Number(parts[1]) - 1;
  if (!Number.isFinite(year) || monthIdx < 0 || monthIdx > 11) return monthKey;
  const d = new Date(year, monthIdx, 1);
  return d.toLocaleDateString('id-ID', { month: 'long', year: 'numeric' });
}

export function getAvailableExpenseMonths(state: FinanceAppState): string[] {
  const set = new Set<string>();
  for (const tx of state.transactions) {
    const isInvestExpense =
      tx.type === 'buy_investment' && tx.category.trim().toLowerCase() === 'pembelian investasi';
    if ((tx.type === 'expense' || tx.type === 'income' || isInvestExpense) && tx.date.length >= 7) {
      set.add(tx.date.slice(0, 7));
    }
  }
  return Array.from(set).sort((a, b) => b.localeCompare(a));
}

export function getDefaultExpenseMonth(state: FinanceAppState): string {
  const expenseMonths = state.transactions
    .filter(
      (t) =>
        (t.type === 'expense' ||
          (t.type === 'buy_investment' &&
            t.category.trim().toLowerCase() === 'pembelian investasi')) &&
        t.date.length >= 7
    )
    .map((t) => t.date.slice(0, 7))
    .sort((a, b) => b.localeCompare(a));
  if (expenseMonths.length > 0) return expenseMonths[0];
  const anyMonths = getAvailableExpenseMonths(state);
  return anyMonths[0] ?? 'all';
}

export interface ExpenseCategorySummary {
  category: string;
  totalIdr: number;
  count: number;
  pct: number;
  color: string;
}

export interface ExpenseWalletSummary {
  walletId: string;
  walletName: string;
  institution: string;
  totalIdr: number;
  count: number;
  pct: number;
}

export function calculateExpenseSummary(state: FinanceAppState, monthKey: string | 'all') {
  const matchesPeriod = (dateStr: string) =>
    monthKey === 'all' ? true : dateStr.startsWith(monthKey);

  const isRecordedExpense = (t: TransactionRecord) =>
    t.type === 'expense' ||
    (t.type === 'buy_investment' && t.category.trim().toLowerCase() === 'pembelian investasi');

  const expenses = state.transactions
    .filter((t) => isRecordedExpense(t) && matchesPeriod(t.date))
    .sort((a, b) => b.date.localeCompare(a.date));

  const incomes = state.transactions.filter((t) => t.type === 'income' && matchesPeriod(t.date));
  const investments = state.transactions.filter(
    (t) => t.type === 'buy_investment' && matchesPeriod(t.date)
  );

  const totalCashIdr = state.wallets.reduce(
    (sum, w) => sum + getWalletBalanceIDR(w, state.market),
    0
  );
  const hasSavingsData = state.wallets.length > 0 && totalCashIdr > 0;

  const totalExpenseIdr = expenses.reduce((sum, t) => sum + txAmountToIDR(t, state.market), 0);
  const totalIncomeIdr = hasSavingsData
    ? incomes.reduce((sum, t) => sum + txAmountToIDR(t, state.market), 0)
    : 0;
  const totalInvestedIdr = investments.reduce(
    (sum, t) => sum + txAmountToIDR(t, state.market),
    0
  );

  const distinctExpenseMonths = new Set(
    expenses.map((e) => e.date.slice(0, 7)).filter((m) => m.length === 7)
  );
  const effectiveMonthlyExpenseIdr =
    monthKey === 'all'
      ? totalExpenseIdr / Math.max(1, distinctExpenseMonths.size)
      : totalExpenseIdr;
  const effectiveMonthlyIncomeIdr =
    monthKey === 'all'
      ? totalIncomeIdr /
        Math.max(
          1,
          new Set(incomes.map((i) => i.date.slice(0, 7)).filter((m) => m.length === 7)).size
        )
      : totalIncomeIdr;

  const netCashflowIdr = totalIncomeIdr - totalExpenseIdr;
  const expenseRatioPct = totalIncomeIdr > 0 ? (totalExpenseIdr / totalIncomeIdr) * 100 : 0;

  let zakatAndSedekahIdr = 0;
  const categoryMap = new Map<string, { totalIdr: number; count: number }>();
  const walletMap = new Map<string, { totalIdr: number; count: number }>();

  for (const tx of expenses) {
    const idr = txAmountToIDR(tx, state.market);
    const cat = tx.category.trim() || 'Lainnya';
    const lowerCat = cat.toLowerCase();
    if (
      lowerCat.includes('zakat') ||
      lowerCat.includes('infak') ||
      lowerCat.includes('infaq') ||
      lowerCat.includes('sedekah') ||
      lowerCat.includes('wakaf') ||
      lowerCat.includes('shadaqah')
    ) {
      zakatAndSedekahIdr += idr;
    }

    const prevCat = categoryMap.get(cat) ?? { totalIdr: 0, count: 0 };
    categoryMap.set(cat, { totalIdr: prevCat.totalIdr + idr, count: prevCat.count + 1 });

    const prevWal = walletMap.get(tx.walletId) ?? { totalIdr: 0, count: 0 };
    walletMap.set(tx.walletId, { totalIdr: prevWal.totalIdr + idr, count: prevWal.count + 1 });
  }

  const byCategory: ExpenseCategorySummary[] = Array.from(categoryMap.entries())
    .sort((a, b) => b[1].totalIdr - a[1].totalIdr)
    .map(([category, info], idx) => ({
      category,
      totalIdr: info.totalIdr,
      count: info.count,
      pct: totalExpenseIdr > 0 ? (info.totalIdr / totalExpenseIdr) * 100 : 0,
      color: EXPENSE_COLOR_PALETTE[idx % EXPENSE_COLOR_PALETTE.length],
    }));

  const byWallet: ExpenseWalletSummary[] = Array.from(walletMap.entries())
    .sort((a, b) => b[1].totalIdr - a[1].totalIdr)
    .map(([walletId, info]) => {
      const w = state.wallets.find((item) => item.id === walletId);
      return {
        walletId,
        walletName: w?.name ?? 'Dompet Lainnya / Dihapus',
        institution: w?.institution ?? 'Eksternal',
        totalIdr: info.totalIdr,
        count: info.count,
        pct: totalExpenseIdr > 0 ? (info.totalIdr / totalExpenseIdr) * 100 : 0,
      };
    });

  return {
    expenses,
    totalExpenseIdr,
    totalIncomeIdr,
    totalInvestedIdr,
    effectiveMonthlyExpenseIdr,
    effectiveMonthlyIncomeIdr,
    netCashflowIdr,
    expenseRatioPct,
    zakatAndSedekahIdr,
    byCategory,
    byWallet,
  };
}

export const INCOME_CATEGORY_PRESETS: string[] = [
  'Gaji Bulanan',
  'Usaha & Freelance',
  'Bonus & THR',
  'Bagi Hasil / Dividen',
  'Sewa & Aset Produktif',
  'Hadiah & Hibah',
  'Lainnya',
];

export function getDefaultIncomeMonth(state: FinanceAppState): string {
  const incomeMonths = state.transactions
    .filter((t) => t.type === 'income' && t.date.length >= 7)
    .map((t) => t.date.slice(0, 7))
    .sort((a, b) => b.localeCompare(a));
  if (incomeMonths.length > 0) return incomeMonths[0];
  const anyMonths = getAvailableExpenseMonths(state);
  return anyMonths[0] ?? 'all';
}

export function calculateIncomeSummary(state: FinanceAppState, monthKey: string | 'all') {
  const matchesPeriod = (dateStr: string) =>
    monthKey === 'all' ? true : dateStr.startsWith(monthKey);

  const totals = calculatePortfolioTotals(state);
  const hasSavingsData = totals.hasSavingsData;

  const rawIncomes = state.transactions
    .filter((t) => t.type === 'income' && matchesPeriod(t.date))
    .sort((a, b) => b.date.localeCompare(a.date));

  // Enforce strict 0 income when no tabungan/wallet balance exists
  const incomes = hasSavingsData ? rawIncomes : [];

  const expenses = state.transactions.filter((t) => t.type === 'expense' && matchesPeriod(t.date));
  const investments = state.transactions.filter(
    (t) => t.type === 'buy_investment' && matchesPeriod(t.date)
  );
  const sales = state.transactions.filter(
    (t) => t.type === 'sell_investment' && matchesPeriod(t.date)
  );

  const totalIncomeIdr = incomes.reduce((sum, t) => sum + txAmountToIDR(t, state.market), 0);
  const totalExpenseIdr = expenses.reduce((sum, t) => sum + txAmountToIDR(t, state.market), 0);
  const totalInvestedIdr = investments.reduce(
    (sum, t) => sum + txAmountToIDR(t, state.market),
    0
  );
  const totalRealizedSellIdr = sales.reduce(
    (sum, t) => sum + txAmountToIDR(t, state.market),
    0
  );

  const distinctIncomeMonths = new Set(
    incomes.map((i) => i.date.slice(0, 7)).filter((m) => m.length === 7)
  );
  const distinctExpenseMonths = new Set(
    expenses.map((e) => e.date.slice(0, 7)).filter((m) => m.length === 7)
  );

  const effectiveMonthlyIncomeIdr =
    monthKey === 'all'
      ? totalIncomeIdr / Math.max(1, distinctIncomeMonths.size)
      : totalIncomeIdr;
  const effectiveMonthlyExpenseIdr =
    monthKey === 'all'
      ? totalExpenseIdr / Math.max(1, distinctExpenseMonths.size)
      : totalExpenseIdr;

  const netSurplusIdr = totalIncomeIdr - totalExpenseIdr;
  const savingsRatePct =
    totalIncomeIdr > 0 ? ((totalIncomeIdr - totalExpenseIdr) / totalIncomeIdr) * 100 : 0;
  const monthlyPassiveYieldIdr = totals.totalAnnualYieldIdr / 12;
  const zakatPenghasilanEstimateIdr = totalIncomeIdr * 0.025;
  const recommendedDca30PctIdr = Math.round(effectiveMonthlyIncomeIdr * 0.3);

  const categoryMap = new Map<string, { totalIdr: number; count: number }>();
  const walletMap = new Map<string, { totalIdr: number; count: number }>();

  for (const tx of incomes) {
    const idr = txAmountToIDR(tx, state.market);
    const cat = tx.category.trim() || 'Lainnya';

    const prevCat = categoryMap.get(cat) ?? { totalIdr: 0, count: 0 };
    categoryMap.set(cat, { totalIdr: prevCat.totalIdr + idr, count: prevCat.count + 1 });

    const prevWal = walletMap.get(tx.walletId) ?? { totalIdr: 0, count: 0 };
    walletMap.set(tx.walletId, { totalIdr: prevWal.totalIdr + idr, count: prevWal.count + 1 });
  }

  const byCategory: ExpenseCategorySummary[] = Array.from(categoryMap.entries())
    .sort((a, b) => b[1].totalIdr - a[1].totalIdr)
    .map(([category, info], idx) => ({
      category,
      totalIdr: info.totalIdr,
      count: info.count,
      pct: totalIncomeIdr > 0 ? (info.totalIdr / totalIncomeIdr) * 100 : 0,
      color: EXPENSE_COLOR_PALETTE[idx % EXPENSE_COLOR_PALETTE.length],
    }));

  const byWallet: ExpenseWalletSummary[] = Array.from(walletMap.entries())
    .sort((a, b) => b[1].totalIdr - a[1].totalIdr)
    .map(([walletId, info]) => {
      const w = state.wallets.find((item) => item.id === walletId);
      return {
        walletId,
        walletName: w?.name ?? 'Dompet Lainnya / Dihapus',
        institution: w?.institution ?? 'Eksternal',
        totalIdr: info.totalIdr,
        count: info.count,
        pct: totalIncomeIdr > 0 ? (info.totalIdr / totalIncomeIdr) * 100 : 0,
      };
    });

  return {
    hasSavingsData,
    incomes,
    totalIncomeIdr,
    totalExpenseIdr,
    totalInvestedIdr,
    totalRealizedSellIdr,
    effectiveMonthlyIncomeIdr,
    effectiveMonthlyExpenseIdr,
    netSurplusIdr,
    savingsRatePct,
    monthlyPassiveYieldIdr,
    zakatPenghasilanEstimateIdr,
    recommendedDca30PctIdr,
    byCategory,
    byWallet,
  };
}

const DEFAULT_CUSTOM_ALLOCATION_TEMPLATE: Record<AssetClass, number> = {
  saham_idx: 22,
  saham_us: 18,
  valas: 5,
  etf: 20,
  rdpu: 10,
  rdpo: 5,
  rdpt: 5,
  sukuk: 5,
  emas: 5,
  e_emas: 5,
};

export function isDefaultCustomAllocation(alloc: Record<AssetClass, number>): boolean {
  return ASSET_CLASS_LIST.every(
    (ac) => Math.round(alloc[ac.id] ?? 0) === DEFAULT_CUSTOM_ALLOCATION_TEMPLATE[ac.id]
  );
}

export function buildHoldingsAllocationSnapshot(state: FinanceAppState) {
  const totals = calculatePortfolioTotals(state);
  const allocationPct = {} as Record<AssetClass, number>;
  const exactPct = {} as Record<AssetClass, number>;
  const assetClassCagr = {} as Record<AssetClass, number>;
  const tickersByClass = {} as Record<AssetClass, string[]>;
  const heldClasses: AssetClass[] = [];

  for (const ac of ASSET_CLASS_LIST) {
    const classHoldings = state.holdings.filter((h) => h.assetClass === ac.id);
    tickersByClass[ac.id] = classHoldings.map((h) => h.ticker);

    const val = totals.byAssetClass[ac.id].valueIdr;
    if (totals.byAssetClass[ac.id].count > 0) {
      heldClasses.push(ac.id);
    }

    const rawPct =
      totals.totalInvestmentValueIdr > 0 ? (val / totals.totalInvestmentValueIdr) * 100 : 0;
    exactPct[ac.id] = rawPct;
    allocationPct[ac.id] = Math.floor(rawPct);

    if (val > 0 && classHoldings.length > 0) {
      let weightedCagrSum = 0;
      for (const h of classHoldings) {
        const m = getHoldingMetrics(h, state.market, state.transactions);
        const itemCagr = h.historicalCagr ?? h.expectedCagr;
        weightedCagrSum += m.marketValueIdr * itemCagr;
      }
      assetClassCagr[ac.id] = Number((weightedCagrSum / val).toFixed(1));
    } else if (classHoldings.length > 0) {
      const avg =
        classHoldings.reduce((sum, h) => sum + (h.historicalCagr ?? h.expectedCagr), 0) /
        classHoldings.length;
      assetClassCagr[ac.id] = Number(avg.toFixed(1));
    } else {
      assetClassCagr[ac.id] = ac.defaultCagr;
    }
  }

  // Largest remainder rounding so integer weights sum cleanly to 100%
  if (totals.totalInvestmentValueIdr > 0) {
    const floorSum = ASSET_CLASS_LIST.reduce((s, ac) => s + allocationPct[ac.id], 0);
    let remainder = Math.max(0, 100 - floorSum);
    const byFraction = [...ASSET_CLASS_LIST].sort(
      (a, b) =>
        exactPct[b.id] - Math.floor(exactPct[b.id]) - (exactPct[a.id] - Math.floor(exactPct[a.id]))
    );
    for (const ac of byFraction) {
      if (remainder <= 0) break;
      if (exactPct[ac.id] > 0) {
        allocationPct[ac.id] += 1;
        remainder -= 1;
      }
    }
  }

  return {
    allocationPct,
    exactPct,
    assetClassCagr,
    tickersByClass,
    heldClasses,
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

  const effectiveAlloc =
    state.holdings.length > 0 &&
    totals.totalInvestmentValueIdr > 0 &&
    isDefaultCustomAllocation(config.customAllocationPct)
      ? buildHoldingsAllocationSnapshot(state).allocationPct
      : config.customAllocationPct;

  let pctTotal = 0;
  let weighted = 0;
  for (const ac of ASSET_CLASS_LIST) {
    const w = effectiveAlloc[ac.id] ?? 0;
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
  const portfolioDividendYieldPct = totals.portfolioWeightedDividendYieldPct;
  const dripBonusPct = (config.dripEnabled ?? true) ? portfolioDividendYieldPct : 0;
  const effectiveNetCagrPct = Math.max(-5, weightedCagrPct + dripBonusPct - config.feeAndTaxDragPct);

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
    portfolioDividendYieldPct,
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

function getSptAssetCategoryLabel(assetClass: AssetClass): string {
  switch (assetClass) {
    case 'saham_idx':
    case 'saham_us':
    case 'etf':
      return '031 - Saham / ETF';
    case 'rdpu':
    case 'rdpo':
    case 'rdpt':
      return '036 - Reksa Dana';
    case 'sukuk':
      return '034 - Obligasi / Sukuk';
    case 'emas':
    case 'e_emas':
      return '051 - Logam Mulia';
    case 'valas':
      return '012 - Tabungan / Valas';
  }
}

export function calculateDjpTaxSummary(
  state: FinanceAppState,
  overrideSettings?: Partial<TaxSettings>
): DjpTaxSummary {
  const settings: TaxSettings = {
    taxYear: state.taxSettings?.taxYear ?? new Date().getFullYear(),
    sahamIdDividendReinvested: state.taxSettings?.sahamIdDividendReinvested ?? true,
    pph17RatePct: state.taxSettings?.pph17RatePct ?? 15,
    usWithholdingCreditIdr: state.taxSettings?.usWithholdingCreditIdr ?? 0,
    goldHasNpwp: state.taxSettings?.goldHasNpwp ?? true,
    ...overrideSettings,
  };

  const yearPrefix = String(settings.taxYear);
  const yearTxs = state.transactions.filter((t) => t.date.startsWith(yearPrefix));
  const totals = calculatePortfolioTotals(state);

  const resolveTxAssetClass = (tx: TransactionRecord): AssetClass | undefined => {
    if (tx.assetClass && ASSET_CLASS_MAP[tx.assetClass]) return tx.assetClass;
    if (tx.holdingId) {
      const found = state.holdings.find((h) => h.id === tx.holdingId);
      if (found) return found.assetClass;
    }
    if (tx.ticker) {
      const found = state.holdings.find(
        (h) => h.ticker.toUpperCase() === tx.ticker?.toUpperCase()
      );
      if (found) return found.assetClass;
    }
    const cat = (tx.category || '').toLowerCase();
    if (cat.includes('sukuk')) return 'sukuk';
    if (cat.includes('saham us') || cat.includes('us')) return 'saham_us';
    if (cat.includes('etf')) return 'etf';
    if (cat.includes('saham')) return 'saham_idx';
    if (cat.includes('valas') || cat.includes('deposito')) return 'valas';
    return undefined;
  };

  const salesByClass: Record<AssetClass, number> = {
    saham_idx: 0,
    saham_us: 0,
    etf: 0,
    rdpu: 0,
    rdpo: 0,
    rdpt: 0,
    sukuk: 0,
    emas: 0,
    e_emas: 0,
    valas: 0,
  };
  const buysByClass: Record<AssetClass, number> = { ...salesByClass };
  const realizedGainByClass: Record<AssetClass, number> = { ...salesByClass };
  const divByClass: Record<AssetClass, number> = { ...salesByClass };
  const goldSellOver10MByClass: Record<'emas' | 'e_emas', number> = { emas: 0, e_emas: 0 };

  for (const tx of yearTxs) {
    const ac = resolveTxAssetClass(tx);
    if (!ac) continue;
    const idr = txAmountToIDR(tx, state.market);

    if (tx.type === 'sell_investment') {
      salesByClass[ac] += idr;
      if (typeof tx.realizedGainIdr === 'number' && Number.isFinite(tx.realizedGainIdr)) {
        realizedGainByClass[ac] += Math.max(0, tx.realizedGainIdr);
      } else if ((ac === 'saham_us' || ac === 'etf') && tx.holdingId && tx.units && tx.unitPrice) {
        const h = state.holdings.find((item) => item.id === tx.holdingId);
        if (h) {
          const mult = h.unitLabel === 'lot' ? 100 : 1;
          const nativeGain = (tx.unitPrice - h.avgBuyPrice) * tx.units * mult;
          realizedGainByClass[ac] += Math.max(
            0,
            toIDR(
              nativeGain,
              tx.currency,
              state.market.usdIdrRate,
              state.market.sgdIdrRate ?? 11900,
              state.market.sarIdrRate ?? 4250
            )
          );
        }
      }
      if ((ac === 'emas' || ac === 'e_emas') && idr > 10_000_000) {
        goldSellOver10MByClass[ac] += idr;
      }
    } else if (tx.type === 'buy_investment') {
      buysByClass[ac] += idr;
    } else if (isDividendOrYieldTransaction(tx)) {
      divByClass[ac] += idr;
    }
  }

  // Foreign tax credit PPh Ps 24 distributed proportionally across US Stock & ETF income
  const usTotalIncomeIdr =
    realizedGainByClass.saham_us +
    divByClass.saham_us +
    realizedGainByClass.etf +
    divByClass.etf;
  const pph17Rate = settings.pph17RatePct / 100;
  const usGrossTaxTotal = usTotalIncomeIdr * pph17Rate;
  const usCreditApplied = Math.min(usGrossTaxTotal, Math.max(0, settings.usWithholdingCreditIdr));

  const rows: DjpTaxRow[] = ASSET_CLASS_LIST.map((meta) => {
    const ac = meta.id;
    const sales = salesByClass[ac];
    const gain = realizedGainByClass[ac];
    const div = divByClass[ac];

    if (ac === 'saham_idx') {
      const sellFinalTax = sales * 0.001; // 0.1% PPh Final bruto
      const divTax = settings.sahamIdDividendReinvested ? 0 : div * 0.1;
      return {
        assetClass: ac,
        label: meta.shortLabel,
        taxRuleSummary: settings.sahamIdDividendReinvested
          ? '0,1% PPh Final Jual · Dividen 0% (Reinvestasi ≥3 thn)'
          : '0,1% PPh Final Jual · Dividen 10% PPh Final',
        realizedSalesIdr: sales,
        realizedGainIdr: gain,
        realizedDividendOrCouponIdr: div,
        withheldFinalTaxIdr: sellFinalTax,
        selfPaidTaxIdr: divTax,
        totalTaxIdr: sellFinalTax + divTax,
        isTaxExempt: false,
        statusNote:
          sellFinalTax > 0 && divTax > 0
            ? 'PPh jual dipotong sekuritas; dividen setor mandiri'
            : sellFinalTax > 0
              ? 'Sudah dipotong final oleh sekuritas'
              : settings.sahamIdDividendReinvested
                ? 'Dividen bebas PPh Final (UU HPP)'
                : 'Belum ada transaksi jual/dividen',
      };
    }

    if (ac === 'saham_us' || ac === 'etf') {
      const taxableBase = gain + div;
      const grossTax = taxableBase * pph17Rate;
      const share = usTotalIncomeIdr > 0 ? taxableBase / usTotalIncomeIdr : 0;
      const netTax = Math.max(0, grossTax - usCreditApplied * share);
      return {
        assetClass: ac,
        label: meta.shortLabel,
        taxRuleSummary: `PPh Ps. 17 (${settings.pph17RatePct}%) atas gain terealisasi + dividen - kredit Ps. 24`,
        realizedSalesIdr: sales,
        realizedGainIdr: gain,
        realizedDividendOrCouponIdr: div,
        withheldFinalTaxIdr: 0,
        selfPaidTaxIdr: netTax,
        totalTaxIdr: netTax,
        isTaxExempt: false,
        statusNote:
          netTax > 0
            ? 'Setor mandiri di SPT Tahunan (Unrealized = Rp 0)'
            : 'Belum terutang pajak (belum ada gain/dividen terealisasi)',
      };
    }

    if (ac === 'rdpu' || ac === 'rdpt' || ac === 'rdpo') {
      return {
        assetClass: ac,
        label: meta.shortLabel,
        taxRuleSummary: 'Bukan Objek Pajak (UU PPh Ps. 4 ayat 3)',
        realizedSalesIdr: sales,
        realizedGainIdr: gain,
        realizedDividendOrCouponIdr: div,
        withheldFinalTaxIdr: 0,
        selfPaidTaxIdr: 0,
        totalTaxIdr: 0,
        isTaxExempt: true,
        statusNote: 'Bebas Pajak · Lapor di Daftar Harta SPT',
      };
    }

    if (ac === 'sukuk') {
      const finalTax = div * 0.1; // 10% PPh Final kupon SBN/Sukuk
      return {
        assetClass: ac,
        label: meta.shortLabel,
        taxRuleSummary: '10% PPh Final atas kupon / imbal hasil',
        realizedSalesIdr: sales,
        realizedGainIdr: gain,
        realizedDividendOrCouponIdr: div,
        withheldFinalTaxIdr: finalTax,
        selfPaidTaxIdr: 0,
        totalTaxIdr: finalTax,
        isTaxExempt: false,
        statusNote:
          finalTax > 0
            ? 'Sudah dipotong final oleh kustodian/bank'
            : 'Otomatis dipotong 10% saat kupon cair',
      };
    }

    if (ac === 'emas' || ac === 'e_emas') {
      const buyRate = settings.goldHasNpwp ? 0.0025 : 0.005;
      const sellRate = settings.goldHasNpwp ? 0.015 : 0.03;
      const buyTax = buysByClass[ac] * buyRate;
      const sellTax = goldSellOver10MByClass[ac] * sellRate;
      const totalGoldTax = buyTax + sellTax;
      return {
        assetClass: ac,
        label: meta.shortLabel,
        taxRuleSummary: settings.goldHasNpwp
          ? 'PPh Ps. 22: 0,25% beli · 1,5% jual > Rp 10 Jt (NPWP)'
          : 'PPh Ps. 22: 0,5% beli · 3% jual > Rp 10 Jt (Non-NPWP)',
        realizedSalesIdr: sales,
        realizedGainIdr: gain,
        realizedDividendOrCouponIdr: 0,
        withheldFinalTaxIdr: totalGoldTax,
        selfPaidTaxIdr: 0,
        totalTaxIdr: totalGoldTax,
        isTaxExempt: false,
        statusNote:
          totalGoldTax > 0
            ? 'Sudah dipungut bukti potong Antam/BSI'
            : 'Unrealized gain Rp 0 (belum dijual)',
      };
    }

    // valas (BSI Multicurrency: USD Mudharabah kena PPh Final 20%; SGD Wadiah 0%; selisih kurs Rp 0)
    const estUsdValasYieldIdr = state.holdings
      .filter((h) => h.assetClass === 'valas' && h.currency === 'USD')
      .reduce(
        (sum, h) => sum + getHoldingMetrics(h, state.market, state.transactions).estimatedAnnualIncomeIdr,
        0
      );
    const taxableValasYield = div > 0 ? div : estUsdValasYieldIdr;
    const valasInterestTax = taxableValasYield * 0.2; // 20% PPh Final bagi hasil Mudharabah USD
    return {
      assetClass: ac,
      label: meta.shortLabel,
      taxRuleSummary: 'Selisih kurs Rp 0 · Bagi Hasil Mudharabah USD 20% PPh Final (Wadiah SGD 0%)',
      realizedSalesIdr: sales,
      realizedGainIdr: 0,
      realizedDividendOrCouponIdr: taxableValasYield,
      withheldFinalTaxIdr: valasInterestTax,
      selfPaidTaxIdr: 0,
      totalTaxIdr: valasInterestTax,
      isTaxExempt: valasInterestTax === 0,
      statusNote:
        valasInterestTax > 0
          ? div > 0
            ? 'PPh Final 20% bagi hasil USD dipotong otomatis oleh BSI'
            : 'Est. PPh Final 20% dari bagi hasil Mudharabah USD (dipotong BSI)'
          : 'Apresiasi kurs bukan objek pajak · Wadiah SGD 0%',
    };
  });

  const totalWithheldFinalIdr = rows.reduce((s, r) => s + r.withheldFinalTaxIdr, 0);
  const totalSelfPaidSptIdr = rows.reduce((s, r) => s + r.selfPaidTaxIdr, 0);
  const totalEstimatedTaxIdr = totalWithheldFinalIdr + totalSelfPaidSptIdr;

  const sptAssets: SptAssetEntry[] = [
    ...state.holdings.map((h) => {
      const m = getHoldingMetrics(h, state.market, state.transactions);
      return {
        id: h.id,
        code: h.ticker,
        name: h.name,
        sptCategory: getSptAssetCategoryLabel(h.assetClass),
        costBasisIdr: m.costBasisIdr,
        yearEndMarketValueIdr: m.marketValueIdr,
      };
    }),
    ...state.wallets
      .filter((w) => w.balance > 0)
      .map((w) => {
        const val = getWalletBalanceIDR(w, state.market);
        return {
          id: w.id,
          code: w.currency,
          name: `${w.name} (${w.institution})`,
          sptCategory: '012 - Kas & Tabungan',
          costBasisIdr: val,
          yearEndMarketValueIdr: val,
        };
      }),
  ];

  const totalSptCostBasisIdr = sptAssets.reduce((s, a) => s + a.costBasisIdr, 0);
  const totalSptMarketValueIdr = sptAssets.reduce((s, a) => s + a.yearEndMarketValueIdr, 0);

  // Zakat Maal 2,5% calculation (Nisab = 85 gram emas)
  const goldRefPrice =
    state.market.goldAntamBuybackPriceIdr || state.market.goldPricePerGramIdr || 1540000;
  const zakatMaalNisabIdr = 85 * goldRefPrice;
  const zakatMaalEligible = totals.totalNetWorthIdr >= zakatMaalNisabIdr;
  const zakatMaalAmountIdr = zakatMaalEligible ? totals.totalNetWorthIdr * 0.025 : 0;

  return {
    taxYear: settings.taxYear,
    totalEstimatedTaxIdr,
    totalWithheldFinalIdr,
    totalSelfPaidSptIdr,
    rows,
    sptAssets,
    totalSptCostBasisIdr,
    totalSptMarketValueIdr,
    zakatMaalNisabIdr,
    zakatMaalEligible,
    zakatMaalAmountIdr,
  };
}

export const PLAN_MILESTONE_YEARS = [1, 3, 5, 10, 17, 20] as const;

export function formatPlanCompactIDR(amount: number): string {
  const sign = amount < 0 ? '-' : '';
  const abs = Math.abs(amount);
  if (abs >= 1_000_000_000_000) {
    return `${sign}Rp ${(abs / 1_000_000_000_000).toLocaleString('id-ID', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 3,
    })} T`;
  }
  if (abs >= 1_000_000_000) {
    return `${sign}Rp ${(abs / 1_000_000_000).toLocaleString('id-ID', {
      minimumFractionDigits: 3,
      maximumFractionDigits: 3,
    })} Miliar`;
  }
  if (abs >= 1_000_000) {
    return `${sign}Rp ${(abs / 1_000_000).toLocaleString('id-ID', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })} Juta`;
  }
  if (abs >= 1_000) {
    return `${sign}Rp ${(abs / 1_000).toLocaleString('id-ID', {
      maximumFractionDigits: 0,
    })} Rb`;
  }
  return formatIDR(amount);
}

export function getActiveMonthlyDepositForYear(
  baseMonthlyIdr: number,
  stepUpBiennialPct: number,
  activePlanYear: number
): number {
  const safeBase = Math.max(0, baseMonthlyIdr);
  const g = Math.max(0, stepUpBiennialPct) / 100;
  const k = Math.max(0, Math.floor((Math.max(1, activePlanYear) - 1) / 2));
  return Math.round(safeBase * Math.pow(1 + g, k));
}

export function fvBiennialMonthly(
  pmt: number,
  annualReturnPct: number,
  biennialStepUpPct: number,
  years: number
): number {
  const safePmt = Math.max(0, pmt);
  const t = Math.max(0, Math.floor(years));
  if (safePmt === 0 || t === 0) return 0;

  const rAnn = annualReturnPct / 100;
  const g = Math.max(0, biennialStepUpPct) / 100;
  const k = Math.floor(t / 2);
  const rem = t % 2;

  if (Math.abs(rAnn) < 1e-9) {
    return principalBiennialMonthly(safePmt, biennialStepUpPct, t);
  }

  const rm = rAnn / 12;
  const onePlusRm12 = Math.pow(1 + rm, 12);
  const rEff = onePlusRm12 - 1;
  const annEq = safePmt * ((onePlusRm12 - 1) / rm);

  const q = (1 + g) / Math.pow(1 + rEff, 2);
  const geom = Math.abs(q - 1) < 1e-7 ? k : (Math.pow(q, k) - 1) / (q - 1);
  const fullBlocks =
    k > 0 ? annEq * (2 + rEff) * Math.pow(1 + rEff, t - 2) * geom : 0;
  const oddYr = rem === 1 ? annEq * Math.pow(1 + g, k) : 0;

  return fullBlocks + oddYr;
}

export function principalBiennialMonthly(
  pmt: number,
  biennialStepUpPct: number,
  years: number
): number {
  const safePmt = Math.max(0, pmt);
  const t = Math.max(0, Math.floor(years));
  if (safePmt === 0 || t === 0) return 0;

  const g = Math.max(0, biennialStepUpPct) / 100;
  const k = Math.floor(t / 2);
  const rem = t % 2;

  const fullBlocksYears =
    k > 0 ? (Math.abs(g) < 1e-9 ? 2 * k : 2 * ((Math.pow(1 + g, k) - 1) / g)) : 0;
  const oddYear = rem === 1 ? Math.pow(1 + g, k) : 0;
  return safePmt * 12 * (fullBlocksYears + oddYear);
}

export interface InvestmentPlanItemResult {
  item: InvestmentPlanItem;
  activeMonthlyDepositIdr: number;
  realizedThisMonthIdr: number;
  isCompletedThisMonth: boolean;
  progressPct: number;
  milestonesNominal: Record<number, number>;
  milestonesReal: Record<number, number>;
}

export interface InvestmentPlanSimulationSummary {
  monthKey: string;
  year1MonthlyTotalIdr: number;
  activeMonthlyTotalIdr: number;
  realizedThisMonthIdr: number;
  realizedPct: number;
  completedCount: number;
  totalItemsCount: number;
  itemResults: InvestmentPlanItemResult[];
  totalsNominal: Record<number, number>;
  totalsReal: Record<number, number>;
  totalsPrincipal: Record<number, number>;
  totalsCompoundingGain: Record<number, number>;
}

export function calculateInvestmentPlanSummary(
  plan: InvestmentPlanConfig,
  transactions: TransactionRecord[],
  market: MarketAssumptions,
  monthKey = new Date().toISOString().slice(0, 7)
): InvestmentPlanSimulationSummary {
  const infl = Math.max(0, plan.inflationPct) / 100;
  const totalsNominal: Record<number, number> = {};
  const totalsReal: Record<number, number> = {};
  const totalsPrincipal: Record<number, number> = {};
  const totalsCompoundingGain: Record<number, number> = {};

  for (const yr of PLAN_MILESTONE_YEARS) {
    totalsNominal[yr] = 0;
    totalsReal[yr] = 0;
    totalsPrincipal[yr] = 0;
    totalsCompoundingGain[yr] = 0;
  }

  let year1MonthlyTotalIdr = 0;
  let activeMonthlyTotalIdr = 0;
  let realizedThisMonthIdr = 0;
  let completedCount = 0;

  const monthlyPlanTxs = transactions.filter((tx) => {
    if (!tx.date.startsWith(monthKey)) return false;
    return (
      tx.type === 'buy_investment' ||
      (tx.type === 'expense' && tx.category.trim().toLowerCase() === 'pembelian investasi')
    );
  });

  const itemResults: InvestmentPlanItemResult[] = plan.items.map((item) => {
    year1MonthlyTotalIdr += item.monthlyAmountIdr;
    const activeMonthlyDepositIdr = getActiveMonthlyDepositForYear(
      item.monthlyAmountIdr,
      plan.stepUpBiennialPct,
      plan.activePlanYear
    );
    activeMonthlyTotalIdr += activeMonthlyDepositIdr;

    const itemRealized = monthlyPlanTxs
      .filter((tx) => {
        const noteTag = `[rencana:${item.id.toLowerCase()}]`;
        if (tx.note.toLowerCase().includes(noteTag)) return true;
        if (tx.category.trim().toLowerCase() === 'pembelian investasi') {
          const txTicker = (tx.ticker || '').toUpperCase();
          if (txTicker && txTicker === item.ticker.toUpperCase()) return true;
          if (tx.note.toLowerCase().includes(item.name.toLowerCase())) return true;
        }
        return false;
      })
      .reduce((sum, tx) => sum + txAmountToIDR(tx, market), 0);

    const cappedOrActual = itemRealized;
    realizedThisMonthIdr += cappedOrActual;
    const isCompletedThisMonth =
      activeMonthlyDepositIdr > 0 && cappedOrActual >= activeMonthlyDepositIdr * 0.98;
    if (isCompletedThisMonth) completedCount += 1;

    const progressPct =
      activeMonthlyDepositIdr > 0
        ? Math.min(100, (cappedOrActual / activeMonthlyDepositIdr) * 100)
        : 0;

    const milestonesNominal: Record<number, number> = {};
    const milestonesReal: Record<number, number> = {};

    for (const yr of PLAN_MILESTONE_YEARS) {
      const nom = fvBiennialMonthly(
        item.monthlyAmountIdr,
        item.assumedCagrPct,
        plan.stepUpBiennialPct,
        yr
      );
      const real = nom / Math.pow(1 + infl, yr);
      const princ = principalBiennialMonthly(
        item.monthlyAmountIdr,
        plan.stepUpBiennialPct,
        yr
      );
      milestonesNominal[yr] = nom;
      milestonesReal[yr] = real;

      totalsNominal[yr] += nom;
      totalsReal[yr] += real;
      totalsPrincipal[yr] += princ;
    }

    return {
      item,
      activeMonthlyDepositIdr,
      realizedThisMonthIdr: cappedOrActual,
      isCompletedThisMonth,
      progressPct,
      milestonesNominal,
      milestonesReal,
    };
  });

  for (const yr of PLAN_MILESTONE_YEARS) {
    totalsCompoundingGain[yr] = Math.max(0, totalsNominal[yr] - totalsPrincipal[yr]);
  }

  const realizedPct =
    activeMonthlyTotalIdr > 0
      ? Math.min(100, (realizedThisMonthIdr / activeMonthlyTotalIdr) * 100)
      : 0;

  return {
    monthKey,
    year1MonthlyTotalIdr,
    activeMonthlyTotalIdr,
    realizedThisMonthIdr,
    realizedPct,
    completedCount,
    totalItemsCount: plan.items.length,
    itemResults,
    totalsNominal,
    totalsReal,
    totalsPrincipal,
    totalsCompoundingGain,
  };
}

export const PLAN_DROPDOWN_YEARS = Array.from({ length: 25 }, (_, i) => i + 1);

export interface PlanSpecificYearItem {
  item: InvestmentPlanItem;
  activeMonthlyDepositIdr: number;
  principalIdr: number;
  nominalIdr: number;
  realIdr: number;
  gainIdr: number;
  sharePct: number;
}

export interface PlanSpecificYearDetail {
  year: number;
  calendarYear: number;
  totalActiveMonthlyIdr: number;
  totalPrincipalIdr: number;
  totalNominalIdr: number;
  totalRealIdr: number;
  totalGainIdr: number;
  totalGainPct: number;
  items: PlanSpecificYearItem[];
}

export interface PlanSequentialYearRow {
  year: number;
  calendarYear: number;
  activeMonthlyIdr: number;
  principalIdr: number;
  nominalIdr: number;
  realIdr: number;
  gainIdr: number;
  gainPct: number;
}

export function calculatePlanYearDetails(
  plan: InvestmentPlanConfig,
  year: number,
  baseCalendarYear = new Date().getFullYear()
): PlanSpecificYearDetail {
  const safeYear = Math.max(1, Math.min(50, Math.floor(year)));
  const infl = Math.max(0, plan.inflationPct) / 100;
  const calendarYear = baseCalendarYear + safeYear;

  let totalActiveMonthlyIdr = 0;
  let totalPrincipalIdr = 0;
  let totalNominalIdr = 0;

  const preItems = plan.items.map((item) => {
    const activeMonthlyDepositIdr = getActiveMonthlyDepositForYear(
      item.monthlyAmountIdr,
      plan.stepUpBiennialPct,
      safeYear
    );
    const principalIdr = principalBiennialMonthly(
      item.monthlyAmountIdr,
      plan.stepUpBiennialPct,
      safeYear
    );
    const nominalIdr = fvBiennialMonthly(
      item.monthlyAmountIdr,
      item.assumedCagrPct,
      plan.stepUpBiennialPct,
      safeYear
    );
    const realIdr = nominalIdr / Math.pow(1 + infl, safeYear);
    const gainIdr = Math.max(0, nominalIdr - principalIdr);

    totalActiveMonthlyIdr += activeMonthlyDepositIdr;
    totalPrincipalIdr += principalIdr;
    totalNominalIdr += nominalIdr;

    return {
      item,
      activeMonthlyDepositIdr,
      principalIdr,
      nominalIdr,
      realIdr,
      gainIdr,
    };
  });

  const totalRealIdr = totalNominalIdr / Math.pow(1 + infl, safeYear);
  const totalGainIdr = Math.max(0, totalNominalIdr - totalPrincipalIdr);
  const totalGainPct = totalPrincipalIdr > 0 ? (totalGainIdr / totalPrincipalIdr) * 100 : 0;

  const items: PlanSpecificYearItem[] = preItems.map((pi) => ({
    ...pi,
    sharePct: totalNominalIdr > 0 ? (pi.nominalIdr / totalNominalIdr) * 100 : 0,
  }));

  return {
    year: safeYear,
    calendarYear,
    totalActiveMonthlyIdr,
    totalPrincipalIdr,
    totalNominalIdr,
    totalRealIdr,
    totalGainIdr,
    totalGainPct,
    items,
  };
}

export function calculatePlanSequentialYears(
  plan: InvestmentPlanConfig,
  maxYears = 20,
  baseCalendarYear = new Date().getFullYear()
): PlanSequentialYearRow[] {
  const rows: PlanSequentialYearRow[] = [];
  for (let yr = 1; yr <= maxYears; yr++) {
    const detail = calculatePlanYearDetails(plan, yr, baseCalendarYear);
    rows.push({
      year: yr,
      calendarYear: detail.calendarYear,
      activeMonthlyIdr: detail.totalActiveMonthlyIdr,
      principalIdr: detail.totalPrincipalIdr,
      nominalIdr: detail.totalNominalIdr,
      realIdr: detail.totalRealIdr,
      gainIdr: detail.totalGainIdr,
      gainPct: detail.totalGainPct,
    });
  }
  return rows;
}


