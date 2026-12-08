import React from 'react';
import { Banknote, LayoutGrid, LineChart, Receipt, Target, TrendingUp, Wallet } from 'lucide-react';
import { ActiveTab } from './HeaderBar';

interface MobileBottomNavProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
}

const MOBILE_TABS: { id: ActiveTab; label: string; Icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'overview', label: 'Ringkasan', Icon: LayoutGrid },
  { id: 'wallet', label: 'Dompet', Icon: Wallet },
  { id: 'income', label: 'Pendapatan', Icon: Banknote },
  { id: 'expenses', label: 'Pengeluaran', Icon: Receipt },
  { id: 'investments', label: 'Investasi', Icon: TrendingUp },
  { id: 'plan', label: 'Rencana', Icon: Target },
  { id: 'projection', label: 'Proyeksi', Icon: LineChart },
];

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  activeTab,
  onSelectTab,
}) => {
  return (
    <nav
      aria-label="Navigasi seluler"
      className="fixed bottom-0 left-0 right-0 z-30 md:hidden border-t border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-950/95 backdrop-blur-md pb-safe"
    >
      <div className="grid grid-cols-7 h-14">
        {MOBILE_TABS.map(({ id, label, Icon }) => {
          const isActive = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onSelectTab(id)}
              className={`flex flex-col items-center justify-center min-h-[44px] px-0.5 transition-colors whitespace-nowrap ${
                isActive
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <Icon className="w-4 h-4 sm:w-5 sm:h-5" />
              <span className="mt-0.5 text-[9.5px] sm:text-[10px] font-medium tracking-tight truncate max-w-full">
                {label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
