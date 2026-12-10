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
  crypto: 'conn', // 'conn' | 'live' | 'err'
  idx: 'conn',    // 'conn' | 'live' | 'err'
  macro: 'conn',  // 'conn' | 'live' | 'err'
  global: 'conn', // saham AS, ETF, indeks dunia, valas, komoditas (Yahoo)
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
// Satuan asli aset Yahoo: IDX dalam rupiah, saham AS dalam dolar, indeks/valas/komoditas dalam poin.
const fxOf = (a) => (a && a.market === 'IDX' ? 1 / RATE : 1);
const ptFmt = (v) => { const x = Math.abs(v); return nf(v, x >= 1000 ? 2 : x >= 10 ? 2 : x >= 1 ? 4 : 5); };
// Label pasar singkat + kelas warna untuk tabel
function mktTag(a) {
  if (!a) return ['crypto', '?'];
  if (a.market === 'IDX') return ['idx', 'IDX'];
  if (a.market === 'US') return ['us', a.cat === 'ETF' ? 'ETF' : 'AS'];
  if (a.market === 'GLOBAL') return ['glb', a.cat === 'Valas' ? 'FX' : a.cat === 'Komoditas' ? 'KOM' : a.cat === 'Obligasi' ? 'OBL' : 'IDK'];
  if (a.market === 'KOMODITAS') return ['crypto', 'AU'];
  return ['crypto', 'CR'];
}
function moneyAsset(a, u, sign) {
  if (a && a.unit === 'pt') {
    const v = u !== undefined ? u : a.price;
    return (sign && v > 0 ? '+' : '') + ptFmt(v);
  }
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

/* ---------- RNG (hanya untuk proyeksi Monte Carlo di Lab, bukan harga) ---------- */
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
/* ---------- semesta aset multi-pasar (Kripto + Emas + 30 Saham IDX) ---------- */
const CRYPTO_SEEDS = [
  { id: 'BTC', name: 'Bitcoin', cat: 'Layer 1', market: 'CRYPTO', sym: 'BTCUSDT' },
  { id: 'ETH', name: 'Ethereum', cat: 'Layer 1', market: 'CRYPTO', sym: 'ETHUSDT' },
  { id: 'BNB', name: 'BNB', cat: 'Exchange', market: 'CRYPTO', sym: 'BNBUSDT' },
  { id: 'SOL', name: 'Solana', cat: 'Layer 1', market: 'CRYPTO', sym: 'SOLUSDT' },
  { id: 'XRP', name: 'XRP', cat: 'Pembayaran', market: 'CRYPTO', sym: 'XRPUSDT' },
  { id: 'DOGE', name: 'Dogecoin', cat: 'Meme', market: 'CRYPTO', sym: 'DOGEUSDT' },
  { id: 'ADA', name: 'Cardano', cat: 'Layer 1', market: 'CRYPTO', sym: 'ADAUSDT' },
  { id: 'AVAX', name: 'Avalanche', cat: 'Layer 1', market: 'CRYPTO', sym: 'AVAXUSDT' },
  { id: 'LINK', name: 'Chainlink', cat: 'Oracle', market: 'CRYPTO', sym: 'LINKUSDT' },
  { id: 'DOT', name: 'Polkadot', cat: 'Layer 1', market: 'CRYPTO', sym: 'DOTUSDT' },
  { id: 'XAU', name: 'Emas (per gram)', cat: 'Komoditas', market: 'KOMODITAS', sym: 'PAXGUSDT' },
];

const IDX_SEEDS = [
  { id: 'BBCA', name: 'Bank Central Asia', cat: 'Perbankan' },
  { id: 'BBRI', name: 'Bank Rakyat Indonesia', cat: 'Perbankan' },
  { id: 'BMRI', name: 'Bank Mandiri', cat: 'Perbankan' },
  { id: 'BBNI', name: 'Bank Negara Indonesia', cat: 'Perbankan' },
  { id: 'BRIS', name: 'Bank Syariah Indonesia', cat: 'Perbankan' },
  { id: 'TLKM', name: 'Telkom Indonesia', cat: 'Telekomunikasi' },
  { id: 'ISAT', name: 'Indosat Ooredoo', cat: 'Telekomunikasi' },
  { id: 'EXCL', name: 'XL Axiata', cat: 'Telekomunikasi' },
  { id: 'ASII', name: 'Astra International', cat: 'Otomotif & Industri' },
  { id: 'UNTR', name: 'United Tractors', cat: 'Alat Berat & Energi' },
  { id: 'ADRO', name: 'Alamtri Resources', cat: 'Energi' },
  { id: 'PTBA', name: 'Bukit Asam', cat: 'Energi' },
  { id: 'ITMG', name: 'Indo Tambangraya', cat: 'Energi' },
  { id: 'PGAS', name: 'Perusahaan Gas Negara', cat: 'Energi' },
  { id: 'MEDC', name: 'Medco Energi', cat: 'Energi' },
  { id: 'ANTM', name: 'Aneka Tambang', cat: 'Logam & Mineral' },
  { id: 'INCO', name: 'Vale Indonesia', cat: 'Logam & Mineral' },
  { id: 'MDKA', name: 'Merdeka Copper Gold', cat: 'Logam & Mineral' },
  { id: 'AMMN', name: 'Amman Mineral', cat: 'Logam & Mineral' },
  { id: 'BREN', name: 'Barito Renewables', cat: 'Energi Terbarukan' },
  { id: 'TPIA', name: 'Chandra Asri Pacific', cat: 'Petrokimia' },
  { id: 'ICBP', name: 'Indofood CBP', cat: 'Konsumer' },
  { id: 'INDF', name: 'Indofood Sukses Makmur', cat: 'Konsumer' },
  { id: 'UNVR', name: 'Unilever Indonesia', cat: 'Konsumer' },
  { id: 'KLBF', name: 'Kalbe Farma', cat: 'Kesehatan' },
  { id: 'CPIN', name: 'Charoen Pokphand', cat: 'Konsumer' },
  { id: 'GOTO', name: 'GoTo Gojek Tokopedia', cat: 'Teknologi' },
  { id: 'PGEO', name: 'Pertamina Geothermal', cat: 'Energi Terbarukan' },
  { id: 'SMGR', name: 'Semen Indonesia', cat: 'Bahan Bangunan' },
  { id: 'BSDE', name: 'Bumi Serpong Damai', cat: 'Properti' },
];

const ASSETS = [];
const A = {};
const BYSYM = {};

function initAsset(a) {
  a.k = a.id === 'XAU' ? 1 / 31.1035 : 1;
  a.src = a.src || (a.market === 'IDX' || a.market === 'US' || a.market === 'GLOBAL' ? 'yahoo' : 'binance');
  a.unit = a.unit || (a.market === 'IDX' ? 'IDR' : a.market === 'GLOBAL' ? 'pt' : 'USD');
  if (a.src === 'yahoo') {
    a.freq = '1d';
    if (a.market === 'IDX') a.sym = a.id + '.JK';
    // Belum ada angka sampai data asli dari Yahoo Finance masuk (tidak ada harga karangan)
    a.s = []; a.live = []; a.price = 0; a.priceIdr = 0; a.valIdr = 0;
    a.loaded = false;
  } else {
    a.freq = '1h';
    // Belum ada angka sampai data asli dari Binance masuk
    a.s = []; a.live = []; a.price = 0;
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
  return !!a.loaded && a.s && a.s.length > 1 && a.price > 0;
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
  if (a.src === 'yahoo') {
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

// Nilai transaksi nyata dalam USD: saham IDX = nilai transaksi hari terakhir (Yahoo),
// kripto = jumlah quote volume 24 jam terakhir (Binance). Dipakai untuk ukuran peta pasar.
const capNow = (a) => {
  if (!isReady(a)) return 0;
  if (a.market === 'GLOBAL') return 0;
  if (a.src === 'yahoo') return (a.valIdr || 0) * fxOf(a);
  return a.qv ? sum(a.qv.slice(-24)) : 0;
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
  if (a.src === 'yahoo' && a.fiboLevelsIdr) {
    const lvUsd = {}, f = fxOf(a);
    Object.keys(a.fiboLevelsIdr).forEach((k) => { lvUsd[k] = a.fiboLevelsIdr[k] * f; });
    return {
      swingHi: a.swingHiIdr * f,
      swingLo: a.swingLoIdr * f,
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
  // Candle harian asli dari data per jam Binance (high/low sungguhan, tanpa sumbu karangan)
  const bars = [];
  const n = a.s.length;
  for (let d = 59; d >= 0; d--) {
    const end = n - d * 24, start = Math.max(0, end - 24);
    if (end <= 0) continue;
    const c = a.s[end - 1], o = start > 0 ? a.s[start - 1] : a.s[start];
    const h = a.hi ? Math.max(...a.hi.slice(start, end)) : Math.max(...a.s.slice(start, end), o);
    const l = a.lo ? Math.min(...a.lo.slice(start, end)) : Math.min(...a.s.slice(start, end), o);
    bars.push({ o, h, l, c });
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

  const valUsd = a.qv ? sum(a.qv.slice(-24)) : 0;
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
  const cs = ASSETS.filter((a) => a.market === 'CRYPTO' && isReady(a));
  if (!cs.length) return 50;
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
  const list = TAPE_IDS.map((id) => A[id]).filter((a) => a && isReady(a));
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
  ok: false,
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
    const f = fxOf(a);
    a.price = a.priceIdr * f;
    a.s = a.barsRaw.map((b) => b[4] * f);
    a.op = a.barsRaw.map((b) => b[1] * f);
    a.hi = a.barsRaw.map((b) => b[2] * f);
    a.lo = a.barsRaw.map((b) => b[3] * f);
    a.live = a.s.slice(-30);
  });
}

// Memasukkan satu aset dari Yahoo (saham IDX, saham/ETF AS, indeks, valas, komoditas).
// Field *Idr menyimpan angka dalam satuan asli aset (rupiah untuk IDX, dolar/poin untuk lainnya).
function ingestIdxItem(d) {
  const market = d.market || 'IDX';
  let a = A[d.id];
  if (a && a.market !== market) {
    // kode sama dipakai pasar lain (mis. LINK kripto vs LINK saham): pakai id bersufiks
    d = { ...d, id: d.id + (market === 'IDX' ? '.JK' : market === 'US' ? '.US' : '.G') };
    a = A[d.id];
  }
  if (!a) {
    a = { id: d.id, name: d.name || d.id, cat: d.sector || market, market, sym: d.sym || (market === 'IDX' ? d.id + '.JK' : d.id), src: 'yahoo', unit: d.unit };
    initAsset(a);
  }
  if (d.unit) a.unit = d.unit;
  a.ccy = d.ccy || a.ccy;
  const f = fxOf(a);
  a.name = d.name || a.name;
  a.cat = d.sector || a.cat;
  a.priceIdr = d.price;
  a.price = d.price * f;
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
  a.op = a.barsRaw.map((b) => b[1] * f);
  a.hi = a.barsRaw.map((b) => b[2] * f);
  a.lo = a.barsRaw.map((b) => b[3] * f);
  a.s = a.barsRaw.map((b) => b[4] * f);
  a.qv = a.barsRaw.map((b) => (b[4] * b[5]) * f);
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
  const out = {}, q = ASSETS.filter((a) => a.src === 'binance');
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
  const st = ASSETS.filter((a) => a.src === 'binance').map((a) => a.sym.toLowerCase() + '@miniTicker').join('/');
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
    const sy = encodeURIComponent(JSON.stringify(ASSETS.filter((a) => a.src === 'binance').map((a) => a.sym)));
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
    NET.idx = 'err'; NET.errIdx = true;
    setTimeout(loadIDX, 60000);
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

/* ---------- pasar lengkap: global, kripto Binance, daftar IDX, pencarian ---------- */
async function loadGlobal() {
  NET.global = 'conn';
  try {
    const r = await fetch('/.netlify/functions/market?type=global');
    if (!r.ok) throw new Error(r.status);
    const j = await r.json();
    if (!j.items || !j.items.length) throw new Error('empty');
    j.items.forEach(ingestIdxItem);
    NET.global = 'live';
  } catch (e) {
    NET.global = 'err';
    setTimeout(loadGlobal, 90000);
  }
  if (LL.onDataUpdate) LL.onDataUpdate('global');
}

// Muat aset Yahoo apa pun (saham IDX/AS, ETF, indeks, valas, komoditas) lewat simbolnya
async function loadYahooOnDemand(sym, mkt) {
  const s = String(sym || '').trim().toUpperCase();
  if (!s) return null;
  const hit = ASSETS.find((a) => a.src === 'yahoo' && (a.sym === s || a.id === s) && a.loaded);
  if (hit) return hit;
  toast('Memuat ' + s + '…');
  try {
    const r = await fetch('/.netlify/functions/market?type=stock&sym=' + encodeURIComponent(s) + (mkt ? '&mkt=' + mkt : ''));
    if (!r.ok) throw new Error('tidak ditemukan');
    const j = await r.json();
    if (!j.item) throw new Error('data kosong');
    const a = ingestIdxItem(j.item);
    toast(a.id + ' dimuat · ' + moneyAsset(a), 'good');
    if (LL.onDataUpdate) LL.onDataUpdate('stock');
    return a;
  } catch (e) {
    toast('Gagal memuat ' + s + ' dari Yahoo Finance', 'bad');
    return null;
  }
}

// Muat koin Binance apa pun (pasangan USDT) lengkap dengan riwayat per jam 90 hari
async function loadCryptoOnDemand(base) {
  const b = String(base || '').trim().toUpperCase().replace(/USDT$/, '').replace(/[^A-Z0-9]/g, '');
  if (!b) return null;
  const sym = b + 'USDT';
  if (BYSYM[sym] && BYSYM[sym].loaded) return BYSYM[sym];
  let a = BYSYM[sym];
  if (!a) {
    const id = A[b] ? b + '.C' : b;
    a = { id, name: b, cat: 'Kripto', market: 'CRYPTO', sym, src: 'binance' };
    initAsset(a);
  }
  toast('Memuat ' + sym + ' dari Binance…');
  try {
    const o = await histOfCrypto(a);
    a.s = o.s; a.ts = o.ts; a.hi = o.hi; a.lo = o.lo; a.qv = o.qv; a.live = o.live;
    a.price = a.px = o.s[o.s.length - 1]; a.live[a.live.length - 1] = a.price; a.p = a.price; a.loaded = true;
    if (NET.ws) { try { const w = NET.ws; NET.ws = null; w.close(); } catch (e) {} }
    if (NET.crypto === 'live') openWS();
    toast(a.id + ' dimuat · ' + moneyAsset(a), 'good');
    if (LL.onDataUpdate) LL.onDataUpdate('stock');
    return a;
  } catch (e) {
    toast('Gagal memuat ' + sym + ': riwayat Binance tidak cukup atau koin tidak aktif', 'bad');
    return null;
  }
}

// Semua pasangan USDT aktif di Binance (harga & statistik 24 jam asli)
const STABLES = new Set(['USDC', 'FDUSD', 'TUSD', 'USDP', 'DAI', 'BUSD', 'EUR', 'EURI', 'AEUR', 'USDE', 'PYUSD', 'GBP', 'TRY', 'BRL', 'XUSD', 'USD1', 'BFUSD', 'RLUSD', 'U']);
const DIR = { crypto: null, cryptoAt: 0, idx: null, idxErr: false };
async function loadBinanceDirectory(force) {
  if (!force && DIR.crypto && Date.now() - DIR.cryptoAt < 60000) return DIR.crypto;
  const j = await bget('/api/v3/ticker/24hr');
  DIR.crypto = j.filter((x) => /USDT$/.test(x.symbol))
    .map((x) => ({ base: x.symbol.slice(0, -4), sym: x.symbol, price: +x.lastPrice, chg: +x.priceChangePercent / 100, hi: +x.highPrice, lo: +x.lowPrice, qv: +x.quoteVolume, n: +x.count }))
    .filter((x) => x.price > 0 && x.n > 0 && x.qv > 0 && !STABLES.has(x.base) && !/(UP|DOWN|BULL|BEAR)$/.test(x.base));
  DIR.cryptoAt = Date.now();
  return DIR.crypto;
}
async function loadIdxDirectory() {
  if (DIR.idx) return DIR.idx;
  const r = await fetch('/.netlify/functions/market?type=idxlist');
  if (!r.ok) { DIR.idxErr = true; throw new Error('daftar IDX tidak tersedia'); }
  const j = await r.json();
  DIR.idx = j.items || [];
  return DIR.idx;
}
async function searchYahoo(q) {
  const r = await fetch('/.netlify/functions/market?type=search&q=' + encodeURIComponent(q));
  if (!r.ok) throw new Error('pencarian gagal');
  return (await r.json()).items || [];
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
    MACRO.ok = true;
    const idrIt = j.items.find((x) => x.id === 'USDIDR');
    if (idrIt && idrIt.price > 10000 && idrIt.price < 30000) { RATE = Math.round(idrIt.price); rescaleIdxUsd(); }
    NET.macro = 'live';
  } catch (e) {
    // Tidak ada angka contoh: tampilkan status gagal dan coba lagi otomatis
    NET.macro = 'err';
    if (!MACRO.ok) MACRO.narrative = 'Data makro belum bisa dimuat dari Yahoo Finance. Mencoba lagi otomatis tiap menit.';
    setTimeout(loadMacro, 60000);
  }
  syncRailRegime();
  if (LL.onDataUpdate) LL.onDataUpdate('macro');
}

function syncRailRegime() {
  const el = $('#rail-regime'); if (!el) return;
  if (!MACRO.ok) { el.hidden = true; return; }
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
    NET.crypto = 'err'; NET.errCrypto = true;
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
  else parts.push('IDX gagal, coba lagi');
  if (NET.crypto === 'live') parts.push('Binance live');
  else if (NET.crypto === 'conn') parts.push('Binance…');
  else parts.push('Binance gagal, coba lagi');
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
  rng, gauss, sma, rsi, chg, dailyCloses, volDaily, capNow, computeTech, sentiment, sLabel,
  drawChart, drawCandles, spark, gauge, squarify, donut, flip, buildTape, updatePrices,
  goLive, loadIDX, loadMacro, loadNews, loadFng, loadStockOnDemand, loadGlobal, loadYahooOnDemand, loadCryptoOnDemand, loadBinanceDirectory, loadIdxDirectory, searchYahoo, DIR, mktTag, fxOf, ptFmt, pollCryptoPrices, bget, syncSrc, syncRailRegime,
  dlCSV, pushNote, agoH, agoD, agoN, fngLabel,
});
})();
