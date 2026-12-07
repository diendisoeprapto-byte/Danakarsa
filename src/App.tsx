import { useCallback, useEffect, useRef, useState } from 'react';
import { onIdTokenChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { Cloud, Database, LogOut, Moon, RefreshCw, Sparkles, Sun, UploadCloud, User as UserIcon } from 'lucide-react';
import { BackupModal } from './components/BackupModal';
import { ExpensesView } from './components/ExpensesView';
import { ActiveTab, HeaderBar } from './components/HeaderBar';
import { IncomeView } from './components/IncomeView';
import { InvestmentsView } from './components/InvestmentsView';
import { LoginScreen } from './components/LoginScreen';
import { MobileBottomNav } from './components/MobileBottomNav';
import { OfflineIndicator } from './components/OfflineIndicator';
import { OverviewView } from './components/OverviewView';
import { ProjectionView } from './components/ProjectionView';
import { PWAInstallButton } from './components/PWAInstallButton';
import { TransactionModal, TransactionSubmitPayload } from './components/TransactionModal';
import { WalletView } from './components/WalletView';
import {
  DEFAULT_FINANCE_STATE,
  loadFinanceState,
  saveFinanceState,
  STORAGE_KEY,
} from './data/defaultState';
import { auth, googleProvider } from './firebase';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import {
  commitCloudAssetForm,
  commitCloudTransaction,
  createCloudWallet,
  deleteCloudHolding,
  deleteCloudTransaction,
  deleteCloudWallet,
  ensureUserDocument,
  initializeEmptyCloudWallet,
  replaceCloudPortfolioState,
  saveCloudMarketSettings,
  saveCloudProjection,
  saveCloudTaxSettings,
  seedStarterCloudPortfolio,
  subscribeUserFinanceData,
  syncCloudMarketQuotes,
  updateCloudHoldingPrice,
  updateCloudTransactionMeta,
  updateCloudWalletBalance,
} from './services/firestoreSync';
import {
  fetchBatchGoogleQuotes,
  getCachedAssetMetricsMap,
  logoutSession,
} from './services/googleFinanceClient';
import { fetchLiveForexRates, saveCachedForexRates } from './services/forexClient';
import { AssetFormModal } from './components/AssetFormModal';
import { ASSET_CLASS_MAP, toIDR } from './utils/financeMath';
import {
  AssetClass,
  AssetFormSubmitPayload,
  CurrencyCode,
  FinanceAppState,
  InvestmentHolding,
  MarketAssumptions,
  ProjectionConfig,
  TaxSettings,
  TransactionRecord,
  TransactionType,
  WalletAccount,
} from './types/finance';

const EMPTY_CLOUD_STATE: FinanceAppState = {
  wallets: [],
  holdings: [],
  transactions: [],
  market: DEFAULT_FINANCE_STATE.market,
  projection: DEFAULT_FINANCE_STATE.projection,
  taxSettings: DEFAULT_FINANCE_STATE.taxSettings,
};

export default function App() {
  const [state, setState] = useState<FinanceAppState>(() => loadFinanceState());
  const [activeTab, setActiveTab] = useState<ActiveTab>('overview');
  const isOnline = useOnlineStatus();

  // Firebase Auth state (real-time multi-device cloud sync)
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [firebaseIdToken, setFirebaseIdToken] = useState<string | null>(null);
  const [cloudLoading, setCloudLoading] = useState(false);
  const [cloudSeeded, setCloudSeeded] = useState<boolean | null>(null);
  const [holdingsLoadedFromCloud, setHoldingsLoadedFromCloud] = useState(false);
  const [cloudActionBusy, setCloudActionBusy] = useState(false);
  const [cloudError, setCloudError] = useState('');

  // Optional local single-device session (endi.gr)
  const [localAuthToken, setLocalAuthToken] = useState<string | null>(null);
  const [localAuthUser, setLocalAuthUser] = useState<string | null>(null);

  const [isDark, setIsDark] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const saved = localStorage.getItem('danakarsa_theme');
    if (saved) return saved === 'dark';
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  });

  // Google Finance live sync state
  const [isSyncingMarket, setIsSyncingMarket] = useState(false);
  const [syncError, setSyncError] = useState('');
  const stateRef = useRef(state);
  stateRef.current = state;

  // Debounce timer for projection slider saves in Cloud mode
  const projectionDebounceRef = useRef<number | null>(null);

  // Modals
  const [txModalOpen, setTxModalOpen] = useState(false);
  const [txInitialType, setTxInitialType] = useState<TransactionType>('buy_investment');
  const [txPresetAssetClass, setTxPresetAssetClass] = useState<AssetClass | undefined>(undefined);
  const [txPresetHoldingId, setTxPresetHoldingId] = useState<string | undefined>(undefined);
  const [assetModalOpen, setAssetModalOpen] = useState(false);
  const [assetPresetClass, setAssetPresetClass] = useState<AssetClass | undefined>(undefined);
  const [assetPresetHolding, setAssetPresetHolding] = useState<InvestmentHolding | undefined>(undefined);
  const [backupOpen, setBackupOpen] = useState(false);

  const isCloudMode = Boolean(firebaseUser);
  const activeApiToken = isCloudMode ? firebaseIdToken : localAuthToken;
  const isAuthenticated = Boolean(firebaseUser || localAuthToken);
  const hasLocalStoredData =
    typeof window !== 'undefined' && Boolean(localStorage.getItem(STORAGE_KEY));

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
    localStorage.setItem('danakarsa_theme', isDark ? 'dark' : 'light');
  }, [isDark]);

  // Listen to Firebase Auth ID tokens & session changes
  useEffect(() => {
    const unsubscribe = onIdTokenChanged(auth, async (user) => {
      if (user && user.emailVerified) {
        setCloudLoading(true);
        setHoldingsLoadedFromCloud(false);
        setState(EMPTY_CLOUD_STATE);
        try {
          const token = await user.getIdToken();
          setFirebaseUser(user);
          setFirebaseIdToken(token);
        } catch {
          setFirebaseUser(user);
          setFirebaseIdToken(null);
        }
      } else {
        setFirebaseUser(null);
        setFirebaseIdToken(null);
        setCloudSeeded(null);
        setHoldingsLoadedFromCloud(false);
        setCloudLoading(false);
      }
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  // Persist to localStorage ONLY when operating in local mode
  useEffect(() => {
    if (!isCloudMode && localAuthToken) {
      saveFinanceState(state);
    }
  }, [state, isCloudMode, localAuthToken]);

  // Real-time Firestore subscriptions (auth-gated)
  const cloudUid = firebaseUser?.uid ?? null;
  useEffect(() => {
    if (!authReady || !cloudUid || !firebaseUser) return;

    let active = true;
    let unsubFirestore: (() => void) | null = null;

    setCloudLoading(true);
    setHoldingsLoadedFromCloud(false);
    setCloudError('');
    setState(EMPTY_CLOUD_STATE);

    ensureUserDocument(firebaseUser)
      .then(() => {
        if (!active) return;
        unsubFirestore = subscribeUserFinanceData(cloudUid, {
          onConfig: ({ market, projection, taxSettings, seeded }) => {
            if (!active) return;
            setCloudSeeded(seeded);
            setState((prev) => ({ ...prev, market, projection, taxSettings }));
            setCloudLoading(false);
          },
          onWallets: (wallets) => {
            if (!active) return;
            setState((prev) => ({ ...prev, wallets }));
          },
          onHoldings: (holdings) => {
            if (!active) return;
            setState((prev) => ({ ...prev, holdings }));
            setHoldingsLoadedFromCloud(true);
          },
          onTransactions: (transactions) => {
            if (!active) return;
            setState((prev) => ({ ...prev, transactions }));
          },
          onError: () => {
            if (!active) return;
            setCloudLoading(false);
          },
        });
      })
      .catch((err) => {
        if (!active) return;
        setCloudLoading(false);
        setCloudError(err instanceof Error ? err.message : 'Gagal memuat sinkronisasi Cloud.');
      });

    return () => {
      active = false;
      if (unsubFirestore) unsubFirestore();
      if (projectionDebounceRef.current) {
        window.clearTimeout(projectionDebounceRef.current);
      }
    };
  }, [authReady, cloudUid, firebaseUser]);

  // One-time cleanup of any previously seeded RDN or Valas wallets in Firestore
  const cleanedValasUidRef = useRef<string | null>(null);
  useEffect(() => {
    if (!cloudUid || cloudLoading || state.wallets.length === 0) return;
    if (cleanedValasUidRef.current === cloudUid) return;
    const obsoleteWallets = state.wallets.filter(
      (w) =>
        w.id === 'w-rdn' ||
        w.id === 'w-usd' ||
        w.id === 'w-sgd' ||
        w.type === 'usd_cash' ||
        (w.type === 'rdn' && w.name === 'RDN Investasi')
    );
    cleanedValasUidRef.current = cloudUid;
    if (obsoleteWallets.length === 0) return;
    for (const w of obsoleteWallets) {
      void deleteCloudWallet(cloudUid, w.id);
    }
  }, [cloudUid, cloudLoading, state.wallets]);

  const getFreshToken = useCallback(async (): Promise<string | null> => {
    if (firebaseUser) {
      try {
        const fresh = await firebaseUser.getIdToken();
        setFirebaseIdToken(fresh);
        return fresh;
      } catch {
        return firebaseIdToken;
      }
    }
    return localAuthToken;
  }, [firebaseUser, firebaseIdToken, localAuthToken]);

  const syncMarketQuotes = useCallback(async () => {
    if (cloudUid && (!holdingsLoadedFromCloud || cloudLoading)) return;
    const token = await getFreshToken();
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setSyncError('Sedang offline — menggunakan kurs dan harga terakhir yang tersimpan.');
      return;
    }

    const currentHoldings = stateRef.current.holdings;
    setIsSyncingMarket(true);
    setSyncError('');
    try {
      const [forexResult, quotesResponse] = await Promise.allSettled([
        fetchLiveForexRates(),
        token && currentHoldings.length > 0
          ? fetchBatchGoogleQuotes(currentHoldings, token)
          : Promise.resolve(null),
      ]);

      const fxData = forexResult.status === 'fulfilled' ? forexResult.value : null;
      const quotesData =
        quotesResponse.status === 'fulfilled' && quotesResponse.value ? quotesResponse.value : null;

      const currentMarket = stateRef.current.market;
      const today = new Date().toISOString().slice(0, 10);
      const nowIso = new Date().toISOString();

      const nextMarket: MarketAssumptions = {
        ...currentMarket,
        usdIdrRate: fxData?.usdIdrRate ?? quotesData?.usdIdrRate ?? currentMarket.usdIdrRate,
        sgdIdrRate: fxData?.sgdIdrRate ?? currentMarket.sgdIdrRate,
        sarIdrRate: fxData?.sarIdrRate ?? currentMarket.sarIdrRate,
        fxSource: fxData?.sourceLabel ?? currentMarket.fxSource,
        fxSyncedAt: fxData?.fetchedAt ?? currentMarket.fxSyncedAt ?? nowIso,
        goldPricePerGramIdr: quotesData?.goldPricePerGramIdr ?? currentMarket.goldPricePerGramIdr,
        lastSyncedAt: quotesData?.fetchedAt ?? nowIso,
      };

      const cachedMetrics = getCachedAssetMetricsMap();
      if (cloudUid) {
        const liveHoldingIds = new Set(stateRef.current.holdings.map((h) => h.id));
        const changedHoldings = quotesData?.quotes
          ? currentHoldings
              .filter((h) => liveHoldingIds.has(h.id))
              .map((h) => {
                const quote = quotesData.quotes[h.id];
                const cached = cachedMetrics[h.ticker.toUpperCase()];
                if (!quote) return null;
                return {
                  id: h.id,
                  currentPrice: quote.price,
                  googleSymbol: quote.googleSymbol,
                  dayChange: quote.change,
                  dayChangePct: quote.changePct,
                  dividendYield: quote.dividendYield ?? cached?.dividendYield ?? h.dividendYield,
                  historicalCagr: quote.historicalCagr ?? cached?.historicalCagr ?? h.historicalCagr,
                  priceSource: quote.source,
                  sourceUrl: quote.sourceUrl,
                  lastSyncedAt: quote.fetchedAt,
                  priceUpdatedDate: today,
                };
              })
              .filter((item): item is NonNullable<typeof item> => item !== null)
          : [];

        await syncCloudMarketQuotes(cloudUid, nextMarket, changedHoldings);
      } else {
        setState((prev) => ({
          ...prev,
          market: nextMarket,
          holdings: prev.holdings.map((h) => {
            const quote = quotesData?.quotes?.[h.id];
            const cached = cachedMetrics[h.ticker.toUpperCase()];
            if (!quote) {
              if (!cached) return h;
              return {
                ...h,
                dividendYield: cached.dividendYield ?? h.dividendYield,
                historicalCagr: cached.historicalCagr ?? h.historicalCagr,
              };
            }
            return {
              ...h,
              currentPrice: quote.price,
              googleSymbol: quote.googleSymbol,
              dayChange: quote.change,
              dayChangePct: quote.changePct,
              dividendYield: quote.dividendYield ?? cached?.dividendYield ?? h.dividendYield,
              historicalCagr: quote.historicalCagr ?? cached?.historicalCagr ?? h.historicalCagr,
              priceSource: quote.source,
              sourceUrl: quote.sourceUrl,
              lastSyncedAt: quote.fetchedAt,
              updatedAt: today,
            };
          }),
        }));
      }

      if (quotesResponse.status === 'rejected') {
        setSyncError('Kurs valas berhasil diperbarui; sebagian harga Google Finance gagal dimuat.');
      }
    } catch (err) {
      let msg = err instanceof Error ? err.message : 'Gagal menyinkronkan data pasar.';
      try {
        const parsed = JSON.parse(msg) as { error?: string };
        if (parsed && typeof parsed.error === 'string') {
          msg = `Gagal menyinkronkan ke Cloud: ${parsed.error}`;
        }
      } catch {
        // plain error message
      }
      setSyncError(msg);
    } finally {
      setIsSyncingMarket(false);
    }
  }, [getFreshToken, cloudUid, holdingsLoadedFromCloud, cloudLoading]);

  // Initial sync once authenticated and ready
  const hasSyncedInitialRef = useRef<string | null>(null);
  useEffect(() => {
    const canSyncCloud = Boolean(
      cloudUid && !cloudLoading && holdingsLoadedFromCloud
    );
    const canSyncLocal = Boolean(!cloudUid && localAuthToken);
    if (!canSyncCloud && !canSyncLocal) return;

    const sessionKey = cloudUid ? `cloud:${cloudUid}` : 'local';
    if (!isOnline || hasSyncedInitialRef.current === sessionKey) return;
    hasSyncedInitialRef.current = sessionKey;
    void syncMarketQuotes();
  }, [
    cloudUid,
    cloudLoading,
    holdingsLoadedFromCloud,
    localAuthToken,
    isOnline,
    syncMarketQuotes,
  ]);

  const autoSyncEnabled = state.market.autoSyncEnabled ?? true;
  useEffect(() => {
    if (!isAuthenticated || !isOnline || !autoSyncEnabled) return;
    if (cloudUid && (!holdingsLoadedFromCloud || cloudLoading)) return;
    const timer = window.setInterval(() => {
      void syncMarketQuotes();
    }, 60_000);
    return () => window.clearInterval(timer);
  }, [
    isAuthenticated,
    isOnline,
    autoSyncEnabled,
    cloudUid,
    holdingsLoadedFromCloud,
    cloudLoading,
    syncMarketQuotes,
  ]);

  const handleLogout = async () => {
    hasSyncedInitialRef.current = null;
    if (firebaseUser) {
      await signOut(auth);
      setFirebaseUser(null);
      setFirebaseIdToken(null);
      setCloudSeeded(null);
      setState(loadFinanceState());
    }
    if (localAuthToken) {
      await logoutSession(localAuthToken);
      setLocalAuthToken(null);
      setLocalAuthUser(null);
    }
    setSyncError('');
  };

  const handleUpgradeLocalToGoogle = async () => {
    try {
      await signInWithPopup(auth, googleProvider);
      setLocalAuthToken(null);
      setLocalAuthUser(null);
    } catch {
      // User cancelled or popup blocked
    }
  };

  if (!isAuthenticated) {
    return (
      <>
        <LoginScreen
          isDark={isDark}
          authReady={authReady}
          onToggleDark={() => setIsDark((d) => !d)}
          onLocalAuthenticated={(token, username) => {
            setState(loadFinanceState());
            setLocalAuthToken(token);
            setLocalAuthUser(username);
          }}
        />
        <OfflineIndicator />
      </>
    );
  }

  const openTransactionModal = (
    type: TransactionType = 'buy_investment',
    presetAssetClass?: AssetClass,
    presetHoldingId?: string
  ) => {
    setTxInitialType(type);
    setTxPresetAssetClass(presetAssetClass);
    setTxPresetHoldingId(presetHoldingId);
    setTxModalOpen(true);
  };

  const handleAddWallet = (wallet: Omit<WalletAccount, 'id'>) => {
    if (cloudUid) {
      void createCloudWallet(cloudUid, wallet);
      return;
    }
    const newWallet: WalletAccount = {
      ...wallet,
      id: `w-${Date.now()}`,
    };
    setState((prev) => ({ ...prev, wallets: [...prev.wallets, newWallet] }));
  };

  const handleUpdateWalletBalance = (walletId: string, balance: number) => {
    if (cloudUid) {
      void updateCloudWalletBalance(cloudUid, walletId, balance);
      return;
    }
    setState((prev) => ({
      ...prev,
      wallets: prev.wallets.map((w) => (w.id === walletId ? { ...w, balance } : w)),
    }));
  };

  const handleDeleteWallet = (walletId: string) => {
    if (cloudUid) {
      void deleteCloudWallet(cloudUid, walletId);
      return;
    }
    setState((prev) => ({
      ...prev,
      wallets: prev.wallets.filter((w) => w.id !== walletId),
    }));
  };

  const handleDeleteTransaction = (txId: string) => {
    if (cloudUid) {
      void deleteCloudTransaction(cloudUid, txId);
      return;
    }
    setState((prev) => ({
      ...prev,
      transactions: prev.transactions.filter((t) => t.id !== txId),
    }));
  };

  const handleUpdateTransactionMeta = (txId: string, category: string, note: string) => {
    if (cloudUid) {
      void updateCloudTransactionMeta(cloudUid, txId, category, note);
      return;
    }
    setState((prev) => ({
      ...prev,
      transactions: prev.transactions.map((t) =>
        t.id === txId ? { ...t, category, note } : t
      ),
    }));
  };

  const handleUpdateHoldingPrice = (holdingId: string, newPrice: number) => {
    if (cloudUid) {
      void updateCloudHoldingPrice(cloudUid, holdingId, newPrice);
      return;
    }
    const today = new Date().toISOString().slice(0, 10);
    setState((prev) => ({
      ...prev,
      holdings: prev.holdings.map((h) =>
        h.id === holdingId
          ? { ...h, currentPrice: newPrice, priceSource: 'Manual', updatedAt: today }
          : h
      ),
    }));
  };

  const openAssetModal = (ac?: AssetClass, holding?: InvestmentHolding) => {
    setAssetPresetClass(ac);
    setAssetPresetHolding(holding);
    setAssetModalOpen(true);
  };

  const handleAssetFormSubmit = (payload: AssetFormSubmitPayload) => {
    if (cloudUid) {
      void commitCloudAssetForm(cloudUid, payload, stateRef.current);
      return;
    }

    setState((prev) => {
      let nextHoldings = [...prev.holdings];
      let nextWallets = [...prev.wallets];
      let nextTransactions = [...prev.transactions];
      const today = new Date().toISOString().slice(0, 10);

      if (payload.actionType === 'edit_holding' && payload.holdingId) {
        nextHoldings = nextHoldings.map((h) =>
          h.id === payload.holdingId
            ? {
                ...h,
                ticker: payload.ticker,
                name: payload.name,
                assetClass: payload.assetClass,
                currency: payload.currency,
                units: payload.units,
                unitLabel: payload.unitLabel,
                avgBuyPrice: payload.avgBuyPrice,
                currentPrice: payload.currentPrice,
                expectedCagr: payload.expectedCagr,
                historicalCagr: payload.historicalCagr ?? h.historicalCagr ?? payload.expectedCagr,
                dividendYield: payload.dividendYield,
                firstPurchasedAt: payload.firstPurchasedAt || h.firstPurchasedAt || today,
                googleSymbol: payload.googleSymbol ?? h.googleSymbol,
                sourceUrl: payload.sourceUrl ?? h.sourceUrl,
                updatedAt: today,
              }
            : h
        );
      } else if (payload.mode === 'existing') {
        const existing = nextHoldings.find(
          (h) => h.id === payload.holdingId || h.ticker === payload.ticker
        );
        if (existing) {
          const totalUnits = existing.units + payload.units;
          const weightedAvg =
            totalUnits > 0
              ? (existing.units * existing.avgBuyPrice + payload.units * payload.avgBuyPrice) / totalUnits
              : payload.avgBuyPrice;
          nextHoldings = nextHoldings.map((h) =>
            h.id === existing.id
              ? {
                  ...h,
                  units: totalUnits,
                  avgBuyPrice: weightedAvg,
                  currentPrice: payload.currentPrice,
                  expectedCagr: payload.expectedCagr,
                  historicalCagr: payload.historicalCagr ?? h.historicalCagr,
                  dividendYield: payload.dividendYield,
                  firstPurchasedAt: existing.firstPurchasedAt || payload.firstPurchasedAt || today,
                  updatedAt: today,
                }
              : h
          );
        } else {
          const created: InvestmentHolding = {
            id: `h-${Date.now()}`,
            ticker: payload.ticker,
            name: payload.name,
            assetClass: payload.assetClass,
            currency: payload.currency,
            units: payload.units,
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
          };
          nextHoldings = [created, ...nextHoldings];
        }
      } else {
        const multiplier = payload.unitLabel === 'lot' ? 100 : 1;
        const totalCostNative = payload.units * multiplier * payload.avgBuyPrice;

        if (payload.walletId) {
          const targetW = nextWallets.find((w) => w.id === payload.walletId);
          if (targetW) {
            const costIdr = toIDR(
              totalCostNative,
              payload.currency,
              prev.market.usdIdrRate,
              prev.market.sgdIdrRate ?? 11900,
              prev.market.sarIdrRate ?? 4250
            );
            const walletRate =
              targetW.currency === 'USD'
                ? prev.market.usdIdrRate
                : targetW.currency === 'SGD'
                  ? prev.market.sgdIdrRate ?? 11900
                  : targetW.currency === 'SAR'
                    ? prev.market.sarIdrRate ?? 4250
                    : 1;
            const deductWalletUnits = costIdr / walletRate;
            nextWallets = nextWallets.map((w) =>
              w.id === targetW.id ? { ...w, balance: Math.max(0, w.balance - deductWalletUnits) } : w
            );
          }
        }

        const txRecord: TransactionRecord = {
          id: `tx-${Date.now()}`,
          date: today,
          type: 'buy_investment',
          amount: totalCostNative,
          currency: payload.currency,
          walletId: payload.walletId ?? prev.wallets[0]?.id ?? 'w-main',
          category: `Beli ${ASSET_CLASS_MAP[payload.assetClass].shortLabel}`,
          holdingId: payload.holdingId,
          ticker: payload.ticker,
          assetClass: payload.assetClass,
          units: payload.units,
          unitPrice: payload.avgBuyPrice,
          note: payload.note || `Pembelian baru ${payload.units} ${payload.unitLabel} ${payload.ticker}`,
        };
        nextTransactions = [txRecord, ...nextTransactions];

        const existing = nextHoldings.find(
          (h) => h.id === payload.holdingId || h.ticker === payload.ticker
        );
        if (existing) {
          const totalUnits = existing.units + payload.units;
          const weightedAvg =
            totalUnits > 0
              ? (existing.units * existing.avgBuyPrice + payload.units * payload.avgBuyPrice) / totalUnits
              : payload.avgBuyPrice;
          nextHoldings = nextHoldings.map((h) =>
            h.id === existing.id
              ? {
                  ...h,
                  units: totalUnits,
                  avgBuyPrice: weightedAvg,
                  currentPrice: payload.currentPrice,
                  expectedCagr: payload.expectedCagr,
                  historicalCagr: payload.historicalCagr ?? h.historicalCagr,
                  dividendYield: payload.dividendYield,
                  firstPurchasedAt: existing.firstPurchasedAt || payload.firstPurchasedAt || today,
                  updatedAt: today,
                }
              : h
          );
        } else {
          const created: InvestmentHolding = {
            id: `h-${Date.now()}`,
            ticker: payload.ticker,
            name: payload.name,
            assetClass: payload.assetClass,
            currency: payload.currency,
            units: payload.units,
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
          };
          nextHoldings = [created, ...nextHoldings];
        }
      }

      const nextState = {
        ...prev,
        wallets: nextWallets,
        holdings: nextHoldings,
        transactions: nextTransactions,
      };
      saveFinanceState(nextState);
      return nextState;
    });
  };

  const handleDeleteHolding = (holdingId: string) => {
    if (cloudUid) {
      void deleteCloudHolding(cloudUid, holdingId);
      return;
    }
    setState((prev) => ({
      ...prev,
      holdings: prev.holdings.filter((h) => h.id !== holdingId),
    }));
  };

  const handleUpdateMarket = (
    usdIdrRate: number,
    sgdIdrRate: number,
    sarIdrRate: number,
    goldAntamBuybackPriceIdr: number,
    goldAntamRetailPriceIdr: number,
    eGoldBsiBuybackPriceIdr: number,
    eGoldBsiRetailPriceIdr: number,
    syncGoldHoldings: boolean
  ) => {
    const nowIso = new Date().toISOString();
    const nextMarket: MarketAssumptions = {
      ...stateRef.current.market,
      usdIdrRate,
      sgdIdrRate,
      sarIdrRate,
      goldAntamBuybackPriceIdr,
      goldAntamRetailPriceIdr,
      eGoldBsiBuybackPriceIdr,
      eGoldBsiRetailPriceIdr,
      goldPricePerGramIdr: goldAntamBuybackPriceIdr,
      fxSource: 'Penyesuaian Manual',
      fxSyncedAt: nowIso,
    };
    saveCachedForexRates({
      usdIdrRate,
      sgdIdrRate,
      sarIdrRate,
      source: 'cached',
      sourceLabel: 'Penyesuaian Manual (Tersimpan)',
      fetchedAt: nowIso,
    });
    if (cloudUid) {
      void saveCloudMarketSettings(
        cloudUid,
        nextMarket,
        syncGoldHoldings ? stateRef.current.holdings : undefined
      );
      return;
    }
    const today = new Date().toISOString().slice(0, 10);
    setState((prev) => ({
      ...prev,
      market: nextMarket,
      holdings: syncGoldHoldings
        ? prev.holdings.map((h) =>
            h.assetClass === 'emas'
              ? { ...h, currentPrice: goldAntamBuybackPriceIdr, updatedAt: today }
              : h.assetClass === 'e_emas'
                ? { ...h, currentPrice: eGoldBsiBuybackPriceIdr, updatedAt: today }
                : h
          )
        : prev.holdings,
    }));
  };

  const handleToggleAutoSync = (enabled: boolean) => {
    if (cloudUid) {
      void saveCloudMarketSettings(cloudUid, {
        ...stateRef.current.market,
        autoSyncEnabled: enabled,
      });
      return;
    }
    setState((prev) => ({
      ...prev,
      market: { ...prev.market, autoSyncEnabled: enabled },
    }));
  };

  const handleUpdateProjection = (next: ProjectionConfig) => {
    setState((prev) => ({ ...prev, projection: next }));
    if (cloudUid) {
      if (projectionDebounceRef.current) {
        window.clearTimeout(projectionDebounceRef.current);
      }
      projectionDebounceRef.current = window.setTimeout(() => {
        void saveCloudProjection(cloudUid, next);
      }, 1200);
    }
  };

  const handleResetProjectionDefaults = () => {
    const next = DEFAULT_FINANCE_STATE.projection;
    setState((prev) => ({ ...prev, projection: next }));
    if (cloudUid) {
      void saveCloudProjection(cloudUid, next);
    }
  };

  const handleUpdateTaxSettings = (next: TaxSettings) => {
    setState((prev) => ({ ...prev, taxSettings: next }));
    if (cloudUid) {
      void saveCloudTaxSettings(cloudUid, next);
    }
  };

  const handleTransactionSubmit = (payload: TransactionSubmitPayload) => {
    if (cloudUid) {
      void commitCloudTransaction(cloudUid, payload, stateRef.current);
      return;
    }

    setState((prev) => {
      let nextWallets = [...prev.wallets];
      let nextHoldings = [...prev.holdings];
      const txId = `tx-${Date.now()}`;
      const today = payload.date;

      const adjustWallet = (id: string, delta: number, txCurrency: CurrencyCode) => {
        nextWallets = nextWallets.map((w) => {
          if (w.id !== id) return w;
          const deltaIdr = toIDR(
            delta,
            txCurrency,
            prev.market.usdIdrRate,
            prev.market.sgdIdrRate ?? 11900,
            prev.market.sarIdrRate ?? 4250
          );
          const walletRate =
            w.currency === 'USD'
              ? prev.market.usdIdrRate
              : w.currency === 'SGD'
                ? prev.market.sgdIdrRate ?? 11900
                : w.currency === 'SAR'
                  ? prev.market.sarIdrRate ?? 4250
                  : 1;
          const convertedDelta = deltaIdr / walletRate;
          return { ...w, balance: Math.max(0, w.balance + convertedDelta) };
        });
      };

      if (payload.type === 'income') {
        adjustWallet(payload.walletId, payload.amount, payload.currency);
      } else if (payload.type === 'expense') {
        adjustWallet(payload.walletId, -payload.amount, payload.currency);
      } else if (payload.type === 'transfer' && payload.targetWalletId) {
        adjustWallet(payload.walletId, -payload.amount, payload.currency);
        adjustWallet(payload.targetWalletId, payload.amount, payload.currency);
      } else if (payload.type === 'buy_investment') {
        if (payload.deductFromWallet) {
          adjustWallet(payload.walletId, -payload.amount, payload.currency);
        }
        const addUnits = payload.units ?? 0;
        const buyPrice = payload.unitPrice ?? 0;

        if (payload.holdingId) {
          nextHoldings = nextHoldings.map((h) => {
            if (h.id !== payload.holdingId) return h;
            const totalUnits = h.units + addUnits;
            const weightedAvg =
              totalUnits > 0 ? (h.units * h.avgBuyPrice + addUnits * buyPrice) / totalUnits : buyPrice;
            return {
              ...h,
              units: totalUnits,
              avgBuyPrice: weightedAvg,
              currentPrice: buyPrice,
              updatedAt: today,
            };
          });
        } else if (payload.newTicker && payload.assetClass) {
          const created: InvestmentHolding = {
            id: `h-${Date.now()}`,
            ticker: payload.newTicker,
            name: payload.newName || payload.newTicker,
            assetClass: payload.assetClass,
            currency: payload.currency,
            units: addUnits,
            unitLabel: payload.unitLabel ?? 'unit',
            avgBuyPrice: buyPrice,
            currentPrice: buyPrice,
            expectedCagr: payload.expectedCagr ?? 9.0,
            historicalCagr: payload.historicalCagr ?? payload.expectedCagr ?? 9.0,
            dividendYield: payload.dividendYield ?? 0,
            firstPurchasedAt: today,
            updatedAt: today,
            googleSymbol: payload.googleSymbol,
            priceSource: payload.googleSymbol ? 'Google Finance' : 'Manual',
            sourceUrl: payload.sourceUrl,
          };
          nextHoldings = [created, ...nextHoldings];
        }
      } else if (payload.type === 'sell_investment' && payload.holdingId) {
        adjustWallet(payload.walletId, payload.amount, payload.currency);
        const sellUnits = payload.units ?? 0;
        const sellPrice = payload.unitPrice ?? 0;
        nextHoldings = nextHoldings
          .map((h) => {
            if (h.id !== payload.holdingId) return h;
            return {
              ...h,
              units: Math.max(0, h.units - sellUnits),
              currentPrice: sellPrice,
              updatedAt: today,
            };
          })
          .filter((h) => h.units > 0.00001);
      }

      const linkedHolding = payload.holdingId
        ? prev.holdings.find((h) => h.id === payload.holdingId)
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
        computedRealizedGainIdr = toIDR(
          gainNative,
          payload.currency,
          prev.market.usdIdrRate,
          prev.market.sgdIdrRate ?? 11900,
          prev.market.sarIdrRate ?? 4250
        );
      }

      const newTx: TransactionRecord = {
        id: txId,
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

      return {
        ...prev,
        wallets: nextWallets,
        holdings: nextHoldings,
        transactions: [newTx, ...prev.transactions],
      };
    });
  };

  const handleImportState = (next: FinanceAppState) => {
    if (cloudUid) {
      void replaceCloudPortfolioState(cloudUid, next);
      return;
    }
    setState(next);
  };

  const handleResetDemo = () => {
    if (cloudUid) {
      void replaceCloudPortfolioState(cloudUid, DEFAULT_FINANCE_STATE);
      return;
    }
    setState(DEFAULT_FINANCE_STATE);
  };

  const handleClearAll = () => {
    const emptyState: FinanceAppState = {
      ...stateRef.current,
      wallets: [
        {
          id: 'w-main',
          name: 'Rekening Utama',
          type: 'bank',
          currency: 'IDR',
          balance: 0,
          institution: 'Bank Syariah',
        },
      ],
      holdings: [],
      transactions: [],
    };
    if (cloudUid) {
      void replaceCloudPortfolioState(cloudUid, emptyState);
      return;
    }
    setState(emptyState);
  };

  const handleCloudStarterSeed = async () => {
    if (!cloudUid) return;
    setCloudActionBusy(true);
    try {
      await seedStarterCloudPortfolio(cloudUid);
    } finally {
      setCloudActionBusy(false);
    }
  };

  const handleCloudImportLocal = async () => {
    if (!cloudUid) return;
    setCloudActionBusy(true);
    try {
      await replaceCloudPortfolioState(cloudUid, loadFinanceState());
    } finally {
      setCloudActionBusy(false);
    }
  };

  const handleCloudStartEmpty = async () => {
    if (!cloudUid) return;
    setCloudActionBusy(true);
    try {
      await initializeEmptyCloudWallet(cloudUid);
    } finally {
      setCloudActionBusy(false);
    }
  };

  const formattedSyncTime = state.market.lastSyncedAt
    ? new Date(state.market.lastSyncedAt).toLocaleTimeString('id-ID', {
        hour: '2-digit',
        minute: '2-digit',
      })
    : null;

  const activeUserLabel =
    firebaseUser?.displayName || firebaseUser?.email || localAuthUser || 'endi.gr';

  const showCloudOnboarding =
    isCloudMode &&
    !cloudLoading &&
    cloudSeeded === false &&
    state.wallets.length === 0 &&
    state.holdings.length === 0;

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <HeaderBar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onOpenNewTx={() => openTransactionModal('buy_investment')}
      />

      <main className="flex-1 mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 pt-5 pb-24 md:pb-12">
        {/* Workspace Utility Toolbar */}
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-200">
              {isCloudMode ? (
                <Cloud className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
              ) : (
                <UserIcon className="w-3.5 h-3.5" />
              )}
              {activeUserLabel}
            </span>
            <span aria-hidden="true"> · </span>
            <span>
              {isCloudMode ? 'Cloud Real-Time Multi-Perangkat' : 'Mode Lokal (Perangkat Ini)'}
            </span>
            <span aria-hidden="true"> · </span>
            <span>Google Finance Live</span>
            {formattedSyncTime && (
              <>
                <span aria-hidden="true"> · </span>
                <span className="font-mono tabular-nums">Pembaruan {formattedSyncTime}</span>
              </>
            )}
            {(syncError || cloudError) && (
              <>
                <span aria-hidden="true"> · </span>
                <span className="text-amber-700 dark:text-amber-400">
                  {cloudError || syncError}
                </span>
              </>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!isCloudMode && (
              <button
                type="button"
                onClick={() => void handleUpgradeLocalToGoogle()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-700/35 dark:border-emerald-500/40 bg-emerald-50/70 dark:bg-emerald-950/30 px-3 py-1.5 text-xs font-medium text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-950/50 transition-colors min-h-[36px] whitespace-nowrap"
              >
                <Cloud className="w-3.5 h-3.5" />
                <span>Hubungkan Cloud Sync</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => void syncMarketQuotes()}
              disabled={isSyncingMarket}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-60 transition-colors min-h-[36px] whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isSyncingMarket ? 'animate-spin' : ''}`} />
              <span>{isSyncingMarket ? 'Menyinkronkan...' : 'Sync Harga Pasar'}</span>
            </button>
            <PWAInstallButton compact />
            <button
              type="button"
              onClick={() => setBackupOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors min-h-[36px] whitespace-nowrap"
            >
              <Database className="w-3.5 h-3.5" />
              <span>Data &amp; PWA</span>
            </button>
            <button
              type="button"
              onClick={() => setIsDark((d) => !d)}
              aria-label={isDark ? 'Aktifkan mode terang' : 'Aktifkan mode gelap'}
              className="inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 w-9 h-9 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors min-h-[36px] whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Keluar</span>
            </button>
          </div>
        </div>

        {/* Cloud Onboarding Banner for brand-new Cloud account */}
        {showCloudOnboarding && (
          <div className="mb-6 rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-white dark:bg-slate-900 p-5 sm:p-6">
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
              Selamat Datang di SARAH Cloud Real-Time
            </h2>
            <p className="mt-1 text-xs sm:text-sm text-slate-600 dark:text-slate-300">
              Akun cloud Anda masih kosong. Pilih cara memulai portofolio agar tersinkronisasi di
              semua perangkat Anda:
            </p>
            <div className="mt-4 flex flex-wrap gap-2.5">
              <button
                type="button"
                disabled={cloudActionBusy}
                onClick={() => void handleCloudStarterSeed()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-800 dark:bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-900 dark:hover:bg-emerald-500 disabled:opacity-60"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Muat Portofolio Contoh Syariah</span>
              </button>
              {hasLocalStoredData && (
                <button
                  type="button"
                  disabled={cloudActionBusy}
                  onClick={() => void handleCloudImportLocal()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-700/40 bg-emerald-50 dark:bg-emerald-950/30 px-4 py-2 text-xs font-semibold text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-950/50 disabled:opacity-60"
                >
                  <UploadCloud className="w-3.5 h-3.5" />
                  <span>Impor Data Lokal Perangkat Ini ke Cloud</span>
                </button>
              )}
              <button
                type="button"
                disabled={cloudActionBusy}
                onClick={() => void handleCloudStartEmpty()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-60"
              >
                <span>Mulai Dari Nol (1 Rekening Kosong)</span>
              </button>
            </div>
          </div>
        )}

        {cloudLoading ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center text-sm text-slate-500 dark:text-slate-400">
            Menyinkronkan portofolio real-time antar perangkat...
          </div>
        ) : (
          <>
            {activeTab === 'overview' && (
              <OverviewView
                state={state}
                onNavigate={setActiveTab}
                onQuickBuy={() => openTransactionModal('buy_investment')}
                onOpenAssetModal={() => openAssetModal()}
              />
            )}

            {activeTab === 'wallet' && (
              <WalletView
                state={state}
                onNavigate={setActiveTab}
                onAddWallet={handleAddWallet}
                onUpdateWalletBalance={handleUpdateWalletBalance}
                onDeleteWallet={handleDeleteWallet}
                onDeleteTransaction={handleDeleteTransaction}
                onOpenNewTx={(type) => openTransactionModal(type ?? 'income')}
              />
            )}

            {activeTab === 'income' && (
              <IncomeView
                state={state}
                onNavigate={setActiveTab}
                onOpenNewIncome={() => openTransactionModal('income')}
                onOpenQuickInvest={() => openTransactionModal('buy_investment')}
                onDeleteTransaction={handleDeleteTransaction}
                onUpdateTransactionMeta={handleUpdateTransactionMeta}
                onApplyContributionToProjection={(monthlyContributionIdr) =>
                  handleUpdateProjection({
                    ...stateRef.current.projection,
                    monthlyContributionIdr,
                  })
                }
              />
            )}

            {activeTab === 'expenses' && (
              <ExpensesView
                state={state}
                onNavigate={setActiveTab}
                onOpenNewExpense={() => openTransactionModal('expense')}
                onOpenQuickInvest={() => openTransactionModal('buy_investment')}
                onDeleteTransaction={handleDeleteTransaction}
                onUpdateTransactionMeta={handleUpdateTransactionMeta}
                onApplyExpenseToProjection={(monthlyExpenseIdr) =>
                  handleUpdateProjection({
                    ...stateRef.current.projection,
                    monthlyExpenseBaseIdr: monthlyExpenseIdr,
                  })
                }
                onApplySurplusToContribution={(monthlyContributionIdr) =>
                  handleUpdateProjection({
                    ...stateRef.current.projection,
                    monthlyContributionIdr,
                  })
                }
              />
            )}

            {activeTab === 'investments' && (
              <InvestmentsView
                state={state}
                isSyncingMarket={isSyncingMarket}
                syncError={syncError}
                onSyncGoogleFinance={() => void syncMarketQuotes()}
                onToggleAutoSync={handleToggleAutoSync}
                onOpenBuyModal={(ac, hId) => openTransactionModal('buy_investment', ac, hId)}
                onOpenAssetModal={(ac, holding) => openAssetModal(ac, holding)}
                onOpenSellModal={(holding) =>
                  openTransactionModal('sell_investment', holding.assetClass, holding.id)
                }
                onUpdateHoldingPrice={handleUpdateHoldingPrice}
                onDeleteHolding={handleDeleteHolding}
                onUpdateMarket={handleUpdateMarket}
                onUpdateTaxSettings={handleUpdateTaxSettings}
              />
            )}

            {activeTab === 'projection' && (
              <ProjectionView
                state={state}
                onNavigate={setActiveTab}
                onUpdateProjection={handleUpdateProjection}
                onResetProjectionDefaults={handleResetProjectionDefaults}
              />
            )}
          </>
        )}
      </main>

      <MobileBottomNav activeTab={activeTab} onSelectTab={setActiveTab} />
      <OfflineIndicator />

      <TransactionModal
        isOpen={txModalOpen}
        state={state}
        authToken={activeApiToken}
        initialType={txInitialType}
        presetAssetClass={txPresetAssetClass}
        presetHoldingId={txPresetHoldingId}
        onClose={() => setTxModalOpen(false)}
        onSubmit={handleTransactionSubmit}
      />

      <AssetFormModal
        isOpen={assetModalOpen}
        state={state}
        authToken={activeApiToken}
        presetAssetClass={assetPresetClass}
        presetHolding={assetPresetHolding}
        onClose={() => setAssetModalOpen(false)}
        onSubmit={handleAssetFormSubmit}
      />

      <BackupModal
        isOpen={backupOpen}
        state={state}
        isCloudSynced={isCloudMode}
        onClose={() => setBackupOpen(false)}
        onImportState={handleImportState}
        onResetDemo={handleResetDemo}
        onClearAll={handleClearAll}
      />
    </div>
  );
}
