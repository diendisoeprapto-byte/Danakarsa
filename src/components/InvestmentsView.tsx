import React, { useEffect, useMemo, useState } from 'react';
import { ExternalLink, Pencil, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { AssetClass, FinanceAppState, InvestmentHolding } from '../types/finance';
import {
  ASSET_CLASS_LIST,
  ASSET_CLASS_MAP,
  calculatePortfolioTotals,
  formatCurrency,
  formatIDR,
  formatPct,
  getHoldingMetrics,
} from '../utils/financeMath';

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
    goldAntamBuybackPriceIdr: number,
    goldAntamRetailPriceIdr: number,
    eGoldBsiBuybackPriceIdr: number,
    eGoldBsiRetailPriceIdr: number,
    syncGoldHoldings: boolean
  ) => void;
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
}) => {
  const [selectedClass, setSelectedClass] = useState<'all' | AssetClass>('all');
  const [editingPriceId, setEditingPriceId] = useState<string | null>(null);
  const [priceDraft, setPriceDraft] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [usdInput, setUsdInput] = useState(String(state.market.usdIdrRate));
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
    setUsdInput(String(Math.round(state.market.usdIdrRate)));
    setAntamBuybackInput(String(Math.round(state.market.goldAntamBuybackPriceIdr || 1540000)));
    setAntamRetailInput(String(Math.round(state.market.goldAntamRetailPriceIdr || 1585000)));
    setBsiBuybackInput(String(Math.round(state.market.eGoldBsiBuybackPriceIdr || 1535000)));
    setBsiRetailInput(String(Math.round(state.market.eGoldBsiRetailPriceIdr || 1580000)));
  }, [
    state.market.usdIdrRate,
    state.market.goldAntamBuybackPriceIdr,
    state.market.goldAntamRetailPriceIdr,
    state.market.eGoldBsiBuybackPriceIdr,
    state.market.eGoldBsiRetailPriceIdr,
  ]);

  const totals = useMemo(() => calculatePortfolioTotals(state), [state]);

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

  const handleApplyMarket = (syncGold: boolean) => {
    const usd = Math.max(1000, Number(usdInput) || state.market.usdIdrRate);
    const antamBb = Math.max(100000, Number(antamBuybackInput) || state.market.goldAntamBuybackPriceIdr);
    const antamRt = Math.max(100000, Number(antamRetailInput) || state.market.goldAntamRetailPriceIdr);
    const bsiBb = Math.max(100000, Number(bsiBuybackInput) || state.market.eGoldBsiBuybackPriceIdr);
    const bsiRt = Math.max(100000, Number(bsiRetailInput) || state.market.eGoldBsiRetailPriceIdr);
    onUpdateMarket(usd, antamBb, antamRt, bsiBb, bsiRt, syncGold);
    setMarketSavedMsg(syncGold ? 'Kurs & acuan harga emas diperbarui' : 'Asumsi pasar disimpan');
    setTimeout(() => setMarketSavedMsg(''), 2500);
  };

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

          {/* 9 Asset Classes Quick Summary Grid */}
          <div className="mt-6 grid grid-cols-2 sm:grid-cols-3 gap-2.5">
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

            <div className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Kurs 1 USD ke IDR (Google Finance USD-IDR)
                </label>
                <input
                  type="number"
                  min="1000"
                  step="50"
                  value={usdInput}
                  onChange={(e) => setUsdInput(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Harga Buyback Emas Antam / Gram (IDR)
                </label>
                <input
                  type="number"
                  min="100000"
                  step="1000"
                  value={antamBuybackInput}
                  onChange={(e) => setAntamBuybackInput(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Harga Beli Emas Antam / Gram (IDR)
                </label>
                <input
                  type="number"
                  min="100000"
                  step="1000"
                  value={antamRetailInput}
                  onChange={(e) => setAntamRetailInput(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Harga Buyback e-Emas BSI / Gram (IDR)
                </label>
                <input
                  type="number"
                  min="100000"
                  step="1000"
                  value={bsiBuybackInput}
                  onChange={(e) => setBsiBuybackInput(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Harga Beli e-Emas BSI / Gram (IDR)
                </label>
                <input
                  type="number"
                  min="100000"
                  step="1000"
                  value={bsiRetailInput}
                  onChange={(e) => setBsiRetailInput(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono text-slate-900 dark:text-slate-100"
                />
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
                <span>Terapkan ke Emas</span>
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
                  <th className="py-3 pl-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                {filteredHoldings.map((h) => {
                  const meta = ASSET_CLASS_MAP[h.assetClass];
                  const m = getHoldingMetrics(h, state.market);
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
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate max-w-[210px]">
                          {h.name} · {weightPct.toFixed(1)}%
                        </p>
                      </td>
                      <td className="py-3.5 px-3 text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        <p>{meta.shortLabel} · {h.expectedCagr}%/thn</p>
                        {h.googleSymbol && (
                          <p className="text-[11px] font-mono text-slate-400 dark:text-slate-500">
                            {h.googleSymbol}
                          </p>
                        )}
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-200 whitespace-nowrap">
                        {h.units.toLocaleString('id-ID', { maximumFractionDigits: 4 })} {h.unitLabel}
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {formatCurrency(h.avgBuyPrice, h.currency)}
                      </td>
                      <td className="py-3.5 px-3 text-right whitespace-nowrap">
                        {isEditing ? (
                          <div className="inline-flex items-center gap-1.5">
                            <input
                              type="number"
                              min="0"
                              step="any"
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
                              <span>{formatCurrency(h.currentPrice, h.currency)}</span>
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
                        {h.currency === 'USD' && (
                          <p className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                            {formatCurrency(m.marketValueNative, 'USD')}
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
                      <td className="py-3.5 pl-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onOpenAssetModal(h.assetClass, h)}
                            className="rounded border border-slate-300 dark:border-slate-700 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                            title="Tambah Unit / Rata-rata"
                          >
                            + Tambah Unit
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
    </div>
  );
};
