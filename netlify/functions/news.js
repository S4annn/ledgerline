// Agregator berita multi-aset (Saham IDX + Kripto + Makro) dengan penilaian sentimen
// dan deteksi aksi korporasi. Tanpa API key; isi artikel tetap berada di situs sumber.
const FEEDS = [
  { id: 'CNBC Indonesia', market: 'IDX', url: 'https://www.cnbcindonesia.com/market/rss' },
  { id: 'Antara Bursa', market: 'IDX', url: 'https://www.antaranews.com/rss/ekonomi-bursa.xml' },
  { id: 'Detik Finance', market: 'IDX', url: 'https://finance.detik.com/rss' },
  { id: 'Sindonews Ekbis', market: 'IDX', url: 'https://ekbis.sindonews.com/rss' },
  { id: 'Cointelegraph', market: 'CRYPTO', url: 'https://cointelegraph.com/rss' },
  { id: 'Decrypt', market: 'CRYPTO', url: 'https://decrypt.co/feed' },
  { id: 'CoinDesk', market: 'CRYPTO', url: 'https://www.coindesk.com/arch/outboundfeeds/rss/' },
];

const TICKER_PATTERNS = {
  // IDX
  IHSG: [/\bIHSG\b/i, /indeks harga saham gabungan/i],
  BBCA: [/\bBBCA\b/, /bank central asia|\bBCA\b/i],
  BBRI: [/\bBBRI\b/, /bank rakyat indonesia|\bBRI\b/i],
  BMRI: [/\bBMRI\b/, /bank mandiri/i],
  BBNI: [/\bBBNI\b/, /bank negara indonesia|\bBNI\b/i],
  BRIS: [/\bBRIS\b/, /bank syariah indonesia|\bBSI\b/i],
  TLKM: [/\bTLKM\b/, /telkom indonesia|\btelkom\b/i],
  ISAT: [/\bISAT\b/, /indosat/i],
  EXCL: [/\bEXCL\b/, /xl axiata/i],
  ASII: [/\bASII\b/, /astra international/i],
  UNTR: [/\bUNTR\b/, /united tractors/i],
  ADRO: [/\bADRO\b/, /adaro|alamtri/i],
  PTBA: [/\bPTBA\b/, /bukit asam/i],
  ITMG: [/\bITMG\b/, /indo tambangraya/i],
  PGAS: [/\bPGAS\b/, /perusahaan gas negara|\bPGN\b/],
  MEDC: [/\bMEDC\b/, /medco energi/i],
  ANTM: [/\bANTM\b/, /aneka tambang|\bantam\b/i],
  INCO: [/\bINCO\b/, /vale indonesia/i],
  MDKA: [/\bMDKA\b/, /merdeka copper/i],
  AMMN: [/\bAMMN\b/, /amman mineral/i],
  BREN: [/\bBREN\b/, /barito renewables/i],
  TPIA: [/\bTPIA\b/, /chandra asri/i],
  ICBP: [/\bICBP\b/, /indofood cbp/i],
  INDF: [/\bINDF\b/, /indofood/i],
  UNVR: [/\bUNVR\b/, /unilever indonesia/i],
  KLBF: [/\bKLBF\b/, /kalbe farma/i],
  CPIN: [/\bCPIN\b/, /charoen pokphand/i],
  GOTO: [/\bGOTO\b/, /\bgoto\b|gojek tokopedia/i],
  PGEO: [/\bPGEO\b/, /pertamina geothermal/i],
  SMGR: [/\bSMGR\b/, /semen indonesia/i],
  BSDE: [/\bBSDE\b/, /bumi serpong damai/i],
  // Crypto & Gold
  BTC: [/bitcoin/i, /\bBTC\b/],
  ETH: [/ethereum|\bether\b/i, /\bETH\b/],
  BNB: [/bnb chain|binance coin/i, /\bBNB\b/],
  SOL: [/solana/i, /\bSOL\b/],
  XRP: [/ripple/i, /\bXRP\b/],
  DOGE: [/dogecoin/i, /\bDOGE\b/],
  ADA: [/cardano/i, /\bADA\b/],
  AVAX: [/avalanche/i, /\bAVAX\b/],
  LINK: [/chainlink/i, /\bLINK\b/],
  DOT: [/polkadot/i, /\bDOT\b/],
  XAU: [/\bemas\b|harga emas|\bgold\b|logam mulia/i, /\bPAXG\b|\bXAUT\b/],
};

const ACTION_RULES = [
  { tag: 'Dividen', re: /dividen|dividend|cum date|payout/i },
  { tag: 'Akuisisi', re: /akuisisi|merger|caplok|takeover|acquisition|buyout/i },
  { tag: 'Right Issue', re: /right issue|rights issue|HMETD|private placement|PMTHMETD/i },
  { tag: 'Stock Split', re: /stock split|pemecahan saham|reverse split/i },
  { tag: 'Backdoor Listing', re: /backdoor|reverse takeover|pengendali baru|ganti pengendali|tender offer|penawaran tender/i },
  { tag: 'IPO', re: /\bIPO\b|penawaran umum perdana|listing perdana|initial public offering|calon emiten/i },
  { tag: 'Suspensi & ARB', re: /suspensi|suspend|auto reject|\bARB\b|\bARA\b|unusual market|\bUMA\b|full call auction|papan pemantauan/i },
  { tag: 'Delisting', re: /delisting|delist|go private|hapus pencatatan/i },
  { tag: 'RUPS', re: /\bRUPS\b|RUPST|RUPSLB|rapat umum pemegang saham|shareholders meeting/i },
  { tag: 'Ekspansi & Proyek', re: /ekspansi|pabrik baru|smelter|capex|belanja modal|proyek baru|groundbreaking|kontrak baru/i },
  { tag: 'Obligasi & Sukuk', re: /obligasi|sukuk|surat utang|\bSBN\b|\bORI\b|\bSBR\b|bond/i },
  { tag: 'Buyback', re: /buyback|pembelian kembali saham/i },
  { tag: 'Akumulasi', re: /akumulasi|asing borong|net buy|inflow|borong saham|whale/i },
  { tag: 'Laba & Kinerja', re: /laba|kinerja|pendapatan|kuartal|earnings|revenue|profit/i },
  { tag: 'Makro & BI', re: /bank indonesia|suku bunga|BI rate|inflasi|the fed|rupiah|APBN|IHSG|tarif/i },
  { tag: 'ETF & Institusi', re: /\bETF\b|blackrock|institutional|institusi|\bsec\b/i },
  { tag: 'Regulasi', re: /\bOJK\b|POJK|regulasi|peraturan|\bBEI\b.*aturan|kebijakan baru|undang-undang/i },
];

const POS_WORDS = [
  'melonjak', 'melesat', 'menguat', 'rebound', 'rekor', 'terbang', 'hijau', 'tumbuh', 'laba naik', 'untung',
  'dividen', 'buyback', 'akumulasi', 'borong', 'net buy', 'cuan', 'ekspansi', 'optimis', 'bullish', 'breakout',
  'surge', 'soar', 'rally', 'gain', 'record', 'inflow', 'approval', 'approved', 'adoption', 'growth', 'upgrade', 'beat', 'jump', 'rise', 'higher',
];
const NEG_WORDS = [
  'anjlok', 'ambruk', 'merosot', 'melemah', 'terjun', 'merah', 'rugi', 'turun', 'jeblok', 'koreksi', 'arb',
  'net sell', 'asing kabur', 'outflow', 'gagal bayar', 'bangkrut', 'suspend', 'suspensi', 'phk', 'tekanan', 'bearish', 'krisis', 'waspada',
  'crash', 'plunge', 'drop', 'fall', 'slump', 'hack', 'exploit', 'lawsuit', 'ban', 'warning', 'selloff', 'sell-off', 'liquidation', 'loss', 'decline', 'fear',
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

function analyzeHeadline(title, market) {
  const low = title.toLowerCase();
  const matched = new Set(
    Object.keys(TICKER_PATTERNS).filter((k) =>
      TICKER_PATTERNS[k].some((re) => re.test(title))
    )
  );
  // Tangkap kode saham IDX 4 huruf dalam tanda kurung, mis. "(BBCA)" atau "(CUAN)"
  const parenRe = /\(([A-Z]{4})\)/g;
  let pm;
  while ((pm = parenRe.exec(title))) {
    const code = pm[1];
    if (!/^(USDT|USDC|APBN|OJK|KPK|BUMN|UMKM|DPRD|BI7D|FOMC|NATO|BRIC|OECD|PBOC|OPEX|CAPEX|EBITDA)$/.test(code)) {
      matched.add(code);
    }
  }
  const tickers = [...matched];
  const actions = ACTION_RULES.filter((r) => r.re.test(title)).map((r) => r.tag);

  let pos = 0, neg = 0;
  POS_WORDS.forEach((w) => { if (low.includes(w)) pos++; });
  NEG_WORDS.forEach((w) => { if (low.includes(w)) neg++; });

  let score = 50 + (pos - neg) * 14;
  if (pos > 0 && neg === 0) score += 6;
  if (neg > 0 && pos === 0) score -= 6;
  score = Math.max(12, Math.min(92, score));
  const sent = score >= 58 ? 'Positif' : score <= 42 ? 'Negatif' : 'Netral';

  return { g: tickers.slice(0, 5), act: actions.slice(0, 2), sc: score, st: sent, m: market };
}

function parseRss(xml, source, market) {
  const out = [];
  const re = /<item[\s>][\s\S]*?<\/item>/gi;
  let m;
  while ((m = re.exec(xml)) && out.length < 28) {
    const it = m[0];
    const t = tag(it, 'title');
    const u = cleanUrl(tag(it, 'link'));
    const d = Date.parse(tag(it, 'pubDate')) || Date.now();
    if (!t || !u) continue;
    const meta = analyzeHeadline(t, market);
    out.push({ t, u, s: source, d, ...meta });
  }
  return out;
}

async function grab(feed) {
  const ctl = new AbortController();
  const to = setTimeout(() => ctl.abort(), 6500);
  try {
    const r = await fetch(feed.url, {
      signal: ctl.signal,
      headers: {
        'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
        accept: 'application/rss+xml, application/xml, text/xml, */*',
      },
    });
    if (!r.ok) throw new Error(String(r.status));
    return parseRss(await r.text(), feed.id, feed.market);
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

function buildSentimentMap(items) {
  const map = {};
  items.forEach((x) => {
    const targets = x.g.length ? x.g : (x.act.includes('Makro & BI') ? ['MAKRO'] : []);
    targets.forEach((tk) => {
      if (!map[tk]) map[tk] = { id: tk, count: 0, sum: 0, pos: 0, neg: 0, neu: 0 };
      const e = map[tk];
      e.count++;
      e.sum += x.sc;
      if (x.st === 'Positif') e.pos++;
      else if (x.st === 'Negatif') e.neg++;
      else e.neu++;
    });
  });
  return Object.values(map)
    .map((e) => {
      const avg = Math.round(e.sum / e.count);
      const polarity = avg >= 56 ? 'Positif' : avg <= 44 ? 'Negatif' : 'Netral';
      return { id: e.id, count: e.count, score: avg, polarity, pos: e.pos, neg: e.neg, neu: e.neu };
    })
    .sort((a, b) => b.count - a.count)
    .slice(0, 24);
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
        const k = x.t.toLowerCase().slice(0, 56);
        return seen.has(k) ? false : (seen.add(k), true);
      })
      .slice(0, 90);
    const sentimentMap = buildSentimentMap(uniq);
    return {
      statusCode: 200,
      headers: hdr(300),
      body: JSON.stringify({ items: uniq, sentimentMap, sources: ok, at: Date.now() }),
    };
  } catch (e) {
    return { statusCode: 502, headers: hdr(30), body: JSON.stringify({ error: String((e && e.message) || e) }) };
  }
};

exports.parseRss = parseRss;
