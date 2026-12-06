import React, { useEffect, useState } from 'react';
import { signInWithPopup } from 'firebase/auth';
import {
  Cloud,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Moon,
  ShieldCheck,
  Sun,
  User,
} from 'lucide-react';
import { auth, googleProvider } from '../firebase';
import {
  getAuthStatus,
  loginWithCredentials,
  setupFirstRunCredentials,
} from '../services/googleFinanceClient';
import { PWAInstallButton } from './PWAInstallButton';

interface LoginScreenProps {
  isDark: boolean;
  authReady: boolean;
  onToggleDark: () => void;
  onLocalAuthenticated: (token: string, username: string) => void;
}

const HERO_IMAGE_PATH = '/src/assets/images/sharia_wealth_hero_1796546122555.jpg';

export const LoginScreen: React.FC<LoginScreenProps> = ({
  isDark,
  authReady,
  onToggleDark,
  onLocalAuthenticated,
}) => {
  const [showLocalForm, setShowLocalForm] = useState(false);
  const [checkingStatus, setCheckingStatus] = useState(true);
  const [setupRequired, setSetupRequired] = useState(false);
  const [username, setUsername] = useState('endi.gr');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [googleSubmitting, setGoogleSubmitting] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    let active = true;
    getAuthStatus()
      .then((status) => {
        if (!active) return;
        setSetupRequired(status.setupRequired);
        if (status.usernameHint) {
          setUsername(status.usernameHint);
        }
      })
      .catch(() => {
        if (!active) return;
        setSetupRequired(false);
      })
      .finally(() => {
        if (active) setCheckingStatus(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleGoogleLogin = async () => {
    setError('');
    setGoogleSubmitting(true);
    try {
      await signInWithPopup(auth, googleProvider);
      // App.tsx listens to onAuthStateChanged and transitions automatically
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code)
          : '';
      if (code === 'auth/popup-closed-by-user') {
        setError('Jendela masuk Google ditutup sebelum proses selesai.');
      } else if (code === 'auth/popup-blocked') {
        setError('Pop-up diblokir browser. Izinkan pop-up untuk masuk dengan Google.');
      } else {
        setError(
          err instanceof Error ? err.message : 'Gagal masuk dengan akun Google.'
        );
      }
    } finally {
      setGoogleSubmitting(false);
    }
  };

  const handleLocalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!username.trim() || !password) {
      setError('Masukkan username dan kata sandi Anda.');
      return;
    }

    if (setupRequired && password !== confirmPassword) {
      setError('Konfirmasi kata sandi belum cocok.');
      return;
    }

    setSubmitting(true);
    try {
      const session = setupRequired
        ? await setupFirstRunCredentials(username.trim(), password)
        : await loginWithCredentials(username.trim(), password);
      onLocalAuthenticated(session.token, session.username);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal masuk ke aplikasi.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Left Column: SARAH Sharia Wealth Management Login */}
      <div className="lg:col-span-6 flex flex-col justify-between px-6 py-8 sm:px-12 lg:px-16">
        <div className="flex items-center justify-between gap-4">
          <div className="flex flex-col leading-none">
            <span className="font-display text-xl sm:text-2xl font-extrabold tracking-[0.16em] text-slate-900 dark:text-slate-100 whitespace-nowrap">
              SARAH
            </span>
            <span className="mt-1 text-[11px] font-medium tracking-wide text-emerald-700 dark:text-emerald-400">
              Sistem Alokasi Rezeki Amanah &amp; Halal
            </span>
          </div>

          <div className="flex items-center gap-2">
            <PWAInstallButton compact />
            <button
              type="button"
              onClick={onToggleDark}
              aria-label={isDark ? 'Aktifkan mode terang' : 'Aktifkan mode gelap'}
              className="inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 w-9 h-9 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </div>

        <div className="mx-auto w-full max-w-md my-10">
          <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
            Portofolio Amanah • Pertumbuhan Berkelanjutan
          </p>
          <h1 className="mt-2 font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 dark:text-slate-100 text-balance">
            Aktifkan Akses Dompet Investasi Syariah SARAH
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            Kelola kas, zakat &amp; dana darurat, saham syariah (ISSI), reksa dana pasar uang &amp;
            sukuk, emas, valas, hingga proyeksi kekayaan puluhan tahun (horizon 2047–2049) dengan
            data pasar real-time.
          </p>

          <div className="mt-4 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
            <span>Saham Syariah (ISSI)</span>
            <span aria-hidden="true">·</span>
            <span>RDPU &amp; Sukuk</span>
            <span aria-hidden="true">·</span>
            <span>Emas &amp; Valas</span>
            <span aria-hidden="true">·</span>
            <span>Sinkronisasi Multi-Perangkat</span>
          </div>

          <div className="mt-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-7 space-y-5">
            {!authReady ? (
              <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                Menghubungkan sesi Cloud real-time...
              </div>
            ) : (
              <>
                {/* Primary: Google Cloud Real-Time Sync */}
                <div className="space-y-3">
                  <div className="flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    <Cloud className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
                    <span>
                      Masuk dengan Google untuk menyinkronkan dompet, transaksi, dan proyeksi
                      kekayaan keluarga secara <strong>real-time</strong> di HP, tablet, maupun
                      laptop.
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => void handleGoogleLogin()}
                    disabled={googleSubmitting}
                    className="w-full inline-flex items-center justify-center gap-2.5 rounded-lg bg-emerald-800 dark:bg-emerald-600 px-5 py-3 text-sm font-semibold text-white hover:bg-emerald-900 dark:hover:bg-emerald-500 disabled:opacity-60 transition-colors min-h-[48px]"
                  >
                    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                      <path
                        fill="currentColor"
                        d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27c3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10c5.35 0 9.25-3.67 9.25-9.09c0-1.15-.15-1.81-.15-1.81Z"
                      />
                    </svg>
                    <span>
                      {googleSubmitting
                        ? 'Membuka Autentikasi Google...'
                        : 'Masuk dengan Google (Sync Real-Time)'}
                    </span>
                  </button>
                </div>

                {/* Toggle Local Single-Device Access (endi.gr) */}
                <div className="pt-4 border-t border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => {
                      setShowLocalForm((v) => !v);
                      setError('');
                    }}
                    className="w-full inline-flex items-center justify-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 transition-colors py-1"
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    <span>
                      {showLocalForm
                        ? 'Sembunyikan Login Lokal (endi.gr)'
                        : 'Atau masuk mode lokal dengan akun endi.gr'}
                    </span>
                  </button>

                  {showLocalForm && (
                    <div className="mt-4">
                      {checkingStatus ? (
                        <div className="py-4 text-center text-xs text-slate-500 dark:text-slate-400">
                          Memeriksa konfigurasi lokal...
                        </div>
                      ) : (
                        <form onSubmit={handleLocalSubmit} className="space-y-3.5">
                          {setupRequired && (
                            <div className="rounded-lg border border-amber-200 dark:border-amber-900/50 bg-amber-50/70 dark:bg-amber-950/30 p-3 text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
                              Aktivasi perdana mode lokal: tetapkan kata sandi awal untuk{' '}
                              <strong className="font-mono">{username || 'endi.gr'}</strong>.
                              Data mode lokal tersimpan di perangkat ini saja.
                            </div>
                          )}

                          <div>
                            <label
                              htmlFor="login-username"
                              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                            >
                              Username
                            </label>
                            <div className="relative">
                              <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                              <input
                                id="login-username"
                                type="text"
                                autoComplete="username"
                                required
                                value={username}
                                onChange={(e) => setUsername(e.target.value)}
                                placeholder="endi.gr"
                                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 pl-10 pr-3.5 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-2 focus:outline-emerald-600 min-h-[42px]"
                              />
                            </div>
                          </div>

                          <div>
                            <label
                              htmlFor="login-password"
                              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                            >
                              Kata Sandi
                            </label>
                            <div className="relative">
                              <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                              <input
                                id="login-password"
                                type={showPassword ? 'text' : 'password'}
                                autoComplete={setupRequired ? 'new-password' : 'current-password'}
                                required
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                placeholder="Masukkan kata sandi"
                                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 pl-10 pr-11 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-2 focus:outline-emerald-600 min-h-[42px]"
                              />
                              <button
                                type="button"
                                onClick={() => setShowPassword((v) => !v)}
                                aria-label={
                                  showPassword ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'
                                }
                                className="absolute right-2 top-1/2 -translate-y-1/2 inline-flex items-center justify-center w-8 h-8 rounded text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                              >
                                {showPassword ? (
                                  <EyeOff className="w-4 h-4" />
                                ) : (
                                  <Eye className="w-4 h-4" />
                                )}
                              </button>
                            </div>
                          </div>

                          {setupRequired && (
                            <div>
                              <label
                                htmlFor="login-confirm-password"
                                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                              >
                                Konfirmasi Kata Sandi
                              </label>
                              <input
                                id="login-confirm-password"
                                type={showPassword ? 'text' : 'password'}
                                autoComplete="new-password"
                                required
                                value={confirmPassword}
                                onChange={(e) => setConfirmPassword(e.target.value)}
                                placeholder="Ulangi kata sandi"
                                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-2 focus:outline-emerald-600 min-h-[42px]"
                              />
                            </div>
                          )}

                          <button
                            type="submit"
                            disabled={submitting}
                            className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-900 dark:bg-slate-800 px-5 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 dark:hover:bg-slate-700 disabled:opacity-60 transition-colors min-h-[42px]"
                          >
                            <ShieldCheck className="w-4 h-4" />
                            <span>
                              {submitting
                                ? 'Memverifikasi...'
                                : setupRequired
                                  ? 'Simpan & Masuk Mode Lokal'
                                  : 'Masuk Mode Lokal'}
                            </span>
                          </button>
                        </form>
                      )}
                    </div>
                  )}
                </div>

                {error && (
                  <p role="alert" className="text-xs font-medium text-rose-600 dark:text-rose-400">
                    {error}
                  </p>
                )}
              </>
            )}
          </div>
        </div>

        <footer className="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center justify-between gap-2">
          <span>SARAH · Sistem Alokasi Rezeki Amanah &amp; Halal</span>
          <span>Google Finance Real-Time · Cloud &amp; PWA</span>
        </footer>
      </div>

      {/* Right Column: Sharia Geometric Architectural Visual */}
      <div className="lg:col-span-6 relative min-h-[340px] lg:min-h-screen overflow-hidden bg-emerald-950">
        {!imgError ? (
          <img
            src={HERO_IMAGE_PATH}
            alt="Arsitektur geometris Islam bernuansa marmer zamrud dan emas hangat melambangkan tata kelola kekayaan syariah SARAH"
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="absolute inset-0 w-full h-full object-cover"
          />
        ) : (
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-br from-slate-950 via-emerald-950 to-amber-950"
          />
        )}

        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-slate-950/88 via-slate-950/38 to-slate-950/20"
        />

        <div className="relative z-10 h-full flex flex-col justify-end p-8 sm:p-12 lg:p-14 text-white">
          <div className="max-w-lg space-y-4">
            <p className="text-xs font-medium text-amber-300">
              Prinsip Investasi Syariah • Bebas Riba, Gharar &amp; Maysir
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold leading-snug text-balance">
              &ldquo;Menumbuhkan harta secara halal, terukur, dan berkelanjutan lintas
              generasi.&rdquo;
            </h2>
            <p className="text-xs sm:text-sm text-slate-200/90 leading-relaxed">
              Asisten manajemen kekayaan pribadi yang amanah untuk masa depan keluarga dan
              pendidikan anak.
            </p>
            <div className="grid grid-cols-3 gap-4 pt-4 border-t border-white/15 text-xs">
              <div>
                <p className="font-semibold text-white">Aset Tersaring</p>
                <p className="mt-0.5 text-slate-300">ISSI, sukuk, RDPU, emas &amp; valas</p>
              </div>
              <div>
                <p className="font-semibold text-white">Sync Real-Time</p>
                <p className="mt-0.5 text-slate-300">Multi-perangkat &amp; Google Finance</p>
              </div>
              <div>
                <p className="font-semibold text-white">Horizon 2047–2049</p>
                <p className="mt-0.5 text-slate-300">Proyeksi riil masa depan keluarga</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
