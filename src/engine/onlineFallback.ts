import type { LangCode } from '../types/schema';

export interface OnlineLookupResult {
  word: string;
  lang: LangCode;
  summary: string;
  source: 'cloudflare_worker_proxy';
  remainingQuota?: number;
}

const DAILY_LIMIT = 200;
const cache = new Map<string, OnlineLookupResult>();

/**
 * Rate-limited Cloudflare Worker CORS online fallback (Milestone 2).
 * Only invoked explicitly when a tapped lemma is missing from offline packs.
 */
export async function fetchOnlineDictionaryFallback(
  proxyBaseUrl: string,
  word: string,
  lang: LangCode
): Promise<OnlineLookupResult> {
  const key = `${lang}::${word.toLowerCase()}`;
  const cached = cache.get(key);
  if (cached) return cached;

  if (!proxyBaseUrl.trim()) {
    throw new Error('Online fallback Worker URL not configured in Settings.');
  }
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    throw new Error('Device is offline — online dictionary fallback unavailable.');
  }

  const endpoint = `${proxyBaseUrl.replace(/\/$/, '')}/?lang=${encodeURIComponent(lang)}&word=${encodeURIComponent(word)}`;
  const res = await fetch(endpoint);

  if (res.status === 429) {
    throw new Error(`Daily online lookup cap (${DAILY_LIMIT}/day) reached.`);
  }
  if (!res.ok) {
    throw new Error(`Online dictionary lookup failed (HTTP ${res.status}).`);
  }

  const data = (await res.json()) as {
    definition?: string;
    senses?: Array<{ definition_tokens?: Array<{ display: string }> }>;
    meanings?: Array<{ definitions?: Array<{ definition?: string }> }>;
  };

  const senseText = data.senses?.[0]?.definition_tokens?.map((t) => t.display).join('');
  const summary =
    data.definition ??
    senseText ??
    data.meanings?.[0]?.definitions?.[0]?.definition ??
    `Online entry retrieved for "${word}" (${lang.toUpperCase()}).`;

  const remainingHeader = res.headers.get('X-RateLimit-Remaining');
  const result: OnlineLookupResult = {
    word,
    lang,
    summary,
    source: 'cloudflare_worker_proxy',
    remainingQuota: remainingHeader ? Number(remainingHeader) : undefined
  };

  cache.set(key, result);
  return result;
}
