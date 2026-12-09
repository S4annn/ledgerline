(function () {
'use strict';
const LL = (window.LL = {});

/* ---------- util ---------- */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const store = {
  get(k, d) { try { const v = localStorage.getItem('ll:' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('ll:' + k, JSON.stringify(v)); } catch (e) {} }
};
const nf = (v, d = 0) => (+v).toLocaleString('id-ID', { minimumFractionDigits: d, maximumFractionDigits: d });
const pct = (f, d = 2) => (f < 0 ? '−' : '+') + nf(Math.abs(f * 100), d) + '%';
const cls = (f) => (f > 0.00005 ? 'up' : f < -0.00005 ? 'down' : '');
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const sum = (a) => a.reduce((x, y) => x + y, 0);
const avg = (a) => (a.length ? sum(a) / a.length : 0);
const num = (id) => { const e = document.getElementById(id); const v = e ? parseFloat(e.value) : NaN; return isNaN(v) ? 0 : v; };
const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const RM = window.matchMedia ? matchMedia('(prefers-reduced-motion: reduce)').matches : false;

function toast(m, k) {
  const t = document.createElement('div');
  t.className = 'toast ' + (k || '');
  t.textContent = m;
  $('#toasts').appendChild(t);
  setTimeout(() => t.classList.add('out'), 3800);
  setTimeout(() => t.remove(), 4300);
}
function armed(el) {
  if (el.dataset.arm === '1') return true;
  el.dataset.arm = '1';
  const t = el.textContent;
  el.textContent = 'Yakin? Klik lagi';
  setTimeout(() => { el.dataset.arm = '0'; el.textContent = t; }, 3000);
  return false;
}
const vh = (a, hl, b, lead) => `<div class="vh"><h1>${a} <span class="hl">${hl}</span>${b ? ' ' + b : ''}</h1><p>${lead}</p></div>`;
const fld = (id, l, v, ex = '') => `<label class="f"><span class="fl">${l}</span><input type="number" id="${id}" value="${v}" step="any" min="0" inputmode="decimal" ${ex}></label>`;
const tile = (k, v, c) => `<div class="tile"><div class="k">${k}</div><div class="v num ${c || ''}">${v}</div></div>`;

/* ---------- mata uang & status jaringan ---------- */
let RATE = 16500;
const START_USD = 6250, FEE_CRYPTO = 0.001, FEE_IDX = 0.0015;
const NET = {
  crypto: 'conn', // 'conn' | 'live' | 'sim'
  idx: 'conn',    // 'conn' | 'live' | 'sim'
  macro: 'conn',  // 'conn' | 'live' | 'sim'
  last: 0,
  book: {},
  errCrypto: false,
  errIdx: false,
  fng: null,
  ws: null,
};
let CUR = store.get('cur', 'IDR');

const getRate = () => RATE;
const getCur = () => CUR;
const setCurVal = (v) => { CUR = v; store.set('cur', CUR); };
const toDisp = (u) => (CUR === 'IDR' ? u * RATE : u);
const toUsd = (v) => (CUR === 'IDR' ? v / RATE : v);

function money(u, sign) {
  const v = toDisp(u), a = Math.abs(v);
  let d;
  if (CUR === 'IDR') d = a < 1000 ? 2 : 0;
  else d = a >= 100 ? 2 : a >= 1 ? 3 : 5;
  const s = v < 0 ? '−' : (sign && v > 0 ? '+' : '');
  return s + (CUR === 'IDR' ? 'Rp' : '$') + nf(a, d);
}
function moneyAsset(a, u, sign) {
  if (a && a.market === 'IDX' && CUR === 'IDR') {
    const idr = u !== undefined ? Math.round(u * RATE) : Math.round(a.priceIdr || a.price * RATE);
    const s = idr < 0 ? '−' : (sign && idr > 0 ? '+' : '');
    return s + 'Rp' + nf(Math.abs(idr), 0);
  }
  return money(u !== undefined ? u : a.price, sign);
}
function compact(u) {
  const v = Math.abs(toDisp(u)), sg = u < 0 ? '−' : '';
  if (CUR === 'IDR') {
    const p = 'Rp';
    if (v >= 1e12) return sg + p + nf(v / 1e12, v >= 1e14 ? 0 : 2) + ' T';
    if (v >= 1e9) return sg + p + nf(v / 1e9, v >= 1e11 ? 0 : 2) + ' M';
    if (v >= 1e6) return sg + p + nf(v / 1e6, 2) + ' jt';
    return sg + p + nf(v, 0);
  }
  if (v >= 1e12) return sg + '$' + nf(v / 1e12, 2) + 'T';
  if (v >= 1e9) return sg + '$' + nf(v / 1e9, 2) + 'B';
  if (v >= 1e6) return sg + '$' + nf(v / 1e6, 2) + 'M';
  return sg + '$' + nf(v, 2);
}
function compactIdr(v) {
  const a = Math.abs(v), sg = v < 0 ? '−' : '';
  if (a >= 1e12) return sg + 'Rp' + nf(a / 1e12, 2) + ' T';
  if (a >= 1e9) return sg + 'Rp' + nf(a / 1e9, 2) + ' M';
  if (a >= 1e6) return sg + 'Rp' + nf(a / 1e6, 1) + ' jt';
  return sg + 'Rp' + nf(a, 0);
}
function axisMoney(u) {
  const d = toDisp(u);
  if (CUR === 'IDR') {
    if (d >= 1e9) return nf(d / 1e9, 2) + ' M';
    if (d >= 1e6) return nf(d / 1e6, 2) + ' jt';
    if (d >= 1e4) return nf(d / 1e3, 0) + ' rb';
    return nf(d, 0);
  }
  if (d >= 1e3) return nf(d / 1e3, 1) + 'k';
  if (d >= 100) return nf(d, 0);
  if (d >= 1) return nf(d, 2);
  return nf(d, 4);
}
const inVal = (u) => { const v = toDisp(u); return CUR === 'IDR' ? (Math.abs(v) < 100 ? +v.toFixed(2) : Math.round(v)) : +v.toPrecision(6); };
const rp = (v) => { const a = Math.abs(v), s = v < 0 ? '−' : ''; if (a >= 1e12) return s + 'Rp' + nf(a / 1e12, 2) + ' T'; if (a >= 1e10) return s + 'Rp' + nf(a / 1e9, 2) + ' M'; return s + 'Rp' + nf(a, 0); };

/* ---------- RNG & seeded fallback ---------- */
function rng(seed) {
  return function () {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function gauss(r) {
  let u = 0, v = 0;
  while (!u) u = r();
  while (!v) v = r();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}
const MK = (() => { const r = rng(777); return Array.from({ length: 2160 }, () => gauss(r)); })();
function walk(a, n, seed, k, mkt) {
  const r = rng(seed); let x = 0; const lg = [0];
  for (let i = 1; i < n; i++) {
    x = x * 0.9992 + (mkt ? a.beta * MK[i % MK.length] * 0.0055 : 0) + gauss(r) * a.vol * (mkt ? 0.75 : k);
    lg.push(x);
  }
  const e = lg[n - 1];
  return lg.map((v) => a.p * Math.exp(v - e));
}

/* ---------- semesta aset multi-pasar (Kripto + Emas + 30 Saham IDX) ---------- */
const CRYPTO_SEEDS = [
  { id: 'BTC', name: 'Bitcoin', cat: 'Layer 1', market: 'CRYPTO', sym: 'BTCUSDT', sup: 20.1e6, p: 92000, vol: 0.006, beta: 1, cap: 1850, seed: 11 },
  { id: 'ETH', name: 'Ethereum', cat: 'Layer 1', market: 'CRYPTO', sym: 'ETHUSDT', sup: 120.7e6, p: 3200, vol: 0.008, beta: 1.2, cap: 390, seed: 23 },
  { id: 'BNB', name: 'BNB', cat: 'Exchange', market: 'CRYPTO', sym: 'BNBUSDT', sup: 140e6, p: 660, vol: 0.007, beta: 0.8, cap: 96, seed: 35 },
  { id: 'SOL', name: 'Solana', cat: 'Layer 1', market: 'CRYPTO', sym: 'SOLUSDT', sup: 600e6, p: 185, vol: 0.011, beta: 1.4, cap: 88, seed: 47 },
  { id: 'XRP', name: 'XRP', cat: 'Pembayaran', market: 'CRYPTO', sym: 'XRPUSDT', sup: 60e9, p: 2.15, vol: 0.010, beta: 0.9, cap: 120, seed: 59 },
  { id: 'DOGE', name: 'Dogecoin', cat: 'Meme', market: 'CRYPTO', sym: 'DOGEUSDT', sup: 150e9, p: 0.32, vol: 0.013, beta: 1.3, cap: 48, seed: 61 },
  { id: 'ADA', name: 'Cardano', cat: 'Layer 1', market: 'CRYPTO', sym: 'ADAUSDT', sup: 36e9, p: 0.85, vol: 0.010, beta: 1.1, cap: 30, seed: 73 },
  { id: 'AVAX', name: 'Avalanche', cat: 'Layer 1', market: 'CRYPTO', sym: 'AVAXUSDT', sup: 420e6, p: 35, vol: 0.011, beta: 1.3, cap: 15, seed: 83 },
  { id: 'LINK', name: 'Chainlink', cat: 'Oracle', market: 'CRYPTO', sym: 'LINKUSDT', sup: 650e6, p: 21, vol: 0.010, beta: 1.1, cap: 14, seed: 97 },
  { id: 'DOT', name: 'Polkadot', cat: 'Layer 1', market: 'CRYPTO', sym: 'DOTUSDT', sup: 1.6e9, p: 6.8, vol: 0.010, beta: 1.1, cap: 11, seed: 101 },
  { id: 'XAU', name: 'Emas (per gram)', cat: 'Komoditas', market: 'KOMODITAS', sym: 'PAXGUSDT', sup: 0, p: 92, vol: 0.0015, beta: 0.05, cap: 0, seed: 113 },
];

const IDX_SEEDS = [
  { id: 'BBCA', name: 'Bank Central Asia', cat: 'Perbankan', pIdr: 8900, capT: 980, seed: 201 },
  { id: 'BBRI', name: 'Bank Rakyat Indonesia', cat: 'Perbankan', pIdr: 4100, capT: 640, seed: 203 },
  { id: 'BMRI', name: 'Bank Mandiri', cat: 'Perbankan', pIdr: 5600, capT: 560, seed: 205 },
  { id: 'BBNI', name: 'Bank Negara Indonesia', cat: 'Perbankan', pIdr: 4450, capT: 190, seed: 207 },
  { id: 'BRIS', name: 'Bank Syariah Indonesia', cat: 'Perbankan', pIdr: 2800, capT: 130, seed: 209 },
  { id: 'TLKM', name: 'Telkom Indonesia', cat: 'Telekomunikasi', pIdr: 2700, capT: 280, seed: 211 },
  { id: 'ISAT', name: 'Indosat Ooredoo', cat: 'Telekomunikasi', pIdr: 2450, capT: 82, seed: 213 },
  { id: 'EXCL', name: 'XL Axiata', cat: 'Telekomunikasi', pIdr: 2250, capT: 30, seed: 215 },
  { id: 'ASII', name: 'Astra International', cat: 'Otomotif & Industri', pIdr: 4950, capT: 205, seed: 217 },
  { id: 'UNTR', name: 'United Tractors', cat: 'Alat Berat & Energi', pIdr: 25400, capT: 98, seed: 219 },
  { id: 'ADRO', name: 'Alamtri Resources', cat: 'Energi', pIdr: 2350, capT: 78, seed: 221 },
  { id: 'PTBA', name: 'Bukit Asam', cat: 'Energi', pIdr: 2700, capT: 32, seed: 223 },
  { id: 'ITMG', name: 'Indo Tambangraya', cat: 'Energi', pIdr: 25800, capT: 29, seed: 225 },
  { id: 'PGAS', name: 'Perusahaan Gas Negara', cat: 'Energi', pIdr: 1580, capT: 39, seed: 227 },
  { id: 'MEDC', name: 'Medco Energi', cat: 'Energi', pIdr: 1120, capT: 33, seed: 229 },
  { id: 'ANTM', name: 'Aneka Tambang', cat: 'Logam & Mineral', pIdr: 1550, capT: 38, seed: 231 },
  { id: 'INCO', name: 'Vale Indonesia', cat: 'Logam & Mineral', pIdr: 3600, capT: 40, seed: 233 },
  { id: 'MDKA', name: 'Merdeka Copper Gold', cat: 'Logam & Mineral', pIdr: 1750, capT: 52, seed: 235 },
  { id: 'AMMN', name: 'Amman Mineral', cat: 'Logam & Mineral', pIdr: 7900, capT: 590, seed: 237 },
  { id: 'BREN', name: 'Barito Renewables', cat: 'Energi Terbarukan', pIdr: 6800, capT: 880, seed: 239 },
  { id: 'TPIA', name: 'Chandra Asri Pacific', cat: 'Petrokimia', pIdr: 7400, capT: 640, seed: 241 },
  { id: 'ICBP', name: 'Indofood CBP', cat: 'Konsumer', pIdr: 11200, capT: 132, seed: 243 },
  { id: 'INDF', name: 'Indofood Sukses Makmur', cat: 'Konsumer', pIdr: 7300, capT: 64, seed: 245 },
  { id: 'UNVR', name: 'Unilever Indonesia', cat: 'Konsumer', pIdr: 1850, capT: 72, seed: 247 },
  { id: 'KLBF', name: 'Kalbe Farma', cat: 'Kesehatan', pIdr: 1520, capT: 74, seed: 249 },
  { id: 'CPIN', name: 'Charoen Pokphand', cat: 'Konsumer', pIdr: 4850, capT: 81, seed: 251 },
  { id: 'GOTO', name: 'GoTo Gojek Tokopedia', cat: 'Teknologi', pIdr: 74, capT: 78, seed: 253 },
  { id: 'PGEO', name: 'Pertamina Geothermal', cat: 'Energi Terbarukan', pIdr: 960, capT: 46, seed: 255 },
  { id: 'SMGR', name: 'Semen Indonesia', cat: 'Bahan Bangunan', pIdr: 3150, capT: 26, seed: 257 },
  { id: 'BSDE', name: 'Bumi Serpong Damai', cat: 'Properti', pIdr: 980, capT: 24, seed: 259 },
];

const ASSETS = [];
const A = {};
const BYSYM = {};

function initAsset(a) {
  a.k = a.id === 'XAU' ? 1 / 31.1035 : 1;
  if (a.market === 'IDX') {
    a.freq = '1d';
    a.sym = a.id + '.JK';
    a.p = a.pIdr / RATE;
    a.priceIdr = a.pIdr;
    a.vol = 0.018;
    a.beta = 0.6;
    a.cap = (a.capT * 1e12) / RATE / 1e9; // USD billions
    const s = walk(a, 65, a.seed, 1, false);
    a.s = s;
    a.live = s.slice(-30);
    a.price = s[s.length - 1];
    a.priceIdr = Math.round(a.price * RATE);
    a.valIdr = (a.capT * 1e9) * 0.6;
    a.loaded = false;
  } else {
    a.freq = '1h';
    a.s = walk(a, 2160, a.seed, 1, true);
    a.live = walk(a, 120, a.seed * 7, 0.18, false);
    a.price = a.s[a.s.length - 1];
    a.loaded = false;
    BYSYM[a.sym] = a;
  }
  ASSETS.push(a);
  A[a.id] = a;
}

CRYPTO_SEEDS.forEach((x) => initAsset({ ...x }));
IDX_SEEDS.forEach((x) => initAsset({ ...x, market: 'IDX' }));

const isReady = (a) => {
  if (!a) return false;
  if (a.market === 'IDX') return a.loaded || NET.idx === 'sim';
  return a.loaded || NET.crypto === 'sim';
};

/* ---------- indikator teknikal, Fibo, Candle & statistik ---------- */
function sma(d, p) {
  const o = []; let s = 0;
  d.forEach((v, i) => { s += v; if (i >= p) s -= d[i - p]; o.push(i >= p - 1 ? s / p : null); });
  return o;
}
function rsi(d, p = 14) {
  const o = Array(d.length).fill(null);
  if (d.length <= p) return o;
  let g = 0, l = 0;
  for (let i = 1; i <= p; i++) { const c = d[i] - d[i - 1]; if (c >= 0) g += c; else l -= c; }
  g /= p; l /= p;
  o[p] = 100 - 100 / (1 + (l === 0 ? 1e9 : g / l));
  for (let i = p + 1; i < d.length; i++) {
    const c = d[i] - d[i - 1];
    g = (g * (p - 1) + Math.max(c, 0)) / p;
    l = (l * (p - 1) + Math.max(-c, 0)) / p;
    o[i] = 100 - 100 / (1 + (l === 0 ? 1e9 : g / l));
  }
  return o;
}

function chg(a, days) {
  if (!a || !a.s || a.s.length < 2) return 0;
  if (a.market === 'IDX') {
    if (days === 1 && a.c1d !== undefined) return a.c1d;
    if (days === 7 && a.c7d !== undefined) return a.c7d;
    if (days === 30 && a.c30d !== undefined) return a.c30d;
    if (days === 90 && a.c90d !== undefined) return a.c90d;
    const back = days <= 1 ? 1 : days <= 7 ? 5 : days <= 30 ? 21 : 60;
    const i = Math.max(0, a.s.length - 1 - back);
    return a.s[i] > 0 ? a.price / a.s[i] - 1 : 0;
  }
  const h = days * 24;
  const i = Math.max(0, a.s.length - 1 - h);
  return a.s[i] > 0 ? a.price / a.s[i] - 1 : 0;
}

function dailyCloses(a, nDays = 60) {
  if (!a || !a.s || !a.s.length) return Array(nDays).fill(1);
  let out = [];
  if (a.freq === '1d') {
    out = a.s.slice(-nDays);
  } else {
    const n = a.s.length;
    for (let d = nDays - 1; d >= 0; d--) {
      const idx = Math.max(0, n - 1 - d * 24);
      out.push(a.s[idx]);
    }
  }
  while (out.length < nDays) out.unshift(out[0]);
  return out;
}

function volDaily(a, days = 30) {
  const dc = dailyCloses(a, days + 1), r = [];
  for (let i = 1; i < dc.length; i++) if (dc[i - 1] > 0) r.push(Math.log(dc[i] / dc[i - 1]));
  const m = avg(r);
  return Math.sqrt(avg(r.map((x) => (x - m) * (x - m))));
}

const capNow = (a) => {
  if (a.market === 'IDX') return a.capT ? (a.capT * 1e12) / RATE : 0;
  return a.sup ? a.sup * a.price : a.cap * 1e9 * (a.price / (a.p || 1));
};

const wick = (a, i) => {
  const h = Math.sin((a.seed * 131 + i) * 12.9898) * 43758.5453;
  return h - Math.floor(h);
};

function detectCandlesClient(bars) {
  const out = [];
  if (!bars || bars.length < 2) return out;
  const b = bars[bars.length - 1], prev = bars[bars.length - 2];
  const range = Math.max(b.h - b.l, b.c * 0.0001);
  const body = Math.abs(b.c - b.o), br = body / range;
  const uw = b.h - Math.max(b.o, b.c), lw = Math.min(b.o, b.c) - b.l;
  const bull = b.c > b.o, bear = b.c < b.o;
  if (br <= 0.12) out.push({ name: 'Doji', bias: 'neutral' });
  if (lw >= body * 2 && uw <= body * 0.5 && br > 0.08) out.push({ name: 'Hammer', bias: 'bull' });
  if (uw >= body * 2 && lw <= body * 0.5 && br > 0.08) out.push({ name: 'Shooting Star', bias: 'bear' });
  if (br >= 0.82 && bull) out.push({ name: 'Marubozu Bullish', bias: 'bull' });
  if (br >= 0.82 && bear) out.push({ name: 'Marubozu Bearish', bias: 'bear' });
  if (bull && prev.c < prev.o && b.c >= prev.o && b.o <= prev.c && body > Math.abs(prev.c - prev.o)) out.push({ name: 'Bullish Engulfing', bias: 'bull' });
  if (bear && prev.c > prev.o && b.o >= prev.c && b.c <= prev.o && body > Math.abs(prev.c - prev.o)) out.push({ name: 'Bearish Engulfing', bias: 'bear' });
  if (b.h <= prev.h && b.l >= prev.l) out.push({ name: 'Inside Bar', bias: 'neutral' });
  return out.slice(0, 3);
}

function computeTech(a) {
  // Jika sudah punya data teknikal dari backend (IDX live), kembalikan langsung (konversi level Fibo ke USD)
  if (a.market === 'IDX' && a.fiboLevelsIdr) {
    const lvUsd = {};
    Object.keys(a.fiboLevelsIdr).forEach((k) => { lvUsd[k] = a.fiboLevelsIdr[k] / RATE; });
    return {
      swingHi: a.swingHiIdr / RATE,
      swingLo: a.swingLoIdr / RATE,
      fiboPos: a.fiboPos,
      fiboZone: a.fiboZone,
      fiboLevels: lvUsd,
      candles: a.candles || [],
      rsi14: a.rsi14,
      ma20: a.ma20Idr / RATE,
      atrPct: a.atrPct,
      setupScore: a.setupScore,
      latestPivot: a.latestPivot || 'Swing High',
      valUsd: (a.valIdr || 0) / RATE,
      rank: a.rank,
    };
  }
  // Hitung on-the-fly untuk Kripto / Emas / fallback
  const dc = dailyCloses(a, 60);
  const bars = [];
  for (let i = 0; i < dc.length; i++) {
    const o = i > 0 ? dc[i - 1] : dc[i];
    const c = dc[i];
    const spread = Math.max(Math.abs(c - o), c * 0.012);
    bars.push({ o, h: Math.max(o, c) + spread * 0.35, l: Math.min(o, c) - spread * 0.35, c });
  }
  const look = bars.slice(-46, -1);
  let swingHi = -Infinity, swingLo = Infinity, hiIdx = 0, loIdx = 0;
  look.forEach((b, i) => {
    if (b.h > swingHi) { swingHi = b.h; hiIdx = i; }
    if (b.l < swingLo) { swingLo = b.l; loIdx = i; }
  });
  const last = bars[bars.length - 1];
  const span = Math.max(swingHi - swingLo, last.c * 0.01);
  const ret = (swingHi - a.price) / span;
  const fiboPos = 1 - ret;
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
    '0%': swingHi, '23.6%': swingHi - span * 0.236, '38.2%': swingHi - span * 0.382,
    '50%': swingHi - span * 0.5, '61.8%': swingHi - span * 0.618, '78.6%': swingHi - span * 0.786, '100%': swingLo
  };
  const ma20 = avg(dc.slice(-20));
  const ma50 = avg(dc.slice(-50));
  const rsArr = rsi(dc, 14);
  const rsi14 = rsArr[rsArr.length - 1] || 50;
  const candles = detectCandlesClient(bars);
  const atrPct = +(volDaily(a, 14) * 100).toFixed(2);

  let sc = 50;
  if (fiboZone === 'Golden Pocket') sc += 18;
  else if (fiboZone === 'Koreksi Sehat') sc += 14;
  else if (fiboZone === 'Breakout') sc += 16;
  else if (fiboZone === 'Equilibrium') sc += 8;
  else if (fiboZone === 'Diskon Dalam') sc += 6;
  else if (fiboZone === 'Breakdown') sc -= 18;
  if (a.price > ma20) sc += 8; else sc -= 6;
  if (ma20 > ma50) sc += 6;
  if (rsi14 >= 32 && rsi14 <= 58) sc += 8; else if (rsi14 > 75) sc -= 10;
  candles.forEach((sg) => { if (sg.bias === 'bull') sc += 7; else if (sg.bias === 'bear') sc -= 7; });

  const cw = (d) => {
    const sl = dc.slice(-Math.min(d + 1, dc.length));
    let upDays = 0, bigUp = 0;
    for (let i = 1; i < sl.length; i++) {
      const r = sl[i] / sl[i - 1] - 1;
      if (r > 0) upDays++;
      if (r >= 0.02) bigUp++;
    }
    return { upDays, bigUp, activeDays: Math.round(upDays * 0.8), ret: sl[sl.length - 1] / sl[0] - 1, winRate: +(upDays / Math.max(1, sl.length - 1)).toFixed(2) };
  };

  const valUsd = a.qv ? sum(a.qv.slice(-24)) : (capNow(a) * 0.03);
  return {
    swingHi, swingLo, fiboPos, fiboZone, fiboLevels, candles,
    rsi14: +rsi14.toFixed(1), ma20, atrPct,
    setupScore: Math.round(clamp(sc, 12, 98)),
    latestPivot: hiIdx > loIdx ? 'Swing High' : 'Swing Low',
    valUsd,
    rank: { d7: cw(7), d30: cw(30), d90: cw(60) },
  };
}

function sentiment() {
  const cs = ASSETS.filter((a) => a.market === 'CRYPTO');
  const c1 = avg(cs.map((a) => chg(a, 1))), c7 = avg(cs.map((a) => chg(a, 7)));
  const up = cs.filter((a) => chg(a, 1) > 0).length / Math.max(1, cs.length);
  const v = avg(cs.map((a) => volDaily(a, 14)));
  return clamp(50 + c1 * 450 + c7 * 140 + (up - 0.5) * 40 - v * 200, 0, 100);
}
const sLabel = (s) => (s < 20 ? 'Takut ekstrem' : s < 40 ? 'Takut' : s < 60 ? 'Netral' : s < 80 ? 'Serakah' : 'Serakah ekstrem');

/* ---------- grafik SVG (dengan overlay Fibonacci & News Markers) ---------- */
function attachHover(el, W, pl, pr, n, X, tipHTML) {
  const svg = el.firstChild, cx = svg.querySelector('.cx'), tip = el.querySelector('.tip');
  const move = (e) => {
    const r = svg.getBoundingClientRect(); if (!r.width) return;
    const px = (e.touches ? e.touches[0].clientX : e.clientX) - r.left;
    const f = clamp((px * (W / r.width) - pl) / (W - pl - pr), 0, 1);
    const i = Math.round(f * (n - 1)), x = X(i);
    cx.setAttribute('x1', x); cx.setAttribute('x2', x); cx.classList.add('on');
    tip.innerHTML = tipHTML(i, f); tip.hidden = false;
    const tw = tip.offsetWidth, sx = x * (r.width / W);
    tip.style.left = (sx + tw + 14 > r.width ? Math.max(0, sx - tw - 10) : sx + 10) + 'px';
    tip.style.top = '6px';
  };
  const leave = () => { tip.hidden = true; cx.classList.remove('on'); };
  el.onmousemove = move; el.ontouchmove = move; el.onmouseleave = leave; el.ontouchend = leave;
}

function drawChart(el, series, o = {}) {
  if (!el) return;
  const W = Math.max(280, el.clientWidth || 0), H = o.h || 240, pl = 6, pr = o.pr || 68, pt = 12, pb = 22;
  let dmn = Infinity, dmx = -Infinity;
  series.forEach((s) => (s.band ? [...s.band[0], ...s.band[1]] : s.data).forEach((v) => {
    if (v == null) return;
    if (v < dmn) dmn = v;
    if (v > dmx) dmx = v;
  }));
  if (o.fibo) {
    ['23.6%', '38.2%', '50%', '61.8%'].forEach((k) => {
      const v = o.fibo[k];
      if (v != null && v > 0) { if (v < dmn) dmn = v; if (v > dmx) dmx = v; }
    });
  }
  if (!isFinite(dmn) || !isFinite(dmx)) { dmn = 0; dmx = 1; }
  if (dmn === dmx) { dmn -= 1; dmx += 1; }
  const pad = (dmx - dmn) * 0.08;
  const mn = o.min !== undefined ? o.min : dmn - pad;
  const mx = o.max !== undefined ? o.max : dmx + pad;
  const X = (i, n) => pl + (W - pl - pr) * (n < 2 ? 0 : i / (n - 1));
  const Y = (v) => pt + (H - pt - pb) * (1 - (v - mn) / (mx - mn));

  let g = '';
  for (let k = 0; k <= 4; k++) {
    const v = mn + (mx - mn) * k / 4, y = Y(v);
    g += `<line class="gl" x1="${pl}" x2="${W - pr}" y1="${y}" y2="${y}"/><text class="yl" x="${W - pr + 6}" y="${y + 3.5}">${o.yfmt ? o.yfmt(v) : nf(v)}</text>`;
  }
  (o.refs || []).forEach((r) => { const y = Y(r); g += `<line class="rl" x1="${pl}" x2="${W - pr}" y1="${y}" y2="${y}"/>`; });
  if (o.fibo) {
    ['23.6%', '38.2%', '50%', '61.8%'].forEach((k) => {
      const v = o.fibo[k];
      if (v == null) return;
      const y = Y(v);
      g += `<line class="fbl" x1="${pl}" x2="${W - pr}" y1="${y.toFixed(1)}" y2="${y.toFixed(1)}"/><text class="yl" style="fill:var(--warn)" x="${pl + 4}" y="${(y - 3).toFixed(1)}">Fibo ${k}</text>`;
    });
  }
  const n0 = series[0].data.length;
  [0, 0.5, 1].forEach((f, j) => {
    const i = Math.round((n0 - 1) * f);
    g += `<text class="xl" x="${X(i, n0)}" y="${H - 6}" text-anchor="${j === 0 ? 'start' : j === 2 ? 'end' : 'middle'}">${o.xl ? o.xl(i, n0) : ''}</text>`;
  });
  series.forEach((s) => {
    if (s.band) {
      const lo = s.band[0], hi = s.band[1], n = lo.length;
      let d = '';
      hi.forEach((v, i) => { d += (i ? 'L' : 'M') + X(i, n).toFixed(1) + ' ' + Y(v).toFixed(1); });
      for (let i = n - 1; i >= 0; i--) d += 'L' + X(i, n).toFixed(1) + ' ' + Y(lo[i]).toFixed(1);
      g += `<path style="fill:var(${s.c});opacity:${s.op || 0.14}" d="${d}Z"/>`;
      return;
    }
    const n = s.data.length; let d = '', pen = false, first = -1, last = -1;
    s.data.forEach((v, i) => {
      if (v == null) { pen = false; return; }
      d += (pen ? 'L' : 'M') + X(i, n).toFixed(1) + ' ' + Y(v).toFixed(1);
      pen = true; if (first < 0) first = i; last = i;
    });
    if (s.area && first >= 0) g += `<path class="ar" style="fill:var(${s.c})" d="${d}L${X(last, n).toFixed(1)} ${H - pb}L${X(first, n).toFixed(1)} ${H - pb}Z"/>`;
    g += `<path class="ln" style="stroke:var(${s.c});stroke-width:${s.w || 2}${s.dash ? ';stroke-dasharray:5 4' : ''}" d="${d}"/>`;
    if (s.dot !== false && last >= 0) g += `<circle style="fill:var(${s.c})" cx="${X(last, n).toFixed(1)}" cy="${Y(s.data[last]).toFixed(1)}" r="3.5"/>`;
  });
  // News markers on chart
  const mkByIdx = {};
  (o.markers || []).forEach((m) => {
    const x = X(m.i, n0), v = series[0].data[m.i];
    if (v == null) return;
    const y = Y(v);
    const col = m.st === 'Positif' ? '--up' : m.st === 'Negatif' ? '--down' : '--amber';
    g += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="5" style="fill:var(${col});stroke:var(--bg);stroke-width:1.5"/>`;
    mkByIdx[m.i] = m;
  });

  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${o.label || 'Grafik'}">${g}<line class="cx" y1="${pt}" y2="${H - pb}" x1="-10" x2="-10"/></svg><div class="tip" hidden></div>`;
  attachHover(el, W, pl, pr, n0, (i) => X(i, n0), (i, f) => {
    let h = `<b>${o.xl ? o.xl(i, n0, true) : ''}</b>`;
    series.forEach((s) => {
      if (!s.name) return;
      const j = Math.round(f * (s.data.length - 1)), v = s.data[j];
      if (v != null) h += `<div><i style="background:var(${s.c})"></i>${s.name} <span class="num">${o.tfmt ? o.tfmt(v) : nf(v)}</span></div>`;
    });
    const nm = mkByIdx[i] || mkByIdx[i - 1] || mkByIdx[i + 1];
    if (nm) h += `<div style="margin-top:4px;border-top:1px solid rgba(255,255,255,.25);padding-top:3px;white-space:normal"><b>Berita (${nm.st}):</b> ${esc(nm.t.slice(0, 68))}…</div>`;
    return h;
  });
}

function drawCandles(el, cs, o) {
  if (!el || !cs.length) return;
  const W = Math.max(280, el.clientWidth || 0), H = o.h || 290, pl = 6, pr = 68, pt = 10, pb = 22, vhh = 40, gap = 8;
  let mn = Infinity, mx = -Infinity, vmax = 0;
  cs.forEach((c) => { if (c.l < mn) mn = c.l; if (c.h > mx) mx = c.h; if (c.v > vmax) vmax = c.v; });
  if (o.fibo) {
    ['23.6%', '38.2%', '50%', '61.8%'].forEach((k) => {
      const v = o.fibo[k];
      if (v != null && v > 0) { if (v < mn) mn = v; if (v > mx) mx = v; }
    });
  }
  const pd = (mx - mn) * 0.06 || 1; mn -= pd; mx += pd; vmax = vmax || 1;
  const top = pt, bot = H - pb - vhh - gap, Y = (v) => top + (bot - top) * (1 - (v - mn) / (mx - mn));
  const n = cs.length, cw = (W - pl - pr) / n, X = (i) => pl + cw * (i + 0.5);
  let g = '';
  for (let k = 0; k <= 4; k++) {
    const v = mn + (mx - mn) * k / 4, y = Y(v);
    g += `<line class="gl" x1="${pl}" x2="${W - pr}" y1="${y}" y2="${y}"/><text class="yl" x="${W - pr + 6}" y="${y + 3.5}">${o.yfmt(v)}</text>`;
  }
  if (o.fibo) {
    ['23.6%', '38.2%', '50%', '61.8%'].forEach((k) => {
      const v = o.fibo[k]; if (v == null) return;
      const y = Y(v);
      g += `<line class="fbl" x1="${pl}" x2="${W - pr}" y1="${y.toFixed(1)}" y2="${y.toFixed(1)}"/><text class="yl" style="fill:var(--warn)" x="${pl + 4}" y="${(y - 3).toFixed(1)}">Fibo ${k}</text>`;
    });
  }
  [0, 0.5, 1].forEach((f, j) => {
    const i = Math.round((n - 1) * f);
    g += `<text class="xl" x="${X(i)}" y="${H - 6}" text-anchor="${j === 0 ? 'start' : j === 2 ? 'end' : 'middle'}">${o.xl(i, n)}</text>`;
  });
  cs.forEach((c, i) => {
    const col = c.c >= c.o ? '--up' : '--down', x = X(i), bw = Math.max(2, cw * 0.62);
    const y1 = Y(Math.max(c.o, c.c)), y2 = Y(Math.min(c.o, c.c)), vv = Math.max(1, (c.v / vmax) * vhh);
    g += `<line x1="${x.toFixed(1)}" x2="${x.toFixed(1)}" y1="${Y(c.h).toFixed(1)}" y2="${Y(c.l).toFixed(1)}" style="stroke:var(${col});stroke-width:1.2"/><rect x="${(x - bw / 2).toFixed(1)}" y="${y1.toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(1, y2 - y1).toFixed(1)}" style="fill:var(${col})"/><rect x="${(x - bw / 2).toFixed(1)}" y="${(H - pb - vv).toFixed(1)}" width="${bw.toFixed(1)}" height="${vv.toFixed(1)}" style="fill:var(${col});opacity:.35"/>`;
  });
  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${o.label}">${g}<line class="cx" y1="${pt}" y2="${H - pb}" x1="-10" x2="-10"/></svg><div class="tip" hidden></div>`;
  attachHover(el, W, pl, pr, n, X, (i) => {
    const c = cs[i];
    const fmt = o.tfmt || ((v) => money(v));
    return `<b>${o.xl(i, n, true)}</b><div>Buka <span class="num">${fmt(c.o)}</span></div><div>Tinggi <span class="num">${fmt(c.h)}</span></div><div>Rendah <span class="num">${fmt(c.l)}</span></div><div>Tutup <span class="num">${fmt(c.c)}</span></div>`;
  });
}

function spark(d, w = 84, h = 26) {
  if (!d || d.length < 2) return '';
  const mn = Math.min(...d), mx = Math.max(...d), r = mx - mn || 1;
  const p = d.map((v, i) => (i ? 'L' : 'M') + ((i / (d.length - 1)) * w).toFixed(1) + ' ' + (h - 2 - ((v - mn) / r) * (h - 4)).toFixed(1)).join('');
  return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><path d="${p}" fill="none" style="stroke:var(${d[d.length - 1] >= d[0] ? '--up' : '--down'});stroke-width:1.6"/></svg>`;
}
function gauge(s) {
  const P = (t, r) => { const a = Math.PI * (1 - t / 100); return [100 + r * Math.cos(a), 100 - r * Math.sin(a)]; };
  const col = ['--down', '--warn', '--muted', '--s5', '--up'];
  let g = '';
  for (let k = 0; k < 5; k++) {
    const a = P(k * 20 + 1, 80), b = P(k * 20 + 19, 80);
    g += `<path d="M${a[0].toFixed(1)} ${a[1].toFixed(1)}A80 80 0 0 1 ${b[0].toFixed(1)} ${b[1].toFixed(1)}" fill="none" style="stroke:var(${col[k]});stroke-width:12"/>`;
  }
  const n = P(s, 62);
  return `<svg viewBox="0 0 200 112" role="img" aria-label="Indeks ${Math.round(s)}">${g}<line x1="100" y1="100" x2="${n[0].toFixed(1)}" y2="${n[1].toFixed(1)}" style="stroke:var(--ink);stroke-width:3"/><rect x="95" y="95" width="10" height="10" style="fill:var(--ink)"/></svg>`;
}
function squarify(items, x, y, w, h) {
  if (!items.length) return [];
  const total = sum(items.map((i) => i.v)) || 1, area = w * h;
  items.forEach((i) => { i.ar = (i.v / total) * area; });
  const out = []; let rest = items.slice();
  const worst = (row, side) => {
    const s = sum(row.map((i) => i.ar)), mx = Math.max(...row.map((i) => i.ar)), mn = Math.min(...row.map((i) => i.ar));
    return Math.max((side * side * mx) / (s * s), (s * s) / (side * side * mn));
  };
  while (rest.length) {
    const side = Math.min(w, h); let row = [rest[0]], wr = worst(row, side), k = 1;
    while (k < rest.length) {
      const nr = [...row, rest[k]], nw = worst(nr, side);
      if (nw <= wr) { row = nr; wr = nw; k++; } else break;
    }
    const ra = sum(row.map((i) => i.ar)), th = ra / side; let off = 0;
    row.forEach((i) => {
      const len = i.ar / th;
      if (w >= h) out.push({ it: i, x, y: y + off, w: th, h: len });
      else out.push({ it: i, x: x + off, y, w: len, h: th });
      off += len;
    });
    if (w >= h) { x += th; w -= th; } else { y += th; h -= th; }
    rest = rest.slice(row.length);
  }
  return out;
}
function donut(rows, total) {
  const R = 62, C = 2 * Math.PI * R; let off = 0;
  const segs = rows.map((r, i) => {
    const len = Math.max(0, r.w * C - 1.5);
    const s = `<circle r="${R}" cx="80" cy="80" fill="none" style="stroke:var(--s${(i % 8) + 1})" stroke-width="22" stroke-dasharray="${len.toFixed(2)} ${(C - len).toFixed(2)}" stroke-dashoffset="${(-off).toFixed(2)}" transform="rotate(-90 80 80)"/>`;
    off += r.w * C;
    return s;
  }).join('');
  return `<svg viewBox="0 0 160 160" class="donut" role="img" aria-label="Alokasi aset">${segs}<text x="80" y="77" text-anchor="middle" class="dk">Total</text><text x="80" y="94" text-anchor="middle" class="dv">${compact(total)}</text></svg>`;
}

/* ---------- papan flip & pita ---------- */
function flip(el, text) {
  const ch = [...text];
  if (el.children.length !== ch.length) {
    el.innerHTML = ch.map((c) => `<i class="${'.,'.includes(c) ? 'sep' : ''}">${c}</i>`).join('');
    return;
  }
  ch.forEach((c, i) => {
    const n = el.children[i];
    if (n.textContent !== c) {
      n.textContent = c;
      n.className = '.,'.includes(c) ? 'sep' : '';
      if (!RM && n.animate) n.animate([{ transform: 'rotateX(-85deg)', opacity: 0.35 }, { transform: 'rotateX(0deg)', opacity: 1 }], { duration: 280, easing: 'ease-out' });
    }
  });
}

const TAPE_IDS = ['BBCA', 'BBRI', 'BMRI', 'TLKM', 'ASII', 'GOTO', 'BREN', 'ADRO', 'BTC', 'ETH', 'SOL', 'BNB', 'XRP', 'XAU'];
function buildTape() {
  const list = TAPE_IDS.map((id) => A[id]).filter(Boolean);
  const one = list.map((a) => `<span class="ti" data-act="sel-jump" data-id="${a.id}"><b>${a.id}</b><span class="mk">${a.market === 'IDX' ? 'IDX' : a.market === 'KOMODITAS' ? 'AU' : 'CR'}</span><span class="num" data-p="${a.id}"></span><span class="num" data-c24="${a.id}"></span></span>`).join('');
  $('#tape').innerHTML = one + one;
}

function updatePrices() {
  $$('[data-p]').forEach((e) => {
    const a = A[e.dataset.p]; if (!a) return;
    if (!isReady(a)) { e.innerHTML = '<span class="skel"></span>'; return; }
    e.textContent = moneyAsset(a);
  });
  $$('[data-flip]').forEach((e) => {
    const a = A[e.dataset.flip]; if (!a) return;
    if (!isReady(a)) { flip(e, '------'); return; }
    flip(e, moneyAsset(a));
  });
  [['data-c24', 1], ['data-c7', 7]].forEach(([at, days]) => {
    $$('[' + at + ']').forEach((e) => {
      const a = A[e.getAttribute(at)]; if (!a) return;
      if (!isReady(a)) { e.textContent = '…'; e.classList.remove('up', 'down'); return; }
      const c = chg(a, days);
      e.textContent = pct(c);
      e.classList.remove('up', 'down');
      const k = cls(c); if (k) e.classList.add(k);
    });
  });
}

/* ---------- data makro & IDX & Binance & Berita ---------- */
const MACRO = {
  items: [],
  regimes: {
    daily: { score: 50, regime: 'Transisi', riskLevel: 'Moderat', exposure: 45 },
    weekly: { score: 50, regime: 'Transisi', riskLevel: 'Moderat', exposure: 45 },
    monthly: { score: 50, regime: 'Transisi', riskLevel: 'Moderat', exposure: 45 },
  },
  narrative: 'Memuat indikator makro global dan lokal (IHSG, S&P 500, VIX, USD/IDR, DXY, US 10Y, Emas, Minyak)…',
  at: 0,
  tf: 'weekly',
};

const NEWS = {
  items: [],
  sentimentMap: [],
  at: 0,
  err: false,
  loading: false,
  q: '', day: '',
  market: 'Semua',
  action: 'Semua',
  sent: 'Semua',
  coin: 'Semua',
  src: 'Semua',
  srcs: [],
};

function rescaleIdxUsd() {
  ASSETS.forEach((a) => {
    if (a.market !== 'IDX' || !a.barsRaw) return;
    a.price = a.priceIdr / RATE;
    a.s = a.barsRaw.map((b) => b[4] / RATE);
    a.op = a.barsRaw.map((b) => b[1] / RATE);
    a.hi = a.barsRaw.map((b) => b[2] / RATE);
    a.lo = a.barsRaw.map((b) => b[3] / RATE);
    a.live = a.s.slice(-30);
    a.cap = a.capT ? (a.capT * 1e12) / RATE / 1e9 : 0;
  });
}

function ingestIdxItem(d) {
  let a = A[d.id];
  if (!a) {
    a = { id: d.id, name: d.name || d.id, cat: d.sector || 'IDX', market: 'IDX', sym: d.sym || d.id + '.JK', pIdr: d.price, capT: d.capT || 0, seed: 300 + ASSETS.length * 7 };
    initAsset(a);
  }
  a.name = d.name || a.name;
  a.cat = d.sector || a.cat;
  a.priceIdr = d.price;
  a.price = d.price / RATE;
  a.p = a.price;
  a.prevIdr = d.prev;
  a.c1d = d.c1d;
  a.c7d = d.c7d;
  a.c30d = d.c30d;
  a.c90d = d.c90d;
  a.volShares = d.vol;
  a.valIdr = d.valIdr;
  a.avgVal20 = d.avgVal20;
  a.volRatio = d.volRatio;
  a.ma20Idr = d.ma20;
  a.ma50Idr = d.ma50;
  a.rsi14 = d.rsi14;
  a.atrPct = d.atrPct;
  a.swingHiIdr = d.swingHi;
  a.swingLoIdr = d.swingLo;
  a.latestPivot = d.latestPivot;
  a.fiboPos = d.fiboPos;
  a.fiboZone = d.fiboZone;
  a.fiboLevelsIdr = d.fiboLevels;
  a.candles = d.candles || [];
  a.setupScore = d.setupScore;
  a.scoreParts = d.scoreParts;
  a.rank = d.rank;
  a.barsRaw = d.bars || [];
  a.ts = a.barsRaw.map((b) => b[0]);
  a.op = a.barsRaw.map((b) => b[1] / RATE);
  a.hi = a.barsRaw.map((b) => b[2] / RATE);
  a.lo = a.barsRaw.map((b) => b[3] / RATE);
  a.s = a.barsRaw.map((b) => b[4] / RATE);
  a.qv = a.barsRaw.map((b) => (b[4] * b[5]) / RATE);
  a.live = a.s.slice(-30);
  a.loaded = true;
  return a;
}

const HOSTS = ['https://data-api.binance.vision', 'https://api.binance.com'];
async function bget(path) {
  let err;
  for (const h of HOSTS) {
    try { const r = await fetch(h + path, { cache: 'no-store' }); if (r.ok) return await r.json(); err = r.status; }
    catch (e) { err = e; }
  }
  throw new Error('binance ' + err);
}
const kl = (sym, iv, n, end) => bget(`/api/v3/klines?symbol=${sym}&interval=${iv}&limit=${n}` + (end ? `&endTime=${end}` : ''));

async function histOfCrypto(a) {
  let rows = [], end = 0;
  for (let i = 0; i < 3; i++) {
    const p = await kl(a.sym, '1h', 1000, end);
    if (!p.length) break;
    rows = p.concat(rows); end = p[0][0] - 1;
    if (rows.length >= 2160) break;
  }
  rows = rows.slice(-2160);
  if (rows.length < 200) throw new Error('data kurang');
  while (rows.length < 2160) rows.unshift(rows[0]);
  const m = await kl(a.sym, '1m', 4), k = a.k;
  const cl = m.map((r) => +r[4] * k), live = [];
  for (let i = 0; i < 120; i++) {
    const t = (i / 119) * (cl.length - 1), i0 = Math.floor(t), i1 = Math.min(cl.length - 1, i0 + 1);
    live.push(cl[i0] + (cl[i1] - cl[i0]) * (t - i0));
  }
  return { s: rows.map((r) => +r[4] * k), ts: rows.map((r) => +r[0]), hi: rows.map((r) => +r[2] * k), lo: rows.map((r) => +r[3] * k), qv: rows.map((r) => +r[7]), live };
}

async function loadCryptoAll() {
  const out = {}, q = ASSETS.filter((a) => a.market !== 'IDX');
  await Promise.all([0, 1, 2, 3].map(async () => {
    while (q.length) { const a = q.shift(); out[a.id] = await histOfCrypto(a); }
  }));
  Object.keys(out).forEach((id) => {
    const a = A[id], o = out[id];
    a.s = o.s; a.ts = o.ts; a.hi = o.hi; a.lo = o.lo; a.qv = o.qv; a.live = o.live;
    a.price = a.px = o.s[o.s.length - 1]; a.live[a.live.length - 1] = a.price; a.p = a.price; a.loaded = true;
  });
}

async function loadRate() {
  for (const u of ['https://open.er-api.com/v6/latest/USD', 'https://api.frankfurter.dev/v1/latest?base=USD&symbols=IDR']) {
    try {
      const r = await fetch(u); if (!r.ok) continue;
      const j = await r.json(), v = j.rates && j.rates.IDR;
      if (v > 1000 && v < 100000) { RATE = Math.round(v); rescaleIdxUsd(); return true; }
    } catch (e) {}
  }
  return false;
}

function openWS() {
  if (NET.ws) return;
  const st = ASSETS.filter((a) => a.market !== 'IDX').map((a) => a.sym.toLowerCase() + '@miniTicker').join('/');
  let ws;
  try { ws = new WebSocket('wss://data-stream.binance.vision/stream?streams=' + st); } catch (e) { return; }
  ws.onmessage = (e) => {
    try {
      const d = JSON.parse(e.data).data, a = d && BYSYM[d.s];
      if (a && +d.c > 0) { a.px = +d.c * a.k; NET.last = Date.now(); }
    } catch (_) {}
  };
  ws.onclose = ws.onerror = () => { if (NET.ws === ws) { NET.ws = null; setTimeout(() => { if (NET.crypto === 'live') openWS(); }, 4000); } };
  NET.ws = ws;
}

async function pollCryptoPrices() {
  try {
    const sy = encodeURIComponent(JSON.stringify(ASSETS.filter((a) => a.market !== 'IDX').map((a) => a.sym)));
    const j = await bget('/api/v3/ticker/price?symbols=' + sy);
    j.forEach((x) => { const a = BYSYM[x.symbol]; if (a && +x.price > 0) a.px = +x.price * a.k; });
    NET.last = Date.now();
  } catch (e) {}
}

async function loadIDX() {
  NET.idx = 'conn'; syncSrc();
  try {
    const r = await fetch('/.netlify/functions/market?type=idx');
    if (!r.ok) throw new Error(r.status);
    const j = await r.json();
    if (!j.items || !j.items.length) throw new Error('empty');
    j.items.forEach(ingestIdxItem);
    NET.idx = 'live'; NET.errIdx = false;
  } catch (e) {
    NET.idx = 'sim'; NET.errIdx = true;
  }
  syncSrc();
  if (LL.onDataUpdate) LL.onDataUpdate('idx');
}

async function loadStockOnDemand(sym) {
  const clean = String(sym || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (clean.length < 3) { toast('Masukkan kode saham IDX (mis. BUMI, CUAN, ARTO)', 'bad'); return null; }
  if (A[clean] && A[clean].loaded) return A[clean];
  toast('Memuat data ' + clean + '.JK…');
  try {
    const r = await fetch('/.netlify/functions/market?type=stock&sym=' + encodeURIComponent(clean));
    if (!r.ok) throw new Error('Kode tidak ditemukan');
    const j = await r.json();
    if (!j.item) throw new Error('Data kosong');
    const a = ingestIdxItem(j.item);
    toast(a.id + ' (' + a.name + ') berhasil dimuat · ' + moneyAsset(a), 'good');
    if (LL.onDataUpdate) LL.onDataUpdate('stock');
    return a;
  } catch (e) {
    toast('Gagal memuat ' + clean + ': pastikan berjalan di Netlify/server lokal dan kode BEI valid', 'bad');
    return null;
  }
}

async function loadMacro() {
  NET.macro = 'conn';
  try {
    const r = await fetch('/.netlify/functions/market?type=macro');
    if (!r.ok) throw new Error(r.status);
    const j = await r.json();
    if (!j.items || !j.items.length) throw new Error('empty');
    MACRO.items = j.items;
    MACRO.regimes = j.regimes;
    MACRO.narrative = j.narrative;
    MACRO.at = j.at || Date.now();
    const idrIt = j.items.find((x) => x.id === 'USDIDR');
    if (idrIt && idrIt.price > 10000 && idrIt.price < 30000) { RATE = Math.round(idrIt.price); rescaleIdxUsd(); }
    NET.macro = 'live';
  } catch (e) {
    // Fallback indikator makro contoh jika dijalankan tanpa Netlify Functions
    NET.macro = 'sim';
    if (!MACRO.items.length) {
      MACRO.items = [
        { id: 'IHSG', name: 'IHSG (IDX Composite)', cat: 'Lokal', unit: 'pts', price: 7120, c1d: -0.004, c5d: -0.012, c21d: -0.025, aboveMa20: false, spark: [7280, 7240, 7200, 7180, 7150, 7120] },
        { id: 'SPX', name: 'S&P 500', cat: 'Global', unit: 'pts', price: 5850, c1d: 0.003, c5d: 0.009, c21d: 0.018, aboveMa20: true, spark: [5740, 5770, 5795, 5810, 5830, 5850] },
        { id: 'VIX', name: 'VIX (Indeks Volatilitas)', cat: 'Risiko', unit: 'idx', price: 19.4, c1d: 0.02, c5d: 0.05, c21d: 0.08, aboveMa20: true, spark: [17.2, 17.8, 18.5, 19.1, 18.9, 19.4] },
        { id: 'USDIDR', name: 'Kurs USD / IDR', cat: 'Kurs', unit: 'Rp', price: RATE, c1d: 0.002, c5d: 0.006, c21d: 0.011, aboveMa20: true, spark: [RATE - 180, RATE - 120, RATE - 90, RATE - 50, RATE - 20, RATE] },
        { id: 'DXY', name: 'Indeks Dolar AS (DXY)', cat: 'Kurs', unit: 'idx', price: 104.2, c1d: 0.001, c5d: 0.004, c21d: 0.009, aboveMa20: true, spark: [103.2, 103.5, 103.7, 103.9, 104.1, 104.2] },
        { id: 'US10Y', name: 'Imbal Hasil US 10Y', cat: 'Obligasi', unit: '%', price: 4.35, c1d: 0.005, c5d: 0.012, c21d: 0.02, aboveMa20: true, spark: [4.22, 4.25, 4.28, 4.30, 4.32, 4.35] },
        { id: 'OIL', name: 'Minyak Mentah WTI', cat: 'Komoditas', unit: '$', price: 71.5, c1d: -0.008, c5d: -0.015, c21d: 0.01, aboveMa20: false, spark: [73.0, 72.8, 72.1, 71.9, 71.7, 71.5] },
        { id: 'GOLD', name: 'Emas Spot Global', cat: 'Komoditas', unit: '$', price: 2740, c1d: 0.004, c5d: 0.014, c21d: 0.032, aboveMa20: true, spark: [2650, 2675, 2690, 2710, 2725, 2740] },
      ];
      MACRO.narrative = 'Mode pratinjau lokal (tanpa Netlify Function): menampilkan indikator makro contoh. Deploy ke Netlify atau jalankan server lokal untuk data makro langsung dari Yahoo Finance.';
    }
  }
  syncRailRegime();
  if (LL.onDataUpdate) LL.onDataUpdate('macro');
}

function syncRailRegime() {
  const el = $('#rail-regime'); if (!el) return;
  const reg = MACRO.regimes[MACRO.tf] || MACRO.regimes.weekly;
  const c = reg.regime === 'Bull' ? 'up' : reg.regime === 'Bear' ? 'down' : 'warn';
  el.hidden = false;
  el.setAttribute('data-act', 'jump-risiko');
  el.innerHTML = `<span>REGIME <b class="${c}">${reg.regime.toUpperCase()}</b></span><span>EKSPOSUR <b>${reg.exposure}%</b></span>`;
}

async function goLive() {
  NET.crypto = 'conn'; syncSrc();
  try {
    await Promise.all([loadRate(), loadCryptoAll()]);
    NET.crypto = 'live'; NET.errCrypto = false; NET.last = Date.now();
    openWS();
  } catch (e) {
    NET.crypto = 'sim'; NET.errCrypto = true;
    ASSETS.filter((a) => a.market !== 'IDX').forEach((a) => { delete a.hi; delete a.lo; delete a.qv; });
    setTimeout(goLive, 60000);
  }
  syncSrc();
  if (LL.onDataUpdate) LL.onDataUpdate('crypto');
}

async function loadNews(force) {
  if (NEWS.loading || (!force && NEWS.items.length && Date.now() - NEWS.at < 240000)) return;
  NEWS.loading = true;
  if (LL.onDataUpdate) LL.onDataUpdate('news-start');
  try {
    const r = await fetch('/.netlify/functions/news');
    if (!r.ok) throw 0;
    const j = await r.json();
    if (!j.items || !j.items.length) throw 0;
    NEWS.items = mergeNewsArchive(j.items);
    NEWS.sentimentMap = j.sentimentMap || [];
    NEWS.srcs = j.sources || [];
    NEWS.at = Date.now();
    NEWS.err = false;
  } catch (e) {
    NEWS.err = true;
  }
  NEWS.loading = false;
  if (LL.onDataUpdate) LL.onDataUpdate('news');
}

// Arsip berita lokal: judul yang pernah dimuat disimpan di browser sampai 7 hari,
// supaya strip sentimen harian dan topik trending punya riwayat lebih dari satu feed.
const NEWS_KEEP_MS = 7 * 86400000, NEWS_KEEP_MAX = 600;
function mergeNewsArchive(fresh) {
  const cut = Date.now() - NEWS_KEEP_MS, byU = new Map();
  [...fresh, ...(store.get('newsArc', []) || [])].forEach((x) => {
    if (!x || !x.u || !x.t || !(x.d > cut) || byU.has(x.u)) return;
    byU.set(x.u, x);
  });
  const all = [...byU.values()].sort((a, b) => b.d - a.d).slice(0, NEWS_KEEP_MAX);
  try { store.set('newsArc', all); } catch (e) {}
  return all;
}

async function loadFng() {
  try {
    const r = await fetch('/.netlify/functions/news?type=fng');
    if (!r.ok) return;
    const j = await r.json(), d = j.data && j.data[0];
    if (d) { NET.fng = { v: d.v, l: d.l }; if (LL.onDataUpdate) LL.onDataUpdate('fng'); }
  } catch (e) {}
}

function syncSrc() {
  const sm = $('#srcSm'), f = $('#ftr');
  if (!sm || !f) return;
  const parts = [];
  if (NET.idx === 'live') parts.push('IDX live');
  else if (NET.idx === 'conn') parts.push('IDX…');
  else parts.push('IDX sim');
  if (NET.crypto === 'live') parts.push('Binance live');
  else if (NET.crypto === 'conn') parts.push('Binance…');
  else parts.push('Kripto sim');
  sm.textContent = 'WIB · ' + parts.join(' · ');

  f.innerHTML = 'Data publik: Saham IDX &amp; Makro via Yahoo Finance (server cache 5 mnt), Kripto &amp; Emas (PAXG/31,1035) langsung dari Binance, kurs via <a href="https://www.exchangerate-api.com" target="_blank" rel="noopener">ExchangeRate-API</a>, berita &amp; sentimen dari RSS media Indonesia &amp; kripto. Semua analisis, simulator, dan kalkulator bersifat edukatif dan bukan saran keuangan.';
}

/* ---------- ekspor CSV & notifikasi ---------- */
function dlCSV(name, rows) {
  const q = (c) => { const t = String(c == null ? '' : c); return /[",\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; };
  const b = new Blob(['\ufeff' + rows.map((r) => r.map(q).join(',')).join('\n')], { type: 'text/csv;charset=utf-8' });
  const u = URL.createObjectURL(b), a = document.createElement('a');
  a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(u), 1500);
  toast('CSV diunduh: ' + name, 'good');
}
function pushNote(t) {
  try { if ('Notification' in window && Notification.permission === 'granted' && document.hidden) new Notification('Ledgerline', { body: t, icon: 'icon.svg' }); } catch (e) {}
}
const agoH = (k) => (k <= 0 ? 'sekarang' : k < 48 ? k + ' j lalu' : Math.round(k / 24) + ' hr lalu');
const agoD = (k) => (k <= 0 ? 'terbaru' : k + ' hr lalu');
const agoN = (ms) => {
  const m = Math.max(0, Math.round((Date.now() - ms) / 60000));
  return m < 1 ? 'baru saja' : m < 60 ? m + ' mnt lalu' : m < 1440 ? Math.round(m / 60) + ' jam lalu' : Math.round(m / 1440) + ' hr lalu';
};
const fngLabel = (l) => ({ 'Extreme Fear': 'Takut ekstrem', Fear: 'Takut', Neutral: 'Netral', Greed: 'Serakah', 'Extreme Greed': 'Serakah ekstrem' }[l] || l);

Object.assign(LL, {
  $, $$, store, nf, pct, cls, clamp, sum, avg, num, esc, RM, toast, armed, vh, fld, tile,
  getRate, getCur, setCurVal, toDisp, toUsd, money, moneyAsset, compact, compactIdr, axisMoney, inVal, rp,
  START_USD, FEE_CRYPTO, FEE_IDX, NET, MACRO, NEWS, ASSETS, A, BYSYM, isReady,
  rng, gauss, sma, rsi, chg, dailyCloses, volDaily, capNow, wick, computeTech, sentiment, sLabel,
  drawChart, drawCandles, spark, gauge, squarify, donut, flip, buildTape, updatePrices,
  goLive, loadIDX, loadMacro, loadNews, loadFng, loadStockOnDemand, pollCryptoPrices, bget, syncSrc, syncRailRegime,
  dlCSV, pushNote, agoH, agoD, agoN, fngLabel,
});
})();
