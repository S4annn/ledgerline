// Data pasar & makro publik (Yahoo Finance chart v8, tanpa API key)
// Menyediakan: ?type=macro | ?type=idx | ?type=stock&sym=BBCA
const HDR = (sec) => ({
  'content-type': 'application/json; charset=utf-8',
  'cache-control': `public, max-age=${sec}, s-maxage=${sec}`,
  'access-control-allow-origin': '*',
});

const YF_HEADERS = {
  'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
  accept: 'application/json',
};

const MACRO_LIST = [
  { id: 'IHSG', sym: '^JKSE', name: 'IHSG (IDX Composite)', cat: 'Lokal', unit: 'pts', dir: 1, w: 1.5 },
  { id: 'SPX', sym: '^GSPC', name: 'S&P 500', cat: 'Global', unit: 'pts', dir: 1, w: 1.2 },
  { id: 'VIX', sym: '^VIX', name: 'VIX (Indeks Volatilitas)', cat: 'Risiko', unit: 'idx', dir: -1, w: 1.4 },
  { id: 'USDIDR', sym: 'IDR=X', name: 'Kurs USD / IDR', cat: 'Kurs', unit: 'Rp', dir: -1, w: 1.3 },
  { id: 'DXY', sym: 'DX-Y.NYB', name: 'Indeks Dolar AS (DXY)', cat: 'Kurs', unit: 'idx', dir: -1, w: 1.0 },
  { id: 'US10Y', sym: '^TNX', name: 'Imbal Hasil US 10Y', cat: 'Obligasi', unit: '%', dir: -1, w: 0.9 },
  { id: 'OIL', sym: 'CL=F', name: 'Minyak Mentah WTI', cat: 'Komoditas', unit: '$', dir: 0.2, w: 0.5 },
  { id: 'GOLD', sym: 'GC=F', name: 'Emas Spot Global', cat: 'Komoditas', unit: '$', dir: 0.1, w: 0.4 },
  { id: 'IXIC', sym: '^IXIC', name: 'Nasdaq Composite', cat: 'Global', unit: 'pts', dir: 1, w: 1.0 },
  { id: 'BTC', sym: 'BTC-USD', name: 'Bitcoin (Selera Risiko)', cat: 'Kripto', unit: '$', dir: 0.8, w: 0.8 },
];

const IDX_LIST = [
  { id: 'BBCA', name: 'Bank Central Asia', sector: 'Perbankan', capT: 980 },
  { id: 'BBRI', name: 'Bank Rakyat Indonesia', sector: 'Perbankan', capT: 640 },
  { id: 'BMRI', name: 'Bank Mandiri', sector: 'Perbankan', capT: 560 },
  { id: 'BBNI', name: 'Bank Negara Indonesia', sector: 'Perbankan', capT: 190 },
  { id: 'BRIS', name: 'Bank Syariah Indonesia', sector: 'Perbankan', capT: 130 },
  { id: 'TLKM', name: 'Telkom Indonesia', sector: 'Telekomunikasi', capT: 280 },
  { id: 'ISAT', name: 'Indosat Ooredoo', sector: 'Telekomunikasi', capT: 82 },
  { id: 'EXCL', name: 'XL Axiata', sector: 'Telekomunikasi', capT: 30 },
  { id: 'ASII', name: 'Astra International', sector: 'Otomotif & Industri', capT: 205 },
  { id: 'UNTR', name: 'United Tractors', sector: 'Alat Berat & Energi', capT: 98 },
  { id: 'ADRO', name: 'Alamtri Resources', sector: 'Energi', capT: 78 },
  { id: 'PTBA', name: 'Bukit Asam', sector: 'Energi', capT: 32 },
  { id: 'ITMG', name: 'Indo Tambangraya', sector: 'Energi', capT: 29 },
  { id: 'PGAS', name: 'Perusahaan Gas Negara', sector: 'Energi', capT: 39 },
  { id: 'MEDC', name: 'Medco Energi', sector: 'Energi', capT: 33 },
  { id: 'ANTM', name: 'Aneka Tambang', sector: 'Logam & Mineral', capT: 38 },
  { id: 'INCO', name: 'Vale Indonesia', sector: 'Logam & Mineral', capT: 40 },
  { id: 'MDKA', name: 'Merdeka Copper Gold', sector: 'Logam & Mineral', capT: 52 },
  { id: 'AMMN', name: 'Amman Mineral', sector: 'Logam & Mineral', capT: 590 },
  { id: 'BREN', name: 'Barito Renewables', sector: 'Energi Terbarukan', capT: 880 },
  { id: 'TPIA', name: 'Chandra Asri Pacific', sector: 'Petrokimia', capT: 640 },
  { id: 'ICBP', name: 'Indofood CBP', sector: 'Konsumer', capT: 132 },
  { id: 'INDF', name: 'Indofood Sukses Makmur', sector: 'Konsumer', capT: 64 },
  { id: 'UNVR', name: 'Unilever Indonesia', sector: 'Konsumer', capT: 72 },
  { id: 'KLBF', name: 'Kalbe Farma', sector: 'Kesehatan', capT: 74 },
  { id: 'CPIN', name: 'Charoen Pokphand', sector: 'Konsumer', capT: 81 },
  { id: 'GOTO', name: 'GoTo Gojek Tokopedia', sector: 'Teknologi', capT: 78 },
  { id: 'PGEO', name: 'Pertamina Geothermal', sector: 'Energi Terbarukan', capT: 46 },
  { id: 'SMGR', name: 'Semen Indonesia', sector: 'Bahan Bangunan', capT: 26 },
  { id: 'BSDE', name: 'Bumi Serpong Damai', sector: 'Properti', capT: 24 },
];

async function yfChart(symbol, range = '3mo', interval = '1d') {
  const ctl = new AbortController();
  const to = setTimeout(() => ctl.abort(), 7500);
  try {
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=${range}&interval=${interval}`;
    const r = await fetch(url, { signal: ctl.signal, headers: YF_HEADERS });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const j = await r.json();
    const res = j.chart && j.chart.result && j.chart.result[0];
    if (!res || !res.timestamp || !res.indicators || !res.indicators.quote) throw new Error('Data kosong');
    const q = res.indicators.quote[0];
    const bars = [];
    for (let i = 0; i < res.timestamp.length; i++) {
      const c = q.close[i];
      if (c == null || isNaN(c) || c <= 0) continue;
      const o = q.open[i] != null && q.open[i] > 0 ? q.open[i] : c;
      const h = q.high[i] != null && q.high[i] > 0 ? Math.max(q.high[i], o, c) : Math.max(o, c);
      const l = q.low[i] != null && q.low[i] > 0 ? Math.min(q.low[i], o, c) : Math.min(o, c);
      const v = q.volume[i] != null && q.volume[i] >= 0 ? q.volume[i] : 0;
      bars.push({ ts: res.timestamp[i] * 1000, o, h, l, c, v });
    }
    if (bars.length < 5) throw new Error('Riwayat terlalu pendek');
    return { meta: res.meta || {}, bars };
  } finally {
    clearTimeout(to);
  }
}


// ---------- Pasar global (Yahoo Finance) ----------
// Saham AS & ETF diperdagangkan dalam USD; indeks/valas/komoditas hanya untuk dipantau.
const US_LIST = [
  ['AAPL', 'Apple', 'Teknologi'], ['MSFT', 'Microsoft', 'Teknologi'], ['NVDA', 'NVIDIA', 'Semikonduktor'], ['GOOGL', 'Alphabet', 'Teknologi'],
  ['AMZN', 'Amazon', 'Konsumer'], ['META', 'Meta Platforms', 'Teknologi'], ['TSLA', 'Tesla', 'Otomotif'], ['BRK-B', 'Berkshire Hathaway', 'Keuangan'],
  ['AVGO', 'Broadcom', 'Semikonduktor'], ['AMD', 'AMD', 'Semikonduktor'], ['TSM', 'TSMC (ADR)', 'Semikonduktor'], ['INTC', 'Intel', 'Semikonduktor'],
  ['JPM', 'JPMorgan Chase', 'Keuangan'], ['V', 'Visa', 'Keuangan'], ['MA', 'Mastercard', 'Keuangan'], ['BAC', 'Bank of America', 'Keuangan'],
  ['LLY', 'Eli Lilly', 'Kesehatan'], ['UNH', 'UnitedHealth', 'Kesehatan'], ['JNJ', 'Johnson & Johnson', 'Kesehatan'], ['NVO', 'Novo Nordisk (ADR)', 'Kesehatan'],
  ['XOM', 'Exxon Mobil', 'Energi'], ['CVX', 'Chevron', 'Energi'], ['WMT', 'Walmart', 'Konsumer'], ['COST', 'Costco', 'Konsumer'],
  ['PG', 'Procter & Gamble', 'Konsumer'], ['KO', 'Coca-Cola', 'Konsumer'], ['PEP', 'PepsiCo', 'Konsumer'], ['MCD', "McDonald's", 'Konsumer'],
  ['NKE', 'Nike', 'Konsumer'], ['DIS', 'Disney', 'Media'], ['NFLX', 'Netflix', 'Media'], ['ORCL', 'Oracle', 'Teknologi'],
  ['CRM', 'Salesforce', 'Teknologi'], ['ADBE', 'Adobe', 'Teknologi'], ['PLTR', 'Palantir', 'Teknologi'], ['UBER', 'Uber', 'Teknologi'],
  ['BA', 'Boeing', 'Industri'], ['CAT', 'Caterpillar', 'Industri'], ['BABA', 'Alibaba (ADR)', 'Konsumer'], ['COIN', 'Coinbase', 'Keuangan'],
  ['MSTR', 'Strategy (MicroStrategy)', 'Teknologi'],
].map(([id, name, sector]) => ({ id, sym: id, name, sector, market: 'US', unit: 'USD' }));
const ETF_LIST = [
  ['SPY', 'SPDR S&P 500 ETF'], ['VOO', 'Vanguard S&P 500 ETF'], ['QQQ', 'Invesco QQQ (Nasdaq-100)'], ['VTI', 'Vanguard Total Stock Market'],
  ['DIA', 'SPDR Dow Jones ETF'], ['IWM', 'iShares Russell 2000'], ['EIDO', 'iShares MSCI Indonesia'], ['EEM', 'iShares MSCI Emerging Markets'],
  ['VEA', 'Vanguard Developed Markets'], ['GLD', 'SPDR Gold Shares'], ['SLV', 'iShares Silver Trust'], ['TLT', 'iShares 20+ Year Treasury'],
  ['BND', 'Vanguard Total Bond Market'], ['XLE', 'Energy Select Sector'], ['XLF', 'Financial Select Sector'], ['XLK', 'Technology Select Sector'],
  ['SMH', 'VanEck Semiconductor'], ['ARKK', 'ARK Innovation'], ['IBIT', 'iShares Bitcoin Trust'], ['SCHD', 'Schwab US Dividend Equity'],
].map(([id, name]) => ({ id, sym: id, name, sector: 'ETF', market: 'US', unit: 'USD' }));
const GLOBAL_LIST = [
  ['SPX500', '^GSPC', 'S&P 500', 'Indeks'], ['DJI', '^DJI', 'Dow Jones', 'Indeks'], ['NASDAQ', '^IXIC', 'Nasdaq Composite', 'Indeks'],
  ['NIKKEI', '^N225', 'Nikkei 225 (Jepang)', 'Indeks'], ['HSI', '^HSI', 'Hang Seng (Hong Kong)', 'Indeks'], ['SSE', '000001.SS', 'Shanghai Composite', 'Indeks'],
  ['KOSPI', '^KS11', 'KOSPI (Korea)', 'Indeks'], ['STI', '^STI', 'Straits Times (Singapura)', 'Indeks'], ['KLCI', '^KLSE', 'FTSE Bursa Malaysia KLCI', 'Indeks'],
  ['SENSEX', '^BSESN', 'BSE Sensex (India)', 'Indeks'], ['FTSE', '^FTSE', 'FTSE 100 (Inggris)', 'Indeks'], ['DAX', '^GDAXI', 'DAX (Jerman)', 'Indeks'],
  ['LQ45', '^JKLQ45', 'IDX LQ45', 'Indeks'], ['JCI', '^JKSE', 'IHSG (IDX Composite)', 'Indeks'],
  ['EURUSD', 'EURUSD=X', 'Euro / Dolar AS', 'Valas'], ['GBPUSD', 'GBPUSD=X', 'Poundsterling / Dolar AS', 'Valas'], ['USDJPY', 'JPY=X', 'Dolar AS / Yen', 'Valas'],
  ['USDSGD', 'SGD=X', 'Dolar AS / Dolar Singapura', 'Valas'], ['USDCNY', 'CNY=X', 'Dolar AS / Yuan', 'Valas'], ['USDMYR', 'MYR=X', 'Dolar AS / Ringgit', 'Valas'],
  ['AUDUSD', 'AUDUSD=X', 'Dolar Australia / Dolar AS', 'Valas'], ['USDIDR', 'IDR=X', 'Dolar AS / Rupiah', 'Valas'], ['SGDIDR', 'SGDIDR=X', 'Dolar Singapura / Rupiah', 'Valas'],
  ['EURIDR', 'EURIDR=X', 'Euro / Rupiah', 'Valas'], ['JPYIDR', 'JPYIDR=X', 'Yen / Rupiah', 'Valas'], ['DXY', 'DX-Y.NYB', 'Indeks Dolar AS', 'Valas'],
  ['GOLDF', 'GC=F', 'Emas (futures, US$/oz)', 'Komoditas'], ['SILVER', 'SI=F', 'Perak (US$/oz)', 'Komoditas'], ['PLATINUM', 'PL=F', 'Platinum (US$/oz)', 'Komoditas'],
  ['COPPER', 'HG=F', 'Tembaga (US$/lb)', 'Komoditas'], ['WTI', 'CL=F', 'Minyak WTI (US$/barel)', 'Komoditas'], ['BRENT', 'BZ=F', 'Minyak Brent (US$/barel)', 'Komoditas'],
  ['NATGAS', 'NG=F', 'Gas alam (US$/MMBtu)', 'Komoditas'], ['COAL', 'MTF=F', 'Batu bara Newcastle (US$/ton)', 'Komoditas'], ['NICKEL', 'NICKEL=F', 'Nikel (LME)', 'Komoditas'],
  ['WHEAT', 'ZW=F', 'Gandum (sen/bushel)', 'Komoditas'], ['CORN', 'ZC=F', 'Jagung (sen/bushel)', 'Komoditas'], ['SOY', 'ZS=F', 'Kedelai (sen/bushel)', 'Komoditas'],
  ['COFFEE', 'KC=F', 'Kopi arabika (sen/lb)', 'Komoditas'], ['COCOA', 'CC=F', 'Kakao (US$/ton)', 'Komoditas'], ['SUGAR', 'SB=F', 'Gula (sen/lb)', 'Komoditas'],
  ['US10Y', '^TNX', 'Imbal hasil obligasi AS 10 tahun (%)', 'Obligasi'], ['US2Y', '^IRX', 'Imbal hasil T-bill AS 13 minggu (%)', 'Obligasi'], ['VIX', '^VIX', 'Indeks volatilitas VIX', 'Indeks'],
].map(([id, sym, name, sector]) => ({ id, sym, name, sector, market: 'GLOBAL', unit: 'pt' }));
const GLOBAL_ALL = [...US_LIST, ...ETF_LIST, ...GLOBAL_LIST];

let IDXLIST_CACHE = null;
async function idxListing() {
  if (IDXLIST_CACHE && Date.now() - IDXLIST_CACHE.at < 12 * 3600e3) return IDXLIST_CACHE;
  const ctl = new AbortController();
  const to = setTimeout(() => ctl.abort(), 8000);
  try {
    const r = await fetch('https://www.idx.co.id/primary/StockData/GetSecuritiesStock?start=0&length=9999&code=&sector=&board=&language=id-id', {
      signal: ctl.signal,
      headers: { ...YF_HEADERS, accept: 'application/json, text/plain, */*', referer: 'https://www.idx.co.id/id/data-pasar/data-saham/daftar-saham/' },
    });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const j = await r.json();
    const rows = (j.data || []).map((x) => ({ id: String(x.Code || '').trim(), name: String(x.Name || '').trim(), board: x.ListingBoard || '', listed: x.ListingDate || '', shares: +x.Shares || 0 }))
      .filter((x) => /^[A-Z]{4}$/.test(x.id));
    if (rows.length < 300) throw new Error('daftar tidak lengkap');
    IDXLIST_CACHE = { at: Date.now(), items: rows, source: 'idx.co.id' };
    return IDXLIST_CACHE;
  } finally { clearTimeout(to); }
}

async function yfSearch(q) {
  const ctl = new AbortController();
  const to = setTimeout(() => ctl.abort(), 6000);
  try {
    const url = `https://query2.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(q)}&quotesCount=20&newsCount=0&listsCount=0&enableFuzzyQuery=true`;
    const r = await fetch(url, { signal: ctl.signal, headers: YF_HEADERS });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const j = await r.json();
    return (j.quotes || []).filter((x) => x.symbol && ['EQUITY', 'ETF', 'INDEX', 'CURRENCY', 'FUTURE', 'MUTUALFUND'].includes(x.quoteType)).map((x) => ({
      sym: x.symbol, name: x.shortname || x.longname || x.symbol, type: x.quoteType, exch: x.exchDisp || x.exchange || '',
      market: /\.JK$/.test(x.symbol) ? 'IDX' : (x.quoteType === 'EQUITY' || x.quoteType === 'ETF') && !/\./.test(x.symbol) ? 'US' : 'GLOBAL',
    }));
  } finally { clearTimeout(to); }
}


// ---------- Fundamental (Yahoo Finance quoteSummary) ----------
// Endpoint ini butuh cookie + crumb; diambil sekali per jam dan dipakai ulang.
let YF_AUTH = null;
async function yfAuth(force) {
  if (!force && YF_AUTH && Date.now() - YF_AUTH.at < 3600e3) return YF_AUTH;
  const r1 = await fetch('https://fc.yahoo.com/', { headers: YF_HEADERS, redirect: 'manual' });
  const raw = typeof r1.headers.getSetCookie === 'function' ? r1.headers.getSetCookie() : [r1.headers.get('set-cookie') || ''];
  const cookie = raw.filter(Boolean).map((c) => c.split(';')[0]).join('; ');
  const r2 = await fetch('https://query2.finance.yahoo.com/v1/test/getcrumb', { headers: { ...YF_HEADERS, accept: 'text/plain', cookie } });
  const crumb = (await r2.text()).trim();
  if (!r2.ok || !crumb || crumb.length > 24 || /[<{\s]/.test(crumb)) throw new Error('crumb Yahoo tidak tersedia');
  YF_AUTH = { cookie, crumb, at: Date.now() };
  return YF_AUTH;
}
const rv = (x) => (x && typeof x === 'object' ? (typeof x.raw === 'number' ? x.raw : null) : typeof x === 'number' ? x : null);
async function yfFundamentals(sym) {
  let auth = await yfAuth();
  const mods = 'price,summaryDetail,defaultKeyStatistics,financialData,assetProfile';
  const get = (a) => fetch(`https://query2.finance.yahoo.com/v10/finance/quoteSummary/${encodeURIComponent(sym)}?modules=${mods}&crumb=${encodeURIComponent(a.crumb)}`, { headers: { ...YF_HEADERS, cookie: a.cookie } });
  let r = await get(auth);
  if (r.status === 401 || r.status === 403) { auth = await yfAuth(true); r = await get(auth); }
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const j = await r.json();
  const q = j.quoteSummary && j.quoteSummary.result && j.quoteSummary.result[0];
  if (!q) throw new Error('fundamental kosong');
  const sd = q.summaryDetail || {}, ks = q.defaultKeyStatistics || {}, fd = q.financialData || {}, ap = q.assetProfile || {}, pr = q.price || {};
  const out = {
    sym, currency: pr.currency || sd.currency || '', finCurrency: fd.financialCurrency || '',
    marketCap: rv(pr.marketCap) || rv(sd.marketCap), pe: rv(sd.trailingPE), fwdPe: rv(sd.forwardPE) || rv(ks.forwardPE),
    pbv: rv(ks.priceToBook), eps: rv(ks.trailingEps), bvps: rv(ks.bookValue),
    divYield: rv(sd.dividendYield) != null ? rv(sd.dividendYield) : rv(sd.trailingAnnualDividendYield), divRate: rv(sd.dividendRate) || rv(sd.trailingAnnualDividendRate),
    payout: rv(sd.payoutRatio), beta: rv(sd.beta), hi52: rv(sd.fiftyTwoWeekHigh), lo52: rv(sd.fiftyTwoWeekLow),
    roe: rv(fd.returnOnEquity), roa: rv(fd.returnOnAssets), npm: rv(fd.profitMargins), opm: rv(fd.operatingMargins),
    revGrowth: rv(fd.revenueGrowth), epsGrowth: rv(fd.earningsGrowth), der: rv(fd.debtToEquity), currentRatio: rv(fd.currentRatio),
    revenue: rv(fd.totalRevenue), netIncome: rv(ks.netIncomeToCommon), ebitda: rv(fd.ebitda), cash: rv(fd.totalCash), debt: rv(fd.totalDebt),
    shares: rv(ks.sharesOutstanding), sector: ap.sector || '', industry: ap.industry || '', employees: ap.fullTimeEmployees || null,
    website: ap.website || '', summary: (ap.longBusinessSummary || '').slice(0, 900), at: Date.now(),
  };
  const filled = ['pe', 'pbv', 'roe', 'marketCap', 'divYield', 'npm'].filter((k) => out[k] != null).length;
  if (!filled) throw new Error('data fundamental tidak tersedia');
  return out;
}

async function runPool(items, concurrency, fn) {
  const out = new Array(items.length);
  let idx = 0;
  async function worker() {
    while (idx < items.length) {
      const i = idx++;
      try {
        out[i] = { ok: true, value: await fn(items[i], i) };
      } catch (e) {
        out[i] = { ok: false, error: e.message };
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, worker));
  return out;
}

const pctChg = (cur, prev) => (prev && prev > 0 ? (cur - prev) / prev : 0);
const avgArr = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

function calcRSI(closes, p = 14) {
  if (closes.length <= p) return 50;
  let g = 0, l = 0;
  for (let i = 1; i <= p; i++) {
    const d = closes[i] - closes[i - 1];
    if (d >= 0) g += d; else l -= d;
  }
  g /= p; l /= p;
  for (let i = p + 1; i < closes.length; i++) {
    const d = closes[i] - closes[i - 1];
    g = (g * (p - 1) + Math.max(d, 0)) / p;
    l = (l * (p - 1) + Math.max(-d, 0)) / p;
  }
  return 100 - 100 / (1 + (l === 0 ? 1e9 : g / l));
}

function detectCandles(bars) {
  const signals = [];
  const n = bars.length;
  if (n < 2) return signals;
  const b = bars[n - 1];
  const prev = bars[n - 2];
  const range = Math.max(b.h - b.l, b.c * 0.0001);
  const body = Math.abs(b.c - b.o);
  const bodyRatio = body / range;
  const upperWick = b.h - Math.max(b.o, b.c);
  const lowerWick = Math.min(b.o, b.c) - b.l;
  const bull = b.c > b.o;
  const bear = b.c < b.o;

  if (bodyRatio <= 0.12) signals.push({ name: 'Doji', bias: 'neutral' });
  if (lowerWick >= body * 2 && upperWick <= body * 0.5 && bodyRatio > 0.08) signals.push({ name: 'Hammer', bias: 'bull' });
  if (upperWick >= body * 2 && lowerWick <= body * 0.5 && bodyRatio > 0.08) signals.push({ name: 'Shooting Star', bias: 'bear' });
  if (bodyRatio >= 0.82 && bull) signals.push({ name: 'Marubozu Bullish', bias: 'bull' });
  if (bodyRatio >= 0.82 && bear) signals.push({ name: 'Marubozu Bearish', bias: 'bear' });

  const prevBull = prev.c > prev.o;
  const prevBear = prev.c < prev.o;
  if (bull && prevBear && b.c >= prev.o && b.o <= prev.c && body > Math.abs(prev.c - prev.o)) {
    signals.push({ name: 'Bullish Engulfing', bias: 'bull' });
  }
  if (bear && prevBull && b.o >= prev.c && b.c <= prev.o && body > Math.abs(prev.c - prev.o)) {
    signals.push({ name: 'Bearish Engulfing', bias: 'bear' });
  }
  if (b.h <= prev.h && b.l >= prev.l) {
    signals.push({ name: 'Inside Bar', bias: 'neutral' });
  }
  return signals.slice(0, 3);
}

function analyzeStock(info, chart) {
  const bars = chart.bars;
  const n = bars.length;
  const last = bars[n - 1];
  const prev = bars[Math.max(0, n - 2)];
  const closes = bars.map((b) => b.c);

  const atBack = (k) => bars[Math.max(0, n - 1 - k)].c;
  const c1d = pctChg(last.c, prev.c);
  const c7d = pctChg(last.c, atBack(5));
  const c30d = pctChg(last.c, atBack(21));
  const c90d = pctChg(last.c, bars[0].c);

  // Swing High / Low from last 45 trading days (excluding very last bar for Breakout/Breakdown detection)
  const look = bars.slice(Math.max(0, n - 46), Math.max(1, n - 1));
  let swingHi = -Infinity, swingLo = Infinity, hiIdx = 0, loIdx = 0;
  look.forEach((b, i) => {
    if (b.h > swingHi) { swingHi = b.h; hiIdx = i; }
    if (b.l < swingLo) { swingLo = b.l; loIdx = i; }
  });
  if (!(swingHi > swingLo)) { swingHi = last.h; swingLo = last.l; }
  const span = Math.max(swingHi - swingLo, last.c * 0.01);
  // Retracement depth from swingHi (0% = at swingHi, 100% = at swingLo)
  const ret = (swingHi - last.c) / span;
  const fiboPos = 1 - ret; // 1 = high, 0 = low

  let fiboZone = 'Equilibrium';
  if (ret < 0) fiboZone = 'Breakout';
  else if (ret <= 0.236) fiboZone = 'Pullback Dangkal';
  else if (ret <= 0.382) fiboZone = 'Koreksi Sehat';
  else if (ret <= 0.50) fiboZone = 'Equilibrium';
  else if (ret <= 0.618) fiboZone = 'Golden Pocket';
  else if (ret <= 0.786) fiboZone = 'Diskon Dalam';
  else if (ret <= 1.0) fiboZone = 'Zona Bottom';
  else fiboZone = 'Breakdown';

  const fiboLevels = {
    '0%': +swingHi.toFixed(2),
    '23.6%': +(swingHi - span * 0.236).toFixed(2),
    '38.2%': +(swingHi - span * 0.382).toFixed(2),
    '50%': +(swingHi - span * 0.5).toFixed(2),
    '61.8%': +(swingHi - span * 0.618).toFixed(2),
    '78.6%': +(swingHi - span * 0.786).toFixed(2),
    '100%': +swingLo.toFixed(2),
  };

  const ma20 = avgArr(closes.slice(-20));
  const ma50 = avgArr(closes.slice(-Math.min(50, closes.length)));
  const rsi14 = calcRSI(closes, 14);
  const candles = detectCandles(bars);

  // ATR 14 %
  const trs = [];
  for (let i = Math.max(1, n - 14); i < n; i++) {
    const b = bars[i], p = bars[i - 1];
    trs.push(Math.max(b.h - b.l, Math.abs(b.h - p.c), Math.abs(b.l - p.c)));
  }
  const atrPct = trs.length ? avgArr(trs) / last.c : 0.02;

  const avgVol20 = avgArr(bars.slice(-20).map((b) => b.v)) || 1;
  const volRatio = last.v / avgVol20;
  const valIdr = last.c * last.v;
  const avgVal20 = avgArr(bars.slice(-20).map((b) => b.c * b.v));

  // Setup Score /100 (rewards healthy retracement / golden pocket / breakout + bullish candle + non-overbought RSI + trend + volume)
  let score = 50;
  const scoreParts = [];
  const add = (k, v) => { score += v; scoreParts.push({ k, v }); };
  const zp = { 'Golden Pocket': 18, 'Koreksi Sehat': 14, 'Breakout': 16, 'Equilibrium': 8, 'Diskon Dalam': 6, 'Breakdown': -18 }[fiboZone] || 0;
  add('Zona Fibonacci: ' + fiboZone, zp);
  if (last.c > ma20) add('Harga di atas MA20', 8); else add('Harga di bawah MA20', -6);
  if (ma20 > ma50) add('MA20 di atas MA50 (tren menengah naik)', 6);
  const rk = 'RSI 14 di ' + Math.round(rsi14);
  if (rsi14 >= 32 && rsi14 <= 58) add(rk + ' (ruang naik masih ada)', 8);
  else if (rsi14 < 30) add(rk + ' (jenuh jual, peluang pantulan)', 5);
  else if (rsi14 > 75) add(rk + ' (jenuh beli)', -10);
  else add(rk, 0);

  if (volRatio > 1.3 && c1d > 0) add('Volume ' + volRatio.toFixed(1) + 'x rata-rata saat harga naik', 8);
  if (volRatio > 1.5 && c1d < -0.02) add('Volume ' + volRatio.toFixed(1) + 'x rata-rata saat harga turun tajam', -8);
  candles.forEach((sg) => {
    add('Pola candle ' + sg.name, sg.bias === 'bull' ? 7 : sg.bias === 'bear' ? -7 : 0);
  });
  const setupScore = Math.round(clamp(score, 12, 98));

  // Frequency/Consistency stats across 7/30/60 trading days
  const countWindow = (days) => {
    const slice = bars.slice(-Math.min(days + 1, n));
    let upDays = 0, bigUp = 0, activeDays = 0;
    for (let i = 1; i < slice.length; i++) {
      const r = pctChg(slice[i].c, slice[i - 1].c);
      if (r > 0) upDays++;
      if (r >= 0.02) bigUp++;
      if (slice[i].v >= avgVol20 * 1.15) activeDays++;
    }
    const len = Math.max(1, slice.length - 1);
    return {
      upDays,
      bigUp,
      activeDays,
      ret: pctChg(slice[slice.length - 1].c, slice[0].c),
      winRate: +(upDays / len).toFixed(2),
    };
  };

  return {
    id: info.id,
    sym: info.id + '.JK',
    name: info.name || chart.meta.longName || chart.meta.shortName || info.id,
    sector: info.sector || 'IDX',
    market: 'IDX',
    capT: info.capT || 0,
    price: last.c,
    prev: prev.c,
    o: last.o,
    h: last.h,
    l: last.l,
    vol: last.v,
    valIdr,
    avgVal20,
    volRatio: +volRatio.toFixed(2),
    c1d,
    c7d,
    c30d,
    c90d,
    ma20: +ma20.toFixed(2),
    ma50: +ma50.toFixed(2),
    rsi14: +rsi14.toFixed(1),
    atrPct: +(atrPct * 100).toFixed(2),
    swingHi: +swingHi.toFixed(2),
    swingLo: +swingLo.toFixed(2),
    latestPivot: hiIdx > loIdx ? 'Swing High' : 'Swing Low',
    fiboPos: +fiboPos.toFixed(3),
    fiboZone,
    fiboLevels,
    candles,
    setupScore,
    scoreParts,
    rank: {
      d7: countWindow(5),
      d30: countWindow(21),
      d90: countWindow(60),
    },
    bars: bars.slice(-65).map((b) => [b.ts, +b.o.toFixed(2), +b.h.toFixed(2), +b.l.toFixed(2), +b.c.toFixed(2), b.v]),
  };
}

function scoreRegime(items, field) {
  let weighted = 0, totalW = 0;
  const raw = [];
  items.forEach((it) => {
    const chg = it[field] || 0;
    const norm = clamp(chg * 18, -1, 1); // ~5.5% move saturates
    let contrib = norm * it.dir;
    // Extra stress penalty when VIX is high or IHSG below MA20
    if (it.id === 'VIX' && it.price > 25) contrib -= 0.45;
    else if (it.id === 'VIX' && it.price > 20) contrib -= 0.2;
    if (it.id === 'IHSG') contrib += it.aboveMa20 ? 0.25 : -0.35;
    weighted += contrib * it.w;
    totalW += it.w;
    raw.push({ id: it.id, chg: chg, c: contrib * it.w });
  });
  const parts = raw.map((r) => ({ id: r.id, chg: r.chg, pts: +((r.c / (totalW || 1)) * 48).toFixed(1) }));
  const score = Math.round(clamp(50 + (weighted / (totalW || 1)) * 48, 5, 95));
  const regime = score >= 62 ? 'Bull' : score >= 38 ? 'Transisi' : 'Bear';
  const riskLevel = score >= 68 ? 'Rendah' : score >= 48 ? 'Moderat' : score >= 28 ? 'Tinggi' : 'Ekstrem';
  const exposure = score >= 75 ? 80 : score >= 62 ? 65 : score >= 48 ? 45 : score >= 32 ? 25 : score >= 20 ? 15 : 5;
  return { score, regime, riskLevel, exposure, parts };
}

function buildMacroNarrative(items, reg) {
  const byId = Object.fromEntries(items.map((x) => [x.id, x]));
  const ihsg = byId.IHSG, vix = byId.VIX, idr = byId.USDIDR, spx = byId.SPX, dxy = byId.DXY;
  const parts = [];
  if (ihsg) {
    parts.push(`IHSG berada di ${ihsg.price.toLocaleString('id-ID', { maximumFractionDigits: 1 })} (${ihsg.c1d >= 0 ? '+' : ''}${(ihsg.c1d * 100).toFixed(2)}% harian, ${ihsg.aboveMa20 ? 'di atas' : 'di bawah'} MA20).`);
  }
  if (vix) {
    const vSt = vix.price >= 25 ? 'tinggi (tekanan volatilitas)' : vix.price >= 18 ? 'waspada' : 'tenang';
    parts.push(`VIX di ${vix.price.toFixed(2)} menunjukkan volatilitas global ${vSt}.`);
  }
  if (idr && dxy) {
    parts.push(`USD/IDR di Rp${Math.round(idr.price).toLocaleString('id-ID')} dengan DXY di ${dxy.price.toFixed(2)}.`);
  }
  if (spx) {
    parts.push(`S&P 500 bergerak ${spx.c5d >= 0 ? '+' : ''}${(spx.c5d * 100).toFixed(2)}% dalam sepekan.`);
  }
  const stance =
    reg.riskLevel === 'Ekstrem' ? 'Prioritaskan perlindungan modal dan tahan kas tinggi.' :
    reg.riskLevel === 'Tinggi' ? 'Selektif pada saham defensif/blue-chip dengan ukuran posisi kecil.' :
    reg.riskLevel === 'Moderat' ? 'Masuk bertahap (scaling) pada setup dengan risk:reward ketat.' :
    'Kondisi kondusif untuk mengikuti tren pada aset berkinerja kuat.';
  parts.push(stance);
  return parts.join(' ');
}

exports.handler = async (event) => {
  const q = event.queryStringParameters || {};
  const type = q.type || 'idx';

  try {
    if (type === 'macro') {
      const res = await runPool(MACRO_LIST, 6, async (m) => {
        const ch = await yfChart(m.sym, '3mo', '1d');
        const bars = ch.bars;
        const n = bars.length;
        const last = bars[n - 1];
        const closes = bars.map((b) => b.c);
        const ma20 = avgArr(closes.slice(-20));
        const at = (k) => bars[Math.max(0, n - 1 - k)].c;
        return {
          id: m.id,
          sym: m.sym,
          name: m.name,
          cat: m.cat,
          unit: m.unit,
          dir: m.dir,
          w: m.w,
          price: +last.c.toFixed(m.unit === 'Rp' ? 0 : 2),
          c1d: pctChg(last.c, at(1)),
          c5d: pctChg(last.c, at(5)),
          c21d: pctChg(last.c, at(21)),
          ma20: +ma20.toFixed(2),
          aboveMa20: last.c >= ma20,
          spark: closes.slice(-30).map((v) => +v.toFixed(2)),
        };
      });
      const items = res.filter((r) => r.ok).map((r) => r.value);
      if (!items.length) throw new Error('Data makro gagal diambil');
      const daily = scoreRegime(items, 'c1d');
      const weekly = scoreRegime(items, 'c5d');
      const monthly = scoreRegime(items, 'c21d');
      const narrative = buildMacroNarrative(items, weekly);
      return {
        statusCode: 200,
        headers: HDR(300),
        body: JSON.stringify({ items, regimes: { daily, weekly, monthly }, narrative, at: Date.now() }),
      };
    }

    if (type === 'global') {
      const set = String(q.set || 'all');
      const list = set === 'us' ? [...US_LIST, ...ETF_LIST] : set === 'world' ? GLOBAL_LIST : GLOBAL_ALL;
      const res = await runPool(list, 8, async (info) => {
        const ch = await yfChart(info.sym, '3mo', '1d');
        return { ...analyzeStock(info, ch), market: info.market, unit: info.unit, sym: info.sym, ccy: ch.meta.currency || '' };
      });
      const items = res.filter((r) => r.ok).map((r) => r.value);
      if (!items.length) throw new Error('Data pasar global gagal diambil');
      return { statusCode: 200, headers: HDR(300), body: JSON.stringify({ items, count: items.length, of: list.length, at: Date.now() }) };
    }

    if (type === 'fund') {
      const raw = String(q.sym || '').toUpperCase().replace(/[^A-Z0-9.^=-]/g, '').slice(0, 20);
      if (!raw) return { statusCode: 400, headers: HDR(30), body: JSON.stringify({ error: 'Parameter sym wajib diisi' }) };
      const f = await yfFundamentals(raw);
      return { statusCode: 200, headers: HDR(43200), body: JSON.stringify({ item: f, at: Date.now() }) };
    }

    if (type === 'search') {
      const term = String(q.q || '').trim().slice(0, 40);
      if (term.length < 1) return { statusCode: 400, headers: HDR(30), body: JSON.stringify({ error: 'Parameter q wajib diisi' }) };
      const items = await yfSearch(term);
      return { statusCode: 200, headers: HDR(3600), body: JSON.stringify({ items, at: Date.now() }) };
    }

    if (type === 'idxlist') {
      const L = await idxListing();
      return { statusCode: 200, headers: HDR(21600), body: JSON.stringify({ items: L.items, count: L.items.length, source: L.source, at: L.at }) };
    }

    if (type === 'stock') {
      const raw = String(q.sym || '').toUpperCase().replace(/[^A-Z0-9.^=-]/g, '').slice(0, 20);
      const hint = String(q.mkt || '').toUpperCase();
      if (!raw) return { statusCode: 400, headers: HDR(30), body: JSON.stringify({ error: 'Parameter sym wajib diisi' }) };
      const id = raw.replace(/\.JK$/i, '');
      const sym = hint === 'US' || hint === 'GLOBAL' || raw.includes('.') || raw.includes('-') || raw.includes('=') || raw.startsWith('^') ? raw : `${id}.JK`;
      const preset = GLOBAL_ALL.find((x) => x.sym === raw || x.id === raw);
      const isIdx = /\.JK$/.test(sym);
      const market = preset ? preset.market : isIdx ? 'IDX' : hint === 'US' || (hint !== 'GLOBAL' && /^[A-Z]{1,5}(-[A-Z])?$/.test(raw)) ? 'US' : 'GLOBAL';
      const known = preset || IDX_LIST.find((x) => x.id === id) || { id: isIdx ? id : raw.replace(/[^A-Z0-9]/g, ''), name: '', sector: isIdx ? 'IDX' : market === 'US' ? 'Saham AS' : 'Global', capT: 0 };
      const ch = await yfChart(preset ? preset.sym : sym, '3mo', '1d');
      const data = { ...analyzeStock(known, ch), market, unit: market === 'IDX' ? 'IDR' : market === 'US' ? 'USD' : 'pt', sym: preset ? preset.sym : sym, ccy: ch.meta.currency || '' };
      if (market !== 'IDX' && data.ccy && data.ccy !== 'USD') data.unit = 'pt';
      return { statusCode: 200, headers: HDR(300), body: JSON.stringify({ item: data, at: Date.now() }) };
    }

    // Default: type === 'idx'
    const res = await runPool(IDX_LIST, 8, async (info) => {
      const ch = await yfChart(info.id + '.JK', '3mo', '1d');
      return analyzeStock(info, ch);
    });
    const items = res.filter((r) => r.ok).map((r) => r.value);
    if (!items.length) throw new Error('Data saham IDX gagal diambil');
    return {
      statusCode: 200,
      headers: HDR(300),
      body: JSON.stringify({ items, count: items.length, at: Date.now() }),
    };
  } catch (e) {
    return { statusCode: 502, headers: HDR(30), body: JSON.stringify({ error: String((e && e.message) || e) }) };
  }
};
exports.yfFundamentals = yfFundamentals;
