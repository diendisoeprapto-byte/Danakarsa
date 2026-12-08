import React, { useEffect, useState } from 'react';
import { Calculator, Check, ExternalLink, RefreshCw, Search, X } from 'lucide-react';
import { fetchSingleGoogleQuote } from '../services/googleFinanceClient';
import {
  AssetClass,
  AssetFormSubmitPayload,
  CurrencyCode,
  FinanceAppState,
  InvestmentHolding,
} from '../types/finance';

export type { AssetFormSubmitPayload };
import {
  ASSET_CLASS_MAP,
  formatCurrency,
  formatIDR,
  toIDR,
} from '../utils/financeMath';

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
const RDPU_PRESETS: Array<{
  name: string;
  ticker: string;
  class: FundSubClass;
  yield: string;
  cagr: string;
}> = [
  { name: 'Sucorinvest Sharia Money Market', ticker: 'SMMF', class: 'rdpu', yield: '4.85', cagr: '5.3' },
  { name: 'Bahana ABF Indonesia Bond Index', ticker: 'ABF-ID', class: 'rdpt', yield: '6.75', cagr: '6.9' },
  { name: 'Majoris Sukuk Negara Indonesia', ticker: 'MSNI', class: 'rdpo', yield: '6.5', cagr: '7.4' },
  { name: 'Sukuk Ritel Negara SR019', ticker: 'SR019', class: 'sukuk', yield: '6.4', cagr: '6.4' },
];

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
  const [mode, setMode] = useState<'existing' | 'new_purchase'>('existing');
  const [holdingActionMode, setHoldingActionMode] = useState<'add_position' | 'edit'>('add_position');

  // Selected Category
  const [categoryType, setCategoryType] = useState<CategoryType>('saham_idx');
  const [fundSubClass, setFundSubClass] = useState<FundSubClass>('rdpu');

  // Fields
  const [ticker, setTicker] = useState('');
  const [name, setName] = useState('');
  const [currency, setCurrency] = useState<CurrencyCode>('IDR');
  const [units, setUnits] = useState('');
  const [unitLabel, setUnitLabel] = useState<InvestmentHolding['unitLabel']>('lot');
  const [avgBuyPrice, setAvgBuyPrice] = useState('');
  const [currentPrice, setCurrentPrice] = useState('');
  const [expectedCagr, setExpectedCagr] = useState('11.5');
  const [historicalCagr, setHistoricalCagr] = useState('11.5');
  const [dividendYield, setDividendYield] = useState('2.8');
  const [firstPurchasedAt, setFirstPurchasedAt] = useState(todayStr);
  const [walletId, setWalletId] = useState(state.wallets[0]?.id ?? '');
  const [note, setNote] = useState('');

  // Emas specific
  const [goldType, setGoldType] = useState<'emas' | 'e_emas'>('emas');

  // Google Finance Lookup
  const [googleSymbol, setGoogleSymbol] = useState<string | undefined>(undefined);
  const [sourceUrl, setSourceUrl] = useState<string | undefined>(undefined);
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupInfo, setLookupInfo] = useState('');
  const [error, setError] = useState('');

  const applyCategory = (cat: CategoryType, overrideFundClass?: FundSubClass, overrideGoldType?: 'emas' | 'e_emas') => {
    setCategoryType(cat);
    setLookupInfo('');
    setError('');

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
      const matchPreset = RDPU_PRESETS.find((p) => p.class === targetSub) ?? RDPU_PRESETS[0];
      setTicker(matchPreset.ticker);
      setName(matchPreset.name);
      setCurrency('IDR');
      setUnitLabel('unit');
      setAvgBuyPrice(targetSub === 'sukuk' ? '1000000' : '1800');
      setCurrentPrice(targetSub === 'sukuk' ? '1000000' : '1895');
      setExpectedCagr(matchPreset.cagr);
      setHistoricalCagr(matchPreset.cagr);
      setDividendYield(matchPreset.yield);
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
      setTicker('USD');
      setName('Tabungan Valas USD');
      setCurrency('USD');
      setUnitLabel('unit');
      setAvgBuyPrice(String(state.market.usdIdrRate || 16000));
      setCurrentPrice(String(state.market.usdIdrRate || 16000));
      setExpectedCagr('3.5');
      setHistoricalCagr('3.2');
      setDividendYield('1.0');
    }
  };

  // Setup initial state when modal opens
  useEffect(() => {
    if (!isOpen) return;
    setError('');
    setLookupInfo('');
    setGoogleSymbol(undefined);
    setSourceUrl(undefined);

    if (state.wallets.length > 0) {
      setWalletId(state.wallets[0].id);
    }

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
      setUnits('');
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
      }
      return;
    }

    setHoldingActionMode('add_position');
    setMode('existing');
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
    if (!ticker.trim()) {
      setError('Masukkan kode ticker terlebih dahulu (mis. TLKM, BRIS, SPUS, NVDA, VOO).');
      return;
    }
    setLookupLoading(true);
    setError('');
    setLookupInfo('');
    try {
      const targetClass: AssetClass =
        categoryType === 'saham_idx'
          ? 'saham_idx'
          : categoryType === 'saham_us'
            ? ticker.toUpperCase().includes('ETF') || ticker.toUpperCase() === 'VOO' || ticker.toUpperCase() === 'SPUS' || ticker.toUpperCase() === 'HLAL'
              ? 'etf'
              : 'saham_us'
            : categoryType === 'emas'
              ? goldType
              : categoryType === 'valas'
                ? 'valas'
                : fundSubClass;

      const quote = await fetchSingleGoogleQuote(
        {
          ticker: ticker.trim().toUpperCase(),
          assetClass: targetClass,
          currency: categoryType === 'saham_us' ? 'USD' : currency,
          name,
        },
        authToken
      );
      setCurrentPrice(String(quote.price));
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
          (typeof quote.historicalCagr === 'number' ? ` · CAGR 5Th ${quote.historicalCagr}%` : '')
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengambil harga pasar.');
    } finally {
      setLookupLoading(false);
    }
  };

  if (!isOpen) return null;

  const isLot = unitLabel === 'lot';
  const multiplier = isLot ? 100 : 1;
  const numUnits = Number(units) || 0;
  const numAvgBuy = Number(avgBuyPrice) || 0;
  const numCurrent = Number(currentPrice) || 0;

  const isAddingToHolding = Boolean(presetHolding) && holdingActionMode === 'add_position';
  const effectiveTotalUnits = isAddingToHolding
    ? (presetHolding?.units ?? 0) + numUnits
    : numUnits;

  const effectiveWeightedAvg = (() => {
    if (!isAddingToHolding || !presetHolding) return numAvgBuy;
    const totalU = presetHolding.units + numUnits;
    if (totalU <= 0) return numAvgBuy;
    return (presetHolding.units * presetHolding.avgBuyPrice + numUnits * numAvgBuy) / totalU;
  })();

  const effectiveUnits = numUnits * multiplier;
  const costBasisNative = effectiveUnits * numAvgBuy;
  const marketValueNative = effectiveUnits * numCurrent;

  const isValas = categoryType === 'valas';
  const costBasisIdr = isValas
    ? effectiveUnits * (numAvgBuy > 100 ? numAvgBuy : toIDR(numAvgBuy, currency, state.market.usdIdrRate, state.market.sgdIdrRate ?? 11900, state.market.sarIdrRate ?? 4250))
    : toIDR(
        costBasisNative,
        currency,
        state.market.usdIdrRate,
        state.market.sgdIdrRate ?? 11900,
        state.market.sarIdrRate ?? 4250
      );
  const marketValueIdr = isValas
    ? effectiveUnits * (numCurrent > 100 ? numCurrent : toIDR(numCurrent, currency, state.market.usdIdrRate, state.market.sgdIdrRate ?? 11900, state.market.sarIdrRate ?? 4250))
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
    if (numUnits <= 0 && (!presetHolding || holdingActionMode === 'add_position')) {
      setError('Masukkan jumlah unit / lot yang valid (harus lebih dari 0).');
      return;
    }

    let targetAssetClass: AssetClass = 'saham_idx';
    if (categoryType === 'saham_idx') targetAssetClass = 'saham_idx';
    else if (categoryType === 'saham_us') {
      const upper = ticker.toUpperCase();
      targetAssetClass =
        upper.includes('ETF') || upper === 'VOO' || upper === 'SPUS' || upper === 'HLAL' || upper === 'QQQ'
          ? 'etf'
          : 'saham_us';
    } else if (categoryType === 'emas') {
      targetAssetClass = goldType;
    } else if (categoryType === 'valas') {
      targetAssetClass = 'valas';
    } else {
      targetAssetClass = fundSubClass;
    }

    if (presetHolding && holdingActionMode === 'edit') {
      onSubmit({
        mode: 'existing',
        actionType: 'edit_holding',
        holdingId: presetHolding.id,
        assetClass: presetHolding.assetClass,
        ticker: ticker.trim().toUpperCase(),
        name: name.trim() || ticker.trim().toUpperCase(),
        currency: presetHolding.currency,
        units: numUnits > 0 ? numUnits : presetHolding.units,
        unitLabel,
        avgBuyPrice: numAvgBuy > 0 ? numAvgBuy : presetHolding.avgBuyPrice,
        currentPrice: numCurrent > 0 ? numCurrent : presetHolding.currentPrice,
        expectedCagr: Number(expectedCagr) || presetHolding.expectedCagr,
        historicalCagr: Number(historicalCagr) || presetHolding.historicalCagr || presetHolding.expectedCagr,
        dividendYield: Number(dividendYield) || 0,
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
      holdingId: presetHolding?.id,
      assetClass: targetAssetClass,
      ticker: ticker.trim().toUpperCase(),
      name: name.trim() || ticker.trim().toUpperCase(),
      currency,
      units: numUnits,
      unitLabel,
      avgBuyPrice: numAvgBuy,
      currentPrice: numCurrent,
      expectedCagr: Number(expectedCagr) || ASSET_CLASS_MAP[targetAssetClass]?.defaultCagr || 10,
      historicalCagr: Number(historicalCagr) || Number(expectedCagr) || ASSET_CLASS_MAP[targetAssetClass]?.defaultCagr || 10,
      dividendYield: Number(dividendYield) || 0,
      firstPurchasedAt: firstPurchasedAt || todayStr,
      walletId: mode === 'new_purchase' ? walletId : undefined,
      note: note.trim(),
      googleSymbol,
      sourceUrl,
    });
    onClose();
  };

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
                ? `Kepemilikan saat ini: ${presetHolding.units} ${presetHolding.unitLabel} @ ${formatCurrency(presetHolding.avgBuyPrice, presetHolding.currency)}`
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
              onClick={() => setHoldingActionMode('add_position')}
              className={`px-3 py-2 text-xs font-semibold rounded-md transition-colors ${
                holdingActionMode === 'add_position'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
              }`}
            >
              + Tambah Unit / Lot (Average Up/Down)
            </button>
            <button
              type="button"
              onClick={() => {
                setHoldingActionMode('edit');
                setUnits(String(presetHolding.units));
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

          {!presetHolding && categoryType === 'rdpu' && (
            <div className="space-y-2.5">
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
                        const match = RDPU_PRESETS.find((p) => p.class === subId);
                        if (match) {
                          setTicker(match.ticker);
                          setName(match.name);
                          setExpectedCagr(match.cagr);
                          setHistoricalCagr(match.cagr);
                          setDividendYield(match.yield);
                          if (subId === 'sukuk') {
                            setAvgBuyPrice('1000000');
                            setCurrentPrice('1000000');
                          }
                        }
                      }}
                      className="text-emerald-600"
                    />
                    <span>{subLabel}</span>
                  </label>
                ))}
              </div>

              <div className="flex flex-wrap gap-1.5">
                {RDPU_PRESETS.map((p) => (
                  <button
                    key={p.ticker}
                    type="button"
                    onClick={() => {
                      setFundSubClass(p.class);
                      setTicker(p.ticker);
                      setName(p.name);
                      setCurrency('IDR');
                      setUnitLabel('unit');
                      setExpectedCagr(p.cagr);
                      setHistoricalCagr(p.cagr);
                      setDividendYield(p.yield);
                      if (p.class === 'sukuk') {
                        setAvgBuyPrice('1000000');
                        setCurrentPrice('1000000');
                      }
                    }}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium border transition-colors ${
                      ticker === p.ticker
                        ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                        : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100'
                    }`}
                  >
                    {p.name} ({p.ticker})
                  </button>
                ))}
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

          {!presetHolding && categoryType === 'valas' && (
            <div className="flex items-center gap-3 p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">Pilihan Mata Uang:</span>
              {(['USD', 'SGD', 'SAR'] as CurrencyCode[]).map((c) => (
                <label key={c} className="flex items-center gap-1.5 text-xs font-mono font-medium cursor-pointer">
                  <input
                    type="radio"
                    name="valasCurrency"
                    checked={currency === c}
                    onChange={() => {
                      setCurrency(c);
                      setTicker(c);
                      setName(`Simpanan Valas ${c}`);
                      const r =
                        c === 'USD'
                          ? state.market.usdIdrRate || 16000
                          : c === 'SGD'
                            ? state.market.sgdIdrRate || 11900
                            : state.market.sarIdrRate || 4250;
                      setAvgBuyPrice(String(r));
                      setCurrentPrice(String(r));
                    }}
                    className="text-emerald-600"
                  />
                  <span>{c}</span>
                </label>
              ))}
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
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                {isAddingToHolding
                  ? '+ Tambahan Unit / Lot'
                  : categoryType === 'saham_idx'
                    ? 'Jumlah Lot (1 lot = 100 lbr)'
                    : categoryType === 'emas'
                      ? 'Berat Emas (Gram)'
                      : categoryType === 'valas'
                        ? `Saldo Valas (${currency})`
                        : 'Jumlah Lembar / Unit'}
              </label>
              <input
                type="number"
                min="0"
                step="any"
                required={!presetHolding || holdingActionMode === 'add_position'}
                value={units}
                onChange={(e) => setUnits(e.target.value)}
                placeholder={isAddingToHolding ? 'Misal: 5' : '0'}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono text-slate-900 dark:text-slate-100"
              />
              {categoryType === 'saham_idx' && numUnits > 0 && (
                <p className="text-[11px] text-slate-500 font-mono mt-0.5">
                  = {(numUnits * 100).toLocaleString('id-ID')} lembar
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                {categoryType === 'valas' ? 'Kurs Beli Rata-Rata (IDR)' : `Harga Beli / Satuan (${currency})`}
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
                {categoryType === 'valas' ? 'Kurs Pasar Saat Ini (IDR)' : `Harga Pasar Saat Ini (${currency})`}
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

          {isAddingToHolding && presetHolding && numUnits > 0 && (
            <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/30 p-3.5 space-y-1.5 text-xs">
              <div className="flex items-center gap-1.5 text-emerald-800 dark:text-emerald-300 font-semibold">
                <Calculator className="w-4 h-4" />
                <span>Simulasi Perhitungan Harga Rata-Rata Tertimbang (Average Price):</span>
              </div>
              <div className="grid grid-cols-2 gap-2 text-emerald-900 dark:text-emerald-200 font-mono pt-1">
                <div>
                  <p className="text-[11px] text-emerald-700 dark:text-emerald-400">Total Unit Baru:</p>
                  <p className="font-bold text-sm">
                    {effectiveTotalUnits} {unitLabel}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-emerald-700 dark:text-emerald-400">Harga Beli Rata-Rata Baru:</p>
                  <p className="font-bold text-sm">
                    {formatCurrency(effectiveWeightedAvg, currency)}
                  </p>
                </div>
              </div>
            </div>
          )}

          {mode === 'new_purchase' && (
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Sumber Dompet Pembayaran Kas (Saldo Dipotong)
              </label>
              <select
                value={walletId}
                onChange={(e) => setWalletId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
              >
                {state.wallets.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name} ({formatCurrency(w.balance, w.currency)})
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* CAGR, Dividend & First Purchased Date */}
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
