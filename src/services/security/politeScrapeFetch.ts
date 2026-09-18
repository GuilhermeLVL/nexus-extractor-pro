/**
 * Fetch "educado" para scraping server-side de paginas-fonte de terceiros.
 *
 * Em HTTP 429 nao insiste — le `Retry-After` e reporta de forma honesta (mesmo espirito de
 * `queryWikipediaKnowledge` em `liveOsintHarvester.ts:141-207`: um servidor que acabou de pedir
 * para parar nao deveria ser retentado automaticamente, so avisado ao usuario). Falha transitoria
 * de rede ou HTTP 5xx usa backoff exponencial com jitter (p-retry).
 */
import pRetry, { AbortError } from 'p-retry';

export class ScrapeRateLimitedError extends Error {
  readonly code = 'RATE_LIMITED';
  readonly retryAfterSeconds?: number;
  constructor(url: string, retryAfterSeconds?: number) {
    const host = (() => {
      try {
        return new URL(url).hostname;
      } catch {
        return url;
      }
    })();
    super(
      retryAfterSeconds
        ? `${host} limitou as requisicoes (HTTP 429). Tente novamente em ${retryAfterSeconds}s.`
        : `${host} limitou as requisicoes (HTTP 429).`
    );
    this.name = 'ScrapeRateLimitedError';
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

const parseRetryAfter = (value: string | null): number | undefined => {
  if (!value) return undefined;
  const seconds = Number(value);
  if (Number.isFinite(seconds)) return seconds;
  const dateMs = Date.parse(value);
  return Number.isFinite(dateMs) ? Math.max(0, Math.round((dateMs - Date.now()) / 1000)) : undefined;
};

export interface PoliteFetchOptions {
  /** Tentativas extras so para falha de rede/5xx (padrao 2). Nunca se aplica a 429. */
  retries?: number;
  fetchImpl?: typeof fetch;
}

export async function politeFetch(url: string, init: RequestInit, options: PoliteFetchOptions = {}): Promise<Response> {
  const fetchImpl = options.fetchImpl ?? fetch;
  return pRetry(
    async () => {
      const res = await fetchImpl(url, init);
      if (res.status === 429) {
        throw new AbortError(new ScrapeRateLimitedError(url, parseRetryAfter(res.headers.get('retry-after'))));
      }
      if (res.status >= 500) {
        throw new Error(`HTTP ${res.status} em ${url}`);
      }
      return res;
    },
    { retries: options.retries ?? 2, factor: 2, minTimeout: 500, randomize: true }
  );
}
