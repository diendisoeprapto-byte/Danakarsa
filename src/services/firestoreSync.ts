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
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { DEFAULT_FINANCE_STATE } from '../data/defaultState';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  AssetClass,
  AssetFormSubmitPayload,
  CurrencyCode,
  FinanceAppState,
  InvestmentHolding,
  MarketAssumptions,
  ProjectionConfig,
  TransactionRecord,
  WalletAccount,
} from '../types/finance';
import type { TransactionSubmitPayload } from '../components/TransactionModal';

const ASSET_CLASSES: AssetClass[] = [
  'saham_idx',
  'saham_us',
  'etf',
  'rdpu',
  'rdpo',
  'rdpt',
  'emas',
  'e_emas',
  'valas',
];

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
  const clean: Record<string, unknown> = {
    usdIdrRate: clampNum(market.usdIdrRate, 1, 1_000_000, DEFAULT_FINANCE_STATE.market.usdIdrRate),
    sgdIdrRate: clampNum(
      market.sgdIdrRate ?? 11900,
      1,
      1_000_000,
      DEFAULT_FINANCE_STATE.market.sgdIdrRate ?? 11900
    ),
    sarIdrRate: clampNum(
      market.sarIdrRate ?? 4250,
      1,
      1_000_000,
      DEFAULT_FINANCE_STATE.market.sarIdrRate ?? 4250
    ),
    goldPricePerGramIdr: clampNum(
      market.goldPricePerGramIdr,
      1,
      100_000_000,
      DEFAULT_FINANCE_STATE.market.goldPricePerGramIdr
    ),
    autoSyncEnabled: market.autoSyncEnabled ?? true,
  };
  if (typeof market.lastSyncedAt === 'string' && market.lastSyncedAt.trim()) {
    clean.lastSyncedAt = clampStr(market.lastSyncedAt, 40);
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

function buildWalletWritePayload(
  uid: string,
  w: Omit<WalletAccount, 'id'>,
  includeCreatedAt: boolean
): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    ownerId: uid,
    name: clampStr(w.name, 80, 'Dompet'),
    type: w.type,
    currency: w.currency === 'USD' ? 'USD' : 'IDR',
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
    currency: h.currency === 'USD' ? 'USD' : 'IDR',
    units: clampNum(h.units, 0, 100_000_000_000, 0),
    unitLabel: h.unitLabel,
    avgBuyPrice: clampNum(h.avgBuyPrice, 0, 10_000_000_000, 0),
    currentPrice: clampNum(h.currentPrice, 0, 10_000_000_000, 0),
    expectedCagr: clampNum(h.expectedCagr, -100, 200, 8),
    dividendYield: clampNum(h.dividendYield, 0, 100, 0),
    priceUpdatedDate: clampStr(h.updatedAt, 20, new Date().toISOString().slice(0, 10)),
    updatedAt: serverTimestamp(),
  };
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
    currency: tx.currency === 'USD' ? 'USD' : 'IDR',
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
  return payload;
}

export async function ensureUserDocument(user: User): Promise<void> {
  const uid = sanitizeId(user.uid, 'user');
  const userRef = doc(db, 'users', uid);
  const configRef = doc(db, 'users', uid, 'config', 'main');

  try {
    const [userSnap, configSnap] = await Promise.all([getDoc(userRef), getDoc(configRef)]);
    const email = clampStr(user.email, 254, `${uid}@example.com`);
    const displayName = clampStr(user.displayName || user.email?.split('@')[0], 100, 'Pengguna');
    const photoUrl = user.photoURL ? clampStr(user.photoURL, 500) : undefined;

    if (!userSnap.exists() || !configSnap.exists()) {
      const batch = writeBatch(db);
      if (!userSnap.exists()) {
        const userPayload: Record<string, unknown> = {
          uid,
          email,
          displayName,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        if (photoUrl) userPayload.photoUrl = photoUrl;
        batch.set(userRef, userPayload);
      }
      if (!configSnap.exists()) {
        batch.set(configRef, {
          ownerId: uid,
          seeded: false,
          market: sanitizeMarket(DEFAULT_FINANCE_STATE.market),
          projection: sanitizeProjection(DEFAULT_FINANCE_STATE.projection),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      return;
    }

    const existingUser = userSnap.data();
    const needsProfileUpdate =
      existingUser.email !== email ||
      existingUser.displayName !== displayName ||
      (photoUrl ?? null) !== (existingUser.photoUrl ?? null);

    if (needsProfileUpdate) {
      const updates: Record<string, unknown> = {
        email,
        displayName,
        updatedAt: serverTimestamp(),
      };
      if (photoUrl) updates.photoUrl = photoUrl;
      await updateDoc(userRef, updates);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
  }
}

export interface CloudSyncCallbacks {
  onConfig: (data: {
    market: MarketAssumptions;
    projection: ProjectionConfig;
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
      callbacks.onConfig({
        seeded: Boolean(d.seeded),
        market: {
          ...DEFAULT_FINANCE_STATE.market,
          ...(d.market ?? {}),
        },
        projection: {
          ...DEFAULT_FINANCE_STATE.projection,
          ...(d.projection ?? {}),
          assetClassCagr: {
            ...DEFAULT_FINANCE_STATE.projection.assetClassCagr,
            ...(d.projection?.assetClassCagr ?? {}),
          },
          customAllocationPct: {
            ...DEFAULT_FINANCE_STATE.projection.customAllocationPct,
            ...(d.projection?.customAllocationPct ?? {}),
          },
        },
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
          avgBuyPrice: Number(d.avgBuyPrice ?? 0),
          currentPrice: Number(d.currentPrice ?? 0),
          expectedCagr: Number(d.expectedCagr ?? 0),
          dividendYield: Number(d.dividendYield ?? 0),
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
  const starterWallets = DEFAULT_FINANCE_STATE.wallets.slice(0, 2); // 2 docs
  const starterHoldings = [
    DEFAULT_FINANCE_STATE.holdings[0], // BBCA (IDX)
    DEFAULT_FINANCE_STATE.holdings[2], // AAPL (US)
    DEFAULT_FINANCE_STATE.holdings[3], // VOO (ETF)
    DEFAULT_FINANCE_STATE.holdings[5], // SMMF (RDPU)
    DEFAULT_FINANCE_STATE.holdings[9], // E-EMAS
  ]; // 5 docs
  const starterTxs = DEFAULT_FINANCE_STATE.transactions.slice(0, 2); // 2 docs (+1 config = 10 docs)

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
    const safeWallets = (nextState.wallets.length > 0
      ? nextState.wallets
      : [
          {
            id: 'w-main',
            name: 'Rekening Utama',
            type: 'bank' as const,
            currency: 'IDR' as const,
            balance: 0,
            institution: 'Bank Pribadi',
          },
        ]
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
  goldHoldingsToSync?: InvestmentHolding[]
): Promise<void> {
  const safeUid = sanitizeId(uid, 'user');
  const path = `users/${safeUid}/config/main`;
  const today = new Date().toISOString().slice(0, 10);
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'users', safeUid, 'config', 'main'), {
      market: sanitizeMarket(market),
      updatedAt: serverTimestamp(),
    });
    if (goldHoldingsToSync && goldHoldingsToSync.length > 0) {
      for (const h of goldHoldingsToSync) {
        if (h.assetClass === 'emas' || h.assetClass === 'e_emas') {
          batch.update(doc(db, 'users', safeUid, 'holdings', sanitizeId(h.id, 'h')), {
            currentPrice: clampNum(market.goldPricePerGramIdr, 0, 10_000_000_000, h.currentPrice),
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
    await updateDoc(doc(db, 'users', safeUid, 'config', 'main'), {
      projection: sanitizeProjection(projection),
      updatedAt: serverTimestamp(),
    });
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
    priceSource: string;
    sourceUrl: string;
    lastSyncedAt: string;
    priceUpdatedDate: string;
  }>
): Promise<void> {
  const safeUid = sanitizeId(uid, 'user');
  const path = `users/${safeUid}/holdings`;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'users', safeUid, 'config', 'main'), {
      market: sanitizeMarket(nextMarket),
      updatedAt: serverTimestamp(),
    });

    for (const h of updatedHoldings) {
      const updates: Record<string, unknown> = {
        currentPrice: clampNum(h.currentPrice, 0, 10_000_000_000, 0),
        priceUpdatedDate: clampStr(h.priceUpdatedDate, 20),
        googleSymbol: clampStr(h.googleSymbol, 40),
        dayChange: Number.isFinite(h.dayChange) ? h.dayChange : 0,
        dayChangePct: Number.isFinite(h.dayChangePct) ? h.dayChangePct : 0,
        priceSource: clampStr(h.priceSource, 60),
        sourceUrl: clampStr(h.sourceUrl, 300),
        lastSyncedAt: clampStr(h.lastSyncedAt, 40),
        updatedAt: serverTimestamp(),
      };
      batch.update(doc(db, 'users', safeUid, 'holdings', sanitizeId(h.id, 'h')), updates);
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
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
    const rate = currentState.market.usdIdrRate || 16250;

    const computeNewWalletBalance = (
      wallet: WalletAccount,
      delta: number,
      txCurrency: CurrencyCode
    ): number => {
      let converted = delta;
      if (wallet.currency !== txCurrency) {
        converted = txCurrency === 'USD' ? delta * rate : delta / rate;
      }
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
          const totalUnits = existingHolding.units + addUnits;
          const weightedAvg =
            totalUnits > 0
              ? (existingHolding.units * existingHolding.avgBuyPrice + addUnits * buyPrice) /
                totalUnits
              : buyPrice;
          batch.update(
            doc(db, 'users', safeUid, 'holdings', sanitizeId(existingHolding.id, 'h')),
            {
              units: totalUnits,
              avgBuyPrice: weightedAvg,
              currentPrice: buyPrice,
              priceUpdatedDate: payload.date,
              updatedAt: serverTimestamp(),
            }
          );
        }
      } else if (payload.newTicker && payload.assetClass) {
        const newHoldingId = `h-${Date.now()}`;
        batch.set(
          doc(db, 'users', safeUid, 'holdings', newHoldingId),
          buildHoldingWritePayload(
            safeUid,
            {
              ticker: payload.newTicker,
              name: payload.newName || payload.newTicker,
              assetClass: payload.assetClass,
              currency: payload.currency,
              units: addUnits,
              unitLabel: payload.unitLabel ?? 'unit',
              avgBuyPrice: buyPrice,
              currentPrice: buyPrice,
              expectedCagr: payload.expectedCagr ?? 9.0,
              dividendYield: payload.dividendYield ?? 0,
              updatedAt: payload.date,
              googleSymbol: payload.googleSymbol,
              priceSource: payload.googleSymbol ? 'Google Finance' : 'Manual',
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
        const remaining = Math.max(0, existingHolding.units - sellUnits);
        const holdingRef = doc(db, 'users', safeUid, 'holdings', sanitizeId(existingHolding.id, 'h'));
        if (remaining <= 0.00001) {
          batch.delete(holdingRef);
        } else {
          batch.update(holdingRef, {
            units: remaining,
            currentPrice: sellPrice,
            priceUpdatedDate: payload.date,
            updatedAt: serverTimestamp(),
          });
        }
      }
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
      ticker:
        payload.newTicker ??
        currentState.holdings.find((h) => h.id === payload.holdingId)?.ticker,
      assetClass: payload.assetClass,
      units: payload.units,
      unitPrice: payload.unitPrice,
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
      (h) => (payload.holdingId && h.id === payload.holdingId) || h.ticker.toUpperCase() === payload.ticker.toUpperCase()
    );

    if (payload.mode === 'existing') {
      if (existingHolding) {
        const totalUnits = existingHolding.units + payload.units;
        const weightedAvg =
          totalUnits > 0
            ? (existingHolding.units * existingHolding.avgBuyPrice + payload.units * payload.avgBuyPrice) / totalUnits
            : payload.avgBuyPrice;

        batch.update(doc(db, 'users', safeUid, 'holdings', sanitizeId(existingHolding.id, 'h')), {
          units: totalUnits,
          avgBuyPrice: weightedAvg,
          currentPrice: payload.currentPrice,
          priceUpdatedDate: today,
          updatedAt: serverTimestamp(),
        });
      } else {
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
              units: payload.units,
              unitLabel: payload.unitLabel,
              avgBuyPrice: payload.avgBuyPrice,
              currentPrice: payload.currentPrice,
              expectedCagr: payload.expectedCagr,
              dividendYield: payload.dividendYield,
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
      const totalCostNative = payload.units * multiplier * payload.avgBuyPrice;

      if (payload.walletId) {
        const primaryWallet = currentState.wallets.find((w) => w.id === payload.walletId);
        if (primaryWallet) {
          let costIdr = totalCostNative;
          if (payload.currency === 'USD') costIdr *= usdRate;
          else if (payload.currency === 'SGD') costIdr *= sgdRate;
          else if (payload.currency === 'SAR') costIdr *= sarRate;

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
        currency: payload.currency,
        walletId: payload.walletId ?? currentState.wallets[0]?.id ?? 'w-main',
        category: `Beli ${payload.assetClass}`,
        holdingId: existingHolding?.id,
        ticker: payload.ticker,
        assetClass: payload.assetClass,
        units: payload.units,
        unitPrice: payload.avgBuyPrice,
        note: payload.note || `Beli ${payload.units} ${payload.unitLabel} ${payload.ticker}`,
      };
      batch.set(doc(db, 'users', safeUid, 'transactions', txId), buildTransactionWritePayload(safeUid, txRecord));

      // Update or create holding
      if (existingHolding) {
        const totalUnits = existingHolding.units + payload.units;
        const weightedAvg =
          totalUnits > 0
            ? (existingHolding.units * existingHolding.avgBuyPrice + payload.units * payload.avgBuyPrice) / totalUnits
            : payload.avgBuyPrice;

        batch.update(doc(db, 'users', safeUid, 'holdings', sanitizeId(existingHolding.id, 'h')), {
          units: totalUnits,
          avgBuyPrice: weightedAvg,
          currentPrice: payload.currentPrice,
          priceUpdatedDate: today,
          updatedAt: serverTimestamp(),
        });
      } else {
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
              units: payload.units,
              unitLabel: payload.unitLabel,
              avgBuyPrice: payload.avgBuyPrice,
              currentPrice: payload.currentPrice,
              expectedCagr: payload.expectedCagr,
              dividendYield: payload.dividendYield,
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

