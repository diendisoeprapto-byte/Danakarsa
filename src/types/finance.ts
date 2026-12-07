export type AssetClass =
  | 'saham_idx'
  | 'saham_us'
  | 'etf'
  | 'rdpu'
  | 'rdpo'
  | 'rdpt'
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
  updatedAt: string;
  googleSymbol?: string;
  dayChange?: number;
  dayChangePct?: number;
  priceSource?: string;
  sourceUrl?: string;
  lastSyncedAt?: string;
  maturityDate?: string;
  couponRate?: number;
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
  walletId?: string;
  note?: string;
  googleSymbol?: string;
  sourceUrl?: string;
}

export interface MarketAssumptions {
  usdIdrRate: number;
  sgdIdrRate: number;
  sarIdrRate: number;
  goldAntamBuybackPriceIdr: number;
  goldAntamRetailPriceIdr: number;
  eGoldBsiBuybackPriceIdr: number;
  eGoldBsiRetailPriceIdr: number;
  goldPricePerGramIdr: number;
  lastSyncedAt?: string;
  autoSyncEnabled?: boolean;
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
  assetClassCagr: Record<AssetClass, number>;
  customAllocationPct: Record<AssetClass, number>;
}

export interface FinanceAppState {
  wallets: WalletAccount[];
  holdings: InvestmentHolding[];
  transactions: TransactionRecord[];
  market: MarketAssumptions;
  projection: ProjectionConfig;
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
  group: 'Saham & ETF' | 'Reksa Dana' | 'Emas' | 'Valas';
  defaultCagr: number;
  defaultUnitLabel: InvestmentHolding['unitLabel'];
  defaultCurrency: CurrencyCode;
  color: string;
  description: string;
}
