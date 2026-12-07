/**
 * Milestone 2: Rate-Limited Cloudflare Worker Online Fallback Proxy
 * Handles CORS, enforces hard daily request quota (200/day),
 * exposes X-RateLimit-Remaining, and normalizes Wiktionary payloads.
 */
export interface Env {
  DAILY_QUOTA_KV: KVNamespace;
  MAX_DAILY_REQUESTS?: string;
}

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Access-Control-Expose-Headers': 'X-RateLimit-Remaining'
};

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (request.method === 'OPTIONS') {
      return new Response(null, { headers: CORS_HEADERS });
    }

    const url = new URL(request.url);
    const lang = (url.searchParams.get('lang') || 'en').toLowerCase();
    const word = (url.searchParams.get('word') || '').trim();
    if (!word) {
      return Response.json({ error: 'Missing word parameter' }, { status: 400, headers: CORS_HEADERS });
    }

    const maxDaily = Number(env.MAX_DAILY_REQUESTS || '200');
    const dayKey = `quota::${new Date().toISOString().slice(0, 10)}`;
    const currentCount = Number((await env.DAILY_QUOTA_KV.get(dayKey)) || '0');
    if (currentCount >= maxDaily) {
      return Response.json(
        { error: `Daily online fallback quota (${maxDaily}) reached.` },
        {
          status: 429,
          headers: { ...CORS_HEADERS, 'X-RateLimit-Remaining': '0' }
        }
      );
    }
    const nextCount = currentCount + 1;
    const remaining = Math.max(0, maxDaily - nextCount);
    await env.DAILY_QUOTA_KV.put(dayKey, String(nextCount), { expirationTtl: 90000 });

    const responseHeaders = {
      ...CORS_HEADERS,
      'X-RateLimit-Remaining': String(remaining)
    };

    const wikiUrl = `https://${lang}.wiktionary.org/api/rest_v1/page/definition/${encodeURIComponent(word)}`;
    const upstream = await fetch(wikiUrl, {
      headers: { 'User-Agent': 'TriadLexiconWorker/1.0' }
    });

    if (!upstream.ok) {
      return Response.json(
        { found: false, lang, word },
        { status: 404, headers: responseHeaders }
      );
    }

    const raw = (await upstream.json()) as Record<
      string,
      Array<{ partOfSpeech?: string; definitions?: Array<{ definition?: string }> }>
    >;
    const entries = raw[lang] || Object.values(raw)[0] || [];
    const firstPos = entries[0]?.partOfSpeech || 'word';
    const firstDefHtml =
      entries[0]?.definitions?.[0]?.definition || 'Definition retrieved from Wiktionary.';
    const firstDefPlain = firstDefHtml.replace(/<[^>]+>/g, '').trim();

    return Response.json(
      {
        found: true,
        definition: firstDefPlain,
        pos: firstPos,
        lemma: {
          lemma_id: `l_${lang}_online_${word.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
          pack_id: 'online_cache',
          lang,
          headword_raw: word,
          headword_norm: word.toLowerCase().normalize('NFC')
        },
        senses: [
          {
            sense_id: `s_online_${lang}_01`,
            lemma_id: `l_${lang}_online_${word.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
            pack_id: 'online_cache',
            pos: firstPos,
            definition_tokens: [{ display: firstDefPlain, lang, is_tappable: false }]
          }
        ]
      },
      { headers: responseHeaders }
    );
  }
};
