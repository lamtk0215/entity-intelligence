export const SUPPORTED_CURRENCIES = [
  'USD',
  'HKD',
  'CNY',
  'SGD',
  'GBP',
  'EUR',
  'AUD',
  'JPY',
  'AED',
] as const;

export type SupportedCurrency = (typeof SUPPORTED_CURRENCIES)[number];

/** Baseline rates relative to 1 USD (used offline or if live fetch fails). */
export const FALLBACK_FX_RATES: Record<string, number> = {
  USD: 1,
  HKD: 7.78,
  CNY: 7.24,
  SGD: 1.34,
  GBP: 0.79,
  EUR: 0.92,
  AUD: 1.54,
  JPY: 154.0,
  AED: 3.6725,
};

export interface FxRateSnapshot {
  base: 'USD';
  rates: Record<string, number>;
  source: 'live' | 'fallback';
  updatedAt: string;
}

const REPORTING_CURRENCY_KEY = 'atlas.studio.reportingCurrency';

export function loadReportingCurrency(): string {
  try {
    const raw = window.localStorage.getItem(REPORTING_CURRENCY_KEY);
    if (raw && SUPPORTED_CURRENCIES.includes(raw as SupportedCurrency)) return raw;
  } catch {
    // ignore storage errors
  }
  return 'USD';
}

export function saveReportingCurrency(currency: string): void {
  try {
    window.localStorage.setItem(REPORTING_CURRENCY_KEY, currency);
  } catch {
    // ignore storage errors
  }
}

export async function fetchLiveFxRates(): Promise<FxRateSnapshot> {
  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 5000);
    const res = await fetch('https://open.er-api.com/v6/latest/USD', {
      signal: controller.signal,
    });
    window.clearTimeout(timer);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as {
      result?: string;
      rates?: Record<string, number>;
      time_last_update_utc?: string;
    };
    if (data.rates && typeof data.rates.USD === 'number') {
      const merged: Record<string, number> = { ...FALLBACK_FX_RATES };
      for (const cur of SUPPORTED_CURRENCIES) {
        if (typeof data.rates[cur] === 'number' && data.rates[cur] > 0) {
          merged[cur] = data.rates[cur];
        }
      }
      return {
        base: 'USD',
        rates: merged,
        source: 'live',
        updatedAt: data.time_last_update_utc ?? new Date().toISOString(),
      };
    }
  } catch {
    // Graceful fallback when offline or blocked by CORS/network
  }
  return {
    base: 'USD',
    rates: { ...FALLBACK_FX_RATES },
    source: 'fallback',
    updatedAt: new Date().toISOString(),
  };
}

export function convertCurrency(
  amount: number,
  fromCurrency: string,
  toCurrency: string,
  rates: Record<string, number>
): number {
  const from = (fromCurrency || 'USD').toUpperCase();
  const to = (toCurrency || 'USD').toUpperCase();
  if (from === to) return amount;
  const fromRate = rates[from] ?? FALLBACK_FX_RATES[from] ?? 1;
  const toRate = rates[to] ?? FALLBACK_FX_RATES[to] ?? 1;
  const inUsd = amount / fromRate;
  return inUsd * toRate;
}
