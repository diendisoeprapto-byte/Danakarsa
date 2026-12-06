import React, { useState } from 'react';
import { Download, MonitorSmartphone, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuideModal, setShowGuideModal] = useState(false);

  // Already running as an installed standalone PWA
  if (isInstalled) {
    return null;
  }

  // Native Chromium / Android / Desktop install prompt available
  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className={`inline-flex items-center gap-2 rounded-lg bg-emerald-700 text-white font-medium hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 ${
          compact ? 'px-3 py-1.5 text-xs min-h-[36px]' : 'px-4 py-2 text-xs min-h-[40px]'
        }`}
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        <span>Pasang Aplikasi</span>
      </button>
    );
  }

  // Fallback / iOS / Preview iframe guide button so user always has clear standalone install steps
  return (
    <>
      <button
        type="button"
        onClick={() => setShowGuideModal(true)}
        className={`inline-flex items-center gap-1.5 rounded-lg border border-emerald-700/35 dark:border-emerald-500/40 bg-emerald-50/70 dark:bg-emerald-950/30 font-medium text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-950/50 transition-colors whitespace-nowrap shrink-0 ${
          compact ? 'px-3 py-1.5 text-xs min-h-[36px]' : 'px-3.5 py-2 text-xs min-h-[40px]'
        }`}
      >
        {isIOS ? <Share className="w-3.5 h-3.5 shrink-0" /> : <MonitorSmartphone className="w-3.5 h-3.5 shrink-0" />}
        <span>{isIOS ? 'Pasang di iOS' : 'Pasang PWA'}</span>
      </button>

      {showGuideModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="pwa-guide-title"
            className="w-full max-w-md rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between gap-4 pb-3 border-b border-slate-100 dark:border-slate-800">
              <h3
                id="pwa-guide-title"
                className="font-display text-base font-bold text-slate-900 dark:text-slate-100"
              >
                {isIOS ? 'Pasang SARAH di iPhone / iPad' : 'Buka SARAH Tanpa Browser (PWA)'}
              </h3>
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                aria-label="Tutup panduan"
                className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIOS ? (
              <ol className="mt-4 space-y-2.5 text-sm text-slate-600 dark:text-slate-300 list-decimal list-inside">
                <li>
                  Buka aplikasi langsung di <strong>Safari</strong> (bukan di dalam jendela preview).
                </li>
                <li>
                  Ketuk tombol <strong>Bagikan (Share)</strong> di bilah bawah/atas Safari.
                </li>
                <li>
                  Pilih <strong>Tambah ke Layar Utama (Add to Home Screen)</strong> lalu ketuk{' '}
                  <strong>Tambah</strong>.
                </li>
              </ol>
            ) : (
              <div className="mt-4 space-y-3 text-sm text-slate-600 dark:text-slate-300">
                <p>
                  SARAH sudah aktif sebagai <strong>PWA (Standalone Mode)</strong>. Agar ikon
                  aplikasi terpasang di desktop atau layar utama HP tanpa bilah browser:
                </p>
                <ol className="space-y-2 list-decimal list-inside text-xs sm:text-sm">
                  <li>
                    Buka URL aplikasi di tab browser utama (Chrome / Edge), bukan di dalam frame
                    preview.
                  </li>
                  <li>
                    Klik ikon <strong>Pasang / Install</strong> di ujung kanan bilah alamat browser
                    (atau menu titik tiga → <strong>Pasang SARAH / Install App</strong>).
                  </li>
                  <li>
                    Setelah terpasang, buka ikon <strong>SARAH</strong> langsung dari desktop,
                    Start Menu, atau layar utama HP Anda.
                  </li>
                </ol>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowGuideModal(false)}
              className="mt-5 w-full rounded-lg bg-slate-900 dark:bg-emerald-600 py-2.5 text-xs font-semibold text-white hover:opacity-90 transition-opacity min-h-[40px]"
            >
              Mengerti
            </button>
          </div>
        </div>
      )}
    </>
  );
};
