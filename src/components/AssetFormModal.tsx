import React, { useEffect, useMemo, useState } from 'react';
import { Calculator, Check, ExternalLink, RefreshCw, Search, X } from 'lucide-react';
import { DEFAULT_STANDARD_WALLETS } from '../data/defaultState';
import { fetchLiveForexRates } from '../services/forexClient';
import { fetchSingleGoogleQuote } from '../services/googleFinanceClient';
import {
  AssetClass,
  AssetFormSubmitPayload,
  CurrencyCode,
  FinanceAppState,
  InvestmentHolding,
  WalletAccount,
} from '../types/finance';

export type { AssetFormSubmitPayload };
import {
  ASSET_CLASS_MAP,
  deriveBsiFxRates,
  formatCurrency,
  formatIDR,
  formatUnitPrice,
  getBsiDefaultValasSpec,
  getValasBalanceBreakdown,
  isMutualFundNavAsset,
  MUTUAL_FUND_PRESETS,
  toIDR,
} from '../utils/financeMath';

const SELECT_BASE_CLASSES =
  'w-full min-h-[44px] rounded-lg border border-slate-700 bg-[#0F172A] text-[#F8FAFC] px-3 py-2.5 text-sm font-medium focus:ring-2 focus:ring-emerald-500 focus:outline-none transition-colors shadow-sm cursor-pointer';

const OPTION_STYLE: React.CSSProperties = {
  backgroundColor: '#0F172A',
  color: '#F8FAFC',
};

const getDefaultAssetWalletId = (walletsList: WalletAccount[]): string => {
  const rdn = walletsList.find(
    (w) => w.type === 'rdn' || w.id === 'w-rdn' || w.name.toLowerCase().includes('rdn')
  );
  if (rdn) return rdn.id;
  const mainW = walletsList.find((w) => w.id === 'w-main');
  return mainW?.id ?? walletsList[0]?.id ?? 'w-main';
};

interface AssetFormModalProps {
  isOpen: boolean;
  state: FinanceAppState;
  authToken: string | null;
  presetAssetClass?: AssetClass;
  presetHolding?: InvestmentHolding;
  onClose: () => void;
  onSubmit: (payload: AssetFormSubmitPayload) => void;
}

type CategoryType = 'saham_idx' | 'saham_us' | 'rdpu' | 'emas' | 'valas';
type FundSubClass = 'rdpu' | 'rdpt' | 'rdpo' | 'sukuk';

const ISSI_PRESETS = ['TLKM', 'BRIS', 'SIDO', 'MPMX', 'ULTJ', 'ADRO', 'ANTM', 'ICBP'];
const GLOBAL_PRESETS = ['SPUS', 'HLAL', 'NVDA', 'CVX', 'AAPL', 'MSFT', 'VOO'];

export const AssetFormModal: React.FC<AssetFormModalProps> = ({
  isOpen,
  state,
  authToken,
  presetAssetClass,
  presetHolding,
  onClose,
  onSubmit,
}) => {
  const todayStr = new Date().toISOString().slice(0, 10);

  const availableWallets: WalletAccount[] = useMemo(() => {
    if (Array.isArray(state.wallets) && state.wallets.length > 0) {
      return state.wallets;
    }
    return DEFAULT_STANDARD_WALLETS;
  }, [state.wallets]);

  const [mode, setMode] = useState<'existing' | 'new_purchase'>('existing');
  const [holdingActionMode, setHoldingActionMode] = useState<'add_position' | 'edit'>('add_position');

  // Selected Category
  const [categoryType, setCategoryType] = useState<CategoryType>('saham_idx');
  const [fundSubClass, setFundSubClass] = useState<FundSubClass>('rdpu');

  // Fields
  const [ticker, setTicker] = useState('');
  const [name, setName] = useState('');
  const [currency, setCurrency] = useState<CurrencyCode>('IDR');
  const [capitalDeposited, setCapitalDeposited] = useState('');
  const [depositCurrency, setDepositCurrency] = useState<'IDR' | 'NATIVE'>('IDR');
  const [valasAvailableUnits, setValasAvailableUnits] = useState('');
  const [valasBlockedUnits, setValasBlockedUnits] = useState('0');
  const [valasBlockedNote, setValasBlockedNote] = useState('');
  const [unitLabel, setUnitLabel] = useState<InvestmentHolding['unitLabel']>('lot');
  const [avgBuyPrice, setAvgBuyPrice] = useState('');
  const [currentPrice, setCurrentPrice] = useState('');
  const [expectedCagr, setExpectedCagr] = useState('11.5');
  const [historicalCagr, setHistoricalCagr] = useState('11.5');
  const [dividendYield, setDividendYield] = useState('2.8');
  const [firstPurchasedAt, setFirstPurchasedAt] = useState(todayStr);
  const [walletId, setWalletId] = useState(() => getDefaultAssetWalletId(availableWallets));
  const [recordAsExpense, setRecordAsExpense] = useState(true);
  const [note, setNote] = useState('');

  // Emas specific
  const [goldType, setGoldType] = useState<'emas' | 'e_emas'>('emas');

  // Google Finance Lookup
  const [googleSymbol, setGoogleSymbol] = useState<string | undefined>(undefined);
  const [sourceUrl, setSourceUrl] = useState<string | undefined>(undefined);
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupInfo, setLookupInfo] = useState('');
  const [error, setError] = useState('');

  const [selectedPresetId, setSelectedPresetId] = useState<string>('');

  const applyCategory = (cat: CategoryType, overrideFundClass?: FundSubClass, overrideGoldType?: 'emas' | 'e_emas') => {
    setCategoryType(cat);
    setLookupInfo('');
    setError('');
    setSelectedPresetId('');

    if (cat === 'saham_idx') {
      setTicker('TLKM');
      setName('Telkom Indonesia (Persero) Tbk');
      setCurrency('IDR');
      setUnitLabel('lot');
      setAvgBuyPrice('3200');
      setCurrentPrice('3450');
      setExpectedCagr('11.5');
      setHistoricalCagr('11.5');
      setDividendYield('4.2');
    } else if (cat === 'saham_us') {
      setTicker('SPUS');
      setName('SP Funds S&P 500 Sharia Industry ETF');
      setCurrency('USD');
      setUnitLabel('share');
      setAvgBuyPrice('38.5');
      setCurrentPrice('42.0');
      setExpectedCagr('12.0');
      setHistoricalCagr('12.5');
      setDividendYield('1.2');
    } else if (cat === 'rdpu') {
      const targetSub = overrideFundClass ?? 'rdpu';
      setFundSubClass(targetSub);
      const matchPreset =
        MUTUAL_FUND_PRESETS.find((p) => p.assetClass === targetSub) ?? MUTUAL_FUND_PRESETS[0];
      setSelectedPresetId(matchPreset.id);
      setTicker(matchPreset.ticker);
      setName(matchPreset.name);
      setCurrency('IDR');
      setUnitLabel('unit');
      setAvgBuyPrice(String(matchPreset.nab));
      setCurrentPrice(String(matchPreset.nab));
      setExpectedCagr(String(matchPreset.cagr));
      setHistoricalCagr(String(matchPreset.cagr));
      setDividendYield(String(matchPreset.dividendYield));
    } else if (cat === 'emas') {
      const targetGold = overrideGoldType ?? goldType;
      const isAntam = targetGold === 'emas';
      setGoldType(targetGold);
      setTicker(isAntam ? 'ANTAM' : 'E-EMAS');
      setName(isAntam ? 'Emas Batangan Antam 24K' : 'e-Emas Bank Syariah Indonesia (BSI)');
      setCurrency('IDR');
      setUnitLabel('gram');
      const retail = isAntam
        ? String(state.market.goldAntamRetailPriceIdr || 1585000)
        : String(state.market.eGoldBsiRetailPriceIdr || 1580000);
      const buyback = isAntam
        ? String(state.market.goldAntamBuybackPriceIdr || 1540000)
        : String(state.market.eGoldBsiBuybackPriceIdr || 1535000);
      setAvgBuyPrice(retail);
      setCurrentPrice(buyback);
      setExpectedCagr('8.2');
      setHistoricalCagr('9.0');
      setDividendYield('0');
    } else if (cat === 'valas') {
      const bsiSpec = getBsiDefaultValasSpec('USD', state.market);
      setTicker('USD');
      setName(bsiSpec.productName);
      setCurrency('USD');
      setUnitLabel('unit');
      setValasAvailableUnits('');
      setValasBlockedUnits('0');
      setValasBlockedNote('');
      setAvgBuyPrice(String(bsiSpec.buyRate));
      setCurrentPrice(String(bsiSpec.sellRate));
      setExpectedCagr('0');
      setHistoricalCagr('0');
      setDividendYield(String(bsiSpec.defaultYieldPct));
    }
  };

  // Setup initial state when modal opens
  useEffect(() => {
    if (!isOpen) return;
    setError('');
    setLookupInfo('');
    setGoogleSymbol(undefined);
    setSourceUrl(undefined);
    setRecordAsExpense(true);
    setWalletId(getDefaultAssetWalletId(availableWallets));

    if (presetHolding) {
      setMode('existing');
      setHoldingActionMode('add_position');
      setTicker(presetHolding.ticker);
      setName(presetHolding.name);
      setCurrency(presetHolding.currency);
      setUnitLabel(presetHolding.unitLabel);
      setAvgBuyPrice(String(presetHolding.avgBuyPrice));
      setCurrentPrice(String(presetHolding.currentPrice));
      setExpectedCagr(String(presetHolding.expectedCagr));
      setHistoricalCagr(String(presetHolding.historicalCagr ?? presetHolding.expectedCagr));
      setDividendYield(String(presetHolding.dividendYield));
      setFirstPurchasedAt(presetHolding.firstPurchasedAt || presetHolding.updatedAt || todayStr);
      setCapitalDeposited('');
      setDepositCurrency('IDR');
      setValasAvailableUnits('');
      setValasBlockedUnits('0');
      setValasBlockedNote(presetHolding.blockedNote ?? '');
      setGoogleSymbol(presetHolding.googleSymbol);
      setSourceUrl(presetHolding.sourceUrl);

      if (presetHolding.assetClass === 'saham_idx') setCategoryType('saham_idx');
      else if (presetHolding.assetClass === 'saham_us' || presetHolding.assetClass === 'etf') setCategoryType('saham_us');
      else if (presetHolding.assetClass === 'valas') setCategoryType('valas');
      else if (presetHolding.assetClass === 'emas' || presetHolding.assetClass === 'e_emas') {
        setCategoryType('emas');
        setGoldType(presetHolding.assetClass);
      } else {
        setCategoryType('rdpu');
        setFundSubClass(presetHolding.assetClass as FundSubClass);
        const matched = MUTUAL_FUND_PRESETS.find(
          (p) =>
            p.assetClass === presetHolding.assetClass &&
            (p.ticker === presetHolding.ticker ||
              p.name.toLowerCase() === presetHolding.name.toLowerCase())
        );
        setSelectedPresetId(matched?.id ?? '');
      }
      return;
    }

    setHoldingActionMode('add_position');
    setMode('existing');
    setCapitalDeposited('');
    setDepositCurrency('IDR');
    setFirstPurchasedAt(todayStr);

    if (presetAssetClass) {
      if (presetAssetClass === 'saham_idx') applyCategory('saham_idx');
      else if (presetAssetClass === 'saham_us' || presetAssetClass === 'etf') applyCategory('saham_us');
      else if (presetAssetClass === 'valas') applyCategory('valas');
      else if (presetAssetClass === 'emas' || presetAssetClass === 'e_emas') {
        applyCategory('emas', undefined, presetAssetClass);
      } else {
        applyCategory('rdpu', presetAssetClass as FundSubClass);
      }
    } else {
      applyCategory('saham_idx');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, presetAssetClass, presetHolding]);

  const handleLookupGoogle = async () => {
    const cleanTicker = ticker.trim().toUpperCase();
    if (!cleanTicker) {
      setError('Masukkan kode ticker terlebih dahulu (mis. TLKM, BRIS, SPUS, NVDA, VOO, USD, SGD).');
      return;
    }
    setLookupLoading(true);
    setError('');
    setLookupInfo('');

    const shouldFillBuyPrice = mode === 'new_purchase' && holdingActionMode !== 'edit';

    try {
      if (categoryType === 'valas') {
        const valasCur: CurrencyCode =
          cleanTicker === 'SGD' || currency === 'SGD'
            ? 'SGD'
            : cleanTicker === 'SAR' || currency === 'SAR'
              ? 'SAR'
              : 'USD';

        let midUsd = state.market.usdIdrRate || 16000;
        let midSgd = state.market.sgdIdrRate || 11900;
        let midSar = state.market.sarIdrRate || 4250;
        let fxSourceLabel = 'Kurs Live';

        try {
          const fx = await fetchLiveForexRates();
          midUsd = fx.usdIdrRate;
          midSgd = fx.sgdIdrRate;
          midSar = fx.sarIdrRate;
          fxSourceLabel = fx.sourceLabel;
        } catch {
          const q = await fetchSingleGoogleQuote(
            { ticker: valasCur, assetClass: 'valas', currency: valasCur, name },
            authToken
          );
          if (valasCur === 'USD') midUsd = q.price;
          else if (valasCur === 'SGD') midSgd = q.price;
          else midSar = q.price;
          fxSourceLabel = q.source;
        }

        const derived = deriveBsiFxRates(midUsd, midSgd);
        const buyRate =
          valasCur === 'USD'
            ? derived.bsiUsdBuyRateIdr
            : valasCur === 'SGD'
              ? derived.bsiSgdBuyRateIdr
              : midSar;
        const sellRate =
          valasCur === 'USD'
            ? derived.bsiUsdSellRateIdr
            : valasCur === 'SGD'
              ? derived.bsiSgdSellRateIdr
              : midSar;

        setCurrentPrice(String(sellRate));
        if (shouldFillBuyPrice) {
          setAvgBuyPrice(String(buyRate));
        }
        if (!name.trim()) {
          setName(getBsiDefaultValasSpec(valasCur, state.market).productName);
        }
        setGoogleSymbol(`${valasCur}-IDR (BSI)`);
        setSourceUrl('https://open.er-api.com/v6/latest/IDR');
        setLookupInfo(
          valasCur === 'SAR'
            ? `${fxSourceLabel}: 1 SAR = ${formatIDR(sellRate)}` +
                (shouldFillBuyPrice
                  ? ' · Kurs Beli & Pasar diisi otomatis'
                  : ' · Kurs Pasar diperbarui (Kurs Beli historis tetap)')
            : `${fxSourceLabel} (BSI ${valasCur}): Kurs Beli ${formatIDR(buyRate)} · Kurs Jual/Cair ${formatIDR(sellRate)}` +
                (shouldFillBuyPrice
                  ? ' · Kurs Beli & Jual/Cair diisi otomatis'
                  : ' · Kurs Jual/Cair diperbarui (Kurs Beli historis tetap)')
        );
        return;
      }

      if (categoryType === 'rdpu') {
        let resolvedQuote = null;
        try {
          resolvedQuote = await fetchSingleGoogleQuote(
            {
              ticker: cleanTicker,
              assetClass: fundSubClass,
              currency: 'IDR',
              name,
            },
            authToken
          );
        } catch {
          resolvedQuote = null;
        }

        if (resolvedQuote && resolvedQuote.price > 0) {
          setCurrentPrice(String(resolvedQuote.price));
          if (shouldFillBuyPrice) {
            setAvgBuyPrice(String(resolvedQuote.price));
          }
          setGoogleSymbol(resolvedQuote.googleSymbol);
          setSourceUrl(resolvedQuote.sourceUrl);
          setLookupInfo(
            `${resolvedQuote.source}: ${formatUnitPrice(resolvedQuote.price, 'IDR', fundSubClass)}` +
              (shouldFillBuyPrice
                ? ' · NAB Beli & Pasar diisi otomatis'
                : ' · NAB Pasar diperbarui (NAB Beli historis tetap)')
          );
          return;
        }

        const presetMatch =
          MUTUAL_FUND_PRESETS.find((p) => p.id === selectedPresetId) ??
          MUTUAL_FUND_PRESETS.find(
            (p) =>
              p.ticker.toUpperCase() === cleanTicker ||
              p.name.toLowerCase() === name.trim().toLowerCase()
          ) ??
          MUTUAL_FUND_PRESETS.find((p) => p.assetClass === fundSubClass);

        if (presetMatch) {
          setCurrentPrice(String(presetMatch.nab));
          if (shouldFillBuyPrice) {
            setAvgBuyPrice(String(presetMatch.nab));
          }
          if (!presetHolding) {
            setName(presetMatch.name);
            setExpectedCagr(String(presetMatch.cagr));
            setHistoricalCagr(String(presetMatch.cagr));
            setDividendYield(String(presetMatch.dividendYield));
          }
          setLookupInfo(
            `Acuan NAB Terkini (${presetMatch.tag}): ${formatUnitPrice(presetMatch.nab, 'IDR', presetMatch.assetClass)}` +
              (shouldFillBuyPrice
                ? ' · NAB Beli & Pasar diisi otomatis'
                : ' · NAB Pasar diperbarui (NAB Beli historis tetap)')
          );
          return;
        }

        throw new Error(`Data NAB untuk "${cleanTicker}" belum ditemukan.`);
      }

      const targetClass: AssetClass =
        categoryType === 'saham_idx'
          ? 'saham_idx'
          : categoryType === 'saham_us'
            ? cleanTicker.includes('ETF') ||
              cleanTicker === 'VOO' ||
              cleanTicker === 'SPUS' ||
              cleanTicker === 'HLAL' ||
              cleanTicker === 'QQQ'
              ? 'etf'
              : 'saham_us'
            : goldType;

      const quote = await fetchSingleGoogleQuote(
        {
          ticker: cleanTicker,
          assetClass: targetClass,
          currency: categoryType === 'saham_us' ? 'USD' : currency,
          name,
        },
        authToken
      );
      setCurrentPrice(String(quote.price));
      if (shouldFillBuyPrice) {
        setAvgBuyPrice(String(quote.price));
      }
      setName(quote.name);
      const resolvedCurrency: CurrencyCode =
        quote.currency === 'USD' || quote.currency === 'SGD' || quote.currency === 'SAR'
          ? quote.currency
          : 'IDR';
      setCurrency(resolvedCurrency);
      if (typeof quote.dividendYield === 'number' && Number.isFinite(quote.dividendYield)) {
        setDividendYield(String(quote.dividendYield));
      }
      if (typeof quote.historicalCagr === 'number' && Number.isFinite(quote.historicalCagr)) {
        setHistoricalCagr(String(quote.historicalCagr));
        setExpectedCagr(String(quote.historicalCagr));
      }
      setGoogleSymbol(quote.googleSymbol);
      setSourceUrl(quote.sourceUrl);
      setLookupInfo(
        `${quote.source}: ${quote.googleSymbol} = ${formatCurrency(quote.price, resolvedCurrency)}` +
          (typeof quote.dividendYield === 'number' ? ` · Div. Yield ${quote.dividendYield}%` : '') +
          (typeof quote.historicalCagr === 'number' ? ` · CAGR 5Th ${quote.historicalCagr}%` : '') +
          (shouldFillBuyPrice
            ? ' · Harga Beli & Pasar diisi otomatis'
            : ' · Harga Pasar diperbarui (Harga Beli historis tetap)')
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengambil harga pasar.');
    } finally {
      setLookupLoading(false);
    }
  };

  if (!isOpen) return null;

  const resolveTargetAssetClass = (): AssetClass => {
    if (categoryType === 'saham_idx') return 'saham_idx';
    if (categoryType === 'saham_us') {
      const upper = ticker.toUpperCase();
      return upper.includes('ETF') || upper === 'VOO' || upper === 'SPUS' || upper === 'HLAL' || upper === 'QQQ'
        ? 'etf'
        : 'saham_us';
    }
    if (categoryType === 'emas') return goldType;
    if (categoryType === 'valas') return 'valas';
    return fundSubClass;
  };

  const targetAssetClass = resolveTargetAssetClass();
  const isValas = categoryType === 'valas';
  const cleanUpperTicker = ticker.trim().toUpperCase();
  const autoMatchedHolding =
    !presetHolding && cleanUpperTicker
      ? state.holdings.find(
          (h) =>
            h.ticker.trim().toUpperCase() === cleanUpperTicker &&
            h.assetClass === targetAssetClass
        )
      : undefined;
  const effectiveExistingHolding =
    presetHolding && holdingActionMode === 'edit'
      ? undefined
      : presetHolding ?? autoMatchedHolding;

  const activeUnitLabel = effectiveExistingHolding ? effectiveExistingHolding.unitLabel : unitLabel;
  const isLot = activeUnitLabel === 'lot';
  const multiplier = isLot ? 100 : 1;

  const fxRateForAsset =
    currency === 'USD'
      ? state.market.usdIdrRate || 16000
      : currency === 'SGD'
        ? state.market.sgdIdrRate || 11900
        : currency === 'SAR'
          ? state.market.sarIdrRate || 4250
          : 1;

  const numAvgBuy = Number(avgBuyPrice) || 0;
  const numCurrent = Number(currentPrice) || 0;
  const numCapitalInput = Math.max(0, Number(capitalDeposited) || 0);
  const capitalNative =
    currency === 'IDR' || depositCurrency === 'NATIVE'
      ? numCapitalInput
      : fxRateForAsset > 0
        ? numCapitalInput / fxRateForAsset
        : 0;

  const numValasAvailable = Math.max(0, Number(valasAvailableUnits) || 0);
  const numValasBlocked = Math.max(0, Number(valasBlockedUnits) || 0);
  const numUnits = isValas
    ? numValasAvailable + numValasBlocked
    : numAvgBuy > 0 && capitalNative > 0
      ? Number((capitalNative / (numAvgBuy * multiplier)).toFixed(6))
      : 0;

  const addedSharesCount = activeUnitLabel === 'lot' ? numUnits * 100 : numUnits;

  const isAddingToHolding = Boolean(effectiveExistingHolding);
  const prevTotalUnits = effectiveExistingHolding
    ? effectiveExistingHolding.assetClass === 'valas'
      ? getValasBalanceBreakdown(effectiveExistingHolding).totalUnits
      : effectiveExistingHolding.units
    : 0;
  const effectiveTotalUnits = isAddingToHolding
    ? prevTotalUnits + numUnits
    : numUnits;
  const totalSharesAfterAdd =
    activeUnitLabel === 'lot' ? effectiveTotalUnits * 100 : effectiveTotalUnits;

  const effectiveWeightedAvg = (() => {
    if (!isAddingToHolding || !effectiveExistingHolding) return numAvgBuy;
    const totalU = prevTotalUnits + numUnits;
    if (totalU <= 0) return numAvgBuy;
    return (prevTotalUnits * effectiveExistingHolding.avgBuyPrice + numUnits * numAvgBuy) / totalU;
  })();

  const effectiveUnits = numUnits * multiplier;
  const costBasisNative = isValas ? effectiveUnits * numAvgBuy : capitalNative;
  const marketValueNative = effectiveUnits * numCurrent;

  const costBasisIdr = isValas
    ? effectiveUnits *
      (numAvgBuy > 100
        ? numAvgBuy
        : toIDR(
            numAvgBuy,
            currency,
            state.market.usdIdrRate,
            state.market.sgdIdrRate ?? 11900,
            state.market.sarIdrRate ?? 4250
          ))
    : currency !== 'IDR' && depositCurrency === 'IDR'
      ? numCapitalInput
      : toIDR(
          costBasisNative,
          currency,
          state.market.usdIdrRate,
          state.market.sgdIdrRate ?? 11900,
          state.market.sarIdrRate ?? 4250
        );
  const marketValueIdr = isValas
    ? effectiveUnits *
      (numCurrent > 100
        ? numCurrent
        : toIDR(
            numCurrent,
            currency,
            state.market.usdIdrRate,
            state.market.sgdIdrRate ?? 11900,
            state.market.sarIdrRate ?? 4250
          ))
    : toIDR(
        marketValueNative,
        currency,
        state.market.usdIdrRate,
        state.market.sgdIdrRate ?? 11900,
        state.market.sarIdrRate ?? 4250
      );
  const gainIdr = marketValueIdr - costBasisIdr;
  const gainPct = costBasisIdr > 0 ? (gainIdr / costBasisIdr) * 100 : 0;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!ticker.trim()) {
      setError('Kode ticker / nama instrumen wajib diisi.');
      return;
    }
    if (!isValas && numAvgBuy <= 0) {
      setError('Masukkan Harga Beli / NAB yang valid (harus lebih dari 0).');
      return;
    }
    if (numUnits <= 0 && (!presetHolding || holdingActionMode === 'add_position')) {
      setError(
        isValas
          ? 'Masukkan nominal Saldo Tersedia atau Saldo Blokir yang valid (total saldo harus > 0).'
          : 'Masukkan Modal yang Disetor yang valid (harus lebih dari 0).'
      );
      return;
    }

    const parsedExpCagr =
      targetAssetClass === 'valas'
        ? 0
        : expectedCagr.trim() !== '' && Number.isFinite(Number(expectedCagr))
          ? Number(expectedCagr)
          : (presetHolding?.expectedCagr ?? ASSET_CLASS_MAP[targetAssetClass]?.defaultCagr ?? 10);
    const parsedHistCagr =
      targetAssetClass === 'valas'
        ? 0
        : historicalCagr.trim() !== '' && Number.isFinite(Number(historicalCagr))
          ? Number(historicalCagr)
          : (presetHolding?.historicalCagr ?? parsedExpCagr);
    const activeValasCurrency =
      presetHolding && holdingActionMode === 'edit' ? presetHolding.currency : currency;
    const parsedDivYield =
      targetAssetClass === 'valas' && activeValasCurrency !== 'USD'
        ? 0
        : dividendYield.trim() !== '' && Number.isFinite(Number(dividendYield))
          ? Number(dividendYield)
          : 0;

    if (presetHolding && holdingActionMode === 'edit') {
      const editValasAvail = isValas ? numValasAvailable : undefined;
      const editValasBlocked = isValas ? numValasBlocked : undefined;
      onSubmit({
        mode: 'existing',
        actionType: 'edit_holding',
        holdingId: presetHolding.id,
        assetClass: categoryType === 'rdpu' ? fundSubClass : presetHolding.assetClass,
        ticker: ticker.trim().toUpperCase(),
        name: name.trim() || ticker.trim().toUpperCase(),
        currency: presetHolding.currency,
        units: isValas
          ? (editValasAvail ?? 0) + (editValasBlocked ?? 0)
          : numUnits > 0
            ? numUnits
            : presetHolding.units,
        availableUnits: editValasAvail,
        blockedUnits: editValasBlocked,
        blockedNote: isValas ? valasBlockedNote.trim() : undefined,
        unitLabel: presetHolding.unitLabel,
        avgBuyPrice: numAvgBuy > 0 ? numAvgBuy : presetHolding.avgBuyPrice,
        currentPrice: numCurrent > 0 ? numCurrent : presetHolding.currentPrice,
        expectedCagr: parsedExpCagr,
        historicalCagr: parsedHistCagr,
        dividendYield: parsedDivYield,
        firstPurchasedAt: firstPurchasedAt || presetHolding.firstPurchasedAt || todayStr,
        googleSymbol,
        sourceUrl,
      });
      onClose();
      return;
    }

    onSubmit({
      mode,
      actionType: 'add_position',
      holdingId: effectiveExistingHolding?.id,
      assetClass: targetAssetClass,
      ticker: ticker.trim().toUpperCase(),
      name: name.trim() || ticker.trim().toUpperCase(),
      currency,
      units: numUnits,
      availableUnits: targetAssetClass === 'valas' ? numValasAvailable : undefined,
      blockedUnits: targetAssetClass === 'valas' ? numValasBlocked : undefined,
      blockedNote: targetAssetClass === 'valas' ? valasBlockedNote.trim() : undefined,
      unitLabel: activeUnitLabel,
      avgBuyPrice: numAvgBuy,
      currentPrice: numCurrent,
      expectedCagr: parsedExpCagr,
      historicalCagr: parsedHistCagr,
      dividendYield: parsedDivYield,
      firstPurchasedAt: firstPurchasedAt || todayStr,
      walletId: mode === 'new_purchase' ? walletId : undefined,
      recordAsExpense: mode === 'new_purchase' ? recordAsExpense : undefined,
      note: note.trim(),
      googleSymbol,
      sourceUrl,
    });
    onClose();
  };

  const isNavAsset = categoryType === 'rdpu' && isMutualFundNavAsset(fundSubClass);
  const presetValasBreakdown =
    presetHolding && presetHolding.assetClass === 'valas'
      ? getValasBalanceBreakdown(presetHolding)
      : null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-sm overflow-y-auto">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="asset-modal-title"
        className="w-full max-w-2xl rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-7 shadow-2xl my-8 transition-all"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
          <div>
            <h2
              id="asset-modal-title"
              className="font-display text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2"
            >
              <span>{presetHolding ? 'Kelola Posisi Aset' : '+ Tambah Aset / Investasi'}</span>
              {presetHolding && (
                <span className="text-sm font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                  · {presetHolding.ticker}
                </span>
              )}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {presetHolding
                ? presetValasBreakdown
                  ? `Total: ${formatCurrency(presetValasBreakdown.totalUnits, presetHolding.currency)} (✓ Tersedia: ${formatCurrency(presetValasBreakdown.availableUnits, presetHolding.currency)} · 🔒 Blokir: ${formatCurrency(presetValasBreakdown.blockedUnits, presetHolding.currency)}) @ ${formatUnitPrice(presetHolding.avgBuyPrice, presetHolding.currency, presetHolding.assetClass)}`
                  : `Kepemilikan saat ini: ${presetHolding.units} ${presetHolding.unitLabel} @ ${formatUnitPrice(presetHolding.avgBuyPrice, presetHolding.currency, presetHolding.assetClass)}`
                : 'Catat aset yang sudah dimiliki (saldo awal) atau lakukan pembelian investasi baru'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal"
            className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Action Toggle if presetHolding exists */}
        {presetHolding ? (
          <div className="mt-4 grid grid-cols-2 gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
            <button
              type="button"
              onClick={() => {
                setHoldingActionMode('add_position');
                setCapitalDeposited('');
                setDepositCurrency('IDR');
                setValasAvailableUnits('');
                setValasBlockedUnits('0');
              }}
              className={`px-3 py-2 text-xs font-semibold rounded-md transition-colors ${
                holdingActionMode === 'add_position'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
              }`}
            >
              + Tambah Modal / Beli Lagi (Average Up/Down)
            </button>
            <button
              type="button"
              onClick={() => {
                setHoldingActionMode('edit');
                const mult = presetHolding.unitLabel === 'lot' ? 100 : 1;
                const totalCapitalNative = presetHolding.units * mult * presetHolding.avgBuyPrice;
                setDepositCurrency('NATIVE');
                setCapitalDeposited(
                  presetHolding.currency === 'IDR'
                    ? String(Math.round(totalCapitalNative))
                    : String(Number(totalCapitalNative.toFixed(4)))
                );
                if (presetHolding.assetClass === 'valas') {
                  const b = getValasBalanceBreakdown(presetHolding);
                  setValasAvailableUnits(String(b.availableUnits));
                  setValasBlockedUnits(String(b.blockedUnits));
                  setValasBlockedNote(b.blockedNote);
                }
              }}
              className={`px-3 py-2 text-xs font-semibold rounded-md transition-colors ${
                holdingActionMode === 'edit'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
              }`}
            >
              Edit Data &amp; Harga Pasar
            </button>
          </div>
        ) : null}

        {/* 1. Mode Pencatatan */}
        {!presetHolding || holdingActionMode === 'add_position' ? (
          <div className="mt-4">
            <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-xl">
              <button
                type="button"
                onClick={() => setMode('existing')}
                className={`px-3.5 py-2.5 text-xs rounded-lg transition-all text-left flex flex-col justify-center ${
                  mode === 'existing'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm font-semibold'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                }`}
              >
                <span>Mode 1: Aset Sudah Dimiliki (Saldo Awal)</span>
                <span className="text-[10px] text-slate-500 font-normal mt-0.5">
                  Input portofolio lama tanpa memotong saldo kas/RDN
                </span>
              </button>

              <button
                type="button"
                onClick={() => setMode('new_purchase')}
                className={`px-3.5 py-2.5 text-xs rounded-lg transition-all text-left flex flex-col justify-center ${
                  mode === 'new_purchase'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm font-semibold'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                }`}
              >
                <span>Mode 2: Pembelian Baru (Transaksi)</span>
                <span className="text-[10px] text-slate-500 font-normal mt-0.5">
                  Potong saldo kas/RDN &amp; catat di riwayat transaksi
                </span>
              </button>
            </div>
          </div>
        ) : null}

        {/* 2. Pilihan Kelas Aset (5 Kategori Utama) */}
        {!presetHolding && (
          <div className="mt-5">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
              Pilih Kelas Aset
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
              {[
                { id: 'saham_idx', label: 'Saham Syariah (ISSI)' },
                { id: 'saham_us', label: 'Saham & ETF Global' },
                { id: 'rdpu', label: 'Reksa Dana & Sukuk' },
                { id: 'emas', label: 'Logam Mulia (Emas)' },
                { id: 'valas', label: 'Investasi Valas' },
              ].map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => applyCategory(item.id as CategoryType)}
                  className={`px-2 py-2 text-xs font-medium rounded-lg transition-all text-center ${
                    categoryType === item.id
                      ? 'bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-400 shadow-sm font-bold'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {!presetHolding && categoryType === 'saham_idx' && (
            <div>
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1.5">
                Rekomendasi Saham Syariah ISSI / JII:
              </p>
              <div className="flex flex-wrap gap-1.5">
                {ISSI_PRESETS.map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => {
                      setTicker(p);
                      setName(`${p} Tbk`);
                      setCurrency('IDR');
                      setUnitLabel('lot');
                    }}
                    className={`px-2.5 py-1 rounded-md text-xs font-mono font-medium border transition-colors ${
                      ticker === p
                        ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                        : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100'
                    }`}
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>
          )}

          {!presetHolding && categoryType === 'saham_us' && (
            <div>
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1.5">
                Rekomendasi Saham &amp; ETF Syariah Global:
              </p>
              <div className="flex flex-wrap gap-1.5">
                {GLOBAL_PRESETS.map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => {
                      setTicker(p);
                      setName(
                        p === 'SPUS'
                          ? 'SP Funds S&P 500 Sharia Industry ETF'
                          : p === 'HLAL'
                            ? 'Wahed FTSE USA Shariah ETF'
                            : `${p} Global Corp`
                      );
                      setCurrency('USD');
                      setUnitLabel('share');
                    }}
                    className={`px-2.5 py-1 rounded-md text-xs font-mono font-medium border transition-colors ${
                      ticker === p
                        ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                        : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100'
                    }`}
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>
          )}

          {categoryType === 'rdpu' && (!presetHolding || holdingActionMode === 'edit') && (
            <div className="space-y-2.5">
              {!presetHolding && (
                <div className="flex flex-wrap items-center gap-2 p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Sub-Kelas Instrumen:
                  </span>
                  {(
                    [
                      ['rdpu', 'RDPU (Dana Darurat)'],
                      ['rdpt', 'RDPT (Pend. Tetap)'],
                      ['rdpo', 'RDPO (Obligasi/Proteksi)'],
                      ['sukuk', 'Sukuk (SR/ST/Korporasi)'],
                    ] as const
                  ).map(([subId, subLabel]) => (
                    <label key={subId} className="flex items-center gap-1.5 text-xs cursor-pointer">
                      <input
                        type="radio"
                        name="fundSubClass"
                        checked={fundSubClass === subId}
                        onChange={() => {
                          setFundSubClass(subId);
                          const match = MUTUAL_FUND_PRESETS.find((p) => p.assetClass === subId);
                          if (match) {
                            setSelectedPresetId(match.id);
                            setTicker(match.ticker);
                            setName(match.name);
                            setCurrency('IDR');
                            setUnitLabel('unit');
                            setAvgBuyPrice(String(match.nab));
                            setCurrentPrice(String(match.nab));
                            setExpectedCagr(String(match.cagr));
                            setHistoricalCagr(String(match.cagr));
                            setDividendYield(String(match.dividendYield));
                          }
                        }}
                        className="text-emerald-600"
                      />
                      <span>{subLabel}</span>
                    </label>
                  ))}
                </div>
              )}

              <div>
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1.5">
                  Preset Reksa Dana &amp; NAB Terkini (4 Desimal):
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {MUTUAL_FUND_PRESETS.map((p) => {
                    const isSelected = selectedPresetId === p.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          setSelectedPresetId(p.id);
                          setFundSubClass(p.assetClass);
                          setName(p.name);
                          setCurrency('IDR');
                          setUnitLabel('unit');
                          setCurrentPrice(String(p.nab));
                          setExpectedCagr(String(p.cagr));
                          setHistoricalCagr(String(p.cagr));
                          setDividendYield(String(p.dividendYield));
                          if (!presetHolding || holdingActionMode !== 'edit') {
                            setTicker(p.ticker);
                            setAvgBuyPrice(String(p.nab));
                          }
                        }}
                        className={`px-3 py-2 rounded-lg text-left border transition-colors ${
                          isSelected
                            ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200'
                            : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold truncate">{p.name}</span>
                          <span className="text-[10px] font-mono uppercase tracking-wider text-slate-500 dark:text-slate-400 shrink-0">
                            {p.assetClass}
                          </span>
                        </div>
                        <div className="mt-0.5 flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                          <span className="truncate">{p.tag}</span>
                          <span className="font-mono tabular-nums font-medium text-slate-800 dark:text-slate-200 shrink-0">
                            NAB {formatUnitPrice(p.nab, 'IDR', p.assetClass)} · {p.cagr}%
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {!presetHolding && categoryType === 'emas' && (
            <div className="flex items-center gap-3 p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">Jenis Simpanan Emas:</span>
              <label className="flex items-center gap-1.5 text-xs cursor-pointer">
                <input
                  type="radio"
                  name="goldType"
                  checked={goldType === 'emas'}
                  onChange={() => {
                    setGoldType('emas');
                    setTicker('ANTAM');
                    setName('Emas Batangan Antam 24K');
                    setUnitLabel('gram');
                    setAvgBuyPrice(String(state.market.goldAntamRetailPriceIdr || 1585000));
                    setCurrentPrice(String(state.market.goldAntamBuybackPriceIdr || 1540000));
                  }}
                  className="text-emerald-600"
                />
                <span>Emas Fisik / Antam</span>
              </label>
              <label className="flex items-center gap-1.5 text-xs cursor-pointer">
                <input
                  type="radio"
                  name="goldType"
                  checked={goldType === 'e_emas'}
                  onChange={() => {
                    setGoldType('e_emas');
                    setTicker('E-EMAS');
                    setName('e-Emas Bank Syariah Indonesia (BSI)');
                    setUnitLabel('gram');
                    setAvgBuyPrice(String(state.market.eGoldBsiRetailPriceIdr || 1580000));
                    setCurrentPrice(String(state.market.eGoldBsiBuybackPriceIdr || 1535000));
                  }}
                  className="text-emerald-600"
                />
                <span>e-Emas Digital (BSI)</span>
              </label>
            </div>
          )}

          {categoryType === 'valas' && (
            <div className="space-y-2.5">
              {!presetHolding && (
                <div className="flex flex-wrap items-center gap-3 p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Pilihan Mata Uang (BSI Multicurrency):
                  </span>
                  {(['USD', 'SGD', 'SAR'] as CurrencyCode[]).map((c) => (
                    <label
                      key={c}
                      className="flex items-center gap-1.5 text-xs font-mono font-medium cursor-pointer"
                    >
                      <input
                        type="radio"
                        name="valasCurrency"
                        checked={currency === c}
                        onChange={() => {
                          const spec = getBsiDefaultValasSpec(c, state.market);
                          setCurrency(c);
                          setTicker(c);
                          setName(spec.productName);
                          setAvgBuyPrice(String(spec.buyRate));
                          setCurrentPrice(String(spec.sellRate));
                          setExpectedCagr('0');
                          setHistoricalCagr('0');
                          setDividendYield(String(spec.defaultYieldPct));
                        }}
                        className="text-emerald-600"
                      />
                      <span>{c}</span>
                    </label>
                  ))}
                </div>
              )}

              {(() => {
                const activeSpec = getBsiDefaultValasSpec(currency, state.market);
                return (
                  <div className="rounded-lg border border-cyan-200 dark:border-cyan-900/60 bg-cyan-50/70 dark:bg-cyan-950/25 px-3 py-2.5 text-xs">
                    <p className="font-semibold text-cyan-900 dark:text-cyan-200">
                      {activeSpec.akadBadge}
                    </p>
                    <p className="mt-0.5 text-[11px] text-cyan-800/90 dark:text-cyan-300/90">
                      {currency === 'USD'
                        ? 'Nilai pasar memakai Kurs Jual/Cair BSI. Estimasi bagi hasil tahunan USD (default 0,50%) dikenakan PPh Final 20% pada kalkulator DJP.'
                        : currency === 'SGD'
                          ? 'Nilai pasar memakai Kurs Jual/Cair BSI. Tabungan Multicurrency Wadiah SGD memiliki imbal hasil tetap 0% (bonus sukarela bank).'
                          : 'Penilaian memakai kurs IDR/SAR aktif tanpa proyeksi dividen.'}
                    </p>
                  </div>
                );
              })()}
            </div>
          )}

          {/* Core Input Fields */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5 items-end">
            <div className="sm:col-span-5">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                {categoryType === 'rdpu' ? 'Kode / Seri Produk' : 'Kode / Ticker'}
              </label>
              <input
                type="text"
                required
                value={ticker}
                onChange={(e) => setTicker(e.target.value)}
                placeholder="Mis. TLKM, BRIS, SPUS"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono text-slate-900 dark:text-slate-100 uppercase"
              />
            </div>

            <div className="sm:col-span-4">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Nama Produk / Emiten
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Nama Perusahaan / Reksa Dana"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>

            <div className="sm:col-span-3">
              <button
                type="button"
                onClick={() => void handleLookupGoogle()}
                disabled={lookupLoading}
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-emerald-600/40 bg-emerald-50 dark:bg-emerald-950/30 px-3 py-2 text-xs font-medium text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-950/50 disabled:opacity-60 min-h-[40px]"
              >
                <Search className="w-3.5 h-3.5" />
                <span>{lookupLoading ? 'Mencari...' : 'Cek Harga'}</span>
              </button>
            </div>
          </div>

          {lookupInfo && (
            <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
              {lookupInfo}
            </p>
          )}

          {/* Units and Pricing */}
          {categoryType === 'valas' ? (
            <div className="space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-medium text-[#009E73] dark:text-[#28C79B] mb-1">
                    {isAddingToHolding
                      ? `+ Tambahan Saldo Tersedia (${currency})`
                      : `Saldo Tersedia (Available) (${currency})`}
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={valasAvailableUnits}
                    onChange={(e) => setValasAvailableUnits(e.target.value)}
                    placeholder="0.00"
                    className="w-full rounded-lg border border-emerald-400/70 dark:border-emerald-800 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100"
                  />
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    Bebas digunakan, ditransfer, atau dicairkan
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#E69F00] dark:text-amber-400 mb-1">
                    {isAddingToHolding
                      ? `+ Tambahan Saldo Blokir (${currency})`
                      : `Saldo Blokir / Tertahan (Blocked) (${currency})`}
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={valasBlockedUnits}
                    onChange={(e) => setValasBlockedUnits(e.target.value)}
                    placeholder="0.00"
                    className="w-full rounded-lg border border-amber-400/70 dark:border-amber-800 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100"
                  />
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    Saldo mengendap / tertahan bank (tidak dapat ditarik)
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5 items-center">
                <div className="sm:col-span-7">
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Catatan / Alasan Blokir (Opsional)
                  </label>
                  <input
                    type="text"
                    maxLength={200}
                    value={valasBlockedNote}
                    onChange={(e) => setValasBlockedNote(e.target.value)}
                    placeholder="Mis. Saldo mengendap minimum BSI atau Hold transaksi"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
                  />
                </div>

                <div className="sm:col-span-5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/70 px-3.5 py-2">
                  <span className="text-[10px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
                    Total Saldo Valas Otomatis
                  </span>
                  <span className="font-mono tabular-nums text-sm font-bold text-slate-900 dark:text-slate-100">
                    {formatCurrency(numUnits, currency)}
                  </span>
                  <span className="block text-[10px] font-mono text-slate-500 dark:text-slate-400">
                    {formatCurrency(numValasAvailable, currency)} + {formatCurrency(numValasBlocked, currency)}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    {currency === 'USD' || currency === 'SGD'
                      ? `Kurs Beli Rata-Rata ${currency} (BSI - IDR)`
                      : 'Kurs Beli Rata-Rata (IDR)'}
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    required
                    value={avgBuyPrice}
                    onChange={(e) => setAvgBuyPrice(e.target.value)}
                    placeholder="0"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono text-slate-900 dark:text-slate-100"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    {currency === 'USD' || currency === 'SGD'
                      ? `Kurs Jual/Cair ${currency} Saat Ini (BSI - IDR)`
                      : 'Kurs Pasar Saat Ini (IDR)'}
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    required
                    value={currentPrice}
                    onChange={(e) => setCurrentPrice(e.target.value)}
                    placeholder="0"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                      {isAddingToHolding
                        ? `+ Modal yang Disetor (${currency !== 'IDR' && depositCurrency === 'IDR' ? 'IDR' : currency})`
                        : `Modal yang Disetor (${currency !== 'IDR' && depositCurrency === 'IDR' ? 'IDR' : currency})`}
                    </label>
                    {currency !== 'IDR' && (
                      <div className="inline-flex rounded-md border border-slate-300 dark:border-slate-700 overflow-hidden text-[10px] font-mono">
                        <button
                          type="button"
                          onClick={() => setDepositCurrency('IDR')}
                          className={`px-1.5 py-0.5 transition-colors ${
                            depositCurrency === 'IDR'
                              ? 'bg-emerald-600 text-white font-semibold'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          IDR
                        </button>
                        <button
                          type="button"
                          onClick={() => setDepositCurrency('NATIVE')}
                          className={`px-1.5 py-0.5 transition-colors ${
                            depositCurrency === 'NATIVE'
                              ? 'bg-emerald-600 text-white font-semibold'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          {currency}
                        </button>
                      </div>
                    )}
                  </div>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    required={!presetHolding || holdingActionMode === 'add_position'}
                    value={capitalDeposited}
                    onChange={(e) => setCapitalDeposited(e.target.value)}
                    placeholder="Mis. 1000000"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono text-slate-900 dark:text-slate-100"
                  />
                  {numUnits > 0 && (
                    <p className="text-[11px] text-emerald-700 dark:text-emerald-400 font-mono mt-0.5">
                      {categoryType === 'saham_idx'
                        ? `≈ ${addedSharesCount.toLocaleString('id-ID', { maximumFractionDigits: 2 })} lembar (${numUnits.toLocaleString('id-ID', { maximumFractionDigits: 4 })} ${activeUnitLabel})`
                        : `≈ ${numUnits.toLocaleString('id-ID', { maximumFractionDigits: 4 })} ${activeUnitLabel}`}
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    {isNavAsset
                      ? isAddingToHolding
                        ? `NAB Beli Transaksi Ini (IDR)`
                        : 'NAB Beli Rata-Rata (IDR)'
                      : isAddingToHolding
                        ? `Harga Beli Transaksi Ini (${currency})`
                        : `Harga Beli / Satuan (${currency})`}
                  </label>
                  <input
                    type="number"
                    min="0"
                    step={isNavAsset ? '0.0001' : 'any'}
                    required
                    value={avgBuyPrice}
                    onChange={(e) => setAvgBuyPrice(e.target.value)}
                    placeholder={isNavAsset ? '1511.4829' : '0'}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono text-slate-900 dark:text-slate-100"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    {isNavAsset
                      ? 'NAB Pasar Saat Ini (IDR)'
                      : `Harga Pasar Saat Ini (${currency})`}
                  </label>
                  <input
                    type="number"
                    min="0"
                    step={isNavAsset ? '0.0001' : 'any'}
                    required
                    value={currentPrice}
                    onChange={(e) => setCurrentPrice(e.target.value)}
                    placeholder={isNavAsset ? '1511.4829' : '0'}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>
            </div>
          )}

          {isAddingToHolding && effectiveExistingHolding && numUnits > 0 && (
            <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/30 p-3.5 space-y-2 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 text-emerald-800 dark:text-emerald-300 font-semibold">
                <div className="flex items-center gap-1.5">
                  <Calculator className="w-4 h-4" />
                  <span>Penyesuaian Otomatis Harga Rata-Rata &amp; Jumlah Kepemilikan:</span>
                </div>
                {!presetHolding && (
                  <span className="text-[11px] font-mono text-emerald-700 dark:text-emerald-400">
                    Digabung dengan {effectiveExistingHolding.ticker} yang sudah dimiliki
                  </span>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-emerald-900 dark:text-emerald-200 font-mono pt-1">
                <div>
                  <p className="text-[11px] text-emerald-700 dark:text-emerald-400">
                    {categoryType === 'saham_idx' ? 'Saham Dibeli:' : 'Unit / Berat Dibeli:'}
                  </p>
                  <p className="font-bold text-sm">
                    {categoryType === 'saham_idx'
                      ? `${addedSharesCount.toLocaleString('id-ID', { maximumFractionDigits: 2 })} lembar`
                      : `${numUnits.toLocaleString('id-ID', { maximumFractionDigits: 4 })} ${activeUnitLabel}`}
                  </p>
                  {categoryType === 'saham_idx' && (
                    <p className="text-[10px] text-emerald-700/80 dark:text-emerald-400/80">
                      ({numUnits.toLocaleString('id-ID', { maximumFractionDigits: 4 })} {activeUnitLabel})
                    </p>
                  )}
                </div>
                <div>
                  <p className="text-[11px] text-emerald-700 dark:text-emerald-400">Total Kepemilikan Baru:</p>
                  <p className="font-bold text-sm">
                    {categoryType === 'saham_idx'
                      ? `${totalSharesAfterAdd.toLocaleString('id-ID', { maximumFractionDigits: 2 })} lembar`
                      : `${effectiveTotalUnits.toLocaleString('id-ID', { maximumFractionDigits: 4 })} ${activeUnitLabel}`}
                  </p>
                  <p className="text-[10px] text-emerald-700/80 dark:text-emerald-400/80">
                    {categoryType === 'saham_idx'
                      ? `${effectiveTotalUnits.toLocaleString('id-ID', { maximumFractionDigits: 4 })} ${activeUnitLabel} (lama: ${prevTotalUnits.toLocaleString('id-ID', { maximumFractionDigits: 4 })})`
                      : `Sebelumnya: ${prevTotalUnits.toLocaleString('id-ID', { maximumFractionDigits: 4 })} ${activeUnitLabel}`}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-emerald-700 dark:text-emerald-400">Harga Beli Rata-Rata Baru:</p>
                  <p className="font-bold text-sm">
                    {formatUnitPrice(
                      effectiveWeightedAvg,
                      currency,
                      effectiveExistingHolding.assetClass
                    )}
                  </p>
                  <p className="text-[10px] text-emerald-700/80 dark:text-emerald-400/80">
                    Lama: {formatUnitPrice(effectiveExistingHolding.avgBuyPrice, currency, effectiveExistingHolding.assetClass)}
                  </p>
                </div>
              </div>
            </div>
          )}

          {mode === 'new_purchase' && (
            <div className="space-y-2.5">
              <div>
                <label htmlFor="asset-wallet-select" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Sumber Dompet Pembayaran Kas (Saldo Dipotong)
                </label>
                <select
                  id="asset-wallet-select"
                  value={walletId}
                  onChange={(e) => setWalletId(e.target.value)}
                  style={OPTION_STYLE}
                  className={SELECT_BASE_CLASSES}
                >
                  {availableWallets.map((w) => (
                    <option
                      key={w.id}
                      value={w.id}
                      style={OPTION_STYLE}
                      className="bg-[#0F172A] text-[#F8FAFC] py-2"
                    >
                      {w.name} ({formatCurrency(w.balance, w.currency)})
                    </option>
                  ))}
                </select>
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={recordAsExpense}
                  onChange={(e) => setRecordAsExpense(e.target.checked)}
                  className="rounded border-slate-400 text-emerald-600"
                />
                <span>
                  Catat ke halaman Pengeluaran (kategori <strong>Pembelian Investasi</strong>)
                </span>
              </label>
            </div>
          )}

          {/* CAGR, Dividend & First Purchased Date */}
          {categoryType === 'valas' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Tanggal Beli / Setor Pertama
                </label>
                <input
                  type="date"
                  value={firstPurchasedAt}
                  max={todayStr}
                  onChange={(e) => setFirstPurchasedAt(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {currency === 'USD'
                    ? 'Estimasi Bagi Hasil Tahunan (%) — Opsional'
                    : 'Imbal Hasil Akad Wadiah (%)'}
                </label>
                <input
                  type="number"
                  min="0"
                  max={currency === 'USD' ? '10' : '0'}
                  step="0.05"
                  disabled={currency !== 'USD'}
                  value={currency === 'USD' ? dividendYield : '0'}
                  onChange={(e) => setDividendYield(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono text-slate-900 dark:text-slate-100 disabled:bg-slate-100 disabled:dark:bg-slate-800/60 disabled:text-slate-500"
                />
                <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                  {currency === 'USD'
                    ? 'Acuan BSI Mudharabah USD: 0,25% – 1,00% p.a. (default 0,50%, PPh Final 20%).'
                    : 'Dikunci 0% sesuai akad Wadiah (bonus sukarela bank).'}
                </p>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Tanggal Beli Pertama
                </label>
                <input
                  type="date"
                  value={firstPurchasedAt}
                  max={todayStr}
                  onChange={(e) => setFirstPurchasedAt(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Target CAGR (%/thn)
                </label>
                <input
                  type="number"
                  step="0.1"
                  value={expectedCagr}
                  onChange={(e) => setExpectedCagr(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  CAGR Historis 3–5Th (%)
                </label>
                <input
                  type="number"
                  step="0.1"
                  value={historicalCagr}
                  onChange={(e) => setHistoricalCagr(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Dividen / Kupon (%)
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.1"
                  value={dividendYield}
                  onChange={(e) => setDividendYield(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Catatan / Referensi (opsional)
            </label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Mis. Portofolio lama dari sekuritas Mirae / IPOT"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
            />
          </div>

          {/* Validasi & Pratinjau Otomatis */}
          <div className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-4 space-y-2 text-xs">
            <p className="font-semibold text-slate-900 dark:text-slate-100 text-[11px] uppercase tracking-wider">
              Pratinjau Nilai Investasi &amp; Imbal Hasil:
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1 font-mono">
              <div className="rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-2.5">
                <span className="text-[10px] text-slate-500 block">Total Modal Disetor:</span>
                <span className="font-bold text-slate-900 dark:text-slate-100 text-sm">
                  {formatIDR(costBasisIdr)}
                </span>
                {currency !== 'IDR' && (
                  <span className="text-[11px] text-slate-400 block">
                    {formatCurrency(costBasisNative, currency)}
                  </span>
                )}
              </div>

              <div className="rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-2.5">
                <span className="text-[10px] text-slate-500 block">Estimasi Nilai Pasar:</span>
                <span className="font-bold text-emerald-700 dark:text-emerald-400 text-sm">
                  {formatIDR(marketValueIdr)}
                </span>
                {currency !== 'IDR' && (
                  <span className="text-[11px] text-slate-400 block">
                    {formatCurrency(marketValueNative, currency)}
                  </span>
                )}
              </div>

              <div className="rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-2.5">
                <span className="text-[10px] text-slate-500 block">Unrealized Gain/Loss:</span>
                <span
                  className={`font-bold text-sm ${
                    gainIdr >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                  }`}
                >
                  {formatIDR(gainIdr, true)}
                </span>
                <span
                  className={`text-[11px] block ${
                    gainIdr >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'
                  }`}
                >
                  ({gainPct >= 0 ? '+' : ''}{gainPct.toFixed(2)}%)
                </span>
              </div>
            </div>
          </div>

          {error && <p className="text-xs font-medium text-rose-600 dark:text-rose-400">{error}</p>}

          <div className="pt-2 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[40px]"
            >
              Batal
            </button>
            <button
              type="submit"
              className="rounded-lg bg-emerald-700 dark:bg-emerald-600 px-5 py-2 text-xs font-semibold text-white hover:bg-emerald-800 dark:hover:bg-emerald-500 min-h-[40px] shadow-sm"
            >
              {presetHolding ? 'Simpan Perubahan Aset' : 'Simpan Aset ke Portofolio'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
