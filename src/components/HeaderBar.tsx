import React from 'react';

export type ActiveTab =
  | 'overview'
  | 'wallet'
  | 'income'
  | 'expenses'
  | 'investments'
  | 'plan'
  | 'projection';

interface HeaderBarProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  onOpenNewTx: () => void;
}

const NAV_ITEMS: { id: ActiveTab; label: string }[] = [
  { id: 'overview', label: 'Ringkasan' },
  { id: 'wallet', label: 'Dompet' },
  { id: 'income', label: 'Pendapatan' },
  { id: 'expenses', label: 'Pengeluaran' },
  { id: 'investments', label: 'Investasi' },
  { id: 'plan', label: 'Rencana' },
  { id: 'projection', label: 'Proyeksi' },
];

export const HeaderBar: React.FC<HeaderBarProps> = ({
  activeTab,
  onSelectTab,
  onOpenNewTx,
}) => {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-950/95 backdrop-blur-md">
      <div className="mx-auto flex h-12 md:h-16 max-w-7xl items-center justify-between gap-6 lg:gap-8 px-4 sm:px-6 lg:px-8">
        {/* Zone 1: Bold & elegant brand wordmark */}
        <a
          href="#ringkasan"
          onClick={(e) => {
            e.preventDefault();
            onSelectTab('overview');
          }}
          className="flex flex-col leading-none shrink-0 group"
        >
          <span className="font-display text-lg md:text-xl font-extrabold tracking-[0.14em] text-slate-900 dark:text-slate-100 whitespace-nowrap">
            SARAH
          </span>
          <span className="hidden sm:block mt-0.5 text-[10px] font-medium tracking-wide text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
            Sistem Alokasi Rezeki Amanah &amp; Halal
          </span>
        </a>

        {/* Zone 2: Concise single-line navigation links */}
        <nav aria-label="Navigasi utama" className="hidden md:flex items-center gap-5 lg:gap-6">
          {NAV_ITEMS.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`relative py-1 text-sm font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-600 ${
                  isActive
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                {item.label}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 -bottom-[19px] h-0.5 bg-emerald-700 dark:bg-emerald-400"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: 1 primary action */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onOpenNewTx}
            className="inline-flex items-center justify-center rounded-lg bg-slate-900 dark:bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:hover:bg-emerald-500 transition-colors whitespace-nowrap shrink-0 min-h-[36px] md:min-h-[40px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
          >
            Catat Transaksi
          </button>
        </div>
      </div>
    </header>
  );
};
