// Proxy RSS sederhana: mengambil judul + tautan dari beberapa feed publik dan
// mengembalikannya sebagai JSON. Tanpa API key. Hanya judul dan tautan yang
// diteruskan; isi artikel tetap ada di situs sumbernya.
const FEEDS = [
  { id: 'Cointelegraph', url: 'https://cointelegraph.com/rss' },
  { id: 'Decrypt', url: 'https://decrypt.co/feed' },
  { id: 'CoinDesk', url: 'https://www.coindesk.com/arch/outboundfeeds/rss/' },
];

const ent = (s) =>
  s
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const clean = (s) => ent(s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();
const tag = (x, name) => {
  const m = x.match(new RegExp('<' + name + '[^>]*>([\\s\\S]*?)</' + name + '>', 'i'));
  return m ? clean(m[1]) : '';
};
const cleanUrl = (u) => {
  try {
    const x = new URL(u);
    if (!/^https?:$/.test(x.protocol)) return '';
    [...x.searchParams.keys()].forEach((k) => /^utm_/i.test(k) && x.searchParams.delete(k));
    return x.toString();
  } catch (e) {
    return '';
  }
};

function parseRss(xml, source) {
  const out = [];
  const re = /<item[\s>][\s\S]*?<\/item>/gi;
  let m;
  while ((m = re.exec(xml)) && out.length < 30) {
    const it = m[0];
    const t = tag(it, 'title');
    const u = cleanUrl(tag(it, 'link'));
    const d = Date.parse(tag(it, 'pubDate'));
    if (!t || !u || !d) continue;
    out.push({ t, u, s: source, d });
  }
  return out;
}

async function grab(feed) {
  const ctl = new AbortController();
  const to = setTimeout(() => ctl.abort(), 6000);
  try {
    const r = await fetch(feed.url, { signal: ctl.signal, headers: { 'user-agent': 'Mozilla/5.0 (compatible; LedgerlineNews/1.0)', accept: 'application/rss+xml, application/xml, text/xml, */*' } });
    if (!r.ok) throw new Error(String(r.status));
    return parseRss(await r.text(), feed.id);
  } finally {
    clearTimeout(to);
  }
}

async function fng() {
  const r = await fetch('https://api.alternative.me/fng/?limit=8');
  if (!r.ok) throw new Error(String(r.status));
  const j = await r.json();
  return (j.data || []).map((x) => ({ v: +x.value, l: x.value_classification, ts: +x.timestamp * 1000 }));
}

const hdr = (n) => ({
  'content-type': 'application/json; charset=utf-8',
  'cache-control': 'public, max-age=' + n + ', s-maxage=' + n,
  'access-control-allow-origin': '*',
});

exports.handler = async (event) => {
  const type = (event.queryStringParameters || {}).type || 'news';
  try {
    if (type === 'fng') {
      return { statusCode: 200, headers: hdr(900), body: JSON.stringify({ data: await fng() }) };
    }
    const res = await Promise.allSettled(FEEDS.map(grab));
    const items = res.flatMap((r) => (r.status === 'fulfilled' ? r.value : []));
    const ok = FEEDS.filter((_, i) => res[i].status === 'fulfilled').map((f) => f.id);
    if (!items.length) return { statusCode: 502, headers: hdr(30), body: JSON.stringify({ error: 'tidak ada feed yang bisa dijangkau' }) };
    const seen = new Set();
    const uniq = items
      .sort((a, b) => b.d - a.d)
      .filter((x) => {
        const k = x.t.toLowerCase().slice(0, 60);
        return seen.has(k) ? false : (seen.add(k), true);
      })
      .slice(0, 60);
    return { statusCode: 200, headers: hdr(300), body: JSON.stringify({ items: uniq, sources: ok, at: Date.now() }) };
  } catch (e) {
    return { statusCode: 502, headers: hdr(30), body: JSON.stringify({ error: String((e && e.message) || e) }) };
  }
};

exports.parseRss = parseRss;
