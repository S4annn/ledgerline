(function () {
'use strict';
const LL = window.LL;
const {
  $, $$, store, nf, pct, cls, clamp, sum, avg, num, esc, toast, vh, tile,
  getRate, getCur, toUsd, money, moneyAsset, compact, compactIdr, axisMoney, inVal, rp,
  NET, MACRO, NEWS, ASSETS, A, isReady,
  sma, rsi, chg, dailyCloses, volDaily, capNow, computeTech, sentiment, sLabel,
  drawChart, drawCandles, spark, gauge, squarify, updatePrices,
  loadStockOnDemand, loadMacro, loadNews, bget, pushNote, agoH, agoD, agoN, fngLabel, mktTag } = LL;

/* ==========================================================================
   1. PASAR MULTI-ASET (Saham IDX + Kripto + Emas)
   ========================================================================== */
const TF_CRYPTO = [['LIVE', 'Live', 120], ['24J', '24 J', 24], ['7H', '7 H', 168], ['30H', '30 H', 720], ['90H', '90 H', 2160]];
const TF_IDX = [['7H', '7 H', 7], ['30H', '30 H', 22], ['90H', '90 H', 65]];
const CG_CRYPTO = { '24J': [1, 24], '7H': [4, 42], '30H': [12, 60], '90H': [36, 60] };

const S = {
  sel: 'BBCA',
  boardTab: 'mix', // 'mix' | 'idx' | 'crypto'
  heatTab: 'IDX',  // 'IDX' | 'CRYPTO'
  market: 'Semua', // 'Semua' | 'IDX' | 'CRYPTO' | 'KOMODITAS'
  tf: '30H',
  ct: 'candle',
  ma: true,
  rsi: false,
  fibo: true,
  nmark: true,
  q: '',
  cat: 'Semua',
  sort: 'cap',
  dir: -1,
  watch: false,
};

let W = store.get('watch', ['BBCA', 'BBRI', 'TLKM', 'BTC', 'ETH']);
let AL = store.get('alerts', []);
let pasarBuilt = false;
let tickN = 0;

const BOARD_SETS = {
  mix: ['BBCA', 'BBRI', 'TLKM', 'BTC', 'ETH', 'XAU'],
  idx: ['BBCA', 'BBRI', 'BMRI', 'TLKM', 'ASII', 'ADRO'],
  crypto: ['BTC', 'ETH', 'SOL', 'BNB', 'XRP', 'XAU'],
};

function briefLines() {
  const idx = ASSETS.filter((a) => a.market === 'IDX' && isReady(a));
  const cr = ASSETS.filter((a) => a.market === 'CRYPTO' && isReady(a));
  if (!idx.length && !cr.length) return ['<span class="sub">Menunggu data harga asli dari Yahoo Finance dan Binance…</span>'];
  const mIdx = avg(idx.map((a) => chg(a, 1)));
  const mCr = avg(cr.map((a) => chg(a, 1)));
  const topIdx = [...idx].sort((a, b) => chg(b, 1) - chg(a, 1))[0];
  const lowIdx = [...idx].sort((a, b) => chg(a, 1) - chg(b, 1))[0];
  const topCr = [...cr].sort((a, b) => chg(b, 1) - chg(a, 1))[0];
  const reg = MACRO.regimes[MACRO.tf] || MACRO.regimes.weekly;
  const gpCount = idx.filter((a) => computeTech(a).fiboZone === 'Golden Pocket').length;
  const L = [];
  if (!MACRO.ok) L.push(`<span class="sub">${esc(MACRO.narrative)}</span>`);
  else L.push(`<b>Regime makro ${reg.regime}</b> (skor ${reg.score}/100 · risiko ${reg.riskLevel.toLowerCase()}). Rekomendasi eksposur modal saat ini <b>${reg.exposure}%</b>. <a href="#risiko" style="text-decoration:underline">Lihat detail makro →</a>`);
  if (topIdx && lowIdx) {
    L.push(`Saham IDX rata-rata <span class="num ${cls(mIdx)}">${pct(mIdx)}</span> harian. Penggerak terkuat <b>${topIdx.id}</b> (<span class="num ${cls(chg(topIdx, 1))}">${pct(chg(topIdx, 1))}</span>), terlemah <b>${lowIdx.id}</b> (<span class="num ${cls(chg(lowIdx, 1))}">${pct(chg(lowIdx, 1))}</span>).`);
  }
  if (topCr) {
    L.push(`Kripto rata-rata <span class="num ${cls(mCr)}">${pct(mCr)}</span> (24 jam), dipimpin <b>${topCr.id}</b> (<span class="num ${cls(chg(topCr, 1))}">${pct(chg(topCr, 1))}</span>). Emas <span class="num ${cls(chg(A.XAU, 7))}">${pct(chg(A.XAU, 7))}</span> dalam 7 hari.`);
  }
  L.push(`Terdeteksi <b>${gpCount} saham IDX</b> berada di zona <b>Golden Pocket</b> Fibonacci (50%–61,8%). <a href="#scanner" style="text-decoration:underline">Buka Fibo Scanner →</a>`);
  return L;
}

function getSeriesForDetail(a) {
  if (a.src === 'yahoo') {
    const tf = TF_IDX.find((t) => t[0] === S.tf) || TF_IDX[1];
    return a.s.slice(-tf[2]);
  }
  const tf = TF_CRYPTO.find((t) => t[0] === S.tf) || TF_CRYPTO[2];
  return S.tf === 'LIVE' ? a.live.slice() : a.s.slice(-tf[2]);
}

function makeCandlesForDetail(a) {
  if (a.src === 'yahoo') {
    const tf = TF_IDX.find((t) => t[0] === S.tf) || TF_IDX[1];
    const n = Math.min(tf[2], a.s.length);
    const start = a.s.length - n;
    const out = [];
    for (let i = start; i < a.s.length; i++) {
      const c = a.s[i];
      const o = a.op ? a.op[i] : (i > 0 ? a.s[i - 1] : c);
      const h = a.hi ? a.hi[i] : Math.max(o, c);
      const l = a.lo ? a.lo[i] : Math.min(o, c);
      const v = a.qv ? a.qv[i] : 0;
      out.push({ o, h, l, c, v, ts: a.ts ? a.ts[i] : 0 });
    }
    return out;
  }
  const [g, cnt] = CG_CRYPTO[S.tf] || CG_CRYPTO['7H'];
  const s = a.s, n = s.length, out = [];
  for (let k = cnt - 1; k >= 0; k--) {
    const end = n - k * g, start = Math.max(0, end - g), grp = s.slice(start, end);
    if (!grp.length) continue;
    const open = s[start - 1] !== undefined ? s[start - 1] : grp[0], close = grp[grp.length - 1];
    if (a.hi) {
      out.push({ o: open, h: Math.max(...a.hi.slice(start, end)), l: Math.min(...a.lo.slice(start, end)), c: close, v: sum(a.qv.slice(start, end)) });
    } else {
      out.push({ o: open, h: Math.max(open, ...grp), l: Math.min(open, ...grp), c: close, v: 0 });
    }
  }
  return out;
}

function xlDetail(a, i, n) {
  const k = n - 1 - i;
  if (a.src === 'yahoo') {
    if (a.ts && a.ts.length) {
      const idx = a.ts.length - n + i;
      if (idx >= 0 && a.ts[idx]) {
        const dt = new Date(a.ts[idx]);
        return dt.toLocaleDateString('id-ID', { day: '2-digit', month: 'short' });
      }
    }
    return agoD(k);
  }
  if (S.tf === 'LIVE') return k === 0 ? 'sekarang' : '−' + Math.round(k * 1.5) + ' d';
  return agoH(k);
}

function newsMarkersFor(a, nPoints) {
  if (!S.nmark || !NEWS.items.length) return [];
  const related = NEWS.items.filter((x) => x.g && x.g.includes(a.id)).slice(0, 5);
  if (!related.length) return [];
  const now = Date.now();
  const spanMs = a.src === 'yahoo'
    ? nPoints * 1.45 * 86400000
    : (S.tf === 'LIVE' ? 180000 : nPoints * 3600000);
  const out = [];
  related.forEach((x) => {
    const age = Math.max(0, now - x.d);
    if (age > spanMs) return;
    const i = clamp(Math.round((1 - age / spanMs) * (nPoints - 1)), 0, nPoints - 1);
    out.push({ i, t: x.t, st: x.st });
  });
  return out;
}

function renderPasar(force) {
  if (pasarBuilt && !force) { fillAllPasar(); return; }
  pasarBuilt = true;
  const boardIds = BOARD_SETS[S.boardTab] || BOARD_SETS.mix;
  const cats = ['Semua', ...new Set(ASSETS.filter((a) => isReady(a) && (S.market === 'Semua' || a.market === S.market)).map((a) => a.cat))];

  $('#v-pasar').innerHTML = `${vh('Terminal', 'pasar', 'multi-aset', 'Pantau 30+ saham IDX, kripto live Binance, dan emas dalam satu papan cetak. Dilengkapi overlay Fibonacci, penanda berita di grafik, dan integrasi langsung ke Lab Backtest.')}
  <div class="top2">
    <div class="board">
      <div class="bhead">
        <span>PAPAN HARGA</span>
        <span class="btabs">
          <button class="${S.boardTab === 'mix' ? 'on' : ''}" data-act="btab" data-v="mix">Campuran</button>
          <button class="${S.boardTab === 'idx' ? 'on' : ''}" data-act="btab" data-v="idx">Saham IDX</button>
          <button class="${S.boardTab === 'crypto' ? 'on' : ''}" data-act="btab" data-v="crypto">Kripto</button>
        </span>
        <span class="bstat">● LIVE</span>
      </div>
      ${boardIds.map((id) => {
        const a = A[id]; if (!a) return '';
        return `<button class="brow" data-act="sel" data-id="${id}"><span class="bsym">${id}<small>${mktTag(a)[1]}</small></span><span class="bpx" data-flip="${id}"></span><span class="bch num" data-c24="${id}"></span></button>`;
      }).join('')}
    </div>
    <div>
      <div class="sh"><h3>Ringkasan &amp; Regime</h3><span class="sub">otomatis dari data pasar &amp; makro</span></div>
      <div class="briefbox"><div id="brief"></div><div class="gaugebox" id="gaugebox"></div></div>
    </div>
  </div>

  <div class="sec">
    <div class="sh">
      <h3>Peta pasar harian</h3>
      <div class="row">
        <div class="seg"><button class="${S.heatTab === 'IDX' ? 'on' : ''}" data-act="htab" data-v="IDX">Saham IDX</button><button class="${S.heatTab === 'CRYPTO' ? 'on' : ''}" data-act="htab" data-v="CRYPTO">Kripto</button></div>
        <span class="sub hide-s">luas ≈ akar nilai transaksi · warna = perubahan harian</span>
      </div>
    </div>
    <div class="tmap" id="heat"></div>
  </div>

  <div class="sec">
    <div class="sh">
      <h3>Daftar aset</h3>
      <form class="row" data-form="idx-lookup" style="max-width:300px">
        <input type="text" id="idx-code" placeholder="Muat kode IDX lain (mis. BUMI)" maxlength="6" style="text-transform:uppercase">
        <button class="btn sm primary">Muat</button>
      </form>
    </div>
    <div class="split">
      <div>
        <div class="tools">
          <input type="search" id="q" placeholder="Cari ticker / nama" aria-label="Cari aset" value="${esc(S.q)}">
          <button class="chip ${S.watch ? 'on' : ''}" data-act="watchonly">★ Pantauan</button>
          ${['Semua', 'IDX', 'US', 'CRYPTO', 'GLOBAL', 'KOMODITAS'].map((m) => `<button class="chip ${S.market === m ? 'on' : ''}" data-act="mkt" data-v="${m}">${{ IDX: 'Saham IDX', US: 'Saham AS & ETF', CRYPTO: 'Kripto', GLOBAL: 'Indeks, Valas & Komoditas', KOMODITAS: 'Emas' }[m] || 'Semua'}</button>`).join('')}
          <a class="chip" href="#semua">Semua pasar →</a>
        </div>
        <div class="tools" id="cat-bar">
          ${cats.slice(0, 12).map((c) => `<button class="chip ${S.cat === c ? 'on' : ''}" data-act="cat" data-v="${esc(c)}">${esc(c)}</button>`).join('')}
        </div>
        <div class="scroll"><table id="tbl"></table></div>
      </div>
      <aside class="panel" id="detail"></aside>
    </div>
  </div>`;
  fillAllPasar();
}

function fillAllPasar() {
  fillBrief();
  fillHeat();
  fillTable();
  fillDetail();
  updatePrices();
}

function fillBrief() {
  if (!$('#brief')) return;
  const reg = MACRO.regimes[MACRO.tf] || MACRO.regimes.weekly;
  $('#brief').innerHTML = briefLines().map((t) => `<p>${t}</p>`).join('');
  $('#gaugebox').innerHTML = !MACRO.ok ? '<p class="sub" style="text-align:center">Skor makro menunggu data Yahoo Finance…</p>' + (NET.fng ? `<div class="fng">Fear &amp; Greed Kripto: <b class="num">${NET.fng.v} · ${esc(fngLabel(NET.fng.l))}</b></div>` : '') :
    gauge(reg.score) +
    `<div class="gv">${reg.score} · ${reg.regime}</div><div class="sub" style="text-align:center">skor risiko makro</div>` +
    (NET.fng ? `<div class="fng">Fear &amp; Greed Kripto: <b class="num">${NET.fng.v} · ${esc(fngLabel(NET.fng.l))}</b></div>` : '');
}

function fillHeat() {
  const el = $('#heat'); if (!el) return;
  const list = ASSETS.filter((a) => isReady(a) && (S.heatTab === 'IDX' ? a.market === 'IDX' : a.market === 'CRYPTO') && capNow(a) > 0);
  const cs = list.map((a) => ({ a, v: Math.sqrt(capNow(a)), cap: capNow(a) })).sort((x, y) => y.v - x.v);
  const cw = el.clientWidth || 900, H = cw < 640 ? 78 : 34;
  el.style.height = Math.round((cw * H) / 100) + 'px';
  el.innerHTML = squarify(cs, 0, 0, 100, H).map((r) => {
    const a = r.it.a, c = chg(a, 1), k = clamp(Math.abs(c) * 1100 + 14, 14, 65);
    const pw = (r.w * cw) / 100, ph = (r.h * cw) / 100;
    const ready = isReady(a);
    return `<button class="tm" data-act="sel" data-id="${a.id}" style="left:${r.x}%;top:${(r.y / H) * 100}%;width:${r.w}%;height:${(r.h / H) * 100}%;background:color-mix(in srgb,var(${c >= 0 ? '--up' : '--down'}) ${ready ? k : 12}%,var(--surface))"><b>${a.id}</b>${pw > 62 && ph > 42 ? `<span class="num">${ready ? pct(c, 1) : '…'}</span>` : ''}${pw > 140 && ph > 82 ? `<small>${compact(r.it.cap)}</small>` : ''}</button>`;
  }).join('');
}

function rowsList() {
  const key = {
    cap: (a) => capNow(a),
    price: (a) => a.price,
    c24: (a) => chg(a, 1),
    c7: (a) => chg(a, 7),
    score: (a) => computeTech(a).setupScore,
  }[S.sort] || ((a) => capNow(a));
  const ql = S.q.toLowerCase().trim();
  return ASSETS.filter((a) => isReady(a) &&
    (S.market === 'Semua' || a.market === S.market) &&
    (S.cat === 'Semua' || a.cat === S.cat) &&
    (!S.watch || W.includes(a.id)) &&
    (!ql || (a.id + ' ' + a.name + ' ' + a.cat).toLowerCase().includes(ql))
  ).sort((x, y) => (key(x) - key(y)) * S.dir);
}

function fillTable() {
  const t = $('#tbl'); if (!t) return;
  const arr = (s) => (S.sort === s ? (S.dir < 0 ? ' ▾' : ' ▴') : '');
  const l = rowsList();
  t.innerHTML = `<thead><tr><th></th><th>Aset</th><th class="r" data-act="sort" data-v="price">Harga${arr('price')}</th><th class="r" data-act="sort" data-v="c24">1 H${arr('c24')}</th><th class="r hide-s" data-act="sort" data-v="c7">7 H${arr('c7')}</th><th class="r hide-s" data-act="sort" data-v="score">Setup${arr('score')}</th><th class="hide-s">Tren</th></tr></thead><tbody>` +
    (l.length ? l.map((a) => {
      const tech = computeTech(a);
      const spData = a.src === 'yahoo' ? a.s.slice(-20) : a.s.slice(-168).filter((_, i) => i % 4 === 0);
      const scCls = tech.setupScore >= 70 ? 'up' : tech.setupScore <= 40 ? 'down' : '';
      return `<tr data-act="sel" data-id="${a.id}" class="${S.sel === a.id ? 'sel' : ''}">
        <td><button class="star ${W.includes(a.id) ? 'on' : ''}" data-act="star" data-id="${a.id}" aria-label="Pantau ${a.id}">★</button></td>
        <td class="asym">${a.id}<span class="mktag ${mktTag(a)[0]}">${mktTag(a)[1]}</span><small>${esc(a.name)}</small></td>
        <td class="r num" data-p="${a.id}"></td>
        <td class="r num" data-c24="${a.id}"></td>
        <td class="r num hide-s" data-c7="${a.id}"></td>
        <td class="r num hide-s ${scCls}"><b>${tech.setupScore}</b><div class="sub" style="font-size:.62rem">${esc(tech.fiboZone)}</div></td>
        <td class="hide-s">${spark(spData)}</td>
      </tr>`;
    }).join('') : `<tr><td colspan="7" class="sub">Tidak ada aset yang cocok. Untuk emiten BEI di luar daftar, ketik kode 4 huruf di kotak "Muat kode IDX lain" di atas.</td></tr>`) + '</tbody>';
  updatePrices();
}

function statsHTML(a) {
  const d = getSeriesForDetail(a), hi = Math.max(...d), lo = Math.min(...d), tech = computeTech(a);
  return `<div><span>Tertinggi periode</span><b>${moneyAsset(a, hi)}</b></div>
    <div><span>Terendah periode</span><b>${moneyAsset(a, lo)}</b></div>
    <div><span>RSI 14 · ATR</span><b>${nf(tech.rsi14, 1)} · ${nf(tech.atrPct, 1)}%</b></div>
    <div><span>7 hari</span><b class="${cls(chg(a, 7))}">${pct(chg(a, 7))}</b></div>
    <div><span>30 hari</span><b class="${cls(chg(a, 30))}">${pct(chg(a, 30))}</b></div>
    <div><span>${a.src === 'yahoo' ? 'Nilai transaksi' : 'Nilai transaksi 24j'}</span><b>${a.market === 'IDX' ? compactIdr(a.valIdr || 0) : (capNow(a) ? compact(capNow(a)) : '—')}</b></div>`;
}

function bookReal(a) {
  const b = NET.crypto === 'live' && NET.book[a.id];
  if (!b || Date.now() - b.t > 20000) return null;
  const N = 6, mid = a.price, asks = [], bids = []; let ca = 0, cb = 0;
  b.asks.slice(0, N).forEach(([p, q]) => { ca += q; asks.push({ p, q, c: ca }); });
  b.bids.slice(0, N).forEach(([p, q]) => { cb += q; bids.push({ p, q, c: cb }); });
  if (!asks.length || !bids.length) return null;
  const mx = Math.max(ca, cb), d = mid > 10000 ? 4 : mid > 500 ? 2 : mid > 5 ? 1 : 0, gap = (asks[0].p - bids[0].p) / mid;
  const row = (r, s) => `<tr class="${s}"><td class="num">${money(r.p)}</td><td class="r num">${nf(r.q, d)}</td><td class="bk"><i style="width:${((r.c / mx) * 100).toFixed(0)}%"></i></td></tr>`;
  return `<table class="book"><tbody>${asks.slice().reverse().map((r) => row(r, 'a')).join('')}<tr class="mid"><td colspan="3" class="num">${money(mid)} <span class="sub">spread ${nf(gap * 100, 3)}%</span></td></tr>${bids.map((r) => row(r, 'b')).join('')}</tbody></table>`;
}

function fiboBoxHTML(a, tech) {
  const lv = tech.fiboLevels;
  const order = ['0%', '23.6%', '38.2%', '50%', '61.8%', '78.6%', '100%'];
  return `<div class="fibo-detail" style="margin-top:6px;border-top:0;padding-top:0">${order.map((k) => {
    const gold = k === '50%' || k === '61.8%';
    return `<div class="fibo-lv ${gold ? 'hi' : ''}"><span>Fibo ${k}</span><b class="num">${moneyAsset(a, lv[k])}</b></div>`;
  }).join('')}</div>` +
  (tech.candles.length ? `<div class="badges" style="margin-top:8px">${tech.candles.map((c) => `<span class="badge ${c.bias}">${esc(c.name)}</span>`).join('')}</div>` : '<p class="sub" style="margin-top:6px">Belum ada pola candlestick ekstrem pada bar terakhir.</p>');
}

function fillDetail() {
  const d = $('#detail'); if (!d) return;
  let a = A[S.sel] || ASSETS[0];
  if (!isReady(a)) { const r = ASSETS.find(isReady); if (r) a = r; }
  S.sel = a.id;
  if (!isReady(a)) { d.innerHTML = `<p class="sub" style="padding:16px">${NET.idx === 'err' && NET.crypto === 'err' ? 'Data harga belum bisa dimuat. Mencoba lagi otomatis tiap menit.' : 'Memuat harga asli…'}</p>`; return; }
  const tfs = a.src === 'yahoo' ? TF_IDX : TF_CRYPTO;
  if (!tfs.some((t) => t[0] === S.tf)) S.tf = a.src === 'yahoo' ? '30H' : '7H';
  const tech = computeTech(a);
  const scBadge = tech.setupScore >= 70 ? 'bull' : tech.setupScore <= 40 ? 'bear' : 'gold';

  d.innerHTML = `<div class="dh">
      <div>
        <div class="sym">${a.id}<span>${esc(a.name)}</span></div>
        <div class="sub">${{ IDX: 'Bursa Efek Indonesia (IDX)', US: 'Bursa AS (NYSE/Nasdaq) · harga dolar AS', GLOBAL: 'Pasar global · Yahoo Finance', CRYPTO: 'Binance · pasangan USDT', KOMODITAS: 'Token emas PAXG · Binance' }[a.market] || a.market} · ${esc(a.cat)}</div>
        <div class="big num" data-p="${a.id}"></div>
        <div class="row" style="flex-wrap:wrap;gap:6px">
          <span class="pill" data-c24="${a.id}"></span>
          <span class="badge ${scBadge}">Setup ${tech.setupScore}/100</span>
          <span class="badge ${tech.fiboZone === 'Golden Pocket' ? 'gold' : ''}">${esc(tech.fiboZone)}</span>
          <a class="badge" href="#emiten?id=${a.id}">Baca analisis →</a>
        </div>
      </div>
      <button class="star ${W.includes(a.id) ? 'on' : ''}" data-act="star" data-id="${a.id}" aria-label="Pantau">★</button>
    </div>
    <div class="opts2">
      <div class="seg">${tfs.map((t) => `<button class="${S.tf === t[0] ? 'on' : ''}" data-act="tf" data-v="${t[0]}">${t[1]}</button>`).join('')}</div>
      <div class="seg"><button class="${S.ct === 'line' ? 'on' : ''}" data-act="ct" data-v="line">Garis</button><button class="${S.ct === 'candle' ? 'on' : ''}" data-act="ct" data-v="candle">Candle</button></div>
    </div>
    <div class="chartbox" id="chart"></div>
    <div class="tgl">
      <label><input type="checkbox" data-act="ind" data-v="ma" ${S.ma ? 'checked' : ''}> MA 20</label>
      <label><input type="checkbox" data-act="ind" data-v="rsi" ${S.rsi ? 'checked' : ''}> RSI 14</label>
      <label><input type="checkbox" data-act="ind" data-v="fibo" ${S.fibo ? 'checked' : ''}> Level Fibo</label>
      <label><input type="checkbox" data-act="ind" data-v="nmark" ${S.nmark ? 'checked' : ''}> Penanda Berita</label>
    </div>
    <div class="chartbox" id="rsi" ${S.rsi ? '' : 'hidden'}></div>
    <div class="row" style="margin-top:10px;flex-wrap:wrap">
      <button class="btn sm primary" data-act="jump-bt" data-id="${a.id}">Uji Backtest →</button>
      <button class="btn sm" data-act="jump-sim" data-id="${a.id}">Simulasikan Order →</button>
      <button class="btn sm ghost" data-act="jump-calc-pos" data-id="${a.id}">Hitung Posisi</button>
    </div>
    <div class="stats" id="stats">${statsHTML(a)}</div>
    ${a.market === 'IDX'
      ? `<div class="sh2"><span>Level Fibonacci &amp; Sinyal Candle</span><span class="sub">Pivot: ${esc(tech.latestPivot)}</span></div><div id="book">${fiboBoxHTML(a, tech)}</div>`
      : `<div class="sh2"><span>Buku order</span><span class="sub" id="booksub">${NET.crypto === 'live' ? 'Binance · langsung' : 'belum terhubung'}</span></div><div id="book">${bookReal(a) || '<p class="sub">Menghubungkan ke buku order Binance…</p>'}</div>`}
    <div class="sh2"><span>Berita &amp; Sentimen ${a.id}</span><span class="sub">otomatis</span></div>
    <ul class="list anews" id="a-news"></ul>
    <div class="sh2"><span>Alert harga</span></div>
    <form class="row" data-form="alert"><input type="number" id="al-t" step="any" value="${inVal(a.price * 1.05)}" aria-label="Harga target"><button class="btn primary">Pasang</button></form>
    <ul class="list" id="al-list"></ul>
    <button class="btn sm ghost" id="al-notif" data-act="notif" hidden style="margin-top:6px">Aktifkan notifikasi browser</button>`;
  updatePrices();
  drawDetail(true);
  fillAlerts();
  fillAssetNews();
}

function drawDetail(force) {
  const a = A[S.sel], ch = $('#chart'); if (!a || !ch) return;
  const data = getSeriesForDetail(a), col = data[data.length - 1] >= data[0] ? '--up' : '--down';
  const tech = computeTech(a);
  const fibo = S.fibo ? tech.fiboLevels : null;
  if (force || !ch.matches(':hover')) {
    if (S.ct === 'candle' && S.tf !== 'LIVE') {
      const cs = makeCandlesForDetail(a);
      drawCandles(ch, cs, {
        yfmt: a.unit === 'pt' ? LL.ptFmt : axisMoney,
        tfmt: (v) => moneyAsset(a, v),
        xl: (i, n) => a.src === 'yahoo' ? xlDetail(a, i, n) : agoH((n - 1 - i) * (CG_CRYPTO[S.tf] ? CG_CRYPTO[S.tf][0] : 4)),
        fibo,
        label: 'Candlestick ' + a.name,
      });
    } else {
      const ser = [{ name: a.id, data, c: col, area: true }];
      if (S.ma && data.length > 20) ser.push({ name: 'MA20', data: sma(data, 20), c: '--warn', w: 1.5, dot: false });
      drawChart(ch, ser, {
        h: 250,
        yfmt: a.unit === 'pt' ? LL.ptFmt : axisMoney,
        tfmt: (v) => moneyAsset(a, v),
        xl: (i, n) => xlDetail(a, i, n),
        fibo,
        markers: newsMarkersFor(a, data.length),
        label: 'Grafik harga ' + a.name,
      });
    }
  }
  const r = $('#rsi');
  if (S.rsi && r && (force || !r.matches(':hover'))) {
    drawChart(r, [{ name: 'RSI', data: rsi(data), c: '--accent', dot: false, w: 1.6 }], {
      h: 105, min: 0, max: 100, refs: [30, 70], yfmt: (v) => nf(v, 0), tfmt: (v) => nf(v, 1),
      xl: (i, n) => xlDetail(a, i, n), label: 'RSI 14',
    });
  }
}

function fillAlerts() {
  const u = $('#al-list'); if (!u) return;
  const nb = $('#al-notif'); if (nb) nb.hidden = !('Notification' in window) || Notification.permission !== 'default';
  u.innerHTML = AL.length ? AL.map((x, i) => `<li class="${x.done ? 'done' : ''}"><span><b>${x.id}</b> ${x.dir === 'above' ? 'naik ke' : 'turun ke'} <span class="num">${money(x.t)}</span>${x.done ? ' · tercapai' : ''}</span><button class="btn sm ghost" data-act="al-del" data-i="${i}">Hapus</button></li>`).join('') : '<li class="sub">Belum ada alert aktif.</li>';
}

function checkAlerts() {
  let ch = false;
  AL.forEach((x) => {
    if (x.done || !A[x.id] || !isReady(A[x.id])) return;
    const p = A[x.id].price;
    if ((x.dir === 'above' && p >= x.t) || (x.dir === 'below' && p <= x.t)) {
      x.done = true; ch = true;
      toast(`${x.id} menyentuh ${money(x.t)}`, 'good');
      pushNote(`${x.id} menyentuh ${money(x.t)}`);
    }
  });
  if (ch) { store.set('alerts', AL); fillAlerts(); }
}

function fillAssetNews() {
  const ul = $('#a-news'); if (!ul) return;
  const a = A[S.sel]; if (!a) return;
  const l = NEWS.items.filter((x) => x.g && x.g.includes(a.id)).slice(0, 4);
  ul.innerHTML = l.length
    ? l.map((x) => `<li><a href="${esc(x.u)}" target="_blank" rel="noopener noreferrer"><b>${esc(x.t)}</b><span class="sub">${esc(x.s)} · ${agoN(x.d)} · <span class="${x.st === 'Positif' ? 'up' : x.st === 'Negatif' ? 'down' : ''}">${x.st} ${x.sc}%</span></span></a></li>`).join('')
    : `<li class="sub">${NEWS.items.length ? 'Belum ada berita terbaru yang menyebut ' + a.id + '.' : NEWS.err ? 'Feed berita membutuhkan deployment Netlify / server lokal.' : 'Memuat berita…'}</li>`;
}

async function pollBook() {
  if (NET.crypto !== 'live' || document.hidden || LL.getCurView() !== 'pasar') return;
  const a = A[S.sel]; if (!a || a.src === 'yahoo') return;
  try {
    const d = await bget('/api/v3/depth?symbol=' + a.sym + '&limit=10'), k = a.k;
    NET.book[a.id] = { t: Date.now(), asks: d.asks.map(([p, q]) => [+p * k, +q / k]), bids: d.bids.map(([p, q]) => [+p * k, +q / k]) };
    const b = $('#book'); if (b && S.sel === a.id) b.innerHTML = bookReal(a) || '';
  } catch (e) {}
}

function tickPasar(n) {
  tickN = n;
  if (A[S.sel] && A[S.sel].src !== 'yahoo') drawDetail(false);
  if (n % 4 === 0 && $('#stats')) $('#stats').innerHTML = statsHTML(A[S.sel]);
  if (n % 8 === 0) fillHeat();
  if (n % 12 === 0) fillBrief();
}

/* ==========================================================================
   2. MANAJEMEN RISIKO MAKRO (#risiko — melampaui Arastock /risk)
   ========================================================================== */
let riskBuilt = false;
const RDN = store.get('rdn', { cash: 0, used: 0, syncPf: false });

function renderRisiko(force) {
  if (riskBuilt && !force) { fillRisiko(); return; }
  riskBuilt = true;
  $('#v-risiko').innerHTML = `${vh('Manajemen', 'risiko', 'makro', 'Pantau 10 indikator makro global &amp; lokal untuk membaca regime pasar, rekomendasi eksposur modal, dan cek langsung apakah portofoliomu sudah aman atau overexposed.')}
  <div class="row" style="margin-top:18px;justify-content:space-between;flex-wrap:wrap">
    <div class="seg" id="rtabs">
      <button class="${MACRO.tf === 'daily' ? 'on' : ''}" data-act="rtf" data-v="daily">Harian</button>
      <button class="${MACRO.tf === 'weekly' ? 'on' : ''}" data-act="rtf" data-v="weekly">Mingguan</button>
      <button class="${MACRO.tf === 'monthly' ? 'on' : ''}" data-act="rtf" data-v="monthly">Bulanan</button>
    </div>
    <button class="btn sm ghost" data-act="macro-reload">Segarkan indikator makro</button>
  </div>
  <div class="regime-hero" id="risk-hero"></div>
  <details class="why sec" id="risk-why"><summary>Kenapa skornya segini? Lihat rincian perhitungan</summary><div id="risk-why-body"></div></details>
  <div class="sec">
    <div class="sh">
      <h3>Mesin Alokasi Modal (RDN) &amp; Cek Portofolio</h3>
      <button class="btn sm ${RDN.syncPf ? 'primary' : ''}" data-act="rdn-sync">${RDN.syncPf ? '✓ Tersinkron dari Portofolio' : 'Sinkronkan dari Portofolio Kamu'}</button>
    </div>
    <div class="grid2">
      <div class="panel">
        <div class="form">
          <label class="f"><span class="fl">Total Dana Investasi / RDN (Rp)</span><input type="number" id="rdn-tot" value="${Math.round(RDN.cash + RDN.used) || ''}" placeholder="mis. 50000000" step="1000000" min="0"></label>
          <label class="f"><span class="fl">Modal Terpakai di Aset Berisiko (Rp)</span><input type="number" id="rdn-used" value="${Math.round(RDN.used) || ''}" placeholder="mis. 20000000" step="1000000" min="0"></label>
        </div>
        <p class="sub" style="margin-top:10px">Aset berisiko mencakup saham IDX dan kripto. Emas &amp; kas RDN dihitung sebagai penyangga defensif.</p>
      </div>
      <div id="rdn-out"></div>
    </div>
  </div>
  <div class="sec">
    <div class="sh"><h3>Indikator Makro Global &amp; Lokal</h3><span class="sub" id="macro-at"></span></div>
    <div class="mgrid" id="macro-cards"></div>
  </div>`;
  fillRisiko();
}

function fmtMacroPx(it) {
  if (it.unit === 'Rp') return 'Rp' + nf(it.price, 0);
  if (it.unit === '$') return '$' + nf(it.price, it.price >= 1000 ? 0 : 2);
  if (it.unit === '%') return nf(it.price, 2) + '%';
  return nf(it.price, it.price >= 1000 ? 1 : 2);
}

// Rumus yang sama dengan scoreRegime() di netlify/functions/market.js, dipakai
// bila server belum mengirim rincian (dihitung dari data makro asli yang sama).
const MACRO_W = { IHSG: [1, 1.5], SPX: [1, 1.2], VIX: [-1, 1.4], USDIDR: [-1, 1.3], DXY: [-1, 1.0], US10Y: [-1, 0.9], OIL: [0.2, 0.5], GOLD: [0.1, 0.4], IXIC: [1, 1.0], BTC: [0.8, 0.8] };
function regimeParts(reg) {
  if (reg && reg.parts && reg.parts.length) return reg.parts;
  const f = MACRO.tf === 'daily' ? 'c1d' : MACRO.tf === 'monthly' ? 'c21d' : 'c5d';
  let tw = 0; const raw = [];
  MACRO.items.forEach((it) => {
    const wd = MACRO_W[it.id]; if (!wd) return;
    const ch = it[f] || 0; let c = clamp(ch * 18, -1, 1) * wd[0];
    if (it.id === 'VIX' && it.price > 25) c -= 0.45; else if (it.id === 'VIX' && it.price > 20) c -= 0.2;
    if (it.id === 'IHSG') c += it.aboveMa20 ? 0.25 : -0.35;
    raw.push({ id: it.id, chg: ch, c: c * wd[1] }); tw += wd[1];
  });
  return raw.map((r) => ({ id: r.id, chg: r.chg, pts: +((r.c / (tw || 1)) * 48).toFixed(1) }));
}
const WHY_NOTE = {
  IHSG: 'naik = positif; bonus bila di atas MA20, penalti bila di bawah',
  SPX: 'naik = selera risiko global membaik', IXIC: 'naik = selera risiko teknologi membaik',
  VIX: 'naik = ketakutan naik (negatif); penalti tambahan di atas 20 dan 25',
  USDIDR: 'rupiah melemah = negatif untuk IHSG', DXY: 'dolar menguat = tekanan ke pasar berkembang',
  US10Y: 'imbal hasil naik = biaya modal naik (negatif)', OIL: 'pengaruh kecil, positif untuk emiten energi',
  GOLD: 'pengaruh kecil', BTC: 'naik = selera risiko spekulatif membaik',
};
function fillRiskWhy(reg) {
  const el = $('#risk-why-body'); if (!el) return;
  const parts = regimeParts(reg).slice().sort((a, b) => Math.abs(b.pts) - Math.abs(a.pts));
  const tot = sum(parts.map((p) => p.pts));
  const it = (id) => MACRO.items.find((x) => x.id === id) || { name: id };
  const mx = Math.max(1, ...parts.map((p) => Math.abs(p.pts)));
  const lbl = MACRO.tf === 'daily' ? '1 hari' : MACRO.tf === 'monthly' ? '1 bulan' : '1 minggu';
  el.innerHTML = `<p class="sub" style="margin:10px 0">Skor dimulai dari <b>50</b> (netral). Tiap indikator menambah atau mengurangi poin sesuai perubahan ${lbl} dan arah dampaknya ke saham. Perubahan sekitar 5,5% sudah dihitung maksimal, lalu hasilnya dibatasi 5 sampai 95.</p>
  <div class="scroll"><table class="whyt"><thead><tr><th>Indikator</th><th class="r">Perubahan ${lbl}</th><th>Dampak ke skor</th><th class="r">Poin</th><th class="hide-s">Cara dibaca</th></tr></thead><tbody>
  ${parts.map((p) => `<tr><td><b>${esc(p.id)}</b><div class="sub">${esc(it(p.id).name || '')}</div></td><td class="r num ${cls(p.chg)}">${pct(p.chg, 2)}</td>
    <td><span class="wbar"><i class="${p.pts >= 0 ? 'pos' : 'neg'}" style="width:${(Math.abs(p.pts) / mx * 50).toFixed(1)}%"></i></span></td>
    <td class="r num ${cls(p.pts)}">${p.pts >= 0 ? '+' : '−'}${nf(Math.abs(p.pts), 1)}</td><td class="hide-s sub">${esc(WHY_NOTE[p.id] || '')}</td></tr>`).join('')}
  </tbody><tfoot><tr><td colspan="3"><b>50 + total poin</b> (dibatasi 5–95)</td><td class="r num"><b>${nf(clamp(Math.round(50 + tot), 5, 95), 0)}</b></td><td class="hide-s"></td></tr></tfoot></table></div>
  <div class="sh" style="margin-top:16px"><h3 style="font-size:1rem">Dari skor ke eksposur</h3></div>
  <div class="scroll"><table class="whyt"><thead><tr><th>Skor</th><th>Regime</th><th>Risiko</th><th class="r">Eksposur maks.</th></tr></thead><tbody>
  ${[[75, 95, 'Bull', 'Rendah', 80], [68, 74, 'Bull', 'Rendah', 65], [62, 67, 'Bull', 'Moderat', 65], [48, 61, 'Transisi', 'Moderat', 45], [38, 47, 'Transisi', 'Tinggi', 25], [32, 37, 'Bear', 'Tinggi', 25], [28, 31, 'Bear', 'Tinggi', 15], [20, 27, 'Bear', 'Ekstrem', 15], [5, 19, 'Bear', 'Ekstrem', 5]]
    .map(([a, b, r, k, e]) => `<tr class="${reg.score >= a && reg.score <= b ? 'sel' : ''}"><td class="num">${a}–${b}</td><td>${r}</td><td>${k}</td><td class="r num">${e}%</td></tr>`).join('')}
  </tbody></table></div>
  <p class="sub" style="margin-top:8px">Baris yang disorot adalah posisi skor saat ini. Ini aturan sederhana untuk membatasi risiko, bukan ramalan arah pasar.</p>`;
}

function fillRisiko() {
  if (!$('#risk-hero')) return;
  $$('#rtabs button').forEach((b) => b.classList.toggle('on', b.dataset.v === MACRO.tf));
  if (!MACRO.ok) {
    $('#risk-hero').innerHTML = `<div><div class="sub">SISTEM KEPUTUSAN MAKRO</div><p style="margin-top:10px">${esc(MACRO.narrative)}</p><button class="btn sm" data-act="macro-reload">Coba muat ulang</button></div>`;
    ['#risk-why-body', '#rdn-out', '#macro-cards'].forEach((q) => { const e = $(q); if (e) e.innerHTML = ''; });
    const w = $('#risk-why'); if (w) w.hidden = true;
    const at = $('#macro-at'); if (at) at.textContent = NET.macro === 'err' ? 'Gagal memuat, mencoba lagi tiap menit' : 'Memuat…';
    return;
  }
  { const w = $('#risk-why'); if (w) w.hidden = false; }
  const reg = MACRO.regimes[MACRO.tf] || MACRO.regimes.weekly;
  const regCls = reg.regime === 'Bull' ? 'up' : reg.regime === 'Bear' ? 'down' : 'warn';
  const riskCls = reg.riskLevel === 'Rendah' ? 'up' : reg.riskLevel === 'Ekstrem' || reg.riskLevel === 'Tinggi' ? 'down' : 'warn';

  $('#risk-hero').innerHTML = `
    <div>
      <div class="sub">SISTEM KEPUTUSAN MAKRO (${MACRO.tf === 'daily' ? 'HARIAN' : MACRO.tf === 'weekly' ? 'MINGGUAN' : 'BULANAN'})</div>
      <div class="res" style="margin-top:8px">
        ${tile('Skor Pasar', reg.score + ' / 100', regCls)}
        ${tile('Regime Pasar', reg.regime, regCls)}
        ${tile('Level Risiko Global', reg.riskLevel, riskCls)}
        ${tile('Rekomendasi Eksposur', reg.exposure + '%', regCls)}
      </div>
      <div class="expbar"><i style="width:${reg.exposure}%"></i></div>
      <div class="sub">Batas eksposur aset berisiko yang disarankan: <b>${reg.exposure}%</b> · Kas/defensif: <b>${100 - reg.exposure}%</b></div>
    </div>
    <div>
      <div class="gaugebox" style="max-width:210px;margin:0 auto">${gauge(reg.score)}<div class="gv ${regCls}">${reg.regime} · Risiko ${reg.riskLevel}</div></div>
      <div class="insight" style="margin-top:10px">${esc(MACRO.narrative)}</div>
    </div>`;

  fillRiskWhy(reg);

  // Mesin Alokasi Modal
  if (RDN.syncPf && LL.getPfExposure) {
    const pf = LL.getPfExposure();
    const tot = Math.max(pf.totalIdr, 1);
    $('#rdn-tot').value = Math.round(tot);
    $('#rdn-used').value = Math.round(pf.riskyIdr);
  }
  if (!(num('rdn-tot') > 0)) { $('#rdn-out').innerHTML = '<div class="panel"><p class="sub" style="margin:0">Isi total dana dan modal yang sudah dipakai di aset berisiko, atau tekan Sinkronkan dari Portofolio, untuk melihat apakah eksposurmu sesuai batas regime saat ini.</p></div>'; } else {
  const tot = Math.max(1, num('rdn-tot') || 1);
  const used = clamp(num('rdn-used'), 0, tot);
  const curExp = (used / tot) * 100;
  const maxAllowed = (tot * reg.exposure) / 100;
  const over = curExp > reg.exposure + 2;
  const diff = used - maxAllowed;

  $('#rdn-out').innerHTML = `
    <div class="banner-risk ${over ? 'over' : 'safe'}" style="margin-top:0">
      <div>
        <div class="sub">STATUS EKSPOSUR KAMU</div>
        <h3 class="${over ? 'down' : 'up'}" style="margin-top:4px">${over ? 'OVEREXPOSED · KURANGI RISIKO' : 'AMAN · SESUAI REGIME PASAR'}</h3>
        <p style="margin:6px 0 0;font-size:.88rem">Eksposur saat ini <b class="num">${nf(curExp, 1)}%</b> (${rp(used)}) dibanding batas disarankan <b class="num">${reg.exposure}%</b> (${rp(maxAllowed)}).</p>
        <p class="sub" style="margin:4px 0 0">${over ? `Disarankan mengurangi/mengamankan sekitar <b>${rp(diff)}</b> ke kas/emas.` : `Masih tersedia ruang beli aman hingga <b>${rp(Math.max(0, -diff))}</b> secara bertahap.`}</p>
      </div>
      <button class="btn sm primary" data-act="jump-pf">Buka Rebalancing →</button>
    </div>`;
  }

  // Macro cards
  const chField = MACRO.tf === 'daily' ? 'c1d' : MACRO.tf === 'weekly' ? 'c5d' : 'c21d';
  $('#macro-at').textContent = MACRO.at ? `Diperbarui ${agoN(MACRO.at)} · sumber: Yahoo Finance` : (NET.macro === 'err' ? 'Gagal memuat, mencoba lagi tiap menit' : 'Memuat…');
  $('#macro-cards').innerHTML = MACRO.items.map((it) => {
    const c = it[chField] || 0;
    return `<div class="mcard">
      <div class="mcard-top">
        <span class="mcard-sym">${it.id}</span>
        <span class="badge">${esc(it.cat)}</span>
      </div>
      <div class="sub">${esc(it.name)}</div>
      <div class="mcard-top" style="margin-top:4px">
        <span class="mcard-px num">${fmtMacroPx(it)}</span>
        <span class="pill ${cls(c)}">${pct(c)}</span>
      </div>
      <div class="mcard-top" style="margin-top:4px">
        <span class="sub">${it.aboveMa20 ? '▲ Di atas MA20' : '▼ Di bawah MA20'}</span>
        ${spark(it.spark || [], 74, 22)}
      </div>
    </div>`;
  }).join('');
}

/* ==========================================================================
   3. FIBO SCANNER & PERINGKAT SAHAM (#scanner — melampaui /fibo + /rank)
   ========================================================================== */
const SC = {
  tab: 'fibo',       // 'fibo' | 'rank'
  market: 'IDX',     // 'IDX' | 'CRYPTO' | 'Semua'
  zone: 'Semua',
  candle: 'Semua',
  sort: 'score',
  q: '',
  open: {},          // expanded fibo details by ticker
  rankPeriod: 'd30', // 'd7' | 'd30' | 'd90'
  rankMode: 'mix',   // 'mix' | 'gainer' | 'active' | 'consist'
};
const FIBO_ZONES = ['Semua', 'Breakout', 'Pullback Dangkal', 'Koreksi Sehat', 'Equilibrium', 'Golden Pocket', 'Diskon Dalam', 'Zona Bottom', 'Breakdown'];
const CANDLE_SIGS = ['Semua', 'Hammer', 'Bullish Engulfing', 'Marubozu Bullish', 'Doji', 'Inside Bar', 'Shooting Star', 'Bearish Engulfing', 'Marubozu Bearish'];
let scanBuilt = false;

function renderScanner(force) {
  if (scanBuilt && !force) { fillScanner(); return; }
  scanBuilt = true;
  $('#v-scanner').innerHTML = `${vh('Fibo Scanner', '&amp; Peringkat', '', 'Saring zona retracement Fibonacci, pola candlestick, skor setup teknikal, dan konsistensi penggerak lintas saham IDX &amp; kripto — lalu langsung uji di Lab Backtest.')}
  <div class="row" style="margin-top:18px;justify-content:space-between;flex-wrap:wrap">
    <div class="seg" id="sctabs">
      <button class="${SC.tab === 'fibo' ? 'on' : ''}" data-act="sctab" data-v="fibo">Fibo &amp; Setup Scanner</button>
      <button class="${SC.tab === 'rank' ? 'on' : ''}" data-act="sctab" data-v="rank">Peringkat &amp; Konsistensi</button>
    </div>
    <div class="seg" id="scmkt">
      <button class="${SC.market === 'IDX' ? 'on' : ''}" data-act="scmkt" data-v="IDX">Saham IDX</button>
      <button class="${SC.market === 'US' ? 'on' : ''}" data-act="scmkt" data-v="US">Saham AS &amp; ETF</button>
      <button class="${SC.market === 'CRYPTO' ? 'on' : ''}" data-act="scmkt" data-v="CRYPTO">Kripto</button>
      <button class="${SC.market === 'Semua' ? 'on' : ''}" data-act="scmkt" data-v="Semua">Semua</button>
    </div>
  </div>
  <div id="sc-fibo" class="sec"></div>
  <div id="sc-rank" class="sec" hidden></div>`;
  fillScanner();
}

function scanPool() {
  return ASSETS.filter(isReady).filter((a) => SC.market === 'Semua' ? a.market !== 'KOMODITAS' && a.market !== 'GLOBAL' : a.market === SC.market)
    .map((a) => ({ a, t: computeTech(a) }));
}

function fillScanner() {
  if (!$('#sc-fibo')) return;
  $$('#sctabs button').forEach((b) => b.classList.toggle('on', b.dataset.v === SC.tab));
  $$('#scmkt button').forEach((b) => b.classList.toggle('on', b.dataset.v === SC.market));
  $('#sc-fibo').hidden = SC.tab !== 'fibo';
  $('#sc-rank').hidden = SC.tab !== 'rank';
  if (SC.tab === 'fibo') fillFiboScanner();
  else fillRankView();
}

function fillFiboScanner() {
  const all = scanPool();
  const gpN = all.filter((x) => x.t.fiboZone === 'Golden Pocket').length;
  const boN = all.filter((x) => x.t.fiboZone === 'Breakout').length;
  const hiN = all.filter((x) => x.t.setupScore >= 70).length;

  const ql = SC.q.toLowerCase().trim();
  const filtered = all.filter((x) =>
    (SC.zone === 'Semua' || x.t.fiboZone === SC.zone) &&
    (SC.candle === 'Semua' || x.t.candles.some((c) => c.name === SC.candle)) &&
    (!ql || (x.a.id + ' ' + x.a.name + ' ' + x.a.cat).toLowerCase().includes(ql))
  ).sort((x, y) => {
    if (SC.sort === 'val') return y.t.valUsd - x.t.valUsd;
    if (SC.sort === 'c1d') return chg(y.a, 1) - chg(x.a, 1);
    if (SC.sort === 'rsi') return x.t.rsi14 - y.t.rsi14;
    return y.t.setupScore - x.t.setupScore;
  });

  const activeFocus = document.activeElement && document.activeElement.id === 'sc-q';
  $('#sc-fibo').innerHTML = `
    <div class="ledger" style="margin-bottom:18px">
      <div><div class="k">Aset Dipindai</div><div class="v num">${all.length}</div></div>
      <div><div class="k">Setup Kuat (≥70)</div><div class="v num up">${hiN}</div></div>
      <div><div class="k">Zona Golden Pocket</div><div class="v num warn">${gpN}</div></div>
      <div><div class="k">Zona Breakout</div><div class="v num up">${boN}</div></div>
    </div>
    <div class="tools">
      <input type="search" id="sc-q" placeholder="Cari ticker / sektor" value="${esc(SC.q)}">
      <div class="seg">
        <button class="${SC.sort === 'score' ? 'on' : ''}" data-act="scsort" data-v="score">Skor Setup</button>
        <button class="${SC.sort === 'val' ? 'on' : ''}" data-act="scsort" data-v="val">Nilai Transaksi</button>
        <button class="${SC.sort === 'c1d' ? 'on' : ''}" data-act="scsort" data-v="c1d">1 H %</button>
        <button class="${SC.sort === 'rsi' ? 'on' : ''}" data-act="scsort" data-v="rsi">RSI Rendah</button>
      </div>
    </div>
    <div class="tools">${FIBO_ZONES.map((z) => `<button class="chip ${SC.zone === z ? 'on' : ''}" data-act="sczone" data-v="${esc(z)}">${esc(z)}</button>`).join('')}</div>
    <div class="tools"><span class="sub">Sinyal Candle:</span> ${CANDLE_SIGS.map((c) => `<button class="chip ${SC.candle === c ? 'on' : ''}" data-act="sccandle" data-v="${esc(c)}">${esc(c)}</button>`).join('')}</div>
    <div class="scan-list">
      ${filtered.length ? filtered.map(({ a, t }) => {
        const posPct = clamp(t.fiboPos * 100, 0, 100);
        const scCls = t.setupScore >= 70 ? 'bull' : t.setupScore <= 40 ? 'bear' : 'gold';
        const isOpen = !!SC.open[a.id];
        return `<div class="scard">
          <div class="scard-main">
            <div>
              <div class="asym">${a.id}<span class="mktag ${mktTag(a)[0]}">${mktTag(a)[1]}</span><small>${esc(a.name)} · ${esc(a.cat)}</small></div>
              <div class="row" style="margin-top:4px;gap:8px"><b class="num">${moneyAsset(a)}</b><span class="num ${cls(chg(a, 1))}">${pct(chg(a, 1))}</span></div>
            </div>
            <div class="fbar-wrap">
              <div class="row" style="justify-content:space-between;font-size:.74rem">
                <b class="${t.fiboZone === 'Golden Pocket' ? 'warn' : t.fiboZone === 'Breakout' ? 'up' : ''}">${esc(t.fiboZone)}</b>
                <span class="sub num">RSI ${nf(t.rsi14, 0)} · ATR ${nf(t.atrPct, 1)}%</span>
              </div>
              <div class="fbar" title="Posisi harga dalam rentang Swing Low (0%) hingga Swing High (100%). Area kuning = Golden Pocket"><div class="gp"></div><div class="fdot" style="left:${posPct.toFixed(1)}%"></div></div>
              <div class="badges">${t.candles.length ? t.candles.map((c) => `<span class="badge ${c.bias}">${esc(c.name)}</span>`).join('') : '<span class="sub">Tidak ada pola candle ekstrem</span>'}</div>
            </div>
            <div>
              <div class="row" style="gap:8px"><span class="badge ${scCls}">Setup ${t.setupScore}/100</span></div>
              <div class="sub num" style="margin-top:5px">Val: ${a.market === 'IDX' ? compactIdr(a.valIdr || 0) : compact(t.valUsd)}</div>
            </div>
            <div class="row" style="flex-wrap:wrap;justify-content:flex-end">
              <button class="btn sm ghost" data-act="sc-det" data-id="${a.id}">${isOpen ? 'Tutup Fibo' : 'Detail Fibo'}</button>
              <button class="btn sm" data-act="sel-jump" data-id="${a.id}">Chart</button>
              <button class="btn sm primary" data-act="jump-bt" data-id="${a.id}">Backtest →</button>
            </div>
          </div>
          ${isOpen ? `<div class="fibo-detail">
            ${['0%', '23.6%', '38.2%', '50%', '61.8%', '78.6%', '100%'].map((k) => `<div class="fibo-lv ${k === '50%' || k === '61.8%' ? 'hi' : ''}"><span>Fibo ${k}</span><b class="num">${moneyAsset(a, t.fiboLevels[k])}</b></div>`).join('')}
            <div class="fibo-lv"><span>Swing High / Low</span><b class="num">${moneyAsset(a, t.swingHi)} / ${moneyAsset(a, t.swingLo)}</b></div>
          </div>` : ''}
        </div>`;
      }).join('') : '<p class="sub">Tidak ada aset yang memenuhi kombinasi filter Fibo &amp; candlestick ini.</p>'}
    </div>`;
  if (activeFocus) { const inp = $('#sc-q'); if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); } }
}

function fillRankView() {
  const list = scanPool().map(({ a, t }) => {
    const r = (t.rank && t.rank[SC.rankPeriod]) || { upDays: 0, bigUp: 0, activeDays: 0, ret: chg(a, 30), winRate: 0.5 };
    const valScore = Math.log10(Math.max(1, t.valUsd));
    const mix = r.ret * 100 + r.bigUp * 4 + r.winRate * 25 + valScore * 2;
    return { a, t, r, mix };
  }).sort((x, y) => {
    if (SC.rankMode === 'gainer') return y.r.ret - x.r.ret;
    if (SC.rankMode === 'active') return y.t.valUsd - x.t.valUsd;
    if (SC.rankMode === 'consist') return (y.r.winRate - x.r.winRate) || (y.r.bigUp - x.r.bigUp);
    return y.mix - x.mix;
  });

  const top3 = list.slice(0, 3);
  $('#sc-rank').innerHTML = `
    <div class="tools" style="justify-content:space-between">
      <div class="seg">
        <button class="${SC.rankPeriod === 'd7' ? 'on' : ''}" data-act="rkper" data-v="d7">7 Hari</button>
        <button class="${SC.rankPeriod === 'd30' ? 'on' : ''}" data-act="rkper" data-v="d30">30 Hari</button>
        <button class="${SC.rankPeriod === 'd90' ? 'on' : ''}" data-act="rkper" data-v="d90">90 Hari</button>
      </div>
      <div class="seg">
        <button class="${SC.rankMode === 'mix' ? 'on' : ''}" data-act="rkmode" data-v="mix">Gabungan</button>
        <button class="${SC.rankMode === 'gainer' ? 'on' : ''}" data-act="rkmode" data-v="gainer">Top Gainer</button>
        <button class="${SC.rankMode === 'active' ? 'on' : ''}" data-act="rkmode" data-v="active">Paling Aktif</button>
        <button class="${SC.rankMode === 'consist' ? 'on' : ''}" data-act="rkmode" data-v="consist">Konsistensi</button>
      </div>
    </div>
    <div class="podium">
      ${top3.map((x, i) => `<div class="pod p${i + 1}">
        <span class="pod-rk">#${i + 1}</span>
        <div class="asym" style="font-size:1.35rem">${x.a.id}<small>${esc(x.a.name)}</small></div>
        <div class="row" style="margin-top:8px;justify-content:space-between">
          <b class="num">${moneyAsset(x.a)}</b>
          <span class="pill ${cls(x.r.ret)}">${pct(x.r.ret)}</span>
        </div>
        <div class="sub num" style="margin-top:6px">Hari hijau: ${nf(x.r.winRate * 100, 0)}% · Lonjakan ≥2%: ${x.r.bigUp}× · Setup ${x.t.setupScore}</div>
        <div class="row" style="margin-top:10px"><button class="btn sm" data-act="sel-jump" data-id="${x.a.id}">Detail</button><button class="btn sm primary" data-act="jump-bt" data-id="${x.a.id}">Backtest →</button></div>
      </div>`).join('')}
    </div>
    <div class="scroll">
      <table>
        <thead><tr><th>#</th><th>Aset</th><th class="r">Harga</th><th class="r">Return</th><th class="r">Hari Hijau</th><th class="r hide-s">Lonjakan ≥2%</th><th class="r hide-s">Nilai Transaksi</th><th class="hide-s">Zona Fibo</th><th></th></tr></thead>
        <tbody>${list.map((x, i) => `<tr>
          <td class="num">${i + 1}</td>
          <td class="asym">${x.a.id}<small>${esc(x.a.name)}</small></td>
          <td class="r num">${moneyAsset(x.a)}</td>
          <td class="r num ${cls(x.r.ret)}"><b>${pct(x.r.ret)}</b></td>
          <td class="r num">${nf(x.r.winRate * 100, 0)}% (${x.r.upDays})</td>
          <td class="r num hide-s">${x.r.bigUp}×</td>
          <td class="r num hide-s">${x.a.market === 'IDX' ? compactIdr(x.a.valIdr || 0) : compact(x.t.valUsd)}</td>
          <td class="hide-s"><span class="badge ${x.t.fiboZone === 'Golden Pocket' ? 'gold' : ''}">${esc(x.t.fiboZone)}</span></td>
          <td class="r"><button class="btn sm ghost" data-act="sel-jump" data-id="${x.a.id}">Buka</button></td>
        </tr>`).join('')}</tbody>
      </table>
    </div>`;
}

/* ==========================================================================
   4. BERITA & ANALISA SENTIMEN (#berita — menyamai & melampaui Arastock /)
   ========================================================================== */
const ACTIONS = ['Semua', 'Dividen', 'Akuisisi', 'Right Issue', 'Buyback', 'Akumulasi', 'Laba & Kinerja', 'Makro & BI', 'ETF & Institusi'];
let newsBuilt = false;

function renderBerita() {
  if (!newsBuilt) {
    newsBuilt = true;
    $('#v-berita').innerHTML = `${vh('Berita', '&amp; Sentimen', '', 'Agregasi berita pasar saham Indonesia (IDX) &amp; kripto dengan penilaian sentimen otomatis, deteksi aksi korporasi, dan peta panas sentimen per ticker.')}
    <div class="sec" style="margin-top:18px">
      <div class="sh"><h3>Peta Sentimen Berita</h3><span class="sub">luas = frekuensi berita · warna = polaritas sentimen · klik untuk menyaring</span></div>
      <div class="tmap" id="sent-map"></div>
    </div>
    <div class="grid2 sec">
      <div><div class="sh"><h3>Sentimen 7 Hari</h3><span class="sub">klik hari untuk menyaring</span></div><div class="days7" id="n-days"></div>
        <p class="sub" id="n-days-note" style="margin-top:8px"></p></div>
      <div><div class="sh"><h3>Topik Trending</h3><span class="sub">kata yang paling sering muncul di judul</span></div><div class="nwbar" id="n-topics"></div></div>
    </div>
    <div class="sec">
      <div class="sh"><h3>Aliran Berita &amp; Aksi Korporasi</h3><span class="sub" id="n-count"></span></div>
      <p class="sub" style="margin:6px 0 10px">Arsip per topik: ${[['dividen', 'Dividen'], ['buyback', 'Buyback'], ['right-issue', 'Right Issue'], ['akuisisi', 'Akuisisi'], ['backdoor-listing', 'Backdoor'], ['ipo', 'IPO'], ['suspensi-arb', 'Suspensi & ARB'], ['laba-kinerja', 'Laba & Kinerja'], ['rups', 'RUPS']].map(([sl, n]) => `<a class="chip" href="/topik/${sl}">${esc(n)}</a>`).join(' ')} <a class="chip" href="/topik">Semua topik →</a></p>
      <div class="nwbar" id="n-mkt"></div>
      <div class="nwbar" id="n-act"></div>
      <div class="nwbar" id="n-ctl"></div>
      <div id="n-list"></div>
      <p class="sub" id="n-foot" style="margin-top:12px"></p>
    </div>`;
  }
  fillNews();
  loadNews();
}

function fillSentMap() {
  const el = $('#sent-map'); if (!el) return;
  const sm = NEWS.sentimentMap || [];
  if (!sm.length) {
    el.style.height = 'auto';
    el.innerHTML = `<p class="sub">${NEWS.loading ? 'Menganalisis sentimen berita…' : 'Belum ada data peta sentimen berita.'}</p>`;
    return;
  }
  const items = sm.map((x) => ({ x, v: x.count + 0.5 }));
  const cw = el.clientWidth || 900, H = cw < 640 ? 74 : 28;
  el.style.height = Math.round((cw * H) / 100) + 'px';
  el.innerHTML = squarify(items, 0, 0, 100, H).map((r) => {
    const it = r.it.x;
    const col = it.polarity === 'Positif' ? '--up' : it.polarity === 'Negatif' ? '--down' : '--muted';
    const intensity = clamp(Math.abs(it.score - 50) * 1.6 + 18, 18, 62);
    const pw = (r.w * cw) / 100, ph = (r.h * cw) / 100;
    const sel = NEWS.coin === it.id ? 'outline:2px solid var(--ink);outline-offset:-2px;' : '';
    return `<button class="tm" data-act="ncoin" data-v="${esc(it.id)}" style="${sel}left:${r.x}%;top:${(r.y / H) * 100}%;width:${r.w}%;height:${(r.h / H) * 100}%;background:color-mix(in srgb,var(${col}) ${intensity}%,var(--surface))"><b>${esc(it.id)}</b>${pw > 66 && ph > 40 ? `<span class="num">${it.polarity} ${it.score}%</span>` : ''}${pw > 110 && ph > 70 ? `<small>${it.count} berita</small>` : ''}</button>`;
  }).join('');
}

const STOP = new Set(('yang dan di ke dari untuk dengan pada ini itu akan dalam atau juga tak tidak bisa jadi saat hari usai jelang soal masih sudah lagi kata para lebih bagi oleh per hingga karena makin agar ada apa begini simak cek berikut terbaru hari ini rp us as the a an of to in on for and is are be with by at from as its it this that after amid over into new why how what will has have says say week year data sebut ungkap https http www com html saham pasar harga market kripto crypto news').split(' '));
const dayKey = (t) => { const d = new Date(t); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); };
function fillDays7() {
  const el = $('#n-days'); if (!el) return;
  const days = []; const now = new Date(); now.setHours(0, 0, 0, 0);
  for (let i = 6; i >= 0; i--) { const d = new Date(now.getTime() - i * 86400000); days.push({ k: dayKey(d), d, n: 0, s: 0, pos: 0, neg: 0 }); }
  const byK = Object.fromEntries(days.map((d) => [d.k, d]));
  NEWS.items.forEach((x) => { const e = byK[dayKey(x.d)]; if (!e) return; e.n++; e.s += x.sc || 50; if (x.st === 'Positif') e.pos++; else if (x.st === 'Negatif') e.neg++; });
  const hari = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
  el.innerHTML = days.map((e) => {
    const av = e.n ? Math.round(e.s / e.n) : null;
    const col = av == null ? '--line' : av >= 56 ? '--up' : av <= 44 ? '--down' : '--muted';
    const inten = av == null ? 30 : clamp(Math.abs(av - 50) * 1.8 + 22, 22, 70);
    return `<button class="d7 ${NEWS.day === e.k ? 'on' : ''}" data-act="nday" data-v="${e.k}" ${e.n ? '' : 'disabled'} style="background:color-mix(in srgb,var(${col}) ${inten}%,var(--surface))" title="${e.n} berita · ${e.pos} positif · ${e.neg} negatif">
      <span class="sub">${hari[e.d.getDay()]} ${e.d.getDate()}</span><b class="num">${av == null ? '—' : av + '%'}</b><span class="sub">${e.n} berita</span></button>`;
  }).join('');
  const kept = NEWS.items.length ? Math.ceil((Date.now() - NEWS.items[NEWS.items.length - 1].d) / 86400000) : 0;
  $('#n-days-note').textContent = `Warna = rata-rata skor sentimen hari itu (hijau positif, merah negatif). Judul disimpan di browser ini sampai 7 hari, jadi riwayatnya makin lengkap kalau halaman sering dibuka${kept ? ` (saat ini ${Math.min(7, kept)} hari)` : ''}.`;
}
function fillTopics() {
  const el = $('#n-topics'); if (!el) return;
  const cut = Date.now() - 3 * 86400000, cnt = {};
  NEWS.items.filter((x) => x.d > cut).forEach((x) => {
    const seen = new Set();
    (x.g || []).forEach((g) => seen.add(g.toLowerCase()));
    x.t.toLowerCase().replace(/[^a-z0-9à-ÿ\s-]/g, ' ').split(/\s+/).forEach((w) => { if (w.length >= 4 && !STOP.has(w) && !/^\d+$/.test(w)) seen.add(w); });
    seen.forEach((w) => { cnt[w] = (cnt[w] || 0) + 1; });
  });
  const top = Object.entries(cnt).filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1]).slice(0, 16);
  el.innerHTML = top.length ? top.map(([w, n]) => `<button class="chip ${NEWS.q.toLowerCase() === w.toLowerCase() ? 'on' : ''}" data-act="ntopic" data-v="${esc(w)}">#${esc(w)} <span class="sub">${n}</span></button>`).join('')
    : `<p class="sub">${NEWS.loading ? 'Menghitung topik…' : 'Belum cukup judul untuk menghitung topik.'}</p>`;
}

function fillNews() {
  if (!$('#n-list')) return;
  fillSentMap();
  fillDays7();
  fillTopics();
  const act = document.activeElement && document.activeElement.id === 'nq';
  $('#n-mkt').innerHTML =
    ['Semua', 'IDX', 'CRYPTO'].map((m) => `<button class="chip ${NEWS.market === m ? 'on' : ''}" data-act="nmkt" data-v="${m}">${m === 'IDX' ? 'Saham IDX' : m === 'CRYPTO' ? 'Kripto' : 'Semua Pasar'}</button>`).join('') +
    ' <span class="sub" style="padding:4px 4px">· Sentimen:</span> ' +
    ['Semua', 'Positif', 'Netral', 'Negatif'].map((s) => `<button class="chip ${NEWS.sent === s ? 'on' : ''}" data-act="nsent" data-v="${s}">${s}</button>`).join('') +
    (NEWS.coin !== 'Semua' ? ` <button class="chip on" data-act="ncoin" data-v="Semua">Ticker: ${esc(NEWS.coin)} ✕</button>` : '') +
    (NEWS.day ? ` <button class="chip on" data-act="nday" data-v="${NEWS.day}">Hari: ${esc(NEWS.day.split('-').reverse().slice(0, 2).join('/'))} ✕</button>` : '');

  $('#n-act').innerHTML = ACTIONS.map((a) => `<button class="chip ${NEWS.action === a ? 'on' : ''}" data-act="nact" data-v="${esc(a)}">${esc(a)}</button>`).join('');

  const srcs = ['Semua', ...NEWS.srcs];
  $('#n-ctl').innerHTML =
    `<input id="nq" type="search" placeholder="Cari judul berita atau kode emiten…" value="${esc(NEWS.q)}" aria-label="Cari berita">` +
    srcs.map((c) => `<button class="chip ${NEWS.src === c ? 'on' : ''}" data-act="nsrc" data-v="${esc(c)}">${esc(c)}</button>`).join('') +
    `<button class="chip" data-act="nreload">${NEWS.loading ? 'Memuat…' : 'Segarkan'}</button>`;

  const q = NEWS.q.toLowerCase().trim();
  const l = NEWS.items.filter((x) =>
    (NEWS.market === 'Semua' || x.m === NEWS.market) &&
    (NEWS.sent === 'Semua' || x.st === NEWS.sent) &&
    (NEWS.action === 'Semua' || (x.act && x.act.includes(NEWS.action))) &&
    (NEWS.coin === 'Semua' || (x.g && x.g.includes(NEWS.coin)) || (NEWS.coin === 'MAKRO' && x.act && x.act.includes('Makro & BI'))) &&
    (NEWS.src === 'Semua' || x.s === NEWS.src) &&
    (!NEWS.day || dayKey(x.d) === NEWS.day) &&
    (!q || x.t.toLowerCase().includes(q) || (x.g && x.g.some((g) => g.toLowerCase().includes(q))))
  );

  $('#n-count').textContent = `${l.length} dari ${NEWS.items.length} berita`;
  $('#n-list').innerHTML =
    NEWS.loading && !NEWS.items.length ? '<p class="sub">Memuat berita saham IDX &amp; kripto…</p>' :
    NEWS.err && !NEWS.items.length ? '<p class="sub">Feed berita memakai Netlify Function (<code>/.netlify/functions/news</code>). Jalankan server lokal atau deploy ke Netlify untuk memuat berita live.</p>' :
    l.length ? l.map((x) => {
      const sCls = x.st === 'Positif' ? 'bull' : x.st === 'Negatif' ? 'bear' : '';
      return `<a class="nw" href="${esc(x.u)}" target="_blank" rel="noopener noreferrer">
        <span class="ns"><span>${esc(x.s)}</span><span class="badge ${sCls}" style="align-self:flex-start">${x.st} ${x.sc}%</span></span>
        <b>${esc(x.t)}</b>
        <span class="nm">
          <span>${agoN(x.d)}</span>
          ${(x.act || []).map((ac) => `<span class="badge gold">${esc(ac)}</span>`).join('')}
          ${(x.g || []).map((g) => `<span class="tg">${esc(g)}${A[g] && isReady(A[g]) ? ` <span class="${cls(chg(A[g], 1))}">${pct(chg(A[g], 1), 1)}</span>` : ''}</span>`).join('')}
        </span>
      </a>`;
    }).join('') : '<p class="sub">Tidak ada berita yang cocok dengan kombinasi filter ini.</p>';

  $('#n-foot').textContent = NEWS.at ? `Diperbarui ${agoN(NEWS.at)} · sumber aktif: ${NEWS.srcs.join(', ')} · isi penuh artikel tetap berada di situs media sumber.` : '';
  if (act) { const i = $('#nq'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }
}

Object.assign(LL, {
  S, SC, RDN,
  getWatch: () => W, setWatch: (v) => { W = v; store.set('watch', W); },
  getAlerts: () => AL, setAlerts: (v) => { AL = v; store.set('alerts', AL); },
  resetResearchBuilt: () => { pasarBuilt = riskBuilt = scanBuilt = false; },
  renderPasar, fillAllPasar, fillBrief, fillHeat, fillTable, fillDetail, drawDetail, fillAlerts, checkAlerts, fillAssetNews, pollBook, tickPasar,
  renderRisiko, fillRisiko,
  renderScanner, fillScanner,
  renderBerita, fillNews,
});
})();
