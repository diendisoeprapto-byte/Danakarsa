export type AssetClass =
  | 'saham_idx'
  | 'saham_us'
  | 'etf'
  | 'rdpu'
  | 'rdpo'
  | 'rdpt'
  | 'sukuk'
  | 'emas'
  | 'e_emas'
  | 'valas';

export type CurrencyCode = 'IDR' | 'USD' | 'SGD' | 'SAR';

export type WalletType = 'bank' | 'rdn' | 'ewallet' | 'emergency' | 'usd_cash';

export interface WalletAccount {
  id: string;
  name: string;
  type: WalletType;
  currency: CurrencyCode;
  balance: number;
  institution: string;
}

export interface InvestmentHolding {
  id: string;
  ticker: string;
  name: string;
  assetClass: AssetClass;
  currency: CurrencyCode;
  units: number;
  unitLabel: 'lembar' | 'lot' | 'unit' | 'gram' | 'share';
  avgBuyPrice: number;
  currentPrice: number;
  expectedCagr: number; // annual % e.g., 11.5
  dividendYield: number; // annual % e.g., 3.2
  historicalCagr?: number; // 3-5y historical market CAGR %
  firstPurchasedAt?: string; // YYYY-MM-DD for holding duration & actual CAGR
  updatedAt: string;
  googleSymbol?: string;
  dayChange?: number;
  dayChangePct?: number;
  priceSource?: string;
  sourceUrl?: string;
  lastSyncedAt?: string;
  maturityDate?: string;
  couponRate?: number;
  availableUnits?: number;
  blockedUnits?: number;
  blockedNote?: string;
}

export type TransactionType =
  | 'income'
  | 'expense'
  | 'buy_investment'
  | 'sell_investment'
  | 'transfer';

export interface TransactionRecord {
  id: string;
  date: string; // YYYY-MM-DD
  type: TransactionType;
  amount: number; // total amount in tx currency
  currency: CurrencyCode;
  walletId: string;
  targetWalletId?: string;
  category: string;
  holdingId?: string;
  ticker?: string;
  assetClass?: AssetClass;
  units?: number;
  unitPrice?: number;
  realizedGainIdr?: number;
  note: string;
}

export interface AssetFormSubmitPayload {
  mode: 'existing' | 'new_purchase';
  actionType?: 'add_position' | 'edit_holding';
  holdingId?: string;
  assetClass: AssetClass;
  ticker: string;
  name: string;
  currency: CurrencyCode;
  units: number;
  unitLabel: InvestmentHolding['unitLabel'];
  avgBuyPrice: number;
  currentPrice: number;
  expectedCagr: number;
  dividendYield: number;
  historicalCagr?: number;
  firstPurchasedAt?: string;
  walletId?: string;
  note?: string;
  googleSymbol?: string;
  sourceUrl?: string;
  availableUnits?: number;
  blockedUnits?: number;
  blockedNote?: string;
  recordAsExpense?: boolean;
}

export interface MarketAssumptions {
  usdIdrRate: number;
  sgdIdrRate: number;
  sarIdrRate: number;
  bsiUsdBuyRateIdr?: number;
  bsiUsdSellRateIdr?: number;
  bsiSgdBuyRateIdr?: number;
  bsiSgdSellRateIdr?: number;
  bsiFxManualOverride?: boolean;
  goldAntamBuybackPriceIdr: number;
  goldAntamRetailPriceIdr: number;
  eGoldBsiBuybackPriceIdr: number;
  eGoldBsiRetailPriceIdr: number;
  goldPricePerGramIdr: number;
  lastSyncedAt?: string;
  autoSyncEnabled?: boolean;
  fxSource?: string;
  fxSyncedAt?: string;
}

export interface TaxSettings {
  taxYear: number;
  sahamIdDividendReinvested: boolean; // UU HPP / PMK 18/2021 (>=3 thn -> 0% PPh Final)
  pph17RatePct: 5 | 15 | 25 | 30 | 35; // PPh Ps 17 bracket for US stocks & ETFs
  usWithholdingCreditIdr: number; // Kredit Pajak Luar Negeri PPh Ps 24
  goldHasNpwp: boolean; // 0.25% NPWP vs 0.5% non-NPWP for PPh Ps 22
}

export interface ProjectionConfig {
  years: number; // 5 to 50
  monthlyContributionIdr: number;
  annualStepUpPct: number; // e.g. 5% increase per year
  inflationPct: number; // e.g. 3.5%
  feeAndTaxDragPct: number; // e.g. 0.5%
  useCurrentPortfolio: boolean;
  customInitialCapitalIdr: number;
  monthlyExpenseBaseIdr: number;
  safeWithdrawalRatePct: number; // e.g. 4.0%
  simulationMode: 'portfolio' | 'custom_allocation';
  dripEnabled?: boolean; // Reinvestasi Dividen (DRIP)
  assetClassCagr: Record<AssetClass, number>;
  customAllocationPct: Record<AssetClass, number>;
}

export interface InvestmentPlanItem {
  id: string;
  code: string;
  name: string;
  platform: string;
  categoryLabel: string;
  assetClass: AssetClass;
  ticker: string;
  productFullName: string;
  currency: CurrencyCode;
  unitLabel: InvestmentHolding['unitLabel'];
  monthlyAmountIdr: number;
  assumedCagrPct: number;
  defaultDividendYieldPct: number;
}

export interface InvestmentPlanConfig {
  stepUpBiennialPct: number;
  inflationPct: number;
  activePlanYear: number;
  items: InvestmentPlanItem[];
}

export interface FinanceAppState {
  wallets: WalletAccount[];
  holdings: InvestmentHolding[];
  transactions: TransactionRecord[];
  market: MarketAssumptions;
  projection: ProjectionConfig;
  taxSettings?: TaxSettings;
  investmentPlan?: InvestmentPlanConfig;
}

export interface ProjectionYearPoint {
  year: number;
  calendarYear: number;
  nominalBase: number;
  nominalConservative: number;
  nominalOptimistic: number;
  realBase: number;
  totalPrincipal: number;
  compoundingGains: number;
  annualContribution: number;
  passiveMonthlyNominal: number;
  passiveMonthlyReal: number;
  fireTargetNominal: number;
  fireProgressPct: number;
}

export interface ProjectionSummary {
  points: ProjectionYearPoint[];
  initialCapital: number;
  weightedCagrPct: number;
  portfolioDividendYieldPct: number;
  effectiveNetCagrPct: number;
  finalNominalBase: number;
  finalRealBase: number;
  finalConservative: number;
  finalOptimistic: number;
  totalPrincipal: number;
  totalCompoundingGains: number;
  multiplierOnPrincipal: number;
  fireTargetToday: number;
  fireYearReached: number | null;
}

export interface AssetClassMeta {
  id: AssetClass;
  label: string;
  shortLabel: string;
  group: 'Saham & ETF' | 'Reksa Dana & Sukuk' | 'Emas' | 'Valas';
  defaultCagr: number;
  defaultUnitLabel: InvestmentHolding['unitLabel'];
  defaultCurrency: CurrencyCode;
  color: string;
  description: string;
}

export interface DjpTaxRow {
  assetClass: AssetClass;
  label: string;
  taxRuleSummary: string;
  realizedSalesIdr: number;
  realizedGainIdr: number;
  realizedDividendOrCouponIdr: number;
  withheldFinalTaxIdr: number; // Sudah Dipotong Otomatis (Final / Bukti Potong)
  selfPaidTaxIdr: number; // Kurang Bayar Mandiri (Setor SPT Tahunan)
  totalTaxIdr: number;
  isTaxExempt: boolean;
  statusNote: string;
}

export interface SptAssetEntry {
  id: string;
  code: string;
  name: string;
  sptCategory: string;
  costBasisIdr: number;
  yearEndMarketValueIdr: number;
}

export interface DjpTaxSummary {
  taxYear: number;
  totalEstimatedTaxIdr: number;
  totalWithheldFinalIdr: number;
  totalSelfPaidSptIdr: number;
  rows: DjpTaxRow[];
  sptAssets: SptAssetEntry[];
  totalSptCostBasisIdr: number;
  totalSptMarketValueIdr: number;
  zakatMaalNisabIdr: number; // Setara 85g emas Antam
  zakatMaalEligible: boolean;
  zakatMaalAmountIdr: number; // 2.5% dari harta bersih jika >= nisab
}
