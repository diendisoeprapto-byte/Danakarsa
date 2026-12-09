import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { DEFAULT_FINANCE_STATE, DEFAULT_INVESTMENT_PLAN, DEFAULT_STANDARD_WALLETS } from '../data/defaultState';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  AssetClass,
  AssetFormSubmitPayload,
  CurrencyCode,
  FinanceAppState,
  InvestmentHolding,
  InvestmentPlanConfig,
  InvestmentPlanItem,
  MarketAssumptions,
  ProjectionConfig,
  TaxSettings,
  TransactionRecord,
  WalletAccount,
} from '../types/finance';
import type { TransactionSubmitPayload } from '../components/TransactionModal';
import {
  deriveBsiFxRates,
  getValasBalanceBreakdown,
  getValasSellRateIdr,
  resolveMutualFundUpdate,
} from '../utils/financeMath';

const ASSET_CLASSES: AssetClass[] = [
  'saham_idx',
  'saham_us',
  'valas',
  'etf',
  'rdpu',
  'rdpo',
  'rdpt',
  'sukuk',
  'emas',
  'e_emas',
];

function sanitizeCurrency(raw: unknown): CurrencyCode {
  if (raw === 'USD' || raw === 'SGD' || raw === 'SAR') return raw;
  return 'IDR';
}

function sanitizeId(raw: string, prefix = 'doc'): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 128);
  return cleaned.length >= 1 ? cleaned : `${prefix}-${Date.now()}`;
}

function clampStr(raw: unknown, maxLen: number, fallback = ''): string {
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.trim().slice(0, maxLen);
  return trimmed.length > 0 ? trimmed : fallback;
}

function clampNum(raw: unknown, min: number, max: number, fallback: number): number {
  const n = typeof raw === 'number' ? raw : Number(raw);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function sanitizeAssetMap(
  input: Record<AssetClass, number> | undefined,
  defaults: Record<AssetClass, number>,
  min: number,
  max: number
): Record<AssetClass, number> {
  const out = {} as Record<AssetClass, number>;
  for (const ac of ASSET_CLASSES) {
    out[ac] = clampNum(input?.[ac], min, max, defaults[ac]);
  }
  return out;
}

function sanitizeMarket(market: MarketAssumptions): Record<string, unknown> {
  const usdIdrRate = clampNum(
    market.usdIdrRate,
    1,
    1_000_000,
    DEFAULT_FINANCE_STATE.market.usdIdrRate
  );
  const sgdIdrRate = clampNum(
    market.sgdIdrRate ?? 11900,
    1,
    1_000_000,
    DEFAULT_FINANCE_STATE.market.sgdIdrRate
  );
  const sarIdrRate = clampNum(
    market.sarIdrRate ?? 4250,
    1,
    1_000_000,
    DEFAULT_FINANCE_STATE.market.sarIdrRate
  );
  const derivedBsi = deriveBsiFxRates(usdIdrRate, sgdIdrRate);
  const clean: Record<string, unknown> = {
    usdIdrRate,
    sgdIdrRate,
    sarIdrRate,
    bsiUsdBuyRateIdr: clampNum(
      market.bsiUsdBuyRateIdr ?? derivedBsi.bsiUsdBuyRateIdr,
      1,
      1_000_000,
      derivedBsi.bsiUsdBuyRateIdr
    ),
    bsiUsdSellRateIdr: clampNum(
      market.bsiUsdSellRateIdr ?? derivedBsi.bsiUsdSellRateIdr,
      1,
      1_000_000,
      derivedBsi.bsiUsdSellRateIdr
    ),
    bsiSgdBuyRateIdr: clampNum(
      market.bsiSgdBuyRateIdr ?? derivedBsi.bsiSgdBuyRateIdr,
      1,
      1_000_000,
      derivedBsi.bsiSgdBuyRateIdr
    ),
    bsiSgdSellRateIdr: clampNum(
      market.bsiSgdSellRateIdr ?? derivedBsi.bsiSgdSellRateIdr,
      1,
      1_000_000,
      derivedBsi.bsiSgdSellRateIdr
    ),
    bsiFxManualOverride: Boolean(market.bsiFxManualOverride ?? false),
    goldAntamBuybackPriceIdr: clampNum(
      market.goldAntamBuybackPriceIdr ?? DEFAULT_FINANCE_STATE.market.goldAntamBuybackPriceIdr,
      1,
      100_000_000,
      DEFAULT_FINANCE_STATE.market.goldAntamBuybackPriceIdr
    ),
    goldAntamRetailPriceIdr: clampNum(
      market.goldAntamRetailPriceIdr ?? DEFAULT_FINANCE_STATE.market.goldAntamRetailPriceIdr,
      1,
      100_000_000,
      DEFAULT_FINANCE_STATE.market.goldAntamRetailPriceIdr
    ),
    eGoldBsiBuybackPriceIdr: clampNum(
      market.eGoldBsiBuybackPriceIdr ?? DEFAULT_FINANCE_STATE.market.eGoldBsiBuybackPriceIdr,
      1,
      100_000_000,
      DEFAULT_FINANCE_STATE.market.eGoldBsiBuybackPriceIdr
    ),
    eGoldBsiRetailPriceIdr: clampNum(
      market.eGoldBsiRetailPriceIdr ?? DEFAULT_FINANCE_STATE.market.eGoldBsiRetailPriceIdr,
      1,
      100_000_000,
      DEFAULT_FINANCE_STATE.market.eGoldBsiRetailPriceIdr
    ),
    goldPricePerGramIdr: clampNum(
      market.goldPricePerGramIdr,
      1,
      100_000_000,
      DEFAULT_FINANCE_STATE.market.goldPricePerGramIdr
    ),
    autoSyncEnabled: Boolean(market.autoSyncEnabled ?? true),
  };
  if (typeof market.lastSyncedAt === 'string' && market.lastSyncedAt.trim()) {
    clean.lastSyncedAt = clampStr(market.lastSyncedAt, 40);
  }
  if (typeof market.fxSource === 'string' && market.fxSource.trim()) {
    clean.fxSource = clampStr(market.fxSource, 100);
  }
  if (typeof market.fxSyncedAt === 'string' && market.fxSyncedAt.trim()) {
    clean.fxSyncedAt = clampStr(market.fxSyncedAt, 40);
  }
  return clean;
}

function sanitizeProjection(p: ProjectionConfig): Record<string, unknown> {
  return {
    years: clampNum(p.years, 1, 80, DEFAULT_FINANCE_STATE.projection.years),
    monthlyContributionIdr: clampNum(
      p.monthlyContributionIdr,
      0,
      100_000_000_000,
      DEFAULT_FINANCE_STATE.projection.monthlyContributionIdr
    ),
    annualStepUpPct: clampNum(p.annualStepUpPct, -50, 100, DEFAULT_FINANCE_STATE.projection.annualStepUpPct),
    inflationPct: clampNum(p.inflationPct, 0, 50, DEFAULT_FINANCE_STATE.projection.inflationPct),
    feeAndTaxDragPct: clampNum(
      p.feeAndTaxDragPct,
      0,
      20,
      DEFAULT_FINANCE_STATE.projection.feeAndTaxDragPct
    ),
    useCurrentPortfolio: Boolean(p.useCurrentPortfolio),
    customInitialCapitalIdr: clampNum(
      p.customInitialCapitalIdr,
      0,
      100_000_000_000_000,
      DEFAULT_FINANCE_STATE.projection.customInitialCapitalIdr
    ),
    monthlyExpenseBaseIdr: clampNum(
      p.monthlyExpenseBaseIdr,
      0,
      100_000_000_000,
      DEFAULT_FINANCE_STATE.projection.monthlyExpenseBaseIdr
    ),
    safeWithdrawalRatePct: clampNum(
      p.safeWithdrawalRatePct,
      0.5,
      25,
      DEFAULT_FINANCE_STATE.projection.safeWithdrawalRatePct
    ),
    simulationMode: p.simulationMode === 'custom_allocation' ? 'custom_allocation' : 'portfolio',
    dripEnabled: Boolean(p.dripEnabled ?? true),
    assetClassCagr: sanitizeAssetMap(
      p.assetClassCagr,
      DEFAULT_FINANCE_STATE.projection.assetClassCagr,
      -100,
      200
    ),
    customAllocationPct: sanitizeAssetMap(
      p.customAllocationPct,
      DEFAULT_FINANCE_STATE.projection.customAllocationPct,
      0,
      100
    ),
  };
}

function sanitizeTaxSettings(t?: TaxSettings): Record<string, unknown> {
  const def = DEFAULT_FINANCE_STATE.taxSettings ?? {
    taxYear: new Date().getFullYear(),
    sahamIdDividendReinvested: true,
    pph17RatePct: 15 as const,
    usWithholdingCreditIdr: 0,
    goldHasNpwp: true,
  };
  const rawRate = Number(t?.pph17RatePct ?? def.pph17RatePct);
  const pph17RatePct = [5, 15, 25, 30, 35].includes(rawRate) ? rawRate : 15;
  return {
    taxYear: clampNum(t?.taxYear, 2000, 2100, def.taxYear),
    sahamIdDividendReinvested: Boolean(t?.sahamIdDividendReinvested ?? def.sahamIdDividendReinvested),
    pph17RatePct,
    usWithholdingCreditIdr: clampNum(
      t?.usWithholdingCreditIdr,
      0,
      100_000_000_000,
      def.usWithholdingCreditIdr
    ),
    goldHasNpwp: Boolean(t?.goldHasNpwp ?? def.goldHasNpwp),
  };
}

function sanitizeInvestmentPlan(plan?: InvestmentPlanConfig): InvestmentPlanConfig {
  const def = DEFAULT_INVESTMENT_PLAN;
  const rawItems = Array.isArray(plan?.items) && plan.items.length > 0 ? plan.items : def.items;
  const cleanItems: InvestmentPlanItem[] = rawItems.slice(0, 20).map((raw, idx) => {
    const fallback = def.items[idx] ?? def.items[0];
    const ac = ASSET_CLASSES.includes(raw.assetClass) ? raw.assetClass : fallback.assetClass;
    const validUnits: InvestmentHolding['unitLabel'][] = ['lembar', 'lot', 'unit', 'gram', 'share'];
    const unitLabel = validUnits.includes(raw.unitLabel) ? raw.unitLabel : fallback.unitLabel;
    return {
      id: clampStr(raw.id, 40, fallback.id),
      code: clampStr(raw.code, 16, fallback.code),
      name: clampStr(raw.name, 120, fallback.name),
      platform: clampStr(raw.platform, 60, fallback.platform),
      categoryLabel: clampStr(raw.categoryLabel, 60, fallback.categoryLabel),
      assetClass: ac,
      ticker: clampStr(raw.ticker, 24, fallback.ticker).toUpperCase(),
      productFullName: clampStr(raw.productFullName, 140, fallback.productFullName),
      currency: sanitizeCurrency(raw.currency),
      unitLabel,
      monthlyAmountIdr: clampNum(raw.monthlyAmountIdr, 0, 100_000_000_000, fallback.monthlyAmountIdr),
      assumedCagrPct: clampNum(raw.assumedCagrPct, -100, 200, fallback.assumedCagrPct),
      defaultDividendYieldPct: clampNum(
        raw.defaultDividendYieldPct,
        0,
        100,
        fallback.defaultDividendYieldPct
      ),
    };
  });
  return {
    stepUpBiennialPct: clampNum(plan?.stepUpBiennialPct, 0, 100, def.stepUpBiennialPct),
    inflationPct: clampNum(plan?.inflationPct, 0, 50, def.inflationPct),
    activePlanYear: Math.round(clampNum(plan?.activePlanYear, 1, 50, def.activePlanYear)),
    items: cleanItems,
  };
}

function buildWalletWritePayload(
  uid: string,
  w: Omit<WalletAccount, 'id'>,
  includeCreatedAt: boolean
): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    ownerId: uid,
    name: clampStr(w.name, 80, 'Dompet'),
    type: w.type,
    currency: sanitizeCurrency(w.currency),
    balance: clampNum(w.balance, 0, 100_000_000_000_000, 0),
    institution: clampStr(w.institution, 80, ''),
    updatedAt: serverTimestamp(),
  };
  if (includeCreatedAt) {
    payload.createdAt = serverTimestamp();
  }
  return payload;
}

function buildHoldingWritePayload(
  uid: string,
  h: Omit<InvestmentHolding, 'id'>,
  includeCreatedAt: boolean
): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    ownerId: uid,
    ticker: clampStr(h.ticker, 24, 'ASET').toUpperCase(),
    name: clampStr(h.name, 120, h.ticker || 'Aset Investasi'),
    assetClass: ASSET_CLASSES.includes(h.assetClass) ? h.assetClass : 'saham_idx',
    currency: sanitizeCurrency(h.currency),
    units: clampNum(h.units, 0, 100_000_000_000, 0),
    unitLabel: h.unitLabel,
    avgBuyPrice: clampNum(h.avgBuyPrice, 0, 10_000_000_000, 0),
    currentPrice: clampNum(h.currentPrice, 0, 10_000_000_000, 0),
    expectedCagr: clampNum(h.expectedCagr, -100, 200, 8),
    dividendYield: clampNum(h.dividendYield, 0, 100, 0),
    priceUpdatedDate: clampStr(h.updatedAt, 20, new Date().toISOString().slice(0, 10)),
    updatedAt: serverTimestamp(),
  };
  if (typeof h.availableUnits === 'number' && Number.isFinite(h.availableUnits)) {
    payload.availableUnits = clampNum(h.availableUnits, 0, 100_000_000_000, 0);
  }
  if (typeof h.blockedUnits === 'number' && Number.isFinite(h.blockedUnits)) {
    payload.blockedUnits = clampNum(h.blockedUnits, 0, 100_000_000_000, 0);
  }
  if (typeof h.blockedNote === 'string' && h.blockedNote.trim()) {
    payload.blockedNote = clampStr(h.blockedNote, 200);
  }
  if (typeof h.historicalCagr === 'number' && Number.isFinite(h.historicalCagr)) {
    payload.historicalCagr = clampNum(h.historicalCagr, -100, 200, h.expectedCagr);
  }
  if (typeof h.firstPurchasedAt === 'string' && h.firstPurchasedAt.trim()) {
    payload.firstPurchasedAt = clampStr(h.firstPurchasedAt, 20);
  }
  if (typeof h.couponRate === 'number' && Number.isFinite(h.couponRate)) {
    payload.couponRate = clampNum(h.couponRate, 0, 100, 0);
  }
  if (typeof h.maturityDate === 'string' && h.maturityDate.trim()) {
    payload.maturityDate = clampStr(h.maturityDate, 20);
  }
  if (typeof h.googleSymbol === 'string' && h.googleSymbol.trim()) {
    payload.googleSymbol = clampStr(h.googleSymbol, 40);
  }
  if (typeof h.dayChange === 'number' && Number.isFinite(h.dayChange)) {
    payload.dayChange = h.dayChange;
  }
  if (typeof h.dayChangePct === 'number' && Number.isFinite(h.dayChangePct)) {
    payload.dayChangePct = h.dayChangePct;
  }
  if (typeof h.priceSource === 'string' && h.priceSource.trim()) {
    payload.priceSource = clampStr(h.priceSource, 60);
  }
  if (typeof h.sourceUrl === 'string' && h.sourceUrl.trim()) {
    payload.sourceUrl = clampStr(h.sourceUrl, 300);
  }
  if (typeof h.lastSyncedAt === 'string' && h.lastSyncedAt.trim()) {
    payload.lastSyncedAt = clampStr(h.lastSyncedAt, 40);
  }
  if (includeCreatedAt) {
    payload.createdAt = serverTimestamp();
  }
  return payload;
}

function buildTransactionWritePayload(
  uid: string,
  tx: Omit<TransactionRecord, 'id'>
): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    ownerId: uid,
    date: clampStr(tx.date, 20, new Date().toISOString().slice(0, 10)),
    type: tx.type,
    amount: clampNum(tx.amount, 0.0001, 100_000_000_000_000, 1),
    currency: sanitizeCurrency(tx.currency),
    walletId: sanitizeId(tx.walletId, 'w'),
    category: clampStr(tx.category, 80, 'Transaksi'),
    note: clampStr(tx.note, 300, ''),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (tx.targetWalletId) {
    payload.targetWalletId = sanitizeId(tx.targetWalletId, 'w');
  }
  if (tx.holdingId) {
    payload.holdingId = sanitizeId(tx.holdingId, 'h');
  }
  if (tx.ticker) {
    payload.ticker = clampStr(tx.ticker, 24);
  }
  if (tx.assetClass && ASSET_CLASSES.includes(tx.assetClass)) {
    payload.assetClass = tx.assetClass;
  }
  if (typeof tx.units === 'number' && Number.isFinite(tx.units) && tx.units >= 0) {
    payload.units = tx.units;
  }
  if (typeof tx.unitPrice === 'number' && Number.isFinite(tx.unitPrice) && tx.unitPrice >= 0) {
    payload.unitPrice = tx.unitPrice;
  }
  if (typeof tx.realizedGainIdr === 'number' && Number.isFinite(tx.realizedGainIdr)) {
    payload.realizedGainIdr = tx.realizedGainIdr;
  }
  return payload;
}

export async function ensureUserDocument(user: User): Promise<void> {
  const uid = sanitizeId(user.uid, 'user');
  const userRef = doc(db, 'users', uid);
  const configRef = doc(db, 'users', uid, 'config', 'main');

  let userSnap;
  let configSnap;
  try {
    [userSnap, configSnap] = await Promise.all([getDoc(userRef), getDoc(configRef)]);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `users/${uid}`);
  }

  const email = clampStr(user.email, 254, `${uid}@example.com`);
  const displayName = clampStr(user.displayName || user.email?.split('@')[0], 100, 'Pengguna');
  const photoUrl = user.photoURL ? clampStr(user.photoURL, 500) : undefined;

  if (!userSnap.exists()) {
    try {
      const userPayload: Record<string, unknown> = {
        uid,
        email,
        displayName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (photoUrl) userPayload.photoUrl = photoUrl;
      await setDoc(userRef, userPayload);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `users/${uid}`);
    }
  } else {
    const existingUser = userSnap.data();
    const needsProfileUpdate =
      existingUser.email !== email ||
      existingUser.displayName !== displayName ||
      (photoUrl ?? null) !== (existingUser.photoUrl ?? null);

    if (needsProfileUpdate) {
      try {
        const updates: Record<string, unknown> = {
          email,
          displayName,
          updatedAt: serverTimestamp(),
        };
        if (photoUrl) updates.photoUrl = photoUrl;
        await updateDoc(userRef, updates);
      } catch (profileErr) {
        console.warn('Profil Firestore tidak diperbarui:', profileErr);
      }
    }
  }

  if (!configSnap.exists()) {
    try {
      await setDoc(configRef, {
        ownerId: uid,
        seeded: false,
        market: sanitizeMarket(DEFAULT_FINANCE_STATE.market),
        projection: sanitizeProjection(DEFAULT_FINANCE_STATE.projection),
        taxSettings: sanitizeTaxSettings(DEFAULT_FINANCE_STATE.taxSettings),
        investmentPlan: sanitizeInvestmentPlan(DEFAULT_INVESTMENT_PLAN),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `users/${uid}/config/main`);
    }
  }
}

export interface CloudSyncCallbacks {
  onConfig: (data: {
    market: MarketAssumptions;
    projection: ProjectionConfig;
    taxSettings: TaxSettings;
    investmentPlan: InvestmentPlanConfig;
    seeded: boolean;
  }) => void;
  onWallets: (wallets: WalletAccount[]) => void;
  onHoldings: (holdings: InvestmentHolding[]) => void;
  onTransactions: (transactions: TransactionRecord[]) => void;
  onError?: (err: unknown) => void;
}

export function subscribeUserFinanceData(uid: string, callbacks: CloudSyncCallbacks): () => void {
  const safeUid = sanitizeId(uid, 'user');

  const configPath = `users/${safeUid}/config/main`;
  const unsubConfig = onSnapshot(
    doc(db, 'users', safeUid, 'config', 'main'),
    (snap) => {
      if (!snap.exists()) return;
      const d = snap.data();
      const rawMarket = {
        ...DEFAULT_FINANCE_STATE.market,
        ...(d.market ?? {}),
      };
      const derivedBsi = deriveBsiFxRates(rawMarket.usdIdrRate, rawMarket.sgdIdrRate);
      callbacks.onConfig({
        seeded: Boolean(d.seeded),
        market: {
          ...rawMarket,
          bsiUsdBuyRateIdr: d.market?.bsiUsdBuyRateIdr ?? derivedBsi.bsiUsdBuyRateIdr,
          bsiUsdSellRateIdr: d.market?.bsiUsdSellRateIdr ?? derivedBsi.bsiUsdSellRateIdr,
          bsiSgdBuyRateIdr: d.market?.bsiSgdBuyRateIdr ?? derivedBsi.bsiSgdBuyRateIdr,
          bsiSgdSellRateIdr: d.market?.bsiSgdSellRateIdr ?? derivedBsi.bsiSgdSellRateIdr,
          bsiFxManualOverride: Boolean(d.market?.bsiFxManualOverride ?? false),
        },
        projection: {
          ...DEFAULT_FINANCE_STATE.projection,
          ...(d.projection ?? {}),
          dripEnabled: d.projection?.dripEnabled ?? true,
          assetClassCagr: {
            ...DEFAULT_FINANCE_STATE.projection.assetClassCagr,
            ...(d.projection?.assetClassCagr ?? {}),
          },
          customAllocationPct: {
            ...DEFAULT_FINANCE_STATE.projection.customAllocationPct,
            ...(d.projection?.customAllocationPct ?? {}),
          },
        },
        taxSettings: {
          taxYear: new Date().getFullYear(),
          sahamIdDividendReinvested: true,
          pph17RatePct: 15,
          usWithholdingCreditIdr: 0,
          goldHasNpwp: true,
          ...(d.taxSettings ?? {}),
        },
        investmentPlan: sanitizeInvestmentPlan(
          d.investmentPlan as InvestmentPlanConfig | undefined
        ),
      });
    },
    (error) => {
      if (callbacks.onError) callbacks.onError(error);
      handleFirestoreError(error, OperationType.GET, configPath);
    }
  );

  const walletsPath = `users/${safeUid}/wallets`;
  const unsubWallets = onSnapshot(
    query(collection(db, 'users', safeUid, 'wallets'), where('ownerId', '==', safeUid), limit(50)),
    (snap) => {
      const wallets: WalletAccount[] = snap.docs.map((docSnap) => {
        const d = docSnap.data();
        return {
          id: docSnap.id,
          name: String(d.name ?? 'Dompet'),
          type: d.type,
          currency: d.currency,
          balance: Number(d.balance ?? 0),
          institution: String(d.institution ?? ''),
        };
      });
      callbacks.onWallets(wallets);
    },
    (error) => {
      if (callbacks.onError) callbacks.onError(error);
      handleFirestoreError(error, OperationType.LIST, walletsPath);
    }
  );

  const holdingsPath = `users/${safeUid}/holdings`;
  const unsubHoldings = onSnapshot(
    query(collection(db, 'users', safeUid, 'holdings'), where('ownerId', '==', safeUid), limit(100)),
    (snap) => {
      const holdings: InvestmentHolding[] = snap.docs.map((docSnap) => {
        const d = docSnap.data();
        return {
          id: docSnap.id,
          ticker: String(d.ticker ?? ''),
          name: String(d.name ?? ''),
          assetClass: d.assetClass,
          currency: d.currency,
          units: Number(d.units ?? 0),
          unitLabel: d.unitLabel,
          availableUnits: typeof d.availableUnits === 'number' ? Number(d.availableUnits) : undefined,
          blockedUnits: typeof d.blockedUnits === 'number' ? Number(d.blockedUnits) : undefined,
          blockedNote: typeof d.blockedNote === 'string' ? d.blockedNote : undefined,
          avgBuyPrice: Number(d.avgBuyPrice ?? 0),
          currentPrice: Number(d.currentPrice ?? 0),
          expectedCagr: Number(d.expectedCagr ?? 0),
          dividendYield: Number(d.dividendYield ?? 0),
          historicalCagr: typeof d.historicalCagr === 'number' ? d.historicalCagr : undefined,
          firstPurchasedAt: typeof d.firstPurchasedAt === 'string' ? d.firstPurchasedAt : undefined,
          couponRate: typeof d.couponRate === 'number' ? d.couponRate : undefined,
          maturityDate: typeof d.maturityDate === 'string' ? d.maturityDate : undefined,
          updatedAt: String(d.priceUpdatedDate ?? new Date().toISOString().slice(0, 10)),
          googleSymbol: typeof d.googleSymbol === 'string' ? d.googleSymbol : undefined,
          dayChange: typeof d.dayChange === 'number' ? d.dayChange : undefined,
          dayChangePct: typeof d.dayChangePct === 'number' ? d.dayChangePct : undefined,
          priceSource: typeof d.priceSource === 'string' ? d.priceSource : undefined,
          sourceUrl: typeof d.sourceUrl === 'string' ? d.sourceUrl : undefined,
          lastSyncedAt: typeof d.lastSyncedAt === 'string' ? d.lastSyncedAt : undefined,
        };
      });
      callbacks.onHoldings(holdings);
    },
    (error) => {
      if (callbacks.onError) callbacks.onError(error);
      handleFirestoreError(error, OperationType.LIST, holdingsPath);
    }
  );

  const txPath = `users/${safeUid}/transactions`;
  const unsubTx = onSnapshot(
    query(
      collection(db, 'users', safeUid, 'transactions'),
      where('ownerId', '==', safeUid),
      limit(150)
    ),
    (snap) => {
      const transactions: TransactionRecord[] = snap.docs
        .map((docSnap) => {
          const d = docSnap.data();
          return {
            id: docSnap.id,
            date: String(d.date ?? ''),
            type: d.type,
            amount: Number(d.amount ?? 0),
            currency: d.currency,
            walletId: String(d.walletId ?? ''),
            targetWalletId: typeof d.targetWalletId === 'string' ? d.targetWalletId : undefined,
            category: String(d.category ?? ''),
            holdingId: typeof d.holdingId === 'string' ? d.holdingId : undefined,
            ticker: typeof d.ticker === 'string' ? d.ticker : undefined,
            assetClass: d.assetClass,
            units: typeof d.units === 'number' ? d.units : undefined,
            unitPrice: typeof d.unitPrice === 'number' ? d.unitPrice : undefined,
            realizedGainIdr: typeof d.realizedGainIdr === 'number' ? d.realizedGainIdr : undefined,
            note: String(d.note ?? ''),
          };
        })
        .sort((a, b) => b.date.localeCompare(a.date));
      callbacks.onTransactions(transactions);
    },
    (error) => {
      if (callbacks.onError) callbacks.onError(error);
      handleFirestoreError(error, OperationType.LIST, txPath);
    }
  );

  return () => {
    unsubConfig();
    unsubWallets();
    unsubHoldings();
    unsubTx();
  };
}

/**
 * Explicitly seeds a concise starter Sharia portfolio (<= 10 docs total)
 * only when user clicks the onboarding action.
 */
export async function seedStarterCloudPortfolio(uid: string): Promise<void> {
  const safeUid = sanitizeId(uid, 'user');
  const starterWallets = DEFAULT_FINANCE_STATE.wallets.slice(0, 2); // 2 docs: w-main, w-emergency
  const starterTickers = ['BBCA', 'AAPL', 'VOO', 'SSMMF', 'E-EMAS'];
  const starterHoldings = starterTickers
    .map((t) => DEFAULT_FINANCE_STATE.holdings.find((h) => h.ticker === t))
    .filter((h): h is InvestmentHolding => Boolean(h)); // 5 docs
  const starterTxs = DEFAULT_FINANCE_STATE.transactions.slice(0, 2).map((tx) => ({
    ...tx,
    walletId: starterWallets[0]?.id ?? 'w-main',
  })); // 2 docs (+1 config = 10 docs)

  try {
    const batch = writeBatch(db);
    for (const w of starterWallets) {
      batch.set(
        doc(db, 'users', safeUid, 'wallets', sanitizeId(w.id, 'w')),
        buildWalletWritePayload(safeUid, w, true)
      );
    }
    for (const h of starterHoldings) {
      batch.set(
        doc(db, 'users', safeUid, 'holdings', sanitizeId(h.id, 'h')),
        buildHoldingWritePayload(safeUid, h, true)
      );
    }
    for (const tx of starterTxs) {
      batch.set(
        doc(db, 'users', safeUid, 'transactions', sanitizeId(tx.id, 'tx')),
        buildTransactionWritePayload(safeUid, tx)
      );
    }
    batch.update(doc(db, 'users', safeUid, 'config', 'main'), {
      seeded: true,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${safeUid}`);
  }
}

export async function initializeEmptyCloudWallet(uid: string): Promise<void> {
  const safeUid = sanitizeId(uid, 'user');
  try {
    const batch = writeBatch(db);
    batch.set(
      doc(db, 'users', safeUid, 'wallets', 'w-main'),
      buildWalletWritePayload(
        safeUid,
        {
          name: 'Rekening Utama',
          type: 'bank',
          currency: 'IDR',
          balance: 0,
          institution: 'Bank Syariah',
        },
        true
      )
    );
    batch.update(doc(db, 'users', safeUid, 'config', 'main'), {
      seeded: true,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${safeUid}`);
  }
}

export async function replaceCloudPortfolioState(
  uid: string,
  nextState: FinanceAppState
): Promise<void> {
  const safeUid = sanitizeId(uid, 'user');
  try {
    const [wSnap, hSnap, tSnap] = await Promise.all([
      getDocs(query(collection(db, 'users', safeUid, 'wallets'), where('ownerId', '==', safeUid), limit(200))),
      getDocs(query(collection(db, 'users', safeUid, 'holdings'), where('ownerId', '==', safeUid), limit(200))),
      getDocs(
        query(collection(db, 'users', safeUid, 'transactions'), where('ownerId', '==', safeUid), limit(300))
      ),
    ]);

    const ops: Array<(b: ReturnType<typeof writeBatch>) => void> = [];
    for (const d of wSnap.docs) ops.push((b) => b.delete(d.ref));
    for (const d of hSnap.docs) ops.push((b) => b.delete(d.ref));
    for (const d of tSnap.docs) ops.push((b) => b.delete(d.ref));

    const walletIdMap = new Map<string, string>();
    const safeWallets = (
      nextState.wallets.length > 0 ? nextState.wallets : DEFAULT_STANDARD_WALLETS
    ).slice(0, 50);

    for (const w of safeWallets) {
      const wid = sanitizeId(w.id, 'w');
      walletIdMap.set(w.id, wid);
      ops.push((b) =>
        b.set(doc(db, 'users', safeUid, 'wallets', wid), buildWalletWritePayload(safeUid, w, true))
      );
    }

    const fallbackWalletId = walletIdMap.get(safeWallets[0].id) ?? 'w-main';

    const holdingIdMap = new Map<string, string>();
    for (const h of nextState.holdings.slice(0, 100)) {
      const hid = sanitizeId(h.id, 'h');
      holdingIdMap.set(h.id, hid);
      ops.push((b) =>
        b.set(doc(db, 'users', safeUid, 'holdings', hid), buildHoldingWritePayload(safeUid, h, true))
      );
    }

    for (const tx of nextState.transactions.slice(0, 150)) {
      const mappedWallet = walletIdMap.get(tx.walletId) ?? fallbackWalletId;
      const mappedTarget = tx.targetWalletId ? walletIdMap.get(tx.targetWalletId) : undefined;
      const mappedHolding = tx.holdingId ? holdingIdMap.get(tx.holdingId) : undefined;
      ops.push((b) =>
        b.set(
          doc(db, 'users', safeUid, 'transactions', sanitizeId(tx.id, 'tx')),
          buildTransactionWritePayload(safeUid, {
            ...tx,
            walletId: mappedWallet,
            targetWalletId: mappedTarget,
            holdingId: mappedHolding,
          })
        )
      );
    }

    ops.push((b) =>
      b.update(doc(db, 'users', safeUid, 'config', 'main'), {
        seeded: true,
        market: sanitizeMarket(nextState.market),
        projection: sanitizeProjection(nextState.projection),
        taxSettings: sanitizeTaxSettings(nextState.taxSettings),
        investmentPlan: sanitizeInvestmentPlan(nextState.investmentPlan),
        updatedAt: serverTimestamp(),
      })
    );

    // Execute in batches of 400 operations (Firestore limit is 500 per batch)
    for (let i = 0; i < ops.length; i += 400) {
      const chunk = ops.slice(i, i + 400);
      const batch = writeBatch(db);
      for (const apply of chunk) apply(batch);
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${safeUid}`);
  }
}

export async function createCloudWallet(
  uid: string,
  wallet: Omit<WalletAccount, 'id'>
): Promise<void> {
  const safeUid = sanitizeId(uid, 'user');
  const walletId = `w-${Date.now()}`;
  const path = `users/${safeUid}/wallets/${walletId}`;
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'users', safeUid, 'wallets', walletId), buildWalletWritePayload(safeUid, wallet, true));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateCloudWalletBalance(
  uid: string,
  walletId: string,
  balance: number
): Promise<void> {
  const safeUid = sanitizeId(uid, 'user');
  const safeId = sanitizeId(walletId, 'w');
  const path = `users/${safeUid}/wallets/${safeId}`;
  try {
    await updateDoc(doc(db, 'users', safeUid, 'wallets', safeId), {
      balance: clampNum(balance, 0, 100_000_000_000_000, 0),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCloudWallet(uid: string, walletId: string): Promise<void> {
  const safeUid = sanitizeId(uid, 'user');
  const safeId = sanitizeId(walletId, 'w');
  const path = `users/${safeUid}/wallets/${safeId}`;
  try {
    await deleteDoc(doc(db, 'users', safeUid, 'wallets', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function deleteCloudTransaction(uid: string, txId: string): Promise<void> {
  const safeUid = sanitizeId(uid, 'user');
  const safeId = sanitizeId(txId, 'tx');
  const path = `users/${safeUid}/transactions/${safeId}`;
  try {
    await deleteDoc(doc(db, 'users', safeUid, 'transactions', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function updateCloudTransactionMeta(
  uid: string,
  txId: string,
  category: string,
  note: string
): Promise<void> {
  const safeUid = sanitizeId(uid, 'user');
  const safeId = sanitizeId(txId, 'tx');
  const path = `users/${safeUid}/transactions/${safeId}`;
  try {
    await updateDoc(doc(db, 'users', safeUid, 'transactions', safeId), {
      category: clampStr(category, 80, 'Pengeluaran'),
      note: clampStr(note, 300, ''),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateCloudHoldingPrice(
  uid: string,
  holdingId: string,
  newPrice: number
): Promise<void> {
  const safeUid = sanitizeId(uid, 'user');
  const safeId = sanitizeId(holdingId, 'h');
  const path = `users/${safeUid}/holdings/${safeId}`;
  try {
    await updateDoc(doc(db, 'users', safeUid, 'holdings', safeId), {
      currentPrice: clampNum(newPrice, 0, 10_000_000_000, 0),
      priceSource: 'Manual',
      priceUpdatedDate: new Date().toISOString().slice(0, 10),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCloudHolding(uid: string, holdingId: string): Promise<void> {
  const safeUid = sanitizeId(uid, 'user');
  const safeId = sanitizeId(holdingId, 'h');
  const path = `users/${safeUid}/holdings/${safeId}`;
  try {
    await deleteDoc(doc(db, 'users', safeUid, 'holdings', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveCloudMarketSettings(
  uid: string,
  market: MarketAssumptions,
  holdingsToSync?: InvestmentHolding[]
): Promise<void> {
  const safeUid = sanitizeId(uid, 'user');
  const path = `users/${safeUid}/config/main`;
  const today = new Date().toISOString().slice(0, 10);
  try {
    const batch = writeBatch(db);
    batch.set(
      doc(db, 'users', safeUid, 'config', 'main'),
      {
        market: sanitizeMarket(market),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
    if (holdingsToSync && holdingsToSync.length > 0) {
      for (const h of holdingsToSync) {
        if (h.assetClass === 'emas') {
          batch.update(doc(db, 'users', safeUid, 'holdings', sanitizeId(h.id, 'h')), {
            currentPrice: clampNum(
              market.goldAntamBuybackPriceIdr || market.goldPricePerGramIdr,
              0,
              10_000_000_000,
              h.currentPrice
            ),
            priceUpdatedDate: today,
            updatedAt: serverTimestamp(),
          });
        } else if (h.assetClass === 'e_emas') {
          batch.update(doc(db, 'users', safeUid, 'holdings', sanitizeId(h.id, 'h')), {
            currentPrice: clampNum(
              market.eGoldBsiBuybackPriceIdr || market.goldPricePerGramIdr,
              0,
              10_000_000_000,
              h.currentPrice
            ),
            priceUpdatedDate: today,
            updatedAt: serverTimestamp(),
          });
        } else if (h.assetClass === 'valas') {
          const sellRate = getValasSellRateIdr(h.currency, market);
          batch.update(doc(db, 'users', safeUid, 'holdings', sanitizeId(h.id, 'h')), {
            currentPrice: clampNum(sellRate, 0, 10_000_000_000, h.currentPrice),
            priceSource: h.currency === 'SAR' ? 'Kurs Manual' : 'Kurs Cair BSI (Manual)',
            priceUpdatedDate: today,
            updatedAt: serverTimestamp(),
          });
        }
      }
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveCloudProjection(uid: string, projection: ProjectionConfig): Promise<void> {
  const safeUid = sanitizeId(uid, 'user');
  const path = `users/${safeUid}/config/main`;
  try {
    await setDoc(
      doc(db, 'users', safeUid, 'config', 'main'),
      {
        projection: sanitizeProjection(projection),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveCloudTaxSettings(uid: string, taxSettings: TaxSettings): Promise<void> {
  const safeUid = sanitizeId(uid, 'user');
  const path = `users/${safeUid}/config/main`;
  try {
    await setDoc(
      doc(db, 'users', safeUid, 'config', 'main'),
      {
        taxSettings: sanitizeTaxSettings(taxSettings),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveCloudInvestmentPlan(
  uid: string,
  investmentPlan: InvestmentPlanConfig
): Promise<void> {
  const safeUid = sanitizeId(uid, 'user');
  const path = `users/${safeUid}/config/main`;
  try {
    await setDoc(
      doc(db, 'users', safeUid, 'config', 'main'),
      {
        investmentPlan: sanitizeInvestmentPlan(investmentPlan),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function syncCloudMarketQuotes(
  uid: string,
  nextMarket: MarketAssumptions,
  updatedHoldings: Array<{
    id: string;
    currentPrice: number;
    googleSymbol: string;
    dayChange: number;
    dayChangePct: number;
    dividendYield?: number;
    historicalCagr?: number;
    priceSource: string;
    sourceUrl: string;
    lastSyncedAt: string;
    priceUpdatedDate: string;
  }>
): Promise<void> {
  const safeUid = sanitizeId(uid, 'user');
  let activePath = `users/${safeUid}/config/main`;
  try {
    await setDoc(
      doc(db, 'users', safeUid, 'config', 'main'),
      {
        market: sanitizeMarket(nextMarket),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );

    if (updatedHoldings.length > 0) {
      activePath = `users/${safeUid}/holdings`;
      const batch = writeBatch(db);
      for (const h of updatedHoldings) {
        const updates: Record<string, unknown> = {
          currentPrice: clampNum(h.currentPrice, 0, 10_000_000_000, 0),
          priceUpdatedDate: clampStr(h.priceUpdatedDate, 20, new Date().toISOString().slice(0, 10)),
          googleSymbol: clampStr(h.googleSymbol, 40),
          dayChange: Number.isFinite(h.dayChange) ? h.dayChange : 0,
          dayChangePct: Number.isFinite(h.dayChangePct) ? h.dayChangePct : 0,
          priceSource: clampStr(h.priceSource, 60),
          sourceUrl: clampStr(h.sourceUrl, 300),
          lastSyncedAt: clampStr(h.lastSyncedAt, 40),
          updatedAt: serverTimestamp(),
        };
        if (typeof h.dividendYield === 'number' && Number.isFinite(h.dividendYield)) {
          updates.dividendYield = clampNum(h.dividendYield, 0, 100, 0);
        }
        if (typeof h.historicalCagr === 'number' && Number.isFinite(h.historicalCagr)) {
          updates.historicalCagr = clampNum(h.historicalCagr, -100, 200, 0);
        }
        batch.update(doc(db, 'users', safeUid, 'holdings', sanitizeId(h.id, 'h')), updates);
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, activePath);
  }
}

export async function commitCloudTransaction(
  uid: string,
  payload: TransactionSubmitPayload,
  currentState: FinanceAppState
): Promise<void> {
  const safeUid = sanitizeId(uid, 'user');
  const txId = `tx-${Date.now()}`;
  const path = `users/${safeUid}/transactions/${txId}`;

  try {
    const batch = writeBatch(db);
    const usdRate = currentState.market.usdIdrRate || 16000;
    const sgdRate = currentState.market.sgdIdrRate || 11900;
    const sarRate = currentState.market.sarIdrRate || 4250;

    const rateForCurrency = (c: CurrencyCode): number => {
      if (c === 'USD') return usdRate;
      if (c === 'SGD') return sgdRate;
      if (c === 'SAR') return sarRate;
      return 1;
    };

    const computeNewWalletBalance = (
      wallet: WalletAccount,
      delta: number,
      txCurrency: CurrencyCode
    ): number => {
      const deltaIdr = delta * rateForCurrency(txCurrency);
      const converted = wallet.currency === txCurrency ? delta : deltaIdr / rateForCurrency(wallet.currency);
      return clampNum(wallet.balance + converted, 0, 100_000_000_000_000, 0);
    };

    const primaryWallet = currentState.wallets.find((w) => w.id === payload.walletId);
    const targetWallet = payload.targetWalletId
      ? currentState.wallets.find((w) => w.id === payload.targetWalletId)
      : undefined;

    if (payload.type === 'income' && primaryWallet) {
      batch.update(doc(db, 'users', safeUid, 'wallets', sanitizeId(primaryWallet.id, 'w')), {
        balance: computeNewWalletBalance(primaryWallet, payload.amount, payload.currency),
        updatedAt: serverTimestamp(),
      });
    } else if (payload.type === 'expense' && primaryWallet) {
      batch.update(doc(db, 'users', safeUid, 'wallets', sanitizeId(primaryWallet.id, 'w')), {
        balance: computeNewWalletBalance(primaryWallet, -payload.amount, payload.currency),
        updatedAt: serverTimestamp(),
      });
    } else if (payload.type === 'transfer' && primaryWallet && targetWallet) {
      batch.update(doc(db, 'users', safeUid, 'wallets', sanitizeId(primaryWallet.id, 'w')), {
        balance: computeNewWalletBalance(primaryWallet, -payload.amount, payload.currency),
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(db, 'users', safeUid, 'wallets', sanitizeId(targetWallet.id, 'w')), {
        balance: computeNewWalletBalance(targetWallet, payload.amount, payload.currency),
        updatedAt: serverTimestamp(),
      });
    } else if (payload.type === 'buy_investment') {
      if (payload.deductFromWallet && primaryWallet) {
        batch.update(doc(db, 'users', safeUid, 'wallets', sanitizeId(primaryWallet.id, 'w')), {
          balance: computeNewWalletBalance(primaryWallet, -payload.amount, payload.currency),
          updatedAt: serverTimestamp(),
        });
      }
      const addUnits = payload.units ?? 0;
      const buyPrice = payload.unitPrice ?? 0;

      if (payload.holdingId) {
        const existingHolding = currentState.holdings.find((h) => h.id === payload.holdingId);
        if (existingHolding) {
          const isValas = existingHolding.assetClass === 'valas';
          const prevBreakdown = getValasBalanceBreakdown(existingHolding);
          const nextAvail = isValas ? prevBreakdown.availableUnits + addUnits : existingHolding.units + addUnits;
          const totalUnits = isValas ? nextAvail + prevBreakdown.blockedUnits : existingHolding.units + addUnits;
          const prevUnits = isValas ? prevBreakdown.totalUnits : existingHolding.units;
          const weightedAvg =
            totalUnits > 0
              ? (prevUnits * existingHolding.avgBuyPrice + addUnits * buyPrice) / totalUnits
              : buyPrice;
          const updateData: Record<string, unknown> = {
            units: totalUnits,
            avgBuyPrice: weightedAvg,
            currentPrice: payload.marketPrice ?? buyPrice,
            priceUpdatedDate: payload.date,
            updatedAt: serverTimestamp(),
          };
          if (isValas) {
            updateData.availableUnits = nextAvail;
            updateData.blockedUnits = prevBreakdown.blockedUnits;
          }
          batch.update(
            doc(db, 'users', safeUid, 'holdings', sanitizeId(existingHolding.id, 'h')),
            updateData
          );
        }
      } else if (payload.newTicker && payload.assetClass) {
        const newHoldingId = `h-${Date.now()}`;
        const resolvedCurrency = payload.holdingCurrency ?? payload.currency;
        batch.set(
          doc(db, 'users', safeUid, 'holdings', newHoldingId),
          buildHoldingWritePayload(
            safeUid,
            {
              ticker: payload.newTicker,
              name: payload.newName || payload.newTicker,
              assetClass: payload.assetClass,
              currency: resolvedCurrency,
              units: addUnits,
              availableUnits: payload.assetClass === 'valas' ? addUnits : undefined,
              blockedUnits: payload.assetClass === 'valas' ? 0 : undefined,
              unitLabel: payload.unitLabel ?? 'unit',
              avgBuyPrice: buyPrice,
              currentPrice: payload.marketPrice ?? buyPrice,
              expectedCagr: payload.expectedCagr ?? 9.0,
              historicalCagr: payload.historicalCagr ?? payload.expectedCagr ?? 9.0,
              dividendYield: payload.dividendYield ?? 0,
              firstPurchasedAt: payload.date,
              updatedAt: payload.date,
              googleSymbol: payload.googleSymbol,
              priceSource: payload.googleSymbol
                ? 'Google Finance'
                : payload.assetClass === 'valas' && (resolvedCurrency === 'USD' || resolvedCurrency === 'SGD')
                  ? 'Kurs Cair BSI'
                  : 'Manual',
              sourceUrl: payload.sourceUrl,
            },
            true
          )
        );
      }
    } else if (payload.type === 'sell_investment' && payload.holdingId) {
      if (primaryWallet) {
        batch.update(doc(db, 'users', safeUid, 'wallets', sanitizeId(primaryWallet.id, 'w')), {
          balance: computeNewWalletBalance(primaryWallet, payload.amount, payload.currency),
          updatedAt: serverTimestamp(),
        });
      }
      const existingHolding = currentState.holdings.find((h) => h.id === payload.holdingId);
      if (existingHolding) {
        const sellUnits = payload.units ?? 0;
        const sellPrice = payload.unitPrice ?? 0;
        const isValas = existingHolding.assetClass === 'valas';
        const breakdown = getValasBalanceBreakdown(existingHolding);
        const nextAvail = isValas
          ? Math.max(0, breakdown.availableUnits - sellUnits)
          : Math.max(0, existingHolding.units - sellUnits);
        const remaining = isValas
          ? nextAvail + breakdown.blockedUnits
          : Math.max(0, existingHolding.units - sellUnits);
        const holdingRef = doc(db, 'users', safeUid, 'holdings', sanitizeId(existingHolding.id, 'h'));
        if (remaining <= 0.00001) {
          batch.delete(holdingRef);
        } else {
          const updateData: Record<string, unknown> = {
            units: remaining,
            currentPrice: sellPrice,
            priceUpdatedDate: payload.date,
            updatedAt: serverTimestamp(),
          };
          if (isValas) {
            updateData.availableUnits = nextAvail;
            updateData.blockedUnits = breakdown.blockedUnits;
          }
          batch.update(holdingRef, updateData);
        }
      }
    }

    const linkedHolding = payload.holdingId
      ? currentState.holdings.find((h) => h.id === payload.holdingId)
      : undefined;
    let computedRealizedGainIdr = payload.realizedGainIdr;
    if (
      payload.type === 'sell_investment' &&
      typeof computedRealizedGainIdr !== 'number' &&
      linkedHolding &&
      typeof payload.units === 'number' &&
      typeof payload.unitPrice === 'number'
    ) {
      const mult = linkedHolding.unitLabel === 'lot' ? 100 : 1;
      const gainNative = (payload.unitPrice - linkedHolding.avgBuyPrice) * payload.units * mult;
      computedRealizedGainIdr =
        linkedHolding.assetClass === 'valas'
          ? gainNative
          : gainNative * rateForCurrency(payload.currency);
    }

    const txRecord: Omit<TransactionRecord, 'id'> = {
      date: payload.date,
      type: payload.type,
      amount: payload.amount,
      currency: payload.currency,
      walletId: payload.walletId,
      targetWalletId: payload.targetWalletId,
      category: payload.category,
      holdingId: payload.holdingId,
      ticker: payload.newTicker ?? payload.ticker ?? linkedHolding?.ticker,
      assetClass: payload.assetClass ?? linkedHolding?.assetClass,
      units: payload.units,
      unitPrice: payload.unitPrice,
      realizedGainIdr: computedRealizedGainIdr,
      note: payload.note,
    };

    batch.set(doc(db, 'users', safeUid, 'transactions', txId), buildTransactionWritePayload(safeUid, txRecord));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function commitCloudAssetForm(
  uid: string,
  payload: AssetFormSubmitPayload,
  currentState: FinanceAppState
): Promise<void> {
  const safeUid = sanitizeId(uid, 'user');
  const path = `users/${safeUid}/holdings`;

  try {
    const batch = writeBatch(db);
    const today = new Date().toISOString().slice(0, 10);
    const usdRate = currentState.market.usdIdrRate || 16000;
    const sgdRate = currentState.market.sgdIdrRate || 11900;
    const sarRate = currentState.market.sarIdrRate || 4250;

    const existingHolding = currentState.holdings.find(
      (h) =>
        (payload.holdingId && h.id === payload.holdingId) ||
        (h.ticker.toUpperCase() === payload.ticker.toUpperCase() &&
          h.assetClass === payload.assetClass)
    );

    if (payload.actionType === 'edit_holding' && existingHolding) {
      const isValas = payload.assetClass === 'valas';
      const nextAvail = isValas
        ? clampNum(payload.availableUnits ?? payload.units, 0, 100_000_000_000, 0)
        : undefined;
      const nextBlocked = isValas
        ? clampNum(payload.blockedUnits ?? 0, 0, 100_000_000_000, 0)
        : undefined;
      const resolvedTotalUnits = isValas
        ? (nextAvail ?? 0) + (nextBlocked ?? 0)
        : clampNum(payload.units, 0, 100_000_000_000, existingHolding.units);

      const editUpdates: Record<string, unknown> = {
        ticker: clampStr(payload.ticker, 24, 'ASET').toUpperCase(),
        name: clampStr(payload.name, 120, payload.ticker),
        assetClass: ASSET_CLASSES.includes(payload.assetClass) ? payload.assetClass : existingHolding.assetClass,
        currency: sanitizeCurrency(payload.currency),
        units: resolvedTotalUnits,
        unitLabel: payload.unitLabel,
        avgBuyPrice: clampNum(payload.avgBuyPrice, 0, 10_000_000_000, existingHolding.avgBuyPrice),
        currentPrice: clampNum(payload.currentPrice, 0, 10_000_000_000, existingHolding.currentPrice),
        expectedCagr: clampNum(payload.expectedCagr, -100, 200, existingHolding.expectedCagr),
        historicalCagr: clampNum(
          payload.historicalCagr ?? existingHolding.historicalCagr ?? payload.expectedCagr,
          -100,
          200,
          payload.expectedCagr
        ),
        dividendYield: clampNum(payload.dividendYield, 0, 100, existingHolding.dividendYield),
        firstPurchasedAt: clampStr(payload.firstPurchasedAt || existingHolding.firstPurchasedAt || today, 20),
        priceUpdatedDate: today,
        updatedAt: serverTimestamp(),
      };
      if (isValas) {
        editUpdates.availableUnits = nextAvail;
        editUpdates.blockedUnits = nextBlocked;
        editUpdates.blockedNote = clampStr(payload.blockedNote, 200, '');
      }
      if (payload.googleSymbol) {
        editUpdates.googleSymbol = clampStr(payload.googleSymbol, 40);
      }
      if (payload.sourceUrl) {
        editUpdates.sourceUrl = clampStr(payload.sourceUrl, 300);
      }
      batch.update(
        doc(db, 'users', safeUid, 'holdings', sanitizeId(existingHolding.id, 'h')),
        editUpdates
      );
    } else if (payload.mode === 'existing') {
      if (existingHolding) {
        const isValas = payload.assetClass === 'valas' || existingHolding.assetClass === 'valas';
        const prevBreakdown = getValasBalanceBreakdown(existingHolding);
        const existingMult = existingHolding.unitLabel === 'lot' ? 100 : 1;
        const payloadMult = payload.unitLabel === 'lot' ? 100 : 1;
        const normalizedUnits = isValas
          ? payload.units
          : (payload.units * payloadMult) / existingMult;
        const addAvail = isValas ? (payload.availableUnits ?? payload.units) : normalizedUnits;
        const addBlocked = isValas ? (payload.blockedUnits ?? 0) : 0;
        const nextAvail = prevBreakdown.availableUnits + addAvail;
        const nextBlocked = prevBreakdown.blockedUnits + addBlocked;
        const addedTotal = isValas ? addAvail + addBlocked : normalizedUnits;
        const totalUnits = isValas ? nextAvail + nextBlocked : existingHolding.units + normalizedUnits;
        const prevUnits = isValas ? prevBreakdown.totalUnits : existingHolding.units;
        const weightedAvg =
          totalUnits > 0
            ? (prevUnits * existingHolding.avgBuyPrice + addedTotal * payload.avgBuyPrice) / totalUnits
            : payload.avgBuyPrice;

        const updateData: Record<string, unknown> = {
          units: totalUnits,
          avgBuyPrice: weightedAvg,
          currentPrice: payload.currentPrice,
          expectedCagr: clampNum(payload.expectedCagr, -100, 200, existingHolding.expectedCagr),
          historicalCagr: clampNum(
            payload.historicalCagr ?? existingHolding.historicalCagr ?? payload.expectedCagr,
            -100,
            200,
            payload.expectedCagr
          ),
          dividendYield: clampNum(payload.dividendYield, 0, 100, existingHolding.dividendYield),
          firstPurchasedAt: clampStr(
            existingHolding.firstPurchasedAt || payload.firstPurchasedAt || today,
            20
          ),
          priceUpdatedDate: today,
          updatedAt: serverTimestamp(),
        };
        if (isValas) {
          updateData.availableUnits = nextAvail;
          updateData.blockedUnits = nextBlocked;
          if (typeof payload.blockedNote === 'string' && payload.blockedNote.trim()) {
            updateData.blockedNote = clampStr(payload.blockedNote, 200);
          }
        }
        batch.update(doc(db, 'users', safeUid, 'holdings', sanitizeId(existingHolding.id, 'h')), updateData);
      } else {
        const isValas = payload.assetClass === 'valas';
        const avail = isValas ? (payload.availableUnits ?? payload.units) : undefined;
        const blocked = isValas ? (payload.blockedUnits ?? 0) : undefined;
        const total = isValas ? (avail ?? 0) + (blocked ?? 0) : payload.units;
        const newHoldingId = sanitizeId(payload.holdingId || `h-${Date.now()}`, 'h');
        batch.set(
          doc(db, 'users', safeUid, 'holdings', newHoldingId),
          buildHoldingWritePayload(
            safeUid,
            {
              ticker: payload.ticker,
              name: payload.name || payload.ticker,
              assetClass: payload.assetClass,
              currency: payload.currency,
              units: total,
              availableUnits: avail,
              blockedUnits: blocked,
              blockedNote: isValas ? payload.blockedNote : undefined,
              unitLabel: payload.unitLabel,
              avgBuyPrice: payload.avgBuyPrice,
              currentPrice: payload.currentPrice,
              expectedCagr: payload.expectedCagr,
              historicalCagr: payload.historicalCagr ?? payload.expectedCagr,
              dividendYield: payload.dividendYield,
              firstPurchasedAt: payload.firstPurchasedAt || today,
              updatedAt: today,
              googleSymbol: payload.googleSymbol,
              priceSource: payload.googleSymbol ? 'Google Finance' : 'Manual',
              sourceUrl: payload.sourceUrl,
            },
            true
          )
        );
      }
    } else {
      // mode === 'new_purchase'
      const multiplier = payload.unitLabel === 'lot' ? 100 : 1;
      const isValasPurchase = payload.assetClass === 'valas';
      const purchaseTotalUnits = isValasPurchase
        ? (payload.availableUnits ?? payload.units) + (payload.blockedUnits ?? 0)
        : payload.units;
      const totalCostNative = purchaseTotalUnits * multiplier * payload.avgBuyPrice;
      const txCurrency: CurrencyCode = isValasPurchase ? 'IDR' : payload.currency;

      if (payload.walletId) {
        const primaryWallet = currentState.wallets.find((w) => w.id === payload.walletId);
        if (primaryWallet) {
          let costIdr = totalCostNative;
          if (!isValasPurchase) {
            if (payload.currency === 'USD') costIdr *= usdRate;
            else if (payload.currency === 'SGD') costIdr *= sgdRate;
            else if (payload.currency === 'SAR') costIdr *= sarRate;
          }

          const walletRate =
            primaryWallet.currency === 'USD'
              ? usdRate
              : primaryWallet.currency === 'SGD'
                ? sgdRate
                : primaryWallet.currency === 'SAR'
                  ? sarRate
                  : 1;

          const deductWalletUnits = costIdr / walletRate;
          const newBal = clampNum(primaryWallet.balance - deductWalletUnits, 0, 100_000_000_000_000, 0);

          batch.update(doc(db, 'users', safeUid, 'wallets', sanitizeId(primaryWallet.id, 'w')), {
            balance: newBal,
            updatedAt: serverTimestamp(),
          });
        }
      }

      // Add transaction record
      const txId = `tx-${Date.now()}`;
      const txRecord: Omit<TransactionRecord, 'id'> = {
        date: today,
        type: 'buy_investment',
        amount: totalCostNative,
        currency: txCurrency,
        walletId: payload.walletId ?? currentState.wallets[0]?.id ?? 'w-main',
        category:
          payload.recordAsExpense !== false
            ? 'Pembelian Investasi'
            : `Beli ${payload.assetClass}`,
        holdingId: existingHolding?.id,
        ticker: payload.ticker,
        assetClass: payload.assetClass,
        units: purchaseTotalUnits,
        unitPrice: payload.avgBuyPrice,
        note:
          payload.note ||
          `Beli ${purchaseTotalUnits.toLocaleString('id-ID', { maximumFractionDigits: 4 })} ${payload.unitLabel} ${payload.ticker}`,
      };
      batch.set(doc(db, 'users', safeUid, 'transactions', txId), buildTransactionWritePayload(safeUid, txRecord));

      // Update or create holding
      if (existingHolding) {
        const isValas = payload.assetClass === 'valas' || existingHolding.assetClass === 'valas';
        const prevBreakdown = getValasBalanceBreakdown(existingHolding);
        const existingMult = existingHolding.unitLabel === 'lot' ? 100 : 1;
        const normalizedUnits = isValas
          ? purchaseTotalUnits
          : (purchaseTotalUnits * multiplier) / existingMult;
        const addAvail = isValas ? (payload.availableUnits ?? payload.units) : normalizedUnits;
        const addBlocked = isValas ? (payload.blockedUnits ?? 0) : 0;
        const nextAvail = prevBreakdown.availableUnits + addAvail;
        const nextBlocked = prevBreakdown.blockedUnits + addBlocked;
        const totalUnits = isValas ? nextAvail + nextBlocked : existingHolding.units + normalizedUnits;
        const prevUnits = isValas ? prevBreakdown.totalUnits : existingHolding.units;
        const weightedAvg =
          totalUnits > 0
            ? (prevUnits * existingHolding.avgBuyPrice + (isValas ? purchaseTotalUnits : normalizedUnits) * payload.avgBuyPrice) / totalUnits
            : payload.avgBuyPrice;

        const updateData: Record<string, unknown> = {
          units: totalUnits,
          avgBuyPrice: weightedAvg,
          currentPrice: payload.currentPrice,
          expectedCagr: clampNum(payload.expectedCagr, -100, 200, existingHolding.expectedCagr),
          historicalCagr: clampNum(
            payload.historicalCagr ?? existingHolding.historicalCagr ?? payload.expectedCagr,
            -100,
            200,
            payload.expectedCagr
          ),
          dividendYield: clampNum(payload.dividendYield, 0, 100, existingHolding.dividendYield),
          firstPurchasedAt: clampStr(
            existingHolding.firstPurchasedAt || payload.firstPurchasedAt || today,
            20
          ),
          priceUpdatedDate: today,
          updatedAt: serverTimestamp(),
        };
        if (isValas) {
          updateData.availableUnits = nextAvail;
          updateData.blockedUnits = nextBlocked;
          if (typeof payload.blockedNote === 'string' && payload.blockedNote.trim()) {
            updateData.blockedNote = clampStr(payload.blockedNote, 200);
          }
        }
        batch.update(doc(db, 'users', safeUid, 'holdings', sanitizeId(existingHolding.id, 'h')), updateData);
      } else {
        const avail = isValasPurchase ? (payload.availableUnits ?? payload.units) : undefined;
        const blocked = isValasPurchase ? (payload.blockedUnits ?? 0) : undefined;
        const newHoldingId = sanitizeId(payload.holdingId || `h-${Date.now()}`, 'h');
        batch.set(
          doc(db, 'users', safeUid, 'holdings', newHoldingId),
          buildHoldingWritePayload(
            safeUid,
            {
              ticker: payload.ticker,
              name: payload.name || payload.ticker,
              assetClass: payload.assetClass,
              currency: payload.currency,
              units: purchaseTotalUnits,
              availableUnits: avail,
              blockedUnits: blocked,
              blockedNote: isValasPurchase ? payload.blockedNote : undefined,
              unitLabel: payload.unitLabel,
              avgBuyPrice: payload.avgBuyPrice,
              currentPrice: payload.currentPrice,
              expectedCagr: payload.expectedCagr,
              historicalCagr: payload.historicalCagr ?? payload.expectedCagr,
              dividendYield: payload.dividendYield,
              firstPurchasedAt: payload.firstPurchasedAt || today,
              updatedAt: today,
              googleSymbol: payload.googleSymbol,
              priceSource: payload.googleSymbol ? 'Google Finance' : 'Manual',
              sourceUrl: payload.sourceUrl,
            },
            true
          )
        );
      }
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function syncCloudMutualFundDefaults(
  uid: string,
  holdings: InvestmentHolding[]
): Promise<number> {
  const safeUid = sanitizeId(uid, 'user');
  const today = new Date().toISOString().slice(0, 10);
  const patches: Array<{ id: string; updates: Record<string, unknown> }> = [];

  for (const h of holdings) {
    const patch = resolveMutualFundUpdate(h);
    if (!patch) continue;
    patches.push({
      id: sanitizeId(h.id, 'h'),
      updates: {
        name: clampStr(patch.name, 120, h.name),
        currentPrice: clampNum(patch.currentPrice, 0, 10_000_000_000, h.currentPrice),
        expectedCagr: clampNum(patch.expectedCagr, -100, 200, h.expectedCagr),
        historicalCagr: clampNum(patch.historicalCagr ?? patch.expectedCagr, -100, 200, h.expectedCagr),
        dividendYield: clampNum(patch.dividendYield ?? 0, 0, 100, 0),
        priceUpdatedDate: today,
        updatedAt: serverTimestamp(),
      },
    });
  }

  if (patches.length === 0) return 0;

  const path = `users/${safeUid}/holdings`;
  try {
    const batch = writeBatch(db);
    for (const item of patches) {
      batch.update(doc(db, 'users', safeUid, 'holdings', item.id), item.updates);
    }
    await batch.commit();
    return patches.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
    return 0;
  }
}


