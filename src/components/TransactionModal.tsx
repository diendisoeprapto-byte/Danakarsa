import React, { useEffect, useState } from 'react';
import { Search, X } from 'lucide-react';
import { fetchSingleGoogleQuote } from '../services/googleFinanceClient';
import {
  AssetClass,
  CurrencyCode,
  FinanceAppState,
  InvestmentHolding,
  TransactionType,
} from '../types/finance';
import {
  ASSET_CLASS_LIST,
  ASSET_CLASS_MAP,
  EXPENSE_CATEGORY_PRESETS,
  formatCurrency,
  INCOME_CATEGORY_PRESETS,
  toIDR,
} from '../utils/financeMath';

export interface TransactionSubmitPayload {
  type: TransactionType;
  date: string;
  walletId: string;
  targetWalletId?: string;
  amount: number;
  currency: CurrencyCode;
  category: string;
  note: string;
  holdingId?: string;
  ticker?: string;
  newTicker?: string;
  newName?: string;
  assetClass?: AssetClass;
  units?: number;
  unitLabel?: InvestmentHolding['unitLabel'];
  unitPrice?: number;
  expectedCagr?: number;
  historicalCagr?: number;
  dividendYield?: number;
  realizedGainIdr?: number;
  deductFromWallet?: boolean;
  googleSymbol?: string;
  sourceUrl?: string;
}

interface TransactionModalProps {
  isOpen: boolean;
  state: FinanceAppState;
  authToken: string | null;
  initialType?: TransactionType;
  presetAssetClass?: AssetClass;
  presetHoldingId?: string;
  onClose: () => void;
  onSubmit: (payload: TransactionSubmitPayload) => void;
}

export const TransactionModal: React.FC<TransactionModalProps> = ({
  isOpen,
  state,
  authToken,
  initialType = 'buy_investment',
  presetAssetClass,
  presetHoldingId,
  onClose,
  onSubmit,
}) => {
  const todayStr = new Date().toISOString().slice(0, 10);

  const [type, setType] = useState<TransactionType>(initialType);
  const [date, setDate] = useState(todayStr);
  const [walletId, setWalletId] = useState(state.wallets[0]?.id ?? '');
  const [targetWalletId, setTargetWalletId] = useState(
    state.wallets[1]?.id ?? state.wallets[0]?.id ?? ''
  );
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState('Gaji Bulanan');
  const [note, setNote] = useState('');

  // Investment specific
  const [buyMode, setBuyMode] = useState<'existing' | 'new'>('new');
  const [selectedHoldingId, setSelectedHoldingId] = useState(state.holdings[0]?.id ?? '');
  const [assetClass, setAssetClass] = useState<AssetClass>('saham_idx');
  const [ticker, setTicker] = useState('');
  const [assetName, setAssetName] = useState('');
  const [currency, setCurrency] = useState<CurrencyCode>('IDR');
  const [units, setUnits] = useState('');
  const [unitLabel, setUnitLabel] = useState<InvestmentHolding['unitLabel']>('lembar');
  const [unitPrice, setUnitPrice] = useState('');
  const [expectedCagr, setExpectedCagr] = useState('11.5');
  const [historicalCagr, setHistoricalCagr] = useState('11.5');
  const [dividendYield, setDividendYield] = useState('2.0');
  const [incomeHoldingId, setIncomeHoldingId] = useState('');
  const [deductFromWallet, setDeductFromWallet] = useState(true);
  const [googleSymbol, setGoogleSymbol] = useState<string | undefined>(undefined);
  const [sourceUrl, setSourceUrl] = useState<string | undefined>(undefined);
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupInfo, setLookupInfo] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setError('');
    setLookupInfo('');
    setGoogleSymbol(undefined);
    setSourceUrl(undefined);
    setIncomeHoldingId('');
    setType(initialType);
    setDate(todayStr);
    if (state.wallets.length > 0) {
      setWalletId(state.wallets[0].id);
      setTargetWalletId(state.wallets[1]?.id ?? state.wallets[0].id);
    }
    if (initialType === 'expense') {
      setCategory('Kebutuhan Rumah Tangga');
    } else if (initialType === 'income') {
      setCategory('Gaji Bulanan');
    }

    if (presetHoldingId) {
      const h = state.holdings.find((item) => item.id === presetHoldingId);
      if (h) {
        setBuyMode('existing');
        setSelectedHoldingId(h.id);
        setAssetClass(h.assetClass);
        setCurrency(h.currency);
        setUnitLabel(h.unitLabel);
        setUnitPrice(String(h.currentPrice));
        setUnits('');
        const matchWallet = state.wallets.find((w) => w.currency === h.currency) ?? state.wallets[0];
        if (matchWallet) setWalletId(matchWallet.id);
        return;
      }
    }

    if (presetAssetClass) {
      const meta = ASSET_CLASS_MAP[presetAssetClass];
      setBuyMode('new');
      setAssetClass(presetAssetClass);
      setCurrency(meta.defaultCurrency);
      setUnitLabel(meta.defaultUnitLabel);
      setExpectedCagr(String(meta.defaultCagr));
      setUnitPrice(
        presetAssetClass === 'emas' || presetAssetClass === 'e_emas'
          ? String(state.market.goldPricePerGramIdr)
          : ''
      );
      const matchWallet =
        state.wallets.find((w) => w.currency === meta.defaultCurrency) ?? state.wallets[0];
      if (matchWallet) setWalletId(matchWallet.id);
    }
  }, [
    isOpen,
    initialType,
    presetAssetClass,
    presetHoldingId,
    state.holdings,
    state.wallets,
    state.market.goldPricePerGramIdr,
    todayStr,
  ]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const selectedWallet = state.wallets.find((w) => w.id === walletId) ?? state.wallets[0];
  const activeHolding = state.holdings.find((h) => h.id === selectedHoldingId);

  const handleAssetClassChange = (nextClass: AssetClass) => {
    setAssetClass(nextClass);
    const meta = ASSET_CLASS_MAP[nextClass];
    setCurrency(meta.defaultCurrency);
    setUnitLabel(meta.defaultUnitLabel);
    setExpectedCagr(String(meta.defaultCagr));
    setGoogleSymbol(undefined);
    setSourceUrl(undefined);
    setLookupInfo('');
    if (nextClass === 'emas' || nextClass === 'e_emas') {
      setUnitPrice(String(state.market.goldPricePerGramIdr));
    }
    const matchWallet = state.wallets.find((w) => w.currency === meta.defaultCurrency);
    if (matchWallet) setWalletId(matchWallet.id);
  };

  const handleLookupGooglePrice = async () => {
    const queryTicker =
      buyMode === 'existing' ? activeHolding?.googleSymbol || activeHolding?.ticker || '' : ticker;
    const queryClass = buyMode === 'existing' ? activeHolding?.assetClass : assetClass;
    const queryCurrency = buyMode === 'existing' ? activeHolding?.currency : currency;

    if (!queryTicker.trim()) {
      setError('Masukkan kode ticker terlebih dahulu (mis. BBCA, NVDA, VOO).');
      return;
    }

    setLookupLoading(true);
    setError('');
    setLookupInfo('');
    try {
      const quote = await fetchSingleGoogleQuote(
        {
          ticker: queryTicker.trim(),
          assetClass: queryClass,
          currency: queryCurrency,
          name: buyMode === 'existing' ? activeHolding?.name : assetName,
        },
        authToken
      );

      setUnitPrice(String(quote.price));
      const resolvedCurrency: CurrencyCode =
        quote.currency === 'USD' || quote.currency === 'SGD' || quote.currency === 'SAR'
          ? quote.currency
          : 'IDR';
      if (buyMode === 'new') {
        setAssetName(quote.name);
        setCurrency(resolvedCurrency);
        const matchWallet = state.wallets.find((w) => w.currency === resolvedCurrency);
        if (matchWallet) setWalletId(matchWallet.id);
        if (typeof quote.dividendYield === 'number' && Number.isFinite(quote.dividendYield)) {
          setDividendYield(String(quote.dividendYield));
        }
        if (typeof quote.historicalCagr === 'number' && Number.isFinite(quote.historicalCagr)) {
          setHistoricalCagr(String(quote.historicalCagr));
          setExpectedCagr(String(quote.historicalCagr));
        }
        setGoogleSymbol(quote.googleSymbol);
        setSourceUrl(quote.sourceUrl);
      }
      setLookupInfo(
        `${quote.source}: ${quote.googleSymbol} = ${formatCurrency(quote.price, resolvedCurrency)}`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal cek harga di Google Finance.');
    } finally {
      setLookupLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!selectedWallet) {
      setError('Buat minimal satu dompet terlebih dahulu.');
      return;
    }

    if (type === 'income' || type === 'expense' || type === 'transfer') {
      const amt = Number(amount);
      if (!amt || amt <= 0) {
        setError('Masukkan nominal transaksi yang valid.');
        return;
      }
      if (type === 'transfer' && targetWalletId === walletId) {
        setError('Pilih dompet tujuan yang berbeda.');
        return;
      }
      const linkedHolding =
        type === 'income' && incomeHoldingId
          ? state.holdings.find((h) => h.id === incomeHoldingId)
          : undefined;
      onSubmit({
        type,
        date,
        walletId: selectedWallet.id,
        targetWalletId: type === 'transfer' ? targetWalletId : undefined,
        amount: amt,
        currency: selectedWallet.currency,
        category:
          type === 'transfer'
            ? 'Transfer Antar Dompet'
            : category.trim() || (type === 'income' ? 'Pemasukan' : 'Pengeluaran'),
        holdingId: linkedHolding?.id,
        ticker: linkedHolding?.ticker,
        assetClass: linkedHolding?.assetClass,
        note: note.trim(),
      });
      onClose();
      return;
    }

    if (type === 'buy_investment') {
      const u = Number(units);
      const p = Number(unitPrice);
      if (!u || u <= 0 || !p || p <= 0) {
        setError('Masukkan jumlah unit dan harga per unit yang valid.');
        return;
      }
      if (buyMode === 'existing') {
        if (!activeHolding) {
          setError('Pilih aset investasi yang ingin ditambah.');
          return;
        }
        const multiplier = activeHolding.unitLabel === 'lot' ? 100 : 1;
        const totalAmt = u * multiplier * p;
        onSubmit({
          type: 'buy_investment',
          date,
          walletId: selectedWallet.id,
          amount: totalAmt,
          currency: activeHolding.currency,
          category: `Beli ${ASSET_CLASS_MAP[activeHolding.assetClass].shortLabel}`,
          note:
            note.trim() ||
            `Pembelian tambahan ${u} ${activeHolding.unitLabel} ${activeHolding.ticker}`,
          holdingId: activeHolding.id,
          assetClass: activeHolding.assetClass,
          units: u,
          unitPrice: p,
          deductFromWallet,
        });
        onClose();
        return;
      } else {
        if (!ticker.trim()) {
          setError('Masukkan kode / ticker instrumen (mis. BBCA, NVDA, VOO, RDPU, ANTAM).');
          return;
        }
        const multiplier = unitLabel === 'lot' ? 100 : 1;
        const totalAmt = u * multiplier * p;
        onSubmit({
          type: 'buy_investment',
          date,
          walletId: selectedWallet.id,
          amount: totalAmt,
          currency,
          category: `Beli ${ASSET_CLASS_MAP[assetClass].shortLabel}`,
          note: note.trim() || `Pembelian baru ${u} ${unitLabel} ${ticker.trim().toUpperCase()}`,
          newTicker: ticker.trim().toUpperCase(),
          newName: assetName.trim() || ticker.trim().toUpperCase(),
          assetClass,
          units: u,
          unitLabel,
          unitPrice: p,
          expectedCagr: Number(expectedCagr) || ASSET_CLASS_MAP[assetClass].defaultCagr,
          historicalCagr: Number(historicalCagr) || Number(expectedCagr) || ASSET_CLASS_MAP[assetClass].defaultCagr,
          dividendYield: Number(dividendYield) || 0,
          deductFromWallet,
          googleSymbol,
          sourceUrl,
        });
        onClose();
        return;
      }
    }

    if (type === 'sell_investment') {
      if (!activeHolding) {
        setError('Pilih instrumen yang akan dijual.');
        return;
      }
      const u = Number(units);
      const p = Number(unitPrice);
      if (!u || u <= 0 || u > activeHolding.units) {
        setError(
          `Jumlah jual harus antara 0 dan ${activeHolding.units} ${activeHolding.unitLabel}.`
        );
        return;
      }
      if (!p || p <= 0) {
        setError('Masukkan harga jual per unit yang valid.');
        return;
      }
      const multiplier = activeHolding.unitLabel === 'lot' ? 100 : 1;
      const totalAmt = u * multiplier * p;
      const gainNative = (p - activeHolding.avgBuyPrice) * u * multiplier;
      const realizedGainIdr = toIDR(
        gainNative,
        activeHolding.currency,
        state.market.usdIdrRate,
        state.market.sgdIdrRate ?? 11900,
        state.market.sarIdrRate ?? 4250
      );
      onSubmit({
        type: 'sell_investment',
        date,
        walletId: selectedWallet.id,
        amount: totalAmt,
        currency: activeHolding.currency,
        category: `Jual ${ASSET_CLASS_MAP[activeHolding.assetClass].shortLabel}`,
        note: note.trim() || `Penjualan ${u} ${activeHolding.unitLabel} ${activeHolding.ticker}`,
        holdingId: activeHolding.id,
        ticker: activeHolding.ticker,
        assetClass: activeHolding.assetClass,
        units: u,
        unitPrice: p,
        realizedGainIdr,
        deductFromWallet: true,
      });
      onClose();
    }
  };

  const estimatedBuyTotal = (() => {
    const u = Number(units) || 0;
    const p = Number(unitPrice) || 0;
    const lbl =
      type === 'buy_investment' && buyMode === 'existing'
        ? activeHolding?.unitLabel ?? 'unit'
        : type === 'sell_investment'
          ? activeHolding?.unitLabel ?? 'unit'
          : unitLabel;
    const mult = lbl === 'lot' ? 100 : 1;
    return u * mult * p;
  })();

  const activeCurrency: CurrencyCode =
    type === 'buy_investment' && buyMode === 'existing'
      ? activeHolding?.currency ?? 'IDR'
      : type === 'sell_investment'
        ? activeHolding?.currency ?? 'IDR'
        : type === 'buy_investment'
          ? currency
          : selectedWallet?.currency ?? 'IDR';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm overflow-y-auto">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="tx-modal-title"
        className="w-full max-w-xl rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-2xl my-8"
      >
        <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
          <h2
            id="tx-modal-title"
            className="font-display text-lg font-bold text-slate-900 dark:text-slate-100"
          >
            Catat Transaksi Keuangan &amp; Investasi
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal"
            className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Transaction Type Tabs */}
        <div className="mt-4 grid grid-cols-2 sm:grid-cols-5 gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
          {(
            [
              ['buy_investment', 'Beli Aset'],
              ['sell_investment', 'Jual Aset'],
              ['income', 'Pemasukan'],
              ['expense', 'Pengeluaran'],
              ['transfer', 'Transfer'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => {
                setType(key);
                setError('');
                setLookupInfo('');
                if (key === 'income') setCategory('Gaji / Penghasilan');
                if (key === 'expense') setCategory('Kebutuhan Bulanan');
              }}
              className={`px-2 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                type === key
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Tanggal
              </label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                {type === 'sell_investment' || type === 'income' ? 'Masuk ke Dompet' : 'Sumber Dompet'}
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
          </div>

          {(type === 'income' || type === 'expense' || type === 'transfer') && (
            <>
              {type === 'transfer' ? (
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Dompet Tujuan
                  </label>
                  <select
                    value={targetWalletId}
                    onChange={(e) => setTargetWalletId(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                  >
                    {state.wallets.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name} ({w.currency})
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Kategori
                  </label>
                  <input
                    type="text"
                    required
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    placeholder={
                      type === 'income' ? 'Mis. Gaji, Bonus, Dividen' : 'Mis. Kebutuhan Rumah Tangga'
                    }
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                  />
                  {(type === 'expense' || type === 'income') && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {(type === 'expense' ? EXPENSE_CATEGORY_PRESETS : INCOME_CATEGORY_PRESETS).map(
                        (preset) => (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => setCategory(preset)}
                            className={`px-2.5 py-1 rounded-md text-[11px] font-medium border transition-colors ${
                              category === preset
                                ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                                : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                            }`}
                          >
                            {preset}
                          </button>
                        )
                      )}
                    </div>
                  )}
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Nominal ({selectedWallet?.currency ?? 'IDR'})
                </label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  required
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="0"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono text-slate-900 dark:text-slate-100"
                />
              </div>

              {type === 'income' &&
                state.holdings.length > 0 &&
                (category.toLowerCase().includes('dividen') ||
                  category.toLowerCase().includes('bagi hasil') ||
                  category.toLowerCase().includes('kupon') ||
                  category.toLowerCase().includes('imbal hasil') ||
                  category.toLowerCase().includes('yield')) && (
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Tautkan ke Aset Investasi (Untuk Dividen &amp; Pajak DJP)
                    </label>
                    <select
                      value={incomeHoldingId}
                      onChange={(e) => setIncomeHoldingId(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                    >
                      <option value="">Tidak ditautkan (Pemasukan umum)</option>
                      {state.holdings.map((h) => (
                        <option key={h.id} value={h.id}>
                          {h.ticker} — {h.name} ({ASSET_CLASS_MAP[h.assetClass].shortLabel})
                        </option>
                      ))}
                    </select>
                  </div>
                )}
            </>
          )}

          {type === 'buy_investment' && (
            <div className="space-y-3.5 pt-2 border-t border-slate-100 dark:border-slate-800">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setBuyMode('new')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium border ${
                      buyMode === 'new'
                        ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    Instrumen Baru
                  </button>
                  {state.holdings.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setBuyMode('existing')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium border ${
                        buyMode === 'existing'
                          ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      Tambah Kepemilikan Ada
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => void handleLookupGooglePrice()}
                  disabled={lookupLoading}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-600/40 bg-emerald-50 dark:bg-emerald-950/30 px-3 py-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-950/50 disabled:opacity-60"
                >
                  <Search className="w-3.5 h-3.5" />
                  <span>{lookupLoading ? 'Mencari...' : 'Cek Harga Google Finance'}</span>
                </button>
              </div>

              {buyMode === 'existing' ? (
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Pilih Aset Portofolio
                  </label>
                  <select
                    value={selectedHoldingId}
                    onChange={(e) => {
                      setSelectedHoldingId(e.target.value);
                      const found = state.holdings.find((h) => h.id === e.target.value);
                      if (found) setUnitPrice(String(found.currentPrice));
                    }}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                  >
                    {state.holdings.map((h) => (
                      <option key={h.id} value={h.id}>
                        {h.ticker} — {h.name} ({ASSET_CLASS_MAP[h.assetClass].shortLabel})
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Kelas Instrumen Investasi
                      </label>
                      <select
                        value={assetClass}
                        onChange={(e) => handleAssetClassChange(e.target.value as AssetClass)}
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                      >
                        {ASSET_CLASS_LIST.map((ac) => (
                          <option key={ac.id} value={ac.id}>
                            {ac.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Mata Uang Aset
                      </label>
                      <select
                        value={currency}
                        onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                      >
                        <option value="IDR">IDR (Rupiah)</option>
                        <option value="USD">USD (Dolar AS)</option>
                        <option value="SGD">SGD (Dolar Singapura)</option>
                        <option value="SAR">SAR (Riyal Saudi)</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Kode / Ticker (Google Finance)
                      </label>
                      <input
                        type="text"
                        required
                        value={ticker}
                        onChange={(e) => setTicker(e.target.value)}
                        placeholder="Mis. BBCA, NVDA, QQQ, BMRI"
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 uppercase"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Nama Produk / Emiten
                      </label>
                      <input
                        type="text"
                        value={assetName}
                        onChange={(e) => setAssetName(e.target.value)}
                        placeholder="Otomatis terisi saat cek harga"
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                      />
                    </div>
                  </div>
                </>
              )}

              {lookupInfo && (
                <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                  {lookupInfo}
                </p>
              )}

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Jumlah ({buyMode === 'existing' ? activeHolding?.unitLabel : unitLabel})
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    required
                    value={units}
                    onChange={(e) => setUnits(e.target.value)}
                    placeholder="0"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono text-slate-900 dark:text-slate-100"
                  />
                </div>

                {buyMode === 'new' && (
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Satuan
                    </label>
                    <select
                      value={unitLabel}
                      onChange={(e) =>
                        setUnitLabel(e.target.value as InvestmentHolding['unitLabel'])
                      }
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                    >
                      <option value="lembar">lembar</option>
                      <option value="lot">lot (100 lbr)</option>
                      <option value="share">share</option>
                      <option value="unit">unit (RD)</option>
                      <option value="gram">gram (Emas)</option>
                    </select>
                  </div>
                )}

                <div className={buyMode === 'existing' ? 'col-span-2' : ''}>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Harga Beli / Satuan ({activeCurrency})
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    required
                    value={unitPrice}
                    onChange={(e) => setUnitPrice(e.target.value)}
                    placeholder="0"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              {buyMode === 'new' && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Estimasi CAGR (%/thn)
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
                      Estimasi Dividen / Yield (%)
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

              <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={deductFromWallet}
                  onChange={(e) => setDeductFromWallet(e.target.checked)}
                  className="rounded border-slate-300"
                />
                <span>Potong saldo dari dompet sumber yang dipilih</span>
              </label>
            </div>
          )}

          {type === 'sell_investment' && (
            <div className="space-y-3.5 pt-2 border-t border-slate-100 dark:border-slate-800">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Pilih Aset yang Dijual
                </label>
                <select
                  value={selectedHoldingId}
                  onChange={(e) => {
                    setSelectedHoldingId(e.target.value);
                    const found = state.holdings.find((h) => h.id === e.target.value);
                    if (found) setUnitPrice(String(found.currentPrice));
                  }}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                >
                  {state.holdings.map((h) => (
                    <option key={h.id} value={h.id}>
                      {h.ticker} — Tersedia {h.units} {h.unitLabel}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Jumlah Jual ({activeHolding?.unitLabel ?? 'unit'})
                  </label>
                  <input
                    type="number"
                    min="0"
                    max={activeHolding?.units}
                    step="any"
                    required
                    value={units}
                    onChange={(e) => setUnits(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Harga Jual ({activeCurrency})
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    required
                    value={unitPrice}
                    onChange={(e) => setUnitPrice(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>
            </div>
          )}

          {(type === 'buy_investment' || type === 'sell_investment') && (
            <div className="rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 px-3.5 py-2.5 flex items-center justify-between text-xs">
              <span className="text-slate-600 dark:text-slate-400">Estimasi Total Nilai:</span>
              <span className="font-mono tabular-nums font-bold text-slate-900 dark:text-slate-100">
                {formatCurrency(estimatedBuyTotal, activeCurrency)}
              </span>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Catatan (opsional)
            </label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Mis. Pembelian rutin bulanan"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
            />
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
              className="rounded-lg bg-emerald-700 dark:bg-emerald-600 px-5 py-2 text-xs font-semibold text-white hover:bg-emerald-800 dark:hover:bg-emerald-500 min-h-[40px]"
            >
              Simpan Transaksi
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
