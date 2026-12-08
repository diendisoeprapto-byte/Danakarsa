import React, { useEffect, useMemo, useState } from 'react';
import { Calculator, Pencil, Plus, RefreshCw, Search, Trash2, Wallet } from 'lucide-react';
import {
  CurrencyCode,
  FinanceAppState,
  TransactionType,
  WalletAccount,
  WalletType,
} from '../types/finance';
import {
  ASSET_CLASS_MAP,
  calculateExpenseSummary,
  calculatePortfolioTotals,
  formatCurrency,
  formatIDR,
  getDefaultExpenseMonth,
  getWalletBalanceIDR,
  txAmountToIDR,
} from '../utils/financeMath';
import { ActiveTab } from './HeaderBar';

interface WalletViewProps {
  state: FinanceAppState;
  onNavigate?: (tab: ActiveTab) => void;
  onAddWallet: (wallet: Omit<WalletAccount, 'id'>) => void;
  onUpdateWalletBalance: (walletId: string, balance: number) => void;
  onDeleteWallet: (walletId: string) => void;
  onDeleteTransaction: (txId: string) => void;
  onOpenNewTx: (defaultType?: TransactionType) => void;
}

const WALLET_TYPE_LABEL: Record<WalletType, string> = {
  bank: 'Rekening Bank',
  rdn: 'RDN Sekuritas',
  ewallet: 'Dompet Digital',
  emergency: 'Dana Darurat',
  usd_cash: 'Kas USD',
};

const TX_TYPE_LABEL: Record<TransactionType, string> = {
  income: 'Pemasukan',
  expense: 'Pengeluaran',
  buy_investment: 'Beli Investasi',
  sell_investment: 'Jual Investasi',
  transfer: 'Transfer',
};

export const WalletView: React.FC<WalletViewProps> = ({
  state,
  onNavigate,
  onAddWallet,
  onUpdateWalletBalance,
  onDeleteWallet,
  onDeleteTransaction,
  onOpenNewTx,
}) => {
  const [search, setSearch] = useState('');
  const [txFilter, setTxFilter] = useState<'all' | TransactionType>('all');
  const [editingWalletId, setEditingWalletId] = useState<string | null>(null);
  const [editingBalance, setEditingBalance] = useState('');
  const [confirmDeleteWalletId, setConfirmDeleteWalletId] = useState<string | null>(null);

  // Add wallet inline form
  const [showAddWallet, setShowAddWallet] = useState(false);
  const [newName, setNewName] = useState('');
  const [newInstitution, setNewInstitution] = useState('');
  const [newType, setNewType] = useState<WalletType>('bank');
  const [newCurrency, setNewCurrency] = useState<CurrencyCode>('IDR');
  const [newBalance, setNewBalance] = useState('');

  const portfolioTotals = useMemo(() => calculatePortfolioTotals(state), [state]);
  const activeExpenseMonth = useMemo(() => getDefaultExpenseMonth(state), [state]);
  const expenseSummary = useMemo(
    () => calculateExpenseSummary(state, activeExpenseMonth),
    [state, activeExpenseMonth]
  );

  // Financial Budget Calculator state (strictly 0 income when no tabungan data exists)
  const [calcIncome, setCalcIncome] = useState(() =>
    portfolioTotals.hasSavingsData ? portfolioTotals.monthlyIncomeIdr : 0
  );
  const [calcIncomeEdited, setCalcIncomeEdited] = useState(false);
  const [calcNeedsPct, setCalcNeedsPct] = useState(50);
  const [calcWantsPct, setCalcWantsPct] = useState(20);
  const [calcInvestPct, setCalcInvestPct] = useState(30);
  const [calcTargetMonths, setCalcTargetMonths] = useState(6);

  useEffect(() => {
    if (!portfolioTotals.hasSavingsData) {
      setCalcIncome(0);
      setCalcIncomeEdited(false);
      return;
    }
    if (!calcIncomeEdited) {
      setCalcIncome(portfolioTotals.monthlyIncomeIdr);
    }
  }, [portfolioTotals.hasSavingsData, portfolioTotals.monthlyIncomeIdr, calcIncomeEdited]);

  const handleSyncCalcFromExpenses = () => {
    const baseIncome = portfolioTotals.hasSavingsData
      ? Math.round(expenseSummary.effectiveMonthlyIncomeIdr || portfolioTotals.monthlyIncomeIdr)
      : 0;
    setCalcIncome(baseIncome);
    setCalcIncomeEdited(true);
    const actualExp = expenseSummary.effectiveMonthlyExpenseIdr;
    if (baseIncome > 0 && actualExp > 0) {
      const expPct = Math.min(80, Math.max(20, Math.round((actualExp / baseIncome) * 100)));
      const remaining = Math.max(5, 100 - expPct);
      const wants = Math.min(remaining - 5, Math.round(remaining * 0.35));
      const invest = Math.max(5, 100 - expPct - wants);
      setCalcNeedsPct(expPct);
      setCalcWantsPct(Math.max(0, wants));
      setCalcInvestPct(invest);
    }
  };

  const totalCashIdr = useMemo(
    () => state.wallets.reduce((sum, w) => sum + getWalletBalanceIDR(w, state.market), 0),
    [state.wallets, state.market]
  );

  const emergencyCashIdr = useMemo(
    () =>
      state.wallets
        .filter((w) => w.type === 'emergency')
        .reduce((sum, w) => sum + getWalletBalanceIDR(w, state.market), 0),
    [state.wallets, state.market]
  );

  const filteredTxs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...state.transactions]
      .sort((a, b) => b.date.localeCompare(a.date))
      .filter((tx) => {
        if (txFilter !== 'all' && tx.type !== txFilter) return false;
        if (!q) return true;
        return (
          tx.category.toLowerCase().includes(q) ||
          tx.note.toLowerCase().includes(q) ||
          (tx.ticker ?? '').toLowerCase().includes(q)
        );
      });
  }, [state.transactions, txFilter, search]);

  const handleSaveWalletBalance = (walletId: string) => {
    const parsed = Number(editingBalance);
    if (!Number.isNaN(parsed) && parsed >= 0) {
      onUpdateWalletBalance(walletId, parsed);
    }
    setEditingWalletId(null);
  };

  const handleCreateWallet = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    onAddWallet({
      name: newName.trim(),
      institution: newInstitution.trim() || 'Mandiri / Pribadi',
      type: newType,
      currency: newCurrency,
      balance: Math.max(0, Number(newBalance) || 0),
    });
    setNewName('');
    setNewInstitution('');
    setNewBalance('');
    setShowAddWallet(false);
  };

  const totalAllocationPct = calcNeedsPct + calcWantsPct + calcInvestPct;
  const needsMonthly = (calcIncome * calcNeedsPct) / 100;
  const wantsMonthly = (calcIncome * calcWantsPct) / 100;
  const investMonthly = (calcIncome * calcInvestPct) / 100;
  const idealEmergencyFund = needsMonthly * calcTargetMonths;
  const emergencyGap = Math.max(0, idealEmergencyFund - portfolioTotals.totalEmergencyFundIdr);

  return (
    <div className="space-y-8">
      {/* Wallets Grid Section */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-slate-100 dark:border-slate-800">
          <div>
            <h1 className="font-display text-xl font-bold text-slate-900 dark:text-slate-100">
              Dompet &amp; Rekening Kas
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Total saldo likuid:{' '}
              <strong className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                {formatIDR(totalCashIdr)}
              </strong>{' '}
              · Terhubung langsung saat beli/jual investasi
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowAddWallet((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
            >
              <Plus className="w-4 h-4" />
              <span>Tambah Dompet</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenNewTx('income')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 dark:bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-800 dark:hover:bg-emerald-500 transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
            >
              <Plus className="w-4 h-4" />
              <span>Catat Arus Kas</span>
            </button>
          </div>
        </div>

        {showAddWallet && (
          <form
            onSubmit={handleCreateWallet}
            className="mt-5 p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end"
          >
            <div className="lg:col-span-2">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Nama Dompet / Rekening
              </label>
              <input
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Mis. Tabungan Mandiri"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Jenis
              </label>
              <select
                value={newType}
                onChange={(e) => {
                  const val = e.target.value as WalletType;
                  setNewType(val);
                  if (val === 'usd_cash') setNewCurrency('USD');
                }}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
              >
                <option value="bank">Rekening Bank</option>
                <option value="rdn">RDN Sekuritas</option>
                <option value="emergency">Dana Darurat</option>
                <option value="ewallet">Dompet Digital</option>
                <option value="usd_cash">Kas USD</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Mata Uang
              </label>
              <select
                value={newCurrency}
                onChange={(e) => setNewCurrency(e.target.value as CurrencyCode)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
              >
                <option value="IDR">IDR (Rupiah)</option>
                <option value="USD">USD (Dolar AS)</option>
                <option value="SGD">SGD (Dolar SG)</option>
                <option value="SAR">SAR (Riyal Saudi)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Saldo Awal
              </label>
              <input
                type="number"
                min="0"
                step="any"
                value={newBalance}
                onChange={(e) => setNewBalance(e.target.value)}
                placeholder="0"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm font-mono text-slate-900 dark:text-slate-100"
              />
            </div>
            <div className="flex items-center gap-2">
              <button
                type="submit"
                className="flex-1 rounded-lg bg-slate-900 dark:bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:opacity-90 min-h-[38px]"
              >
                Simpan
              </button>
              <button
                type="button"
                onClick={() => setShowAddWallet(false)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs text-slate-600 dark:text-slate-300 min-h-[38px]"
              >
                Batal
              </button>
            </div>
          </form>
        )}

        {state.wallets.length === 0 ? (
          <div className="mt-5 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 p-8 text-center">
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Belum ada dompet kas. Klik <strong>Tambah Dompet</strong> di atas untuk membuat rekening
              baru.
            </p>
          </div>
        ) : (
        <div className="mt-5 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {state.wallets.map((w) => {
            const isEditing = editingWalletId === w.id;
            const idrEquiv = getWalletBalanceIDR(w, state.market);
            return (
              <div
                key={w.id}
                className="rounded-lg border border-slate-200 dark:border-slate-800 p-4 flex flex-col justify-between bg-slate-50/50 dark:bg-slate-950/40"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {WALLET_TYPE_LABEL[w.type]} · {w.institution}
                      </p>
                      <h3 className="mt-0.5 text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {w.name}
                      </h3>
                    </div>
                    <Wallet className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                  </div>

                  {isEditing ? (
                    <div className="mt-3 flex items-center gap-2">
                      <input
                        type="number"
                        min="0"
                        step="any"
                        value={editingBalance}
                        onChange={(e) => setEditingBalance(e.target.value)}
                        className="w-full rounded border border-emerald-600 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-sm font-mono text-slate-900 dark:text-slate-100"
                      />
                      <button
                        type="button"
                        onClick={() => handleSaveWalletBalance(w.id)}
                        className="rounded bg-emerald-700 px-2.5 py-1.5 text-xs font-semibold text-white"
                      >
                        OK
                      </button>
                    </div>
                  ) : (
                    <div className="mt-3">
                      <p className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                        {formatCurrency(w.balance, w.currency)}
                      </p>
                      {w.currency !== 'IDR' && (
                        <p className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                          ≈ {formatIDR(idrEquiv)}
                        </p>
                      )}
                    </div>
                  )}
                </div>

                <div className="mt-4 pt-3 border-t border-slate-200/70 dark:border-slate-800 flex items-center justify-between text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingWalletId(w.id);
                      setEditingBalance(String(w.balance));
                    }}
                    className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-300 hover:text-emerald-700 dark:hover:text-emerald-400"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    <span>Ubah Saldo</span>
                  </button>

                  {confirmDeleteWalletId === w.id ? (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          onDeleteWallet(w.id);
                          setConfirmDeleteWalletId(null);
                        }}
                        className="text-rose-600 font-semibold"
                      >
                        Hapus
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteWalletId(null)}
                        className="text-slate-500"
                      >
                        Batal
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteWalletId(w.id)}
                      aria-label={`Hapus dompet ${w.name}`}
                      className="text-slate-400 hover:text-rose-600 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
        )}
      </section>

      {/* Financial Health & Budget Allocation Calculator */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <Calculator className="w-5 h-5 text-emerald-700 dark:text-emerald-400" />
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                Kalkulator Alokasi Keuangan &amp; Dana Darurat
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Pengeluaran aktual tercatat:{' '}
                <strong className="font-mono tabular-nums text-slate-700 dark:text-slate-200">
                  {formatIDR(expenseSummary.effectiveMonthlyExpenseIdr)} / bln
                </strong>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleSyncCalcFromExpenses}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Sinkronkan dari Pengeluaran</span>
            </button>
            {onNavigate && (
              <>
                <button
                  type="button"
                  onClick={() => onNavigate('income')}
                  className="text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline whitespace-nowrap"
                >
                  Buka Pendapatan
                </button>
                <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
                  ·
                </span>
                <button
                  type="button"
                  onClick={() => onNavigate('expenses')}
                  className="text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline whitespace-nowrap"
                >
                  Buka Pengeluaran
                </button>
              </>
            )}
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-6 space-y-4">
            <div>
              <div className="flex items-center justify-between text-xs mb-1.5">
                <label className="font-medium text-slate-700 dark:text-slate-300">
                  Penghasilan Bersih Bulanan (IDR)
                </label>
                <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                  {formatIDR(calcIncome)}
                </span>
              </div>
              <input
                type="number"
                min="0"
                step="500000"
                value={calcIncome}
                onChange={(e) => {
                  setCalcIncomeEdited(true);
                  setCalcIncome(Math.max(0, Number(e.target.value) || 0));
                }}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono text-slate-900 dark:text-slate-100"
              />
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs text-slate-600 dark:text-slate-300 mb-1">
                  Kebutuhan ({calcNeedsPct}%)
                </label>
                <input
                  type="range"
                  min="20"
                  max="80"
                  value={calcNeedsPct}
                  onChange={(e) => setCalcNeedsPct(Number(e.target.value))}
                  className="w-full"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-600 dark:text-slate-300 mb-1">
                  Gaya Hidup ({calcWantsPct}%)
                </label>
                <input
                  type="range"
                  min="0"
                  max="50"
                  value={calcWantsPct}
                  onChange={(e) => setCalcWantsPct(Number(e.target.value))}
                  className="w-full"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-600 dark:text-slate-300 mb-1">
                  Investasi ({calcInvestPct}%)
                </label>
                <input
                  type="range"
                  min="5"
                  max="70"
                  value={calcInvestPct}
                  onChange={(e) => setCalcInvestPct(Number(e.target.value))}
                  className="w-full"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between text-xs mb-1.5">
                <label className="font-medium text-slate-700 dark:text-slate-300">
                  Target Ketahanan Dana Darurat
                </label>
                <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                  {calcTargetMonths} Bulan Kebutuhan
                </span>
              </div>
              <input
                type="range"
                min="3"
                max="18"
                value={calcTargetMonths}
                onChange={(e) => setCalcTargetMonths(Number(e.target.value))}
                className="w-full"
              />
            </div>

            {totalAllocationPct !== 100 && (
              <p className="text-xs text-amber-700 dark:text-amber-400">
                Catatan: Total persentase alokasi saat ini {totalAllocationPct}% (sesuaikan agar tepat 100%).
              </p>
            )}
          </div>

          <div className="lg:col-span-6 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-4 bg-slate-50/60 dark:bg-slate-950/50">
              <p className="text-xs text-slate-500 dark:text-slate-400">Pos Kebutuhan Pokok</p>
              <p className="mt-1 text-base font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                {formatIDR(needsMonthly)} / bln
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-4 bg-slate-50/60 dark:bg-slate-950/50">
              <p className="text-xs text-slate-500 dark:text-slate-400">Pos Gaya Hidup</p>
              <p className="mt-1 text-base font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                {formatIDR(wantsMonthly)} / bln
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-4 bg-emerald-50/60 dark:bg-emerald-950/30">
              <p className="text-xs text-emerald-800 dark:text-emerald-300">
                Kapasitas Investasi Rutin (DCA)
              </p>
              <p className="mt-1 text-base font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                {formatIDR(investMonthly)} / bln
              </p>
              <p className="mt-0.5 text-[11px] font-mono tabular-nums text-emerald-700/80 dark:text-emerald-400/80">
                {formatIDR(investMonthly * 12)} / tahun
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-4 bg-slate-50/60 dark:bg-slate-950/50">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Target Dana Darurat ({calcTargetMonths} bln)
              </p>
              <p className="mt-1 text-base font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                {formatIDR(idealEmergencyFund)}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                {emergencyGap === 0
                  ? 'Sudah terpenuhi penuh'
                  : `Kurang ${formatIDR(emergencyGap)}`}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Transaction Ledger */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              Riwayat Transaksi &amp; Pembelian Investasi
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {filteredTxs.length} transaksi ditampilkan
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari kategori atau ticker..."
                className="pl-9 pr-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100 min-h-[36px]"
              />
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg overflow-x-auto">
              {(
                [
                  ['all', 'Semua'],
                  ['income', 'Masuk'],
                  ['expense', 'Keluar'],
                  ['buy_investment', 'Beli Aset'],
                  ['sell_investment', 'Jual Aset'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setTxFilter(key)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    txFilter === key
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {filteredTxs.length === 0 ? (
          <div className="py-12 text-center">
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Tidak ada transaksi yang sesuai filter.
            </p>
          </div>
        ) : (
          <div className="mt-2 overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th className="py-3 pr-4">Tanggal</th>
                  <th className="py-3 px-3">Jenis</th>
                  <th className="py-3 px-3">Kategori / Instrumen</th>
                  <th className="py-3 px-3">Dompet</th>
                  <th className="py-3 px-3 text-right">Nominal</th>
                  <th className="py-3 pl-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                {filteredTxs.map((tx) => {
                  const wallet = state.wallets.find((w) => w.id === tx.walletId);
                  const isInflow = tx.type === 'income' || tx.type === 'sell_investment';
                  const acLabel = tx.assetClass ? ASSET_CLASS_MAP[tx.assetClass]?.shortLabel : null;
                  return (
                    <tr
                      key={tx.id}
                      className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="py-3 pr-4 font-mono tabular-nums text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap">
                        {tx.date}
                      </td>
                      <td className="py-3 px-3 text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {TX_TYPE_LABEL[tx.type]}
                        {acLabel ? ` · ${acLabel}` : ''}
                      </td>
                      <td className="py-3 px-3">
                        <p className="font-medium text-slate-900 dark:text-slate-100">
                          {tx.ticker ? `${tx.category} (${tx.ticker})` : tx.category}
                        </p>
                        {tx.note && (
                          <p className="text-xs text-slate-500 dark:text-slate-400 truncate max-w-xs">
                            {tx.note}
                          </p>
                        )}
                      </td>
                      <td className="py-3 px-3 text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {wallet?.name ?? 'Eksternal'}
                      </td>
                      <td className="py-3 px-3 text-right whitespace-nowrap">
                        <p
                          className={`font-mono tabular-nums font-semibold ${
                            isInflow
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-slate-900 dark:text-slate-100'
                          }`}
                        >
                          {isInflow ? '+' : '-'}
                          {formatCurrency(tx.amount, tx.currency)}
                        </p>
                        {tx.currency !== 'IDR' && (
                          <p className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                            ≈ {formatIDR(txAmountToIDR(tx, state.market))}
                          </p>
                        )}
                      </td>
                      <td className="py-3 pl-3 text-right">
                        <button
                          type="button"
                          onClick={() => onDeleteTransaction(tx.id)}
                          aria-label={`Hapus transaksi ${tx.category}`}
                          className="p-1.5 text-slate-400 hover:text-rose-600 transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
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
