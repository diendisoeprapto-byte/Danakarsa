/**
 * Real-time Foreign Exchange (Forex) client with CORS-friendly open APIs and offline caching.
 * Primary: https://open.er-api.com/v6/latest/IDR (1 / rates.USD, 1 / rates.SGD, 1 / rates.SAR)
 * Fallback: https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/idr.json
 */

export interface ForexRatesResult {
  usdIdrRate: number;
  sgdIdrRate: number;
  sarIdrRate: number;
  source: 'primary' | 'fallback' | 'cached' | 'default';
  sourceLabel: string;
  fetchedAt: string;
}

export const FOREX_CACHE_STORAGE_KEY = 'sarah_forex_rates_cache_v1';

const DEFAULT_RATES: ForexRatesResult = {
  usdIdrRate: 16000,
  sgdIdrRate: 11900,
  sarIdrRate: 4250,
  source: 'default',
  sourceLabel: 'Standar SARAH (Offline)',
  fetchedAt: new Date().toISOString(),
};

export function getCachedForexRates(): ForexRatesResult {
  if (typeof window === 'undefined') return DEFAULT_RATES;
  try {
    const raw = localStorage.getItem(FOREX_CACHE_STORAGE_KEY);
    if (!raw) return DEFAULT_RATES;
    const parsed = JSON.parse(raw) as Partial<ForexRatesResult>;
    if (
      typeof parsed.usdIdrRate === 'number' &&
      typeof parsed.sgdIdrRate === 'number' &&
      typeof parsed.sarIdrRate === 'number'
    ) {
      return {
        usdIdrRate: parsed.usdIdrRate,
        sgdIdrRate: parsed.sgdIdrRate,
        sarIdrRate: parsed.sarIdrRate,
        source: 'cached',
        sourceLabel: parsed.sourceLabel
          ? `${parsed.sourceLabel} (Cache Offline)`
          : 'Cache Offline Tersimpan',
        fetchedAt: parsed.fetchedAt || new Date().toISOString(),
      };
    }
  } catch {
    // fallback
  }
  return DEFAULT_RATES;
}

export function saveCachedForexRates(rates: ForexRatesResult): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(FOREX_CACHE_STORAGE_KEY, JSON.stringify(rates));
  } catch {
    // ignore quota errors
  }
}

/**
 * Fetch real-time exchange rates with automatic fallback and offline persistence
 */
export async function fetchLiveForexRates(): Promise<ForexRatesResult> {
  const cached = getCachedForexRates();

  // If completely offline in browser, immediately return cached rates
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return cached;
  }

  // 1. Try Primary: open.er-api.com
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 6500);

    const res = await fetch('https://open.er-api.com/v6/latest/IDR', {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    clearTimeout(timeoutId);

    if (res.ok) {
      const data = (await res.json()) as {
        result?: string;
        rates?: Record<string, number>;
        time_last_update_utc?: string;
      };

      const rates = data?.rates;
      if (rates && rates.USD && rates.SGD && rates.SAR) {
        const usd = Math.round(1 / rates.USD);
        const sgd = Math.round(1 / rates.SGD);
        const sar = Math.round(1 / rates.SAR);

        if (usd > 0 && sgd > 0 && sar > 0) {
          const result: ForexRatesResult = {
            usdIdrRate: usd,
            sgdIdrRate: sgd,
            sarIdrRate: sar,
            source: 'primary',
            sourceLabel: 'open.er-api.com (Utama)',
            fetchedAt: new Date().toISOString(),
          };
          saveCachedForexRates(result);
          return result;
        }
      }
    }
  } catch (primaryErr) {
    console.warn('Gagal memuat kurs dari open.er-api.com, beralih ke sumber cadangan CDN:', primaryErr);
  }

  // 2. Try Fallback: jsdelivr CDN @fawazahmed0/currency-api
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 6500);

    const res = await fetch(
      'https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/idr.json',
      {
        signal: controller.signal,
        headers: { Accept: 'application/json' },
      }
    );
    clearTimeout(timeoutId);

    if (res.ok) {
      const data = (await res.json()) as {
        date?: string;
        idr?: Record<string, number>;
      };

      const idrRates = data?.idr;
      const rawUsd = idrRates?.usd ?? idrRates?.USD;
      const rawSgd = idrRates?.sgd ?? idrRates?.SGD;
      const rawSar = idrRates?.sar ?? idrRates?.SAR;

      if (rawUsd && rawSgd && rawSar) {
        const usd = Math.round(1 / rawUsd);
        const sgd = Math.round(1 / rawSgd);
        const sar = Math.round(1 / rawSar);

        if (usd > 0 && sgd > 0 && sar > 0) {
          const result: ForexRatesResult = {
            usdIdrRate: usd,
            sgdIdrRate: sgd,
            sarIdrRate: sar,
            source: 'fallback',
            sourceLabel: 'jsdelivr CDN / currency-api (Cadangan)',
            fetchedAt: new Date().toISOString(),
          };
          saveCachedForexRates(result);
          return result;
        }
      }
    }
  } catch (fallbackErr) {
    console.warn('Gagal memuat kurs dari CDN cadangan:', fallbackErr);
  }

  // 3. Fallback to localStorage cache or default
  return cached;
}
