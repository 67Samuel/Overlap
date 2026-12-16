// Overlap — when2meet import helper (Cloudflare Worker, free plan)
//
// Browsers can't read when2meet pages from another site (no CORS), so this tiny
// worker fetches the page for us. It ONLY fetches when2meet event pages.
//
// Deploy: Cloudflare dashboard → Workers & Pages → Create → "Hello World" worker →
// Edit code → replace everything with this file → Deploy. Then copy the
// *.workers.dev URL into WHEN2MEET_PROXY in config.js.

// Optional: lock the helper to your site, e.g. ['https://overlap-xxxx.web.app']
const ALLOWED_ORIGINS = [];

export default {
  async fetch(request) {
    const origin = request.headers.get('Origin') || '';
    const allow = ALLOWED_ORIGINS.length === 0 ? '*' : (ALLOWED_ORIGINS.includes(origin) ? origin : '');
    const cors = {
      'Access-Control-Allow-Origin': allow || 'null',
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
      'Vary': 'Origin',
    };
    if (request.method === 'OPTIONS') return new Response(null, { headers: cors });
    if (!allow) return new Response('Origin not allowed', { status: 403, headers: cors });

    const target = new URL(request.url).searchParams.get('url') || '';
    const m = target.match(/^https?:\/\/(?:www\.)?when2meet\.com\/\?(\d+-[A-Za-z0-9]+)$/);
    if (!m) return new Response('Only when2meet event links are allowed', { status: 400, headers: cors });

    const upstream = await fetch(`https://www.when2meet.com/?${m[1]}`, {
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; Overlap-importer/1.0)' },
    });
    return new Response(await upstream.text(), {
      status: upstream.status,
      headers: { ...cors, 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' },
    });
  },
};
