import React, { useEffect, useState } from 'react';
import { CheckCircle2, Download, RotateCcw, Smartphone, Trash2, Upload, X } from 'lucide-react';
import { FinanceAppState } from '../types/finance';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface BackupModalProps {
  isOpen: boolean;
  state: FinanceAppState;
  isCloudSynced?: boolean;
  onClose: () => void;
  onImportState: (next: FinanceAppState) => void;
  onResetDemo: () => void;
  onClearAll: () => void;
}

export const BackupModal: React.FC<BackupModalProps> = ({
  isOpen,
  state,
  isCloudSynced = false,
  onClose,
  onImportState,
  onResetDemo,
  onClearAll,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [statusMsg, setStatusMsg] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setStatusMsg('');
    setConfirmClear(false);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleExportJSON = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sarah-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setStatusMsg('Cadangan JSON berhasil diunduh.');
  };

  const handleFileImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as FinanceAppState;
        if (!Array.isArray(parsed.wallets) || !Array.isArray(parsed.holdings)) {
          setStatusMsg('Format berkas JSON tidak valid.');
          return;
        }
        onImportState(parsed);
        setStatusMsg(
          isCloudSynced
            ? 'Data berhasil dipulihkan dan disinkronkan ke Cloud real-time.'
            : 'Data berhasil dipulihkan dari berkas cadangan.'
        );
      } catch {
        setStatusMsg('Gagal membaca berkas JSON.');
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="backup-modal-title"
        className="w-full max-w-md rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-2xl space-y-5"
      >
        <div className="flex items-center justify-between gap-4 pb-3 border-b border-slate-100 dark:border-slate-800">
          <h2 id="backup-modal-title" className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
            {isCloudSynced ? 'Data Cloud Real-Time & Pengaturan PWA' : 'Data Offline & Pengaturan PWA'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* PWA Installation Status */}
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-4 space-y-2.5">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
            <Smartphone className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
            <span>Status Aplikasi Web Progresif (PWA)</span>
          </div>

          {isInstalled ? (
            <p className="flex items-center gap-1.5 text-xs text-emerald-700 dark:text-emerald-400">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>Terpasang dalam mode aplikasi mandiri (Standalone).</span>
            </p>
          ) : isInstallable ? (
            <div className="space-y-2">
              <p className="text-xs text-slate-600 dark:text-slate-300">
                Aplikasi siap dipasang ke layar utama untuk akses cepat dan penggunaan penuh secara offline.
              </p>
              <button
                type="button"
                onClick={install}
                className="w-full rounded-lg bg-emerald-700 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
              >
                Pasang SARAH Sekarang
              </button>
            </div>
          ) : isIOS ? (
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Di iOS Safari, ketuk ikon <strong>Bagikan (Share)</strong> lalu pilih{' '}
              <strong>Tambah ke Layar Utama</strong>.
            </p>
          ) : (
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Service Worker aktif untuk caching offline. Gunakan menu browser (ikon pasang di bilah alamat Chrome/Edge) untuk memasang ke desktop atau ponsel.
            </p>
          )}
        </div>

        {/* Local Backup / Restore */}
        <div className="space-y-2.5">
          <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
            Cadangkan &amp; Pulihkan Data Lokal
          </p>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={handleExportJSON}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[40px]"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Ekspor JSON</span>
            </button>

            <label className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer min-h-[40px]">
              <Upload className="w-3.5 h-3.5" />
              <span>Impor JSON</span>
              <input type="file" accept="application/json" onChange={handleFileImport} className="sr-only" />
            </label>
          </div>
        </div>

        {/* Reset / Clear */}
        <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
          <button
            type="button"
            onClick={() => {
              onResetDemo();
              setStatusMsg('Data contoh portofolio dipulihkan.');
            }}
            className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[38px]"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Pulihkan Data Contoh Bawaan</span>
          </button>

          {confirmClear ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  onClearAll();
                  setConfirmClear(false);
                  setStatusMsg('Seluruh portofolio dan transaksi dikosongkan.');
                }}
                className="flex-1 rounded-lg bg-rose-600 px-3 py-2 text-xs font-semibold text-white hover:bg-rose-700"
              >
                Ya, Kosongkan Semua
              </button>
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs text-slate-600 dark:text-slate-300"
              >
                Batal
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-rose-200 dark:border-rose-900/60 px-3 py-2 text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 min-h-[38px]"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Mulai Dari Nol (Kosongkan Data)</span>
            </button>
          )}
        </div>

        {statusMsg && (
          <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">{statusMsg}</p>
        )}
      </div>
    </div>
  );
};
