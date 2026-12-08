import React, { useEffect, useMemo, useState } from 'react';
import { ExternalLink, Pencil, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { AssetClass, FinanceAppState, InvestmentHolding, TaxSettings } from '../types/finance';
import {
  ASSET_CLASS_LIST,
  ASSET_CLASS_MAP,
  calculateDjpTaxSummary,
  calculatePortfolioTotals,
  deriveBsiFxRates,
  formatCurrency,
  formatIDR,
  formatPct,
  formatUnitPrice,
  getHoldingMetrics,
  getValasBalanceBreakdown,
  isMutualFundNavAsset,
} from '../utils/financeMath';
import { DonutChart3D } from './DonutChart3D';

interface InvestmentsViewProps {
  state: FinanceAppState;
  isSyncingMarket: boolean;
  syncError: string;
  onSyncGoogleFinance: () => void;
  onToggleAutoSync: (enabled: boolean) => void;
  onOpenBuyModal: (presetAssetClass?: AssetClass, presetHoldingId?: string) => void;
  onOpenAssetModal: (presetAssetClass?: AssetClass, presetHolding?: InvestmentHolding) => void;
  onOpenSellModal: (holding: InvestmentHolding) => void;
  onUpdateHoldingPrice: (holdingId: string, newPrice: number) => void;
  onDeleteHolding: (holdingId: string) => void;
  onUpdateMarket: (
    usdIdrRate: number,
    sgdIdrRate: number,
    sarIdrRate: number,
    bsiUsdBuyRateIdr: number,
    bsiUsdSellRateIdr: number,
    bsiSgdBuyRateIdr: number,
    bsiSgdSellRateIdr: number,
    goldAntamBuybackPriceIdr: number,
    goldAntamRetailPriceIdr: number,
    eGoldBsiBuybackPriceIdr: number,
    eGoldBsiRetailPriceIdr: number,
    syncGoldAndValas: boolean
  ) => void;
  onUpdateTaxSettings: (next: TaxSettings) => void;
}

export const InvestmentsView: React.FC<InvestmentsViewProps> = ({
  state,
  isSyncingMarket,
  syncError,
  onSyncGoogleFinance,
  onToggleAutoSync,
  onOpenBuyModal,
  onOpenAssetModal,
  onOpenSellModal,
  onUpdateHoldingPrice,
  onDeleteHolding,
  onUpdateMarket,
  onUpdateTaxSettings,
}) => {
  const [selectedClass, setSelectedClass] = useState<'all' | AssetClass>('all');
  const [editingPriceId, setEditingPriceId] = useState<string | null>(null);
  const [priceDraft, setPriceDraft] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [showSptAssets, setShowSptAssets] = useState(false);

  const initialDerivedBsi = deriveBsiFxRates(state.market.usdIdrRate, state.market.sgdIdrRate || 11900);
  const [usdInput, setUsdInput] = useState(String(state.market.usdIdrRate));
  const [sgdInput, setSgdInput] = useState(String(state.market.sgdIdrRate || 11900));
  const [sarInput, setSarInput] = useState(String(state.market.sarIdrRate || 4250));
  const [bsiUsdBuyInput, setBsiUsdBuyInput] = useState(
    String(state.market.bsiUsdBuyRateIdr || initialDerivedBsi.bsiUsdBuyRateIdr)
  );
  const [bsiUsdSellInput, setBsiUsdSellInput] = useState(
    String(state.market.bsiUsdSellRateIdr || initialDerivedBsi.bsiUsdSellRateIdr)
  );
  const [bsiSgdBuyInput, setBsiSgdBuyInput] = useState(
    String(state.market.bsiSgdBuyRateIdr || initialDerivedBsi.bsiSgdBuyRateIdr)
  );
  const [bsiSgdSellInput, setBsiSgdSellInput] = useState(
    String(state.market.bsiSgdSellRateIdr || initialDerivedBsi.bsiSgdSellRateIdr)
  );
  const [antamBuybackInput, setAntamBuybackInput] = useState(
    String(state.market.goldAntamBuybackPriceIdr || 1540000)
  );
  const [antamRetailInput, setAntamRetailInput] = useState(
    String(state.market.goldAntamRetailPriceIdr || 1585000)
  );
  const [bsiBuybackInput, setBsiBuybackInput] = useState(
    String(state.market.eGoldBsiBuybackPriceIdr || 1535000)
  );
  const [bsiRetailInput, setBsiRetailInput] = useState(
    String(state.market.eGoldBsiRetailPriceIdr || 1580000)
  );
  const [marketSavedMsg, setMarketSavedMsg] = useState('');

  useEffect(() => {
    const derived = deriveBsiFxRates(state.market.usdIdrRate, state.market.sgdIdrRate || 11900);
    setUsdInput(String(Math.round(state.market.usdIdrRate)));
    setSgdInput(String(Math.round(state.market.sgdIdrRate || 11900)));
    setSarInput(String(Math.round(state.market.sarIdrRate || 4250)));
    setBsiUsdBuyInput(String(Math.round(state.market.bsiUsdBuyRateIdr || derived.bsiUsdBuyRateIdr)));
    setBsiUsdSellInput(String(Math.round(state.market.bsiUsdSellRateIdr || derived.bsiUsdSellRateIdr)));
    setBsiSgdBuyInput(String(Math.round(state.market.bsiSgdBuyRateIdr || derived.bsiSgdBuyRateIdr)));
    setBsiSgdSellInput(String(Math.round(state.market.bsiSgdSellRateIdr || derived.bsiSgdSellRateIdr)));
    setAntamBuybackInput(String(Math.round(state.market.goldAntamBuybackPriceIdr || 1540000)));
    setAntamRetailInput(String(Math.round(state.market.goldAntamRetailPriceIdr || 1585000)));
    setBsiBuybackInput(String(Math.round(state.market.eGoldBsiBuybackPriceIdr || 1535000)));
    setBsiRetailInput(String(Math.round(state.market.eGoldBsiRetailPriceIdr || 1580000)));
  }, [
    state.market.usdIdrRate,
    state.market.sgdIdrRate,
    state.market.sarIdrRate,
    state.market.bsiUsdBuyRateIdr,
    state.market.bsiUsdSellRateIdr,
    state.market.bsiSgdBuyRateIdr,
    state.market.bsiSgdSellRateIdr,
    state.market.goldAntamBuybackPriceIdr,
    state.market.goldAntamRetailPriceIdr,
    state.market.eGoldBsiBuybackPriceIdr,
    state.market.eGoldBsiRetailPriceIdr,
  ]);

  const totals = useMemo(() => calculatePortfolioTotals(state), [state]);
  const djp = useMemo(() => calculateDjpTaxSummary(state), [state]);
  const taxSettings: TaxSettings = state.taxSettings ?? {
    taxYear: new Date().getFullYear(),
    sahamIdDividendReinvested: true,
    pph17RatePct: 15,
    usWithholdingCreditIdr: 0,
    goldHasNpwp: true,
  };
  const currentYear = new Date().getFullYear();

  const filteredHoldings = useMemo(() => {
    if (selectedClass === 'all') return state.holdings;
    return state.holdings.filter((h) => h.assetClass === selectedClass);
  }, [state.holdings, selectedClass]);

  const handleSavePrice = (id: string) => {
    const val = Number(priceDraft);
    if (!Number.isNaN(val) && val > 0) {
      onUpdateHoldingPrice(id, val);
    }
    setEditingPriceId(null);
  };

  const handleApplyMarket = (syncGoldAndValas: boolean) => {
    const usd = Math.max(1000, Number(usdInput) || state.market.usdIdrRate);
    const sgd = Math.max(1000, Number(sgdInput) || state.market.sgdIdrRate || 11900);
    const sar = Math.max(500, Number(sarInput) || state.market.sarIdrRate || 4250);
    const derived = deriveBsiFxRates(usd, sgd);
    const bsiUsdBuy = Math.max(1000, Number(bsiUsdBuyInput) || derived.bsiUsdBuyRateIdr);
    const bsiUsdSell = Math.max(1000, Number(bsiUsdSellInput) || derived.bsiUsdSellRateIdr);
    const bsiSgdBuy = Math.max(1000, Number(bsiSgdBuyInput) || derived.bsiSgdBuyRateIdr);
    const bsiSgdSell = Math.max(1000, Number(bsiSgdSellInput) || derived.bsiSgdSellRateIdr);
    const antamBb = Math.max(100000, Number(antamBuybackInput) || state.market.goldAntamBuybackPriceIdr);
    const antamRt = Math.max(100000, Number(antamRetailInput) || state.market.goldAntamRetailPriceIdr);
    const bsiBb = Math.max(100000, Number(bsiBuybackInput) || state.market.eGoldBsiBuybackPriceIdr);
    const bsiRt = Math.max(100000, Number(bsiRetailInput) || state.market.eGoldBsiRetailPriceIdr);
    onUpdateMarket(
      usd,
      sgd,
      sar,
      bsiUsdBuy,
      bsiUsdSell,
      bsiSgdBuy,
      bsiSgdSell,
      antamBb,
      antamRt,
      bsiBb,
      bsiRt,
      syncGoldAndValas
    );
    setMarketSavedMsg(
      syncGoldAndValas
        ? 'Kurs cair BSI, valas & acuan emas diterapkan ke portofolio'
        : 'Asumsi kurs & pasar disimpan'
    );
    setTimeout(() => setMarketSavedMsg(''), 2500);
  };

  const formattedFxTime = state.market.fxSyncedAt
    ? new Date(state.market.fxSyncedAt).toLocaleString('id-ID', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : state.market.lastSyncedAt
      ? new Date(state.market.lastSyncedAt).toLocaleString('id-ID', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        })
      : 'Belum disinkronkan';

  const autoSyncEnabled = state.market.autoSyncEnabled ?? true;

  return (
    <div className="space-y-8">
      {/* Portfolio Summary Header & Live Google Finance Controls */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 flex flex-col justify-between">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Nilai Pasar Portofolio Investasi
              </p>
              <h1 className="mt-1 font-display text-2xl sm:text-3xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                {formatIDR(totals.totalInvestmentValueIdr)}
              </h1>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Total Modal (Cost Basis):{' '}
                <span className="font-mono tabular-nums font-medium text-slate-700 dark:text-slate-200">
                  {formatIDR(totals.totalInvestmentCostIdr)}
                </span>{' '}
                · Keuntungan:{' '}
                <span
                  className={`font-mono tabular-nums font-semibold ${
                    totals.totalUnrealizedGainIdr >= 0
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-rose-600 dark:text-rose-400'
                  }`}
                >
                  {formatIDR(totals.totalUnrealizedGainIdr, true)} (
                  {formatPct(totals.totalUnrealizedGainPct, true)})
                </span>
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onOpenAssetModal()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 dark:bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800 dark:hover:bg-emerald-500 transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
              >
                <Plus className="w-4 h-4" />
                <span>+ Tambah Aset / Investasi</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenBuyModal()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
              >
                <span>Transaksi Beli</span>
              </button>
            </div>
          </div>

          {/* Portfolio CAGR & Dividend KPI Strip */}
          <div className="mt-5 grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-4 border-t border-slate-100 dark:border-slate-800">
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 p-3">
              <p className="text-[11px] text-slate-500 dark:text-slate-400">CAGR Aktual</p>
              <p className="mt-0.5 text-sm font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                {totals.portfolioActualCagr.toFixed(2)}% / thn
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 p-3">
              <p className="text-[11px] text-slate-500 dark:text-slate-400">CAGR Historis 3–5Th</p>
              <p className="mt-0.5 text-sm font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                {totals.portfolioHistoricalCagr.toFixed(2)}% / thn
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 p-3">
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Dividend Yield Live</p>
              <p className="mt-0.5 text-sm font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                {totals.portfolioWeightedDividendYieldPct.toFixed(2)}%
              </p>
              <p className="text-[10px] font-mono tabular-nums text-slate-500 dark:text-slate-400 truncate">
                Est. {formatIDR(totals.totalAnnualYieldIdr)}/thn
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 p-3">
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Dividen Terealisasi</p>
              <p className="mt-0.5 text-sm font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400 truncate">
                {formatIDR(totals.totalRealizedDividendsIdr)}
              </p>
            </div>
          </div>

          {/* 10 Asset Classes Quick Summary Grid */}
          <div className="mt-4 grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            {ASSET_CLASS_LIST.map((meta) => {
              const bucket = totals.byAssetClass[meta.id];
              const isSelected = selectedClass === meta.id;
              return (
                <button
                  key={meta.id}
                  type="button"
                  onClick={() => setSelectedClass(isSelected ? 'all' : meta.id)}
                  className={`text-left rounded-lg border p-3 transition-colors ${
                    isSelected
                      ? 'border-emerald-600 bg-emerald-50/70 dark:bg-emerald-950/30'
                      : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-slate-700 dark:text-slate-300 truncate">
                      {meta.shortLabel}
                    </span>
                    <span
                      aria-hidden="true"
                      className="w-2 h-2 rounded-xs shrink-0"
                      style={{ backgroundColor: meta.color }}
                    />
                  </div>
                  <p className="mt-1 text-sm font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 truncate">
                    {formatIDR(bucket.valueIdr)}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Live Google Finance Market Feed & Manual Override */}
        <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                  Data Pasar Google Finance
                </h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Harga Saham IDX, Saham US, ETF, Kurs USD/IDR &amp; Emas tersinkron otomatis.
                </p>
              </div>
              <button
                type="button"
                onClick={onSyncGoogleFinance}
                disabled={isSyncingMarket}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 dark:bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isSyncingMarket ? 'animate-spin' : ''}`} />
                <span>{isSyncingMarket ? 'Sinkronisasi...' : 'Perbarui Live'}</span>
              </button>
            </div>

            <div className="mt-4 space-y-4">
              {/* Section 1: Nilai Tukar Valas Real-Time */}
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 p-3.5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100 uppercase tracking-wider">
                    Kurs Valas Real-Time (CORS API)
                  </h3>
                  <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                    USD · SGD · SAR
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Kurs Tengah 1 USD
                    </label>
                    <div className="relative">
                      <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-mono text-slate-400">Rp</span>
                      <input
                        type="number"
                        min="1000"
                        step="10"
                        value={usdInput}
                        onChange={(e) => setUsdInput(e.target.value)}
                        className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 pl-8 pr-2.5 py-1.5 text-xs font-mono font-medium text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Kurs Tengah 1 SGD
                    </label>
                    <div className="relative">
                      <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-mono text-slate-400">Rp</span>
                      <input
                        type="number"
                        min="1000"
                        step="10"
                        value={sgdInput}
                        onChange={(e) => setSgdInput(e.target.value)}
                        className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 pl-8 pr-2.5 py-1.5 text-xs font-mono font-medium text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Kurs 1 SAR (Riyal Saudi)
                    </label>
                    <div className="relative">
                      <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-mono text-slate-400">Rp</span>
                      <input
                        type="number"
                        min="500"
                        step="5"
                        value={sarInput}
                        onChange={(e) => setSarInput(e.target.value)}
                        className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 pl-8 pr-2.5 py-1.5 text-xs font-mono font-medium text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                      />
                    </div>
                  </div>
                </div>

                {/* Acuan Kurs Tabungan Multicurrency BSI (BYOND by BSI) */}
                <div className="pt-2.5 border-t border-slate-200/80 dark:border-slate-800 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-cyan-800 dark:text-cyan-300">
                      Tabungan Multicurrency BSI (BYOND by BSI)
                    </span>
                    <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                      Beli vs Jual/Cair
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div className="rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 p-2.5 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-semibold text-slate-800 dark:text-slate-200">
                          USD (BSI)
                        </span>
                        <span className="text-[10px] text-cyan-700 dark:text-cyan-400">
                          Akad Mudharabah
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[10px] text-slate-500 dark:text-slate-400 mb-0.5">
                            Kurs Beli USD (BSI)
                          </label>
                          <input
                            type="number"
                            min="1000"
                            step="10"
                            value={bsiUsdBuyInput}
                            onChange={(e) => setBsiUsdBuyInput(e.target.value)}
                            className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 text-xs font-mono text-slate-900 dark:text-slate-100"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] text-slate-500 dark:text-slate-400 mb-0.5">
                            Kurs Jual/Cair USD
                          </label>
                          <input
                            type="number"
                            min="1000"
                            step="10"
                            value={bsiUsdSellInput}
                            onChange={(e) => setBsiUsdSellInput(e.target.value)}
                            className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 text-xs font-mono font-semibold text-emerald-700 dark:text-emerald-400"
                          />
                        </div>
                      </div>
                    </div>

                    <div className="rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 p-2.5 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-semibold text-slate-800 dark:text-slate-200">
                          SGD (BSI)
                        </span>
                        <span className="text-[10px] text-slate-500 dark:text-slate-400">
                          Akad Wadiah · 0%
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[10px] text-slate-500 dark:text-slate-400 mb-0.5">
                            Kurs Beli SGD (BSI)
                          </label>
                          <input
                            type="number"
                            min="1000"
                            step="10"
                            value={bsiSgdBuyInput}
                            onChange={(e) => setBsiSgdBuyInput(e.target.value)}
                            className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 text-xs font-mono text-slate-900 dark:text-slate-100"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] text-slate-500 dark:text-slate-400 mb-0.5">
                            Kurs Jual/Cair SGD
                          </label>
                          <input
                            type="number"
                            min="1000"
                            step="10"
                            value={bsiSgdSellInput}
                            onChange={(e) => setBsiSgdSellInput(e.target.value)}
                            className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 text-xs font-mono font-semibold text-emerald-700 dark:text-emerald-400"
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Sumber Kurs Aktif & Waktu Update */}
                <div className="pt-2 border-t border-slate-200/80 dark:border-slate-800 text-[11px] space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <div className="flex items-center gap-1.5">
                      <span className="font-medium text-slate-600 dark:text-slate-400">Sumber Kurs:</span>
                      <span className="font-medium text-emerald-700 dark:text-emerald-400">
                        {state.market.fxSource || 'open.er-api.com (Utama)'}
                      </span>
                    </div>
                    <div className="flex items-center gap-1 text-slate-500 dark:text-slate-400">
                      <span>Pembaruan:</span>
                      <span className="font-mono tabular-nums font-medium text-slate-700 dark:text-slate-200">{formattedFxTime}</span>
                    </div>
                  </div>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400 leading-relaxed">
                    Kurs Jual/Cair BSI dipakai untuk Nilai Pasar Saat Ini kepemilikan Valas; dapat disesuaikan manual per aplikasi BYOND by BSI.
                  </p>
                </div>
              </div>

              {/* Section 2: Acuan Logam Mulia (Antam & e-Emas BSI) */}
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 p-3.5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100 uppercase tracking-wider">
                    Acuan Logam Mulia (IDR / Gram)
                  </h3>
                  <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                    Antam &amp; BSI
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Harga Buyback Emas Antam
                    </label>
                    <input
                      type="number"
                      min="100000"
                      step="1000"
                      value={antamBuybackInput}
                      onChange={(e) => setAntamBuybackInput(e.target.value)}
                      className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-mono font-medium text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Harga Beli Butik Emas Antam
                    </label>
                    <input
                      type="number"
                      min="100000"
                      step="1000"
                      value={antamRetailInput}
                      onChange={(e) => setAntamRetailInput(e.target.value)}
                      className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-mono font-medium text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Harga Buyback e-Emas BSI
                    </label>
                    <input
                      type="number"
                      min="100000"
                      step="1000"
                      value={bsiBuybackInput}
                      onChange={(e) => setBsiBuybackInput(e.target.value)}
                      className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-mono font-medium text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Harga Beli e-Emas BSI
                    </label>
                    <input
                      type="number"
                      min="100000"
                      step="1000"
                      value={bsiRetailInput}
                      onChange={(e) => setBsiRetailInput(e.target.value)}
                      className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-mono font-medium text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                    />
                  </div>
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={autoSyncEnabled}
                  onChange={(e) => onToggleAutoSync(e.target.checked)}
                  className="rounded border-slate-300"
                />
                <span>Pembaruan otomatis Google Finance tiap 60 detik saat online</span>
              </label>
            </div>
          </div>

          <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => handleApplyMarket(false)}
                className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[38px] whitespace-nowrap"
              >
                Simpan Kurs Manual
              </button>
              <button
                type="button"
                onClick={() => handleApplyMarket(true)}
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 dark:bg-slate-100 px-3 py-2 text-xs font-semibold text-white dark:text-slate-900 hover:opacity-90 min-h-[38px] whitespace-nowrap"
              >
                <span>Terapkan ke Emas &amp; Valas</span>
              </button>
            </div>
            {marketSavedMsg && (
              <p className="text-xs text-emerald-700 dark:text-emerald-400 font-medium">
                {marketSavedMsg}
              </p>
            )}
            {syncError && (
              <p className="text-xs text-amber-700 dark:text-amber-400">{syncError}</p>
            )}
          </div>
        </div>
      </section>

      {/* 3D Isometric Glass Allocation Donut Chart */}
      <DonutChart3D state={state} />

      {/* Filter Bar & Holdings Table */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              Daftar Kepemilikan Investasi
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Menampilkan {filteredHoldings.length} instrumen · Klik harga pasar untuk sunting manual atau pantau perubahan harian Google Finance
            </p>
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg overflow-x-auto max-w-full">
            <button
              type="button"
              onClick={() => setSelectedClass('all')}
              className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                selectedClass === 'all'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              Semua ({state.holdings.length})
            </button>
            {ASSET_CLASS_LIST.map((ac) => (
              <button
                key={ac.id}
                type="button"
                onClick={() => setSelectedClass(ac.id)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  selectedClass === ac.id
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {ac.shortLabel}
              </button>
            ))}
          </div>
        </div>

        {filteredHoldings.length === 0 ? (
          <div className="py-12 text-center">
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Belum ada kepemilikan pada kelas aset ini.
            </p>
            <button
              type="button"
              onClick={() =>
                onOpenBuyModal(selectedClass === 'all' ? 'saham_idx' : selectedClass)
              }
              className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
            >
              <Plus className="w-4 h-4" />
              <span>Beli Instrumen Ini</span>
            </button>
          </div>
        ) : (
          <div className="mt-2 overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th className="py-3 pr-4">Instrumen</th>
                  <th className="py-3 px-3">Kelas Aset</th>
                  <th className="py-3 px-3 text-right">Jumlah</th>
                  <th className="py-3 px-3 text-right">Harga Beli Avg</th>
                  <th className="py-3 px-3 text-right">Harga Real-Time</th>
                  <th className="py-3 px-3 text-right">Nilai (IDR)</th>
                  <th className="py-3 px-3 text-right">Untung / Rugi</th>
                  <th className="py-3 px-3 text-right">CAGR</th>
                  <th className="py-3 px-3 text-right">Dividen / Yield</th>
                  <th className="py-3 pl-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                {filteredHoldings.map((h) => {
                  const meta = ASSET_CLASS_MAP[h.assetClass];
                  const m = getHoldingMetrics(h, state.market, state.transactions);
                  const weightPct =
                    totals.totalInvestmentValueIdr > 0
                      ? (m.marketValueIdr / totals.totalInvestmentValueIdr) * 100
                      : 0;
                  const isEditing = editingPriceId === h.id;

                  return (
                    <tr
                      key={h.id}
                      className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="py-3.5 pr-4">
                        <div className="flex items-center gap-1.5">
                          <span className="font-semibold text-slate-900 dark:text-slate-100">
                            {h.ticker}
                          </span>
                          {h.sourceUrl && (
                            <a
                              href={h.sourceUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              title={`Lihat ${h.googleSymbol ?? h.ticker} di Google Finance`}
                              className="text-slate-400 hover:text-emerald-700 dark:hover:text-emerald-400"
                            >
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          )}
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate max-w-[200px]">
                          {h.name} · {weightPct.toFixed(1)}%
                        </p>
                      </td>
                      <td className="py-3.5 px-3 text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        <p>{meta.shortLabel}</p>
                        {h.firstPurchasedAt && (
                          <p className="text-[11px] font-mono text-slate-400 dark:text-slate-500">
                            Sejak {h.firstPurchasedAt}
                          </p>
                        )}
                        {h.googleSymbol && (
                          <p className="text-[11px] font-mono text-slate-400 dark:text-slate-500">
                            {h.googleSymbol}
                          </p>
                        )}
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-200 whitespace-nowrap">
                        {h.assetClass === 'valas' ? (
                          (() => {
                            const valasBal = getValasBalanceBreakdown(h);
                            return (
                              <div className="space-y-0.5">
                                <p className="font-semibold text-slate-900 dark:text-slate-100">
                                  Total: {formatCurrency(valasBal.totalUnits, h.currency)}
                                </p>
                                <p className="text-[11px] leading-snug">
                                  <span className="font-semibold text-[#009E73] dark:text-[#28C79B]">
                                    ✓ Tersedia: {formatCurrency(valasBal.availableUnits, h.currency)}
                                  </span>
                                  <span className="text-slate-400 mx-1">•</span>
                                  <span className="font-semibold text-[#E69F00] dark:text-amber-400">
                                    🔒 Blokir: {formatCurrency(valasBal.blockedUnits, h.currency)}
                                  </span>
                                </p>
                                {valasBal.blockedNote && (
                                  <p className="text-[10px] text-slate-500 dark:text-slate-400 italic truncate max-w-[220px] ml-auto">
                                    {valasBal.blockedNote}
                                  </p>
                                )}
                              </div>
                            );
                          })()
                        ) : (
                          <>
                            {h.units.toLocaleString('id-ID', { maximumFractionDigits: 4 })} {h.unitLabel}
                          </>
                        )}
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {formatUnitPrice(h.avgBuyPrice, h.currency, h.assetClass)}
                      </td>
                      <td className="py-3.5 px-3 text-right whitespace-nowrap">
                        {isEditing ? (
                          <div className="inline-flex items-center gap-1.5">
                            <input
                              type="number"
                              min="0"
                              step={isMutualFundNavAsset(h.assetClass) ? '0.0001' : 'any'}
                              value={priceDraft}
                              onChange={(e) => setPriceDraft(e.target.value)}
                              className="w-24 rounded border border-emerald-600 bg-white dark:bg-slate-950 px-2 py-1 text-right text-xs font-mono text-slate-900 dark:text-slate-100"
                            />
                            <button
                              type="button"
                              onClick={() => handleSavePrice(h.id)}
                              className="rounded bg-emerald-700 px-2 py-1 text-xs font-semibold text-white"
                            >
                              OK
                            </button>
                          </div>
                        ) : (
                          <div>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingPriceId(h.id);
                                setPriceDraft(String(h.currentPrice));
                              }}
                              className="inline-flex items-center gap-1 font-mono tabular-nums text-slate-900 dark:text-slate-100 hover:text-emerald-700 dark:hover:text-emerald-400"
                            >
                              <span>{formatUnitPrice(h.currentPrice, h.currency, h.assetClass)}</span>
                              <Pencil className="w-3 h-3 text-slate-400" />
                            </button>
                            {typeof h.dayChangePct === 'number' && (
                              <p
                                className={`text-[11px] font-mono tabular-nums ${
                                  h.dayChangePct >= 0
                                    ? 'text-emerald-700 dark:text-emerald-400'
                                    : 'text-rose-600 dark:text-rose-400'
                                }`}
                              >
                                Hari ini {formatPct(h.dayChangePct, true)}
                              </p>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-3 text-right whitespace-nowrap">
                        <p className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                          {formatIDR(m.marketValueIdr)}
                        </p>
                        {h.currency !== 'IDR' && (
                          <p className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                            {formatCurrency(m.marketValueNative, h.currency)}
                          </p>
                        )}
                      </td>
                      <td className="py-3.5 px-3 text-right whitespace-nowrap">
                        <p
                          className={`font-mono tabular-nums font-semibold ${
                            m.gainIdr >= 0
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-rose-600 dark:text-rose-400'
                          }`}
                        >
                          {formatIDR(m.gainIdr, true)}
                        </p>
                        <p
                          className={`text-xs font-mono tabular-nums ${
                            m.gainIdr >= 0
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-rose-600 dark:text-rose-400'
                          }`}
                        >
                          {formatPct(m.gainPct, true)}
                        </p>
                      </td>
                      <td className="py-3.5 px-3 text-right whitespace-nowrap">
                        {h.assetClass === 'valas' ? (
                          <span className="text-slate-400 font-mono">-</span>
                        ) : m.isUnderOneYear || m.actualCagrPct === null ? (
                          <p
                            className={`text-xs font-mono tabular-nums font-semibold ${
                              m.simpleTotalReturnPct >= 0
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-rose-600 dark:text-rose-400'
                            }`}
                          >
                            &lt;1th: {formatPct(m.simpleTotalReturnPct, true)}
                          </p>
                        ) : (
                          <p
                            className={`text-xs font-mono tabular-nums font-semibold ${
                              m.actualCagrPct >= 0
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-rose-600 dark:text-rose-400'
                            }`}
                          >
                            {formatPct(m.actualCagrPct, true)}/thn
                          </p>
                        )}
                        {h.assetClass !== 'valas' && (
                          <p className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                            Hist {m.historicalCagrPct.toFixed(1)}% · Tgt {h.expectedCagr.toFixed(1)}%
                          </p>
                        )}
                      </td>
                      <td className="py-3.5 px-3 text-right whitespace-nowrap">
                        {h.assetClass === 'valas' ? (
                          h.currency === 'USD' ? (
                            <>
                              <p className="text-xs font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                                {h.dividendYield.toFixed(2)}%
                              </p>
                              <p className="text-[11px] font-medium text-cyan-700 dark:text-cyan-400">
                                Mudharabah BSI
                              </p>
                              <p className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                                Est {formatIDR(m.estimatedAnnualIncomeIdr)}/thn
                              </p>
                              {m.realizedDividendsIdr > 0 && (
                                <p className="text-[11px] font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                                  Masuk {formatIDR(m.realizedDividendsIdr)}
                                </p>
                              )}
                            </>
                          ) : (
                            <>
                              <p className="text-xs font-mono tabular-nums font-semibold text-slate-500 dark:text-slate-400">
                                0%
                              </p>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                Wadiah (Bonus Bank)
                              </p>
                            </>
                          )
                        ) : (
                          <>
                            <p className="text-xs font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                              {h.dividendYield.toFixed(2)}%
                            </p>
                            <p className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                              Est {formatIDR(m.estimatedAnnualIncomeIdr)}/thn
                            </p>
                            {m.realizedDividendsIdr > 0 && (
                              <p className="text-[11px] font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                                Masuk {formatIDR(m.realizedDividendsIdr)}
                              </p>
                            )}
                          </>
                        )}
                      </td>
                      <td className="py-3.5 pl-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onOpenAssetModal(h.assetClass, h)}
                            className="rounded border border-slate-300 dark:border-slate-700 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                            title="Tambah Unit atau Edit Aset"
                          >
                            + Tambah / Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenSellModal(h)}
                            className="rounded border border-slate-300 dark:border-slate-700 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            Jual
                          </button>
                          {confirmDeleteId === h.id ? (
                            <button
                              type="button"
                              onClick={() => {
                                onDeleteHolding(h.id);
                                setConfirmDeleteId(null);
                              }}
                              className="rounded bg-rose-600 px-2 py-1 text-xs font-semibold text-white"
                            >
                              Hapus?
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(h.id)}
                              aria-label={`Hapus ${h.ticker}`}
                              className="p-1 text-slate-400 hover:text-rose-600"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Pajak Investasi DJP (Tahun Berjalan) & Zakat Maal 2.5% */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              Pajak Investasi DJP (Tahun Berjalan {djp.taxYear}) &amp; Zakat Maal 2,5%
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Estimasi kewajiban perpajakan realisasi transaksi tahun berjalan sesuai peraturan DJP (PPh Final, PPh Ps. 17, PPh Ps. 22) &amp; perhitungan Zakat Maal atas harta bersih.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowSptAssets((v) => !v)}
            className="inline-flex items-center justify-center rounded-lg border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
          >
            {showSptAssets
              ? 'Sembunyikan Daftar Harta SPT'
              : `Rekap Daftar Harta SPT (${djp.sptAssets.length})`}
          </button>
        </div>

        {/* 4 Summary Strip Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 p-4">
            <p className="text-xs text-slate-500 dark:text-slate-400">Total Estimasi Pajak DJP</p>
            <p className="mt-1 text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {formatIDR(djp.totalEstimatedTaxIdr)}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              Tahun pajak {djp.taxYear}
            </p>
          </div>

          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 p-4">
            <p className="text-xs text-slate-500 dark:text-slate-400">Sudah Dipotong Otomatis (Final)</p>
            <p className="mt-1 text-lg font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
              {formatIDR(djp.totalWithheldFinalIdr)}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              Sekuritas, kustodian &amp; Antam/BSI
            </p>
          </div>

          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 p-4">
            <p className="text-xs text-slate-500 dark:text-slate-400">Kurang Bayar Mandiri (Setor SPT)</p>
            <p className="mt-1 text-lg font-bold font-mono tabular-nums text-amber-700 dark:text-amber-400">
              {formatIDR(djp.totalSelfPaidSptIdr)}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              PPh Ps. 17 saham US / ETF / dividen
            </p>
          </div>

          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 p-4">
            <p className="text-xs text-slate-500 dark:text-slate-400">Estimasi Zakat Maal 2,5%</p>
            <p className="mt-1 text-lg font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
              {djp.zakatMaalEligible ? formatIDR(djp.zakatMaalAmountIdr) : 'Belum Wajib'}
            </p>
            <p className="mt-0.5 text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
              Nisab 85g Emas: {formatIDR(djp.zakatMaalNisabIdr)}
            </p>
          </div>
        </div>

        {/* Interactive Tax Parameters */}
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/30 p-4 space-y-3">
          <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
            Parameter Perhitungan DJP
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                Tahun Pajak SPT
              </label>
              <select
                value={taxSettings.taxYear}
                onChange={(e) =>
                  onUpdateTaxSettings({ ...taxSettings, taxYear: Number(e.target.value) })
                }
                className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-mono text-slate-900 dark:text-slate-100"
              >
                {[currentYear - 1, currentYear, currentYear + 1].map((yr) => (
                  <option key={yr} value={yr}>
                    {yr}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                Lapisan Tarif PPh Ps. 17 (Saham US / ETF)
              </label>
              <select
                value={taxSettings.pph17RatePct}
                onChange={(e) =>
                  onUpdateTaxSettings({
                    ...taxSettings,
                    pph17RatePct: Number(e.target.value) as TaxSettings['pph17RatePct'],
                  })
                }
                className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-mono text-slate-900 dark:text-slate-100"
              >
                {[5, 15, 25, 30, 35].map((rate) => (
                  <option key={rate} value={rate}>
                    {rate}% (PPh Ps. 17)
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                Kredit Pajak Luar Negeri PPh Ps. 24 (IDR)
              </label>
              <input
                type="number"
                min="0"
                step="10000"
                value={taxSettings.usWithholdingCreditIdr}
                onChange={(e) =>
                  onUpdateTaxSettings({
                    ...taxSettings,
                    usWithholdingCreditIdr: Math.max(0, Number(e.target.value) || 0),
                  })
                }
                className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-mono text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-x-6 gap-y-2 pt-1">
            <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={taxSettings.sahamIdDividendReinvested}
                onChange={(e) =>
                  onUpdateTaxSettings({
                    ...taxSettings,
                    sahamIdDividendReinvested: e.target.checked,
                  })
                }
                className="rounded border-slate-300"
              />
              <span>Dividen Saham ID direinvestasikan ≥3 thn (0% PPh Final UU HPP)</span>
            </label>

            <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={taxSettings.goldHasNpwp}
                onChange={(e) =>
                  onUpdateTaxSettings({ ...taxSettings, goldHasNpwp: e.target.checked })
                }
                className="rounded border-slate-300"
              />
              <span>Memiliki NPWP untuk transaksi Logam Mulia (PPh Ps. 22: 0,25% / 1,5%)</span>
            </label>
          </div>
        </div>

        {/* Per-Asset Class DJP Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                <th className="py-2.5 pr-3">Kelas Aset</th>
                <th className="py-2.5 px-3">Aturan DJP</th>
                <th className="py-2.5 px-3 text-right">Realisasi (Jual / Gain / Dividen)</th>
                <th className="py-2.5 px-3 text-right">Dipotong Final</th>
                <th className="py-2.5 px-3 text-right">Setor Mandiri</th>
                <th className="py-2.5 pl-3">Keterangan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {djp.rows.map((row) => (
                <tr key={row.assetClass} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                  <td className="py-2.5 pr-3 font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                    {row.label}
                  </td>
                  <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300">
                    {row.taxRuleSummary}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-200 whitespace-nowrap">
                    {formatIDR(row.realizedSalesIdr + row.realizedDividendOrCouponIdr)}
                    {row.realizedGainIdr > 0 && (
                      <span className="block text-[10px] text-slate-500">
                        Gain: {formatIDR(row.realizedGainIdr)}
                      </span>
                    )}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                    {row.isTaxExempt ? 'Bebas Pajak' : formatIDR(row.withheldFinalTaxIdr)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-amber-700 dark:text-amber-400 whitespace-nowrap">
                    {row.isTaxExempt ? 'Bebas Pajak' : formatIDR(row.selfPaidTaxIdr)}
                  </td>
                  <td className="py-2.5 pl-3 text-slate-500 dark:text-slate-400">
                    {row.statusNote}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Toggleable SPT Asset Summary Table */}
        {showSptAssets && (
          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Rekap Daftar Harta SPT Tahunan (Per 31 Desember {djp.taxYear})
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Rekapitulasi nilai perolehan (Cost Basis) dan nilai pasar wajar seluruh instrumen investasi &amp; saldo kas untuk pengisian Lampiran Harta SPT.
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                    <th className="py-2 pr-3">Kode Harta SPT</th>
                    <th className="py-2 px-3">Kode / Ticker</th>
                    <th className="py-2 px-3">Nama Harta</th>
                    <th className="py-2 px-3 text-right">Harga Perolehan</th>
                    <th className="py-2 pl-3 text-right">Nilai Pasar Akhir Tahun</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                  {djp.sptAssets.map((item) => (
                    <tr key={item.id}>
                      <td className="py-2 pr-3 font-mono text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {item.sptCategory}
                      </td>
                      <td className="py-2 px-3 font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        {item.code}
                      </td>
                      <td className="py-2 px-3 text-slate-700 dark:text-slate-200">
                        {item.name}
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-200 whitespace-nowrap">
                        {formatIDR(item.costBasisIdr)}
                      </td>
                      <td className="py-2 pl-3 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        {formatIDR(item.yearEndMarketValueIdr)}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-slate-200 dark:border-slate-700 text-xs font-bold">
                    <td colSpan={3} className="py-2.5 pr-3 text-slate-900 dark:text-slate-100">
                      Total Daftar Harta SPT
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      {formatIDR(djp.totalSptCostBasisIdr)}
                    </td>
                    <td className="py-2.5 pl-3 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                      {formatIDR(djp.totalSptMarketValueIdr)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
