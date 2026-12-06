import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import firebaseConfig from '../../firebase-applet-config.json';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
  isQuotaError: boolean;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '', isQuotaError: false };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let rawMsg = error?.message || 'Terjadi kesalahan pada aplikasi.';
    try {
      const parsed = JSON.parse(rawMsg) as { error?: string; operationType?: string; path?: string };
      if (parsed && typeof parsed.error === 'string') {
        rawMsg = `${parsed.error}${parsed.path ? ` (${parsed.operationType}: ${parsed.path})` : ''}`;
      }
    } catch {
      // Not JSON-formatted Firestore error
    }

    const isQuotaError =
      rawMsg.includes('Quota exceeded') ||
      rawMsg.includes('Free daily') ||
      rawMsg.includes('resource-exhausted');

    return {
      hasError: true,
      message: rawMsg,
      isQuotaError,
    };
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const upgradeUrl = `https://console.firebase.google.com/project/${firebaseConfig.projectId}/firestore/databases/${firebaseConfig.firestoreDatabaseId}/data?openUpgradeDialog=true`;

    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 p-6 text-slate-900 dark:text-slate-100">
        <div className="w-full max-w-lg rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 shadow-sm space-y-4">
          <div className="flex items-center gap-3 text-rose-600 dark:text-rose-400">
            <AlertTriangle className="w-6 h-6 shrink-0" />
            <h1 className="font-display text-lg font-bold">
              {this.state.isQuotaError
                ? 'Batas Kuota Harian Database Tercapai'
                : 'Terjadi Gangguan Sinkronisasi Data'}
            </h1>
          </div>

          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            {this.state.isQuotaError
              ? 'Kuota gratis harian Firestore Enterprise telah tercapai dan akan direset otomatis keesokan harinya pada tengah malam waktu Pasifik.'
              : 'Aplikasi mendeteksi kesalahan saat mengakses atau memproses data. Silakan muat ulang halaman untuk memulihkan koneksi.'}
          </p>

          <div className="rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3 text-xs font-mono text-slate-700 dark:text-slate-300 break-words">
            {this.state.message}
          </div>

          {this.state.isQuotaError && (
            <a
              href={upgradeUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-block text-xs font-medium text-emerald-700 dark:text-emerald-400 underline"
            >
              Lihat detail kuota &amp; opsi paket di Firebase Console
            </a>
          )}

          <div className="pt-2">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-800 dark:bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-900 dark:hover:bg-emerald-500"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Muat Ulang Aplikasi</span>
            </button>
          </div>
        </div>
      </div>
    );
  }
}
