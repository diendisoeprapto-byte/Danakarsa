import { AssetClass, CurrencyCode, InvestmentHolding } from '../types/finance';

export interface LiveQuoteResult {
  ticker: string;
  googleSymbol: string;
  name: string;
  exchange: string | null;
  currency: CurrencyCode | string;
  price: number;
  change: number;
  changePct: number;
  prevClose: number | null;
  dividendYield?: number;
  historicalCagr?: number;
  source: string;
  sourceUrl: string;
  fetchedAt: string;
}

export interface BatchQuotesResponse {
  ok: boolean;
  usdIdrRate: number | null;
  goldPricePerGramIdr: number | null;
  quotes: Record<string, LiveQuoteResult>;
  fetchedAt: string;
  error?: string;
}

export interface AuthStatusResponse {
  ok: boolean;
  setupRequired: boolean;
  configuredViaEnv: boolean;
  usernameHint: string;
}

export interface AuthSessionResponse {
  ok: boolean;
  token?: string;
  user?: { username: string };
  setupRequired?: boolean;
  error?: string;
}

const MARKET_METRICS_CACHE_KEY = 'sarah_market_metrics_cache_v1';

export interface CachedAssetMetrics {
  price: number;
  dividendYield?: number;
  historicalCagr?: number;
  fetchedAt: string;
}

export function saveCachedAssetMetrics(quotes: Record<string, LiveQuoteResult>): void {
  try {
    const existing = getCachedAssetMetricsMap();
    for (const q of Object.values(quotes)) {
      if (q && q.ticker) {
        existing[q.ticker.toUpperCase()] = {
          price: q.price,
          dividendYield: q.dividendYield,
          historicalCagr: q.historicalCagr,
          fetchedAt: q.fetchedAt,
        };
      }
    }
    localStorage.setItem(MARKET_METRICS_CACHE_KEY, JSON.stringify(existing));
  } catch {
    // ignore storage errors
  }
}

export function getCachedAssetMetricsMap(): Record<string, CachedAssetMetrics> {
  try {
    const raw = localStorage.getItem(MARKET_METRICS_CACHE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Record<string, CachedAssetMetrics>;
  } catch {
    return {};
  }
}

export async function getAuthStatus(): Promise<AuthStatusResponse> {
  const res = await fetch('/api/auth/status');
  const data = (await res.json()) as AuthStatusResponse;
  if (!res.ok || !data.ok) {
    throw new Error('Gagal memeriksa status autentikasi.');
  }
  return data;
}

export async function setupFirstRunCredentials(
  username: string,
  password: string
): Promise<{ token: string; username: string }> {
  const res = await fetch('/api/auth/setup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
  });
  const data = (await res.json()) as AuthSessionResponse;
  if (!res.ok || !data.ok || !data.token || !data.user?.username) {
    throw new Error(data.error || 'Gagal mengaktifkan kredensial.');
  }
  return { token: data.token, username: data.user.username };
}

export async function loginWithCredentials(
  username: string,
  password: string
): Promise<{ token: string; username: string }> {
  const res = await fetch('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
  });
  const data = (await res.json()) as AuthSessionResponse;
  if (!res.ok || !data.ok || !data.token || !data.user?.username) {
    throw new Error(data.error || 'Username atau kata sandi tidak sesuai.');
  }
  return { token: data.token, username: data.user.username };
}

export async function logoutSession(token: string): Promise<void> {
  await fetch('/api/auth/logout', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  }).catch(() => undefined);
}

export async function fetchSingleGoogleQuote(
  params: {
    ticker: string;
    assetClass?: AssetClass;
    currency?: CurrencyCode;
    name?: string;
  },
  authToken: string | null
): Promise<LiveQuoteResult> {
  const qs = new URLSearchParams({
    ticker: params.ticker,
    ...(params.assetClass ? { assetClass: params.assetClass } : {}),
    ...(params.currency ? { currency: params.currency } : {}),
    ...(params.name ? { name: params.name } : {}),
  });

  const res = await fetch(`/api/finance/quote?${qs.toString()}`, {
    headers: authToken ? { Authorization: `Bearer ${authToken}` } : {},
  });
  const data = (await res.json()) as { ok: boolean; quote?: LiveQuoteResult; error?: string };
  if (!res.ok || !data.ok || !data.quote) {
    throw new Error(data.error || 'Gagal mengambil harga real-time dari Google Finance.');
  }
  saveCachedAssetMetrics({ [data.quote.ticker]: data.quote });
  return data.quote;
}

export async function fetchBatchGoogleQuotes(
  holdings: InvestmentHolding[],
  authToken: string | null
): Promise<BatchQuotesResponse> {
  const items = holdings.map((h) => ({
    id: h.id,
    ticker: h.googleSymbol || h.ticker,
    assetClass: h.assetClass,
    currency: h.currency,
    name: h.name,
  }));

  const res = await fetch('/api/finance/quotes', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
    },
    body: JSON.stringify({ items }),
  });

  const data = (await res.json()) as BatchQuotesResponse;
  if (!res.ok || !data.ok) {
    throw new Error(data.error || 'Gagal menyinkronkan harga portofolio.');
  }
  if (data.quotes) {
    saveCachedAssetMetrics(data.quotes);
  }
  return data;
}
