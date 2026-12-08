import 'dotenv/config';
import crypto from 'crypto';
import fs from 'fs';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

// Load Firebase projectId from provisioned firebase-applet-config.json (if present)
let FIREBASE_PROJECT_ID = '';
try {
  const fbCfgPath = path.resolve(__dirname, 'firebase-applet-config.json');
  if (fs.existsSync(fbCfgPath)) {
    const rawCfg = JSON.parse(fs.readFileSync(fbCfgPath, 'utf8')) as { projectId?: string };
    if (typeof rawCfg.projectId === 'string' && rawCfg.projectId !== 'remixed-project-id') {
      FIREBASE_PROJECT_ID = rawCfg.projectId;
    }
  }
} catch {
  FIREBASE_PROJECT_ID = '';
}

let cachedGoogleCerts: { certs: Record<string, string>; expiresAt: number } | null = null;

async function getGooglePublicCerts(): Promise<Record<string, string>> {
  if (cachedGoogleCerts && cachedGoogleCerts.expiresAt > Date.now()) {
    return cachedGoogleCerts.certs;
  }
  const res = await fetch(
    'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com'
  );
  if (!res.ok) {
    throw new Error('Failed to fetch Google public certificates');
  }
  const cacheControl = res.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const maxAgeSec = maxAgeMatch ? Number(maxAgeMatch[1]) : 3600;
  const certs = (await res.json()) as Record<string, string>;
  cachedGoogleCerts = {
    certs,
    expiresAt: Date.now() + Math.max(60, maxAgeSec) * 1000,
  };
  return certs;
}

interface FirebaseJwtPayload {
  iss?: string;
  aud?: string;
  sub?: string;
  exp?: number;
  iat?: number;
  email?: string;
  email_verified?: boolean;
}

async function verifyFirebaseIdToken(token: string): Promise<SessionPayload | null> {
  if (!FIREBASE_PROJECT_ID) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [headerB64, payloadB64, sigB64] = parts;
  if (!headerB64 || !payloadB64 || !sigB64) return null;

  try {
    const header = JSON.parse(Buffer.from(headerB64, 'base64url').toString('utf8')) as {
      alg?: string;
      kid?: string;
    };
    if (header.alg !== 'RS256' || !header.kid) return null;

    const certs = await getGooglePublicCerts();
    const pem = certs[header.kid];
    if (!pem) return null;

    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${headerB64}.${payloadB64}`);
    verifier.end();
    const sigValid = verifier.verify(pem, Buffer.from(sigB64, 'base64url'));
    if (!sigValid) return null;

    const payload = JSON.parse(
      Buffer.from(payloadB64, 'base64url').toString('utf8')
    ) as FirebaseJwtPayload;
    const nowSec = Math.floor(Date.now() / 1000);
    if (payload.aud !== FIREBASE_PROJECT_ID) return null;
    if (payload.iss !== `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`) return null;
    if (!payload.sub || typeof payload.sub !== 'string') return null;
    if (typeof payload.exp !== 'number' || payload.exp <= nowSec) return null;
    if (typeof payload.iat !== 'number' || payload.iat > nowSec + 300) return null;
    if (payload.email_verified !== true) return null;

    return {
      sub: payload.email || payload.sub,
      jti: `fb-${payload.sub}`,
      exp: payload.exp * 1000,
    };
  } catch {
    return null;
  }
}

// Ensure Vite middleware disables HMR WebSocket behind preview proxy when DISABLE_HMR is unset
if (!IS_PROD && process.env.DISABLE_HMR === undefined) {
  process.env.DISABLE_HMR = 'true';
}

const SESSION_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16
    ? process.env.SESSION_SECRET
    : crypto.randomBytes(32).toString('hex');

interface ClaimedCredential {
  username: string;
  salt: string;
  hashHex: string;
}

let claimedCredential: ClaimedCredential | null = null;
const revokedTokenIds = new Set<string>();

function hashPassword(password: string, saltHex: string): Buffer {
  return crypto.scryptSync(password, saltHex, 64);
}

function constantTimeStringMatch(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function getEnvCredentials(): { username: string; password: string } | null {
  const password = process.env.AUTH_PASSWORD?.trim();
  if (!password) return null;
  const username = process.env.AUTH_USERNAME?.trim() || 'endi.gr';
  return { username, password };
}

function verifyCredentials(username: string, password: string): boolean {
  const normalizedUser = username.trim();
  if (!normalizedUser || !password) return false;

  const envCreds = getEnvCredentials();
  if (envCreds) {
    if (!constantTimeStringMatch(normalizedUser.toLowerCase(), envCreds.username.toLowerCase())) {
      return false;
    }
    const salt = crypto.randomBytes(16).toString('hex');
    const expectedHash = hashPassword(envCreds.password, salt);
    const providedHash = hashPassword(password, salt);
    return crypto.timingSafeEqual(expectedHash, providedHash);
  }

  if (!claimedCredential) return false;
  if (
    !constantTimeStringMatch(
      normalizedUser.toLowerCase(),
      claimedCredential.username.toLowerCase()
    )
  ) {
    return false;
  }
  const providedHash = hashPassword(password, claimedCredential.salt);
  const storedHash = Buffer.from(claimedCredential.hashHex, 'hex');
  if (providedHash.length !== storedHash.length) return false;
  return crypto.timingSafeEqual(providedHash, storedHash);
}

interface SessionPayload {
  sub: string;
  jti: string;
  exp: number;
}

function issueSessionToken(username: string): string {
  const payload: SessionPayload = {
    sub: username,
    jti: crypto.randomUUID(),
    exp: Date.now() + 1000 * 60 * 60 * 12, // 12 hours
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifySessionToken(token: string): SessionPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;

  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');

  if (!constantTimeStringMatch(sig, expectedSig)) return null;

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf8')
    ) as SessionPayload;
    if (!parsed.sub || !parsed.jti || typeof parsed.exp !== 'number') return null;
    if (Date.now() > parsed.exp) return null;
    if (revokedTokenIds.has(parsed.jti)) return null;
    return parsed;
  } catch {
    return null;
  }
}

interface AuthenticatedRequest extends Request {
  authUser?: SessionPayload;
}

async function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ ok: false, error: 'Sesi login diperlukan.' });
    return;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  const payload = verifySessionToken(token) ?? (await verifyFirebaseIdToken(token));
  if (!payload) {
    res.status(401).json({ ok: false, error: 'Sesi tidak valid atau telah berakhir.' });
    return;
  }
  req.authUser = payload;
  next();
}

const ai = process.env.GEMINI_API_KEY
  ? new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    })
  : null;

interface GoogleFinanceQuote {
  ticker: string;
  googleSymbol: string;
  name: string;
  exchange: string | null;
  currency: 'IDR' | 'USD' | string;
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

interface YahooMetrics {
  dividendYield?: number;
  historicalCagr?: number;
  price?: number;
  prevClose?: number | null;
  name?: string;
}

interface CacheEntry {
  expiresAt: number;
  quote: GoogleFinanceQuote | null;
}

interface YahooCacheEntry {
  expiresAt: number;
  metrics: YahooMetrics | null;
}

const QUOTE_CACHE = new Map<string, CacheEntry>();
const YAHOO_CACHE = new Map<string, YahooCacheEntry>();
const CACHE_TTL_MS = 20_000;
const YAHOO_CACHE_TTL_MS = 300_000; // 5 minutes for 5y historical CAGR & TTM dividends
const TROY_OUNCE_IN_GRAMS = 31.1034768;

function sanitizeTicker(raw: string): string {
  return raw.trim().toUpperCase().replace(/[^A-Z0-9._:-]/g, '').slice(0, 24);
}

function buildSymbolCandidates(ticker: string, assetClass?: string): string[] {
  const clean = sanitizeTicker(ticker);
  if (!clean) return [];
  if (clean.includes(':') || clean.includes('-')) {
    return [clean];
  }

  switch (assetClass) {
    case 'saham_idx':
      return [`${clean}:IDX`];
    case 'saham_us':
      return [`${clean}:NASDAQ`, `${clean}:NYSE`, `${clean}:NYSEARCA`];
    case 'etf':
      return [`${clean}:NYSEARCA`, `${clean}:NASDAQ`, `${clean}:IDX`, `${clean}:NYSE`];
    case 'saham':
      return [`${clean}:IDX`, `${clean}:NYSE`, `${clean}:NASDAQ`];
    case 'emas':
    case 'e_emas':
      return ['GCW00:COMEX'];
    case 'valas':
      return [`${clean}-IDR`];
    default:
      return [`${clean}:IDX`, `${clean}:NASDAQ`, `${clean}:NYSE`, `${clean}:NYSEARCA`];
  }
}

async function fetchSingleGoogleFinanceSymbol(
  googleSymbol: string
): Promise<GoogleFinanceQuote | null> {
  const cached = QUOTE_CACHE.get(googleSymbol);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.quote;
  }

  const url = `https://www.google.com/finance/quote/${encodeURIComponent(googleSymbol)}`;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 7000);
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        'Accept-Language': 'en-US,en;q=0.9',
      },
    });
    clearTimeout(timer);

    if (!res.ok) {
      QUOTE_CACHE.set(googleSymbol, { expiresAt: Date.now() + CACHE_TTL_MS, quote: null });
      return null;
    }

    const html = await res.text();
    const blocks = html.matchAll(
      /AF_initDataCallback\(\{key:\s*'(ds:\d+)',\s*hash:\s*'\d+',\s*data:(.*?),\s*sideChannel:\s*\{\}\}\);/g
    );

    for (const match of blocks) {
      try {
        const parsed = JSON.parse(match[2]) as unknown[][][];
        const inner = parsed?.[0]?.[0]?.[0] as unknown[] | undefined;
        if (
          Array.isArray(inner) &&
          typeof inner[2] === 'string' &&
          Array.isArray(inner[5]) &&
          typeof inner[5][0] === 'number'
        ) {
          const tickerMeta = Array.isArray(inner[1]) ? (inner[1] as string[]) : null;
          const inferredCurrency =
            typeof inner[4] === 'string' && inner[4]
              ? inner[4]
              : googleSymbol.includes('-')
                ? googleSymbol.split('-')[1]
                : googleSymbol.endsWith(':IDX')
                  ? 'IDR'
                  : 'USD';

          const quote: GoogleFinanceQuote = {
            ticker: tickerMeta?.[0] ?? googleSymbol,
            googleSymbol,
            name: inner[2],
            exchange: tickerMeta?.[1] ?? null,
            currency: inferredCurrency,
            price: Number(inner[5][0]),
            change: Number(inner[5][1] ?? 0),
            changePct: Number(inner[5][2] ?? 0),
            prevClose: typeof inner[7] === 'number' ? inner[7] : null,
            source: 'Google Finance',
            sourceUrl: url,
            fetchedAt: new Date().toISOString(),
          };
          QUOTE_CACHE.set(googleSymbol, { expiresAt: Date.now() + CACHE_TTL_MS, quote });
          return quote;
        }
      } catch {
        // Continue checking remaining blocks
      }
    }
  } catch {
    // Timeout or network error
  }

  QUOTE_CACHE.set(googleSymbol, { expiresAt: Date.now() + CACHE_TTL_MS, quote: null });
  return null;
}

function toYahooSymbol(ticker: string, assetClass?: string): string | null {
  const clean = sanitizeTicker(ticker);
  if (!clean) return null;
  if (clean.includes(':IDX')) return `${clean.split(':')[0]}.JK`;
  if (clean.includes(':')) return clean.split(':')[0];
  if (assetClass === 'saham_idx') return `${clean}.JK`;
  if (assetClass === 'emas' || assetClass === 'e_emas') return 'GC=F';
  if (assetClass === 'saham_us' || assetClass === 'etf') return clean;
  if (assetClass === 'valas') return `${clean}IDR=X`;
  return clean;
}

async function fetchYahooFinanceMetrics(
  ticker: string,
  assetClass?: string
): Promise<YahooMetrics | null> {
  const yahooSymbol = toYahooSymbol(ticker, assetClass);
  if (!yahooSymbol) return null;
  if (assetClass === 'rdpu' || assetClass === 'rdpo' || assetClass === 'rdpt' || assetClass === 'sukuk') {
    return null;
  }

  const cached = YAHOO_CACHE.get(yahooSymbol);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.metrics;
  }

  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(
    yahooSymbol
  )}?range=5y&interval=1mo&events=div`;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6500);
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        Accept: 'application/json',
      },
    });
    clearTimeout(timer);

    if (!res.ok) {
      YAHOO_CACHE.set(yahooSymbol, { expiresAt: Date.now() + YAHOO_CACHE_TTL_MS, metrics: null });
      return null;
    }

    const json = (await res.json()) as {
      chart?: {
        result?: Array<{
          meta?: {
            regularMarketPrice?: number;
            chartPreviousClose?: number;
            shortName?: string;
            longName?: string;
          };
          timestamp?: number[];
          indicators?: {
            quote?: Array<{ close?: Array<number | null> }>;
            adjclose?: Array<{ adjclose?: Array<number | null> }>;
          };
          events?: {
            dividends?: Record<string, { amount?: number; date?: number }>;
          };
        }>;
      };
    };

    const result = json.chart?.result?.[0];
    if (!result) {
      YAHOO_CACHE.set(yahooSymbol, { expiresAt: Date.now() + YAHOO_CACHE_TTL_MS, metrics: null });
      return null;
    }

    const timestamps = result.timestamp ?? [];
    const closes = result.indicators?.quote?.[0]?.close ?? [];
    const price = result.meta?.regularMarketPrice;

    let historicalCagr: number | undefined;
    const validPoints: Array<{ ts: number; close: number }> = [];
    for (let i = 0; i < Math.min(timestamps.length, closes.length); i++) {
      const c = closes[i];
      if (typeof c === 'number' && Number.isFinite(c) && c > 0) {
        validPoints.push({ ts: timestamps[i], close: c });
      }
    }

    if (validPoints.length >= 12) {
      const first = validPoints[0];
      const lastPrice =
        typeof price === 'number' && price > 0 ? price : validPoints[validPoints.length - 1].close;
      const lastTs = validPoints[validPoints.length - 1].ts;
      const yearsSpan = Math.max(1, (lastTs - first.ts) / (365.25 * 86400));
      const rawCagr = (Math.pow(lastPrice / first.close, 1 / yearsSpan) - 1) * 100;
      if (Number.isFinite(rawCagr)) {
        historicalCagr = Number(Math.max(-50, Math.min(80, rawCagr)).toFixed(2));
      }
    }

    let dividendYield: number | undefined;
    const divMap = result.events?.dividends;
    if (divMap && typeof price === 'number' && price > 0) {
      const oneYearAgoSec = Math.floor(Date.now() / 1000) - 366 * 86400;
      let ttmDivSum = 0;
      for (const entry of Object.values(divMap)) {
        if (
          entry &&
          typeof entry.amount === 'number' &&
          entry.amount > 0 &&
          typeof entry.date === 'number' &&
          entry.date >= oneYearAgoSec
        ) {
          ttmDivSum += entry.amount;
        }
      }
      if (ttmDivSum > 0) {
        dividendYield = Number(Math.min(30, (ttmDivSum / price) * 100).toFixed(2));
      } else {
        dividendYield = 0;
      }
    }

    const metrics: YahooMetrics = {
      dividendYield,
      historicalCagr,
      price: typeof price === 'number' ? price : undefined,
      prevClose: result.meta?.chartPreviousClose ?? null,
      name: result.meta?.longName ?? result.meta?.shortName,
    };
    YAHOO_CACHE.set(yahooSymbol, { expiresAt: Date.now() + YAHOO_CACHE_TTL_MS, metrics });
    return metrics;
  } catch {
    YAHOO_CACHE.set(yahooSymbol, { expiresAt: Date.now() + YAHOO_CACHE_TTL_MS, metrics: null });
    return null;
  }
}

async function resolveGoogleFinanceQuote(
  ticker: string,
  assetClass?: string
): Promise<GoogleFinanceQuote | null> {
  const candidates = buildSymbolCandidates(ticker, assetClass);
  if (candidates.length === 0) return null;

  const yahooPromise = fetchYahooFinanceMetrics(ticker, assetClass);
  let quote: GoogleFinanceQuote | null = null;
  for (const sym of candidates) {
    const q = await fetchSingleGoogleFinanceSymbol(sym);
    if (q) {
      quote = q;
      break;
    }
  }

  const yahoo = await yahooPromise;
  if (quote && yahoo) {
    return {
      ...quote,
      dividendYield: yahoo.dividendYield ?? quote.dividendYield,
      historicalCagr: yahoo.historicalCagr ?? quote.historicalCagr,
    };
  }
  if (!quote && yahoo && typeof yahoo.price === 'number' && yahoo.price > 0) {
    const clean = sanitizeTicker(ticker);
    const prev = yahoo.prevClose ?? yahoo.price;
    const change = yahoo.price - prev;
    const changePct = prev > 0 ? (change / prev) * 100 : 0;
    const isValas = assetClass === 'valas';
    return {
      ticker: clean,
      googleSymbol: toYahooSymbol(clean, assetClass) ?? clean,
      name: yahoo.name || clean,
      exchange: assetClass === 'saham_idx' ? 'IDX' : isValas ? 'FX' : 'US',
      currency: assetClass === 'saham_idx' || isValas ? 'IDR' : 'USD',
      price: isValas ? Math.round(yahoo.price) : yahoo.price,
      change,
      changePct,
      prevClose: yahoo.prevClose ?? null,
      dividendYield: isValas ? (clean === 'USD' ? 0.5 : 0) : yahoo.dividendYield,
      historicalCagr: isValas ? 0 : yahoo.historicalCagr,
      source: 'Yahoo Finance',
      sourceUrl: `https://finance.yahoo.com/quote/${encodeURIComponent(
        toYahooSymbol(clean, assetClass) ?? clean
      )}`,
      fetchedAt: new Date().toISOString(),
    };
  }
  if (quote && assetClass === 'valas') {
    const clean = sanitizeTicker(ticker);
    return {
      ...quote,
      currency: 'IDR',
      price: Math.round(quote.price),
      dividendYield: clean === 'USD' ? 0.5 : 0,
      historicalCagr: 0,
    };
  }
  return quote;
}

async function lookupPriceViaGeminiSearch(
  ticker: string,
  name: string,
  assetClass: string,
  currency: string
): Promise<GoogleFinanceQuote | null> {
  if (!ai) return null;

  try {
    const prompt = `Cari harga pasar / NAB terbaru hari ini dari Google Finance atau sumber resmi untuk instrumen investasi berikut:
Ticker: ${ticker}
Nama: ${name || ticker}
Kelas Aset: ${assetClass}
Mata Uang Target: ${currency}

Berikan HANYA JSON valid tanpa markdown dengan format:
{"name": "nama instrumen", "price": 0, "currency": "${currency}", "changePct": 0}
Pastikan "price" adalah angka numerik murni tanpa simbol mata uang atau pemisah ribuan. Jika tidak ditemukan harga valid, isi price dengan 0.`;

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        tools: [{ googleSearch: {} }],
      },
    });

    const raw = (response.text ?? '').trim();
    const jsonMatch = raw.match(/\{[\s\S]*?\}/);
    if (!jsonMatch) return null;
    const data = JSON.parse(jsonMatch[0]) as {
      name?: string;
      price?: number;
      currency?: string;
      changePct?: number;
    };

    if (typeof data.price !== 'number' || !Number.isFinite(data.price) || data.price <= 0) {
      return null;
    }

    const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks as
      | Array<{ web?: { uri?: string; title?: string } }>
      | undefined;
    const firstUri = chunks?.find((c) => c.web?.uri)?.web?.uri ?? 'https://www.google.com/finance/';

    return {
      ticker,
      googleSymbol: ticker,
      name: data.name || name || ticker,
      exchange: null,
      currency: data.currency || currency,
      price: data.price,
      change: 0,
      changePct: typeof data.changePct === 'number' ? data.changePct : 0,
      prevClose: null,
      source: 'Google Search Grounding',
      sourceUrl: firstUri,
      fetchedAt: new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '256kb' }));

  // Auth status & bootstrap/login routes
  app.get('/api/auth/status', (_req: Request, res: Response) => {
    const envCreds = getEnvCredentials();
    const setupRequired = !envCreds && !claimedCredential;
    res.json({
      ok: true,
      setupRequired,
      configuredViaEnv: Boolean(envCreds),
      usernameHint: envCreds?.username ?? claimedCredential?.username ?? 'endi.gr',
    });
  });

  app.post('/api/auth/setup', (req: Request, res: Response) => {
    const envCreds = getEnvCredentials();
    if (envCreds || claimedCredential) {
      res.status(409).json({
        ok: false,
        error: 'Kredensial sudah dikonfigurasi. Silakan masuk melalui formulir login.',
      });
      return;
    }

    const body = req.body as { username?: unknown; password?: unknown };
    const username = typeof body?.username === 'string' ? body.username.trim() : '';
    const password = typeof body?.password === 'string' ? body.password : '';

    if (username.length < 3 || username.length > 64) {
      res.status(400).json({ ok: false, error: 'Username harus 3–64 karakter.' });
      return;
    }
    if (password.length < 6 || password.length > 128) {
      res.status(400).json({ ok: false, error: 'Kata sandi minimal 6 karakter.' });
      return;
    }

    const salt = crypto.randomBytes(16).toString('hex');
    const hashHex = hashPassword(password, salt).toString('hex');
    claimedCredential = { username, salt, hashHex };

    const token = issueSessionToken(username);
    res.json({ ok: true, token, user: { username } });
  });

  app.post('/api/auth/login', (req: Request, res: Response) => {
    const envCreds = getEnvCredentials();
    if (!envCreds && !claimedCredential) {
      res.status(409).json({
        ok: false,
        setupRequired: true,
        error: 'Aktifkan kata sandi pertama kali terlebih dahulu.',
      });
      return;
    }

    const body = req.body as { username?: unknown; password?: unknown };
    const username = typeof body?.username === 'string' ? body.username.trim() : '';
    const password = typeof body?.password === 'string' ? body.password : '';

    if (!verifyCredentials(username, password)) {
      res.status(401).json({
        ok: false,
        error: 'Username atau kata sandi tidak sesuai.',
      });
      return;
    }

    const canonicalUsername = envCreds?.username ?? claimedCredential?.username ?? username;
    const token = issueSessionToken(canonicalUsername);
    res.json({ ok: true, token, user: { username: canonicalUsername } });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    res.json({ ok: true, user: { username: req.authUser?.sub } });
  });

  app.post('/api/auth/logout', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    if (req.authUser?.jti) {
      revokedTokenIds.add(req.authUser.jti);
    }
    res.json({ ok: true });
  });

  // Protected Google Finance quote endpoints
  app.get('/api/finance/quote', requireAuth, async (req: Request, res: Response) => {
    const rawTicker = typeof req.query.ticker === 'string' ? req.query.ticker : '';
    const assetClass = typeof req.query.assetClass === 'string' ? req.query.assetClass : undefined;
    const currency = typeof req.query.currency === 'string' ? req.query.currency : 'IDR';
    const name = typeof req.query.name === 'string' ? req.query.name.slice(0, 80) : '';

    const cleanTicker = sanitizeTicker(rawTicker);
    if (!cleanTicker) {
      res.status(400).json({ ok: false, error: 'Ticker tidak valid.' });
      return;
    }

    try {
      if (assetClass === 'emas' || assetClass === 'e_emas') {
        const [goldUsdOz, usdIdr, goldYahoo] = await Promise.all([
          fetchSingleGoogleFinanceSymbol('GCW00:COMEX'),
          fetchSingleGoogleFinanceSymbol('USD-IDR'),
          fetchYahooFinanceMetrics('GC=F', 'emas'),
        ]);
        if (goldUsdOz && usdIdr) {
          const idrPerGram = Math.round((goldUsdOz.price / TROY_OUNCE_IN_GRAMS) * usdIdr.price);
          res.json({
            ok: true,
            quote: {
              ticker: cleanTicker,
              googleSymbol: 'GCW00:COMEX × USD-IDR',
              name: assetClass === 'emas' ? 'Emas Spot / Gram (IDR)' : 'e-Emas Spot / Gram (IDR)',
              exchange: 'COMEX',
              currency: 'IDR',
              price: idrPerGram,
              change: Math.round((goldUsdOz.change / TROY_OUNCE_IN_GRAMS) * usdIdr.price),
              changePct: goldUsdOz.changePct,
              prevClose: null,
              dividendYield: 0,
              historicalCagr: goldYahoo?.historicalCagr ?? 8.5,
              source: 'Google Finance',
              sourceUrl: 'https://www.google.com/finance/quote/GCW00:COMEX',
              fetchedAt: new Date().toISOString(),
            },
          });
          return;
        }
      }

      let quote = await resolveGoogleFinanceQuote(cleanTicker, assetClass);
      if (!quote && ai) {
        quote = await lookupPriceViaGeminiSearch(
          cleanTicker,
          name,
          assetClass ?? 'saham',
          currency
        );
      }

      if (!quote) {
        res.status(404).json({
          ok: false,
          error: `Data harga untuk "${cleanTicker}" tidak ditemukan di Google Finance.`,
        });
        return;
      }

      res.json({ ok: true, quote });
    } catch {
      res.status(502).json({
        ok: false,
        error: 'Gagal mengambil data harga dari Google Finance.',
      });
    }
  });

  app.post('/api/finance/quotes', requireAuth, async (req: Request, res: Response) => {
    const body = req.body as {
      items?: Array<{ id: string; ticker: string; assetClass: string; currency: string; name?: string }>;
    };
    const items = Array.isArray(body?.items) ? body.items.slice(0, 30) : [];

    try {
      const [usdIdrQuote, goldUsdQuote, goldYahoo] = await Promise.all([
        fetchSingleGoogleFinanceSymbol('USD-IDR'),
        fetchSingleGoogleFinanceSymbol('GCW00:COMEX'),
        fetchYahooFinanceMetrics('GC=F', 'emas'),
      ]);

      const usdIdrRate = usdIdrQuote?.price ?? null;
      const goldPricePerGramIdr =
        goldUsdQuote && usdIdrRate
          ? Math.round((goldUsdQuote.price / TROY_OUNCE_IN_GRAMS) * usdIdrRate)
          : null;

      const results: Record<string, GoogleFinanceQuote> = {};
      const unresolved: Array<{
        id: string;
        ticker: string;
        assetClass: string;
        currency: string;
        name?: string;
      }> = [];

      await Promise.all(
        items.map(async (item) => {
          if (!item || typeof item.id !== 'string' || typeof item.ticker !== 'string') return;
          const clean = sanitizeTicker(item.ticker);
          if (!clean) return;

          if (item.assetClass === 'emas' || item.assetClass === 'e_emas') {
            if (goldPricePerGramIdr && goldUsdQuote) {
              results[item.id] = {
                ticker: clean,
                googleSymbol: 'GCW00:COMEX × USD-IDR',
                name: item.name || clean,
                exchange: 'COMEX',
                currency: 'IDR',
                price: goldPricePerGramIdr,
                change: Math.round(
                  (goldUsdQuote.change / TROY_OUNCE_IN_GRAMS) * (usdIdrRate ?? 16250)
                ),
                changePct: goldUsdQuote.changePct,
                prevClose: null,
                dividendYield: 0,
                historicalCagr: goldYahoo?.historicalCagr ?? 8.5,
                source: 'Google Finance',
                sourceUrl: 'https://www.google.com/finance/quote/GCW00:COMEX',
                fetchedAt: goldUsdQuote.fetchedAt,
              };
            }
            return;
          }

          if (
            item.assetClass === 'rdpu' ||
            item.assetClass === 'rdpo' ||
            item.assetClass === 'rdpt' ||
            item.assetClass === 'sukuk' ||
            item.assetClass === 'valas'
          ) {
            return;
          }

          const q = await resolveGoogleFinanceQuote(clean, item.assetClass);
          if (q) {
            results[item.id] = q;
          } else {
            unresolved.push(item);
          }
        })
      );

      if (ai && unresolved.length > 0) {
        await Promise.all(
          unresolved.slice(0, 4).map(async (item) => {
            const q = await lookupPriceViaGeminiSearch(
              sanitizeTicker(item.ticker),
              item.name ?? '',
              item.assetClass,
              item.currency
            );
            if (q) {
              results[item.id] = q;
            }
          })
        );
      }

      res.json({
        ok: true,
        usdIdrRate,
        usdIdrQuote,
        goldPricePerGramIdr,
        goldUsdQuote,
        quotes: results,
        fetchedAt: new Date().toISOString(),
      });
    } catch {
      res.status(502).json({
        ok: false,
        error: 'Gagal menyinkronkan harga pasar dari Google Finance.',
      });
    }
  });

  if (IS_PROD) {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
    });

    app.get('/@vite/client', async (_req, res, next) => {
      try {
        const result = await vite.transformRequest('/@vite/client');
        if (!result) {
          next();
          return;
        }
        const patched = result.code
          .replace(
            'transport.connect(createHMRHandler(handleMessage));',
            '/* HMR WebSocket disabled */'
          )
          .replace(
            'else throw new SendBeforeConnectError("send was called before connect");',
            'else return;'
          )
          .replace(
            'else throw new SendBeforeConnectError("invoke was called before connect");',
            'else return;'
          );
        res.type('application/javascript').send(patched);
      } catch {
        next();
      }
    });

    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SARAH server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Server failed to start:', err);
  process.exit(1);
});
