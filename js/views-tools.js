(function () {
'use strict';
const LL = window.LL;
const {
  $, $$, store, nf, pct, cls, clamp, sum, avg, num, esc, toast, vh, fld, tile,
  getRate, getCur, toDisp, toUsd, money, moneyAsset, compact, axisMoney, inVal, rp,
  START_USD, FEE_CRYPTO, FEE_IDX, NET, MACRO, ASSETS, A, isReady,
  rng, gauss, sma, rsi, chg, dailyCloses, drawChart, donut, dlCSV, agoD,
} = LL;

const assetOpts = (selId) => {
  // Indeks, valas, dan komoditas futures hanya dipantau, tidak diperdagangkan di simulator
  const grp = (label, l) => (l.length ? `<optgroup label="${label}">${l.map((a) => `<option value="${a.id}" ${a.id === selId ? 'selected' : ''}>${a.id} · ${esc(a.name)}</option>`).join('')}</optgroup>` : '');
  const rd = ASSETS.filter(isReady);
  return grp('Saham IDX (BEI)', rd.filter((a) => a.market === 'IDX')) +
    grp('Saham AS &amp; ETF', rd.filter((a) => a.market === 'US')) +
    grp('Kripto &amp; Emas', rd.filter((a) => a.src === 'binance'));
};

/* ==========================================================================
   5. PORTOFOLIO MULTI-ASET + CEK EKSPOSUR MAKRO
   ========================================================================== */
let PF = store.get('pf', null);
let pfSample = store.get('pfs', true);
let PT = store.get('pft', {});
let pfEdit = null;
let pfBuilt = false;

if (!PF || !Array.isArray(PF)) PF = []; // mulai kosong: isi dengan posisi kamu sendiri
const savePF = () => { store.set('pf', PF); store.set('pfs', false); pfSample = false; };

function pfRows() {
  const valid = PF.filter((h) => A[h.id] && isReady(A[h.id]));
  const tot = sum(valid.map((h) => h.qty * A[h.id].price)) || 1;
  return valid.map((h) => {
    const a = A[h.id], v = h.qty * a.price, c = h.qty * h.avg, pl = v - c;
    const prevPx = a.price / (1 + chg(a, 1) || 1);
    return { h, a, v, c, pl, plp: c ? pl / c : 0, w: v / tot, day: h.qty * (a.price - prevPx) };
  });
}

function getPfExposure() {
  const rows = pfRows();
  const totalUsd = sum(rows.map((r) => r.v));
  const riskyUsd = sum(rows.filter((r) => r.a.market !== 'KOMODITAS').map((r) => r.v));
  const goldUsd = sum(rows.filter((r) => r.a.market === 'KOMODITAS').map((r) => r.v));
  return {
    totalUsd,
    riskyUsd,
    goldUsd,
    totalIdr: totalUsd * getRate(),
    riskyIdr: riskyUsd * getRate(),
    riskyPct: totalUsd > 0 ? (riskyUsd / totalUsd) * 100 : 0,
  };
}

function pfRisk() {
  const valid = PF.filter((h) => A[h.id]);
  if (!valid.length) return null;
  const days = 60;
  const seriesMap = Object.fromEntries(valid.map((h) => [h.id, dailyCloses(A[h.id], days)]));
  const pts = [];
  for (let d = 0; d < days; d++) {
    pts.push(sum(valid.map((h) => h.qty * seriesMap[h.id][d])));
  }
  const r = [];
  for (let i = 1; i < pts.length; i++) if (pts[i - 1] > 0) r.push(pts[i] / pts[i - 1] - 1);
  const m = avg(r), sd = Math.sqrt(avg(r.map((x) => (x - m) * (x - m))));
  let pk = pts[0], mdd = 0;
  pts.forEach((v) => { pk = Math.max(pk, v); mdd = Math.max(mdd, 1 - v / (pk || 1)); });
  const so = [...r].sort((a, b) => a - b);
  const v95 = Math.max(0, -so[Math.floor(so.length * 0.05)] || 0);
  return { vol: sd * Math.sqrt(252), mdd, v95, val: pts[pts.length - 1], pts };
}

function corrMatrix(ids) {
  const days = 60;
  const rets = ids.map((id) => {
    const dc = dailyCloses(A[id], days), r = [];
    for (let i = 1; i < dc.length; i++) r.push(dc[i - 1] > 0 ? dc[i] / dc[i - 1] - 1 : 0);
    return r;
  });
  const cor = (x, y) => {
    const mx = avg(x), my = avg(y); let sxy = 0, sxx = 0, syy = 0;
    x.forEach((v, i) => { sxy += (v - mx) * (y[i] - my); sxx += (v - mx) ** 2; syy += (y[i] - my) ** 2; });
    return sxy / Math.sqrt(sxx * syy || 1);
  };
  return ids.map((_, i) => ids.map((__, j) => (i === j ? 1 : cor(rets[i], rets[j]))));
}

function renderPortofolio(force) {
  if (pfBuilt && !force) { fillPF(true); return; }
  pfBuilt = true;
  $('#v-portofolio').innerHTML = `${vh('Buku', 'portofolio', 'lintas aset', 'Pantau saham IDX, kripto, dan emas dalam satu neraca. Cek kesesuaian eksposur terhadap regime risiko makro, hitung VaR 95%, korelasi antar aset, dan rebalancing.')}
  ${!PF.length ? '<p class="notice" id="pf-note">Portofolio masih kosong. Tambahkan posisi kamu di bawah; nilainya dihitung dari harga pasar asli dan tersimpan di browser ini.</p>' : ''}
  <div id="pf-macro-banner"></div>
  <div class="ledger" id="pf-sum" style="margin-top:18px"></div>
  <div class="grid2 sec">
    <div><div class="sh"><h3>Alokasi aset</h3></div><div id="pf-don"></div><div class="insight" id="pf-ins"></div></div>
    <div><div class="sh"><h3>Nilai 60 hari</h3><span class="sub">dengan komposisi aset saat ini</span></div><div class="chartbox" id="pf-hist"></div></div>
  </div>
  <div class="sec">
    <div class="sh"><h3>Risiko &amp; Diversifikasi</h3><span class="sub">dihitung dari 60 hari data pasar</span></div>
    <div class="grid2">
      <div class="res" id="pf-risk"></div>
      <div><div class="scroll"><table class="corr" id="pf-cor"></table></div><p class="sub" id="pf-cornote" style="margin-top:8px"></p></div>
    </div>
  </div>
  <div class="sec">
    <div class="sh"><h3>Daftar posisi</h3><button class="btn sm ghost" data-act="csv-p">Unduh CSV</button></div>
    <div class="scroll"><table id="pf-tbl"></table></div>
  </div>
  <div class="grid2 sec">
    <div>
      <div class="sh"><h3 id="pf-ft">Tambah posisi</h3></div>
      <form class="form" data-form="pf">
        <label class="f"><span class="fl">Aset</span><select id="pf-a">${assetOpts('BBCA')}</select></label>
        <label class="f"><span class="fl">Jumlah (lembar / koin / gr)</span><input type="number" id="pf-q" step="any" min="0" required placeholder="mis. 100 (1 lot)"></label>
        <label class="f w2"><span class="fl">Harga beli (<span class="cur-l"></span>)</span><span class="row"><input type="number" id="pf-p" step="any" min="0" required><button type="button" class="btn sm" data-act="pf-fill">Harga pasar</button></span></label>
        <span class="row" style="grid-column:1/-1"><button class="btn primary" id="pf-sub">Tambah ke posisi</button><button type="button" class="btn ghost" data-act="pf-cancel" hidden id="pf-cx">Batal ubah</button></span>
      </form>
      <p class="sub" style="margin-top:8px">Untuk saham IDX, 1 lot = 100 lembar. Menambah aset yang sudah ada otomatis menghitung ulang harga rata-rata.</p>
    </div>
    <div><div class="sh"><h3>Rebalancing</h3><span class="sub" id="reb-sum"></span></div><div class="scroll"><table id="reb"></table></div></div>
  </div>
  <div class="sec">
    <div class="sh"><h3>Cadangkan data</h3></div>
    <div class="row" style="margin-bottom:8px;flex-wrap:wrap">
      <button class="btn sm" data-act="pf-export">Salin data (JSON)</button>
      <button class="btn sm" data-act="pf-import">Impor dari kotak</button>
      <button class="btn sm ghost" data-act="pf-clear">Kosongkan semua</button>
    </div>
    <textarea id="pf-json" rows="3" placeholder='[{"id":"BBCA","qty":300,"avg":0.52}] (harga rata-rata dalam USD internal)' aria-label="Data portofolio JSON"></textarea>
  </div>`;
  fillPF(false);
}

function fillPF(light) {
  if (!$('#pf-sum')) return;
  const waiting = PF.filter((h) => A[h.id] && !isReady(A[h.id])).map((h) => h.id);
  { let wn = $('#pf-wait'); if (!wn) { wn = document.createElement('p'); wn.id = 'pf-wait'; wn.className = 'notice'; $('#pf-sum').before(wn); } wn.hidden = !waiting.length; wn.textContent = waiting.length ? 'Menunggu harga pasar asli untuk: ' + waiting.join(', ') + '. Posisi ini belum dihitung.' : ''; }
  const rows = pfRows(), tot = sum(rows.map((r) => r.v)), cost = sum(rows.map((r) => r.c)), pl = tot - cost, day = sum(rows.map((r) => r.day));
  $$('.cur-l').forEach((e) => { e.textContent = getCur(); });

  // Macro exposure banner
  const reg = MACRO.regimes[MACRO.tf] || MACRO.regimes.weekly;
  const exp = getPfExposure();
  const over = rows.length && exp.riskyPct > reg.exposure + 3;
  $('#pf-macro-banner').innerHTML = rows.length ? `<div class="banner-risk ${over ? 'over' : 'safe'}">
    <div>
      <div class="sub">CEK EKSPOSUR TERHADAP REGIME MAKRO (${reg.regime.toUpperCase()} · REKOMENDASI MAKS. ${reg.exposure}%)</div>
      <b>${over ? `Portofolio aset berisiko kamu ${nf(exp.riskyPct, 0)}% — melebihi batas regime makro (${reg.exposure}%).` : `Alokasi aset berisiko kamu ${nf(exp.riskyPct, 0)}% — selaras dengan kondisi makro saat ini.`}</b>
      <div class="sub">Saham IDX + Kripto: ${nf(exp.riskyPct, 1)}% · Emas/Defensif: ${nf(100 - exp.riskyPct, 1)}%</div>
    </div>
    <button class="btn sm" data-act="jump-risiko">Detail Risiko Makro →</button>
  </div>` : '';

  $('#pf-sum').innerHTML = `
    <div><div class="k">Nilai total</div><div class="v num">${money(tot)}</div></div>
    <div><div class="k">Modal</div><div class="v num">${money(cost)}</div></div>
    <div><div class="k">Untung / rugi</div><div class="v num ${cls(pl)}">${money(pl, true)}</div><div class="num ${cls(pl)}">${cost ? pct(pl / cost) : '—'}</div></div>
    <div><div class="k">Perubahan harian</div><div class="v num ${cls(day)}">${money(day, true)}</div><div class="num ${cls(day)}">${tot - day > 0 ? pct(day / (tot - day)) : '—'}</div></div>`;

  const sorted = [...rows].sort((a, b) => b.v - a.v);
  $('#pf-don').innerHTML = rows.length ? `<div class="donutwrap">${donut(sorted, tot)}<ul class="leg">${sorted.map((r, i) => `<li><i style="background:var(--s${(i % 8) + 1})"></i>${r.a.id}<span class="num">${nf(r.w * 100, 1)}%</span></li>`).join('')}</ul></div>` : '<p class="sub">Belum ada posisi.</p>';

  const hhi = sum(rows.map((r) => r.w * r.w)), eff = hhi ? 1 / hhi : 0, top = sorted[0];
  const wIdx = sum(rows.filter((r) => r.a.market === 'IDX').map((r) => r.w));
  const wCr = sum(rows.filter((r) => r.a.market === 'CRYPTO').map((r) => r.w));
  const wAu = sum(rows.filter((r) => r.a.market === 'KOMODITAS').map((r) => r.w));
  $('#pf-ins').innerHTML = rows.length
    ? (top.w > 0.5 ? `<b>Konsentrasi tinggi.</b> ${top.a.id} mengisi ${nf(top.w * 100, 0)}% portofolio.` : eff < 3 ? `<b>Sebaran terbatas.</b> Setara ${nf(eff, 1)} aset berbobot sama.` : `<b>Sebaran cukup merata.</b> Setara ${nf(eff, 1)} aset berbobot sama.`) +
      ` Saham IDX ${nf(wIdx * 100, 0)}%, Kripto ${nf(wCr * 100, 0)}%, Emas ${nf(wAu * 100, 0)}%.`
    : 'Tambahkan posisi untuk melihat analisis sebaran.';

  const rk = pfRisk();
  if (rk && rk.pts.length) {
    drawChart($('#pf-hist'), [{ name: 'Nilai', data: rk.pts, c: '--accent', area: true }, { name: 'Modal', data: Array(rk.pts.length).fill(cost), c: '--muted', dash: true, dot: false, w: 1.4 }], {
      h: 215, yfmt: axisMoney, tfmt: (v) => money(v), xl: (i, m) => agoD(m - 1 - i), label: 'Nilai portofolio 60 hari',
    });
  } else $('#pf-hist').innerHTML = '';

  $('#pf-risk').innerHTML = rk
    ? `${tile('Volatilitas tahunan', nf(rk.vol * 100, 1) + '%')}${tile('Drawdown maks. 60H', '−' + nf(rk.mdd * 100, 1) + '%', 'down')}${tile('VaR 95% · 1 hari', nf(rk.v95 * 100, 1) + '%')}${tile('Rugi harian wajar', money(-rk.v95 * rk.val), 'down')}<p class="sub" style="grid-column:1/-1;margin-top:8px">VaR 95%: dari 20 hari bursa, sekitar 1 hari berpotensi mengalami penurunan lebih dalam dari angka ini.</p>`
    : '<p class="sub">Tambahkan posisi untuk menghitung risiko.</p>';

  const ids = sorted.map((r) => r.a.id);
  if (ids.length > 1) {
    const M = corrMatrix(ids);
    $('#pf-cor').innerHTML = `<thead><tr><th></th>${ids.map((i) => `<th>${i}</th>`).join('')}</tr></thead><tbody>${M.map((r, i) => `<tr><th>${ids[i]}</th>${r.map((c, j) => `<td style="background:color-mix(in srgb,var(${c >= 0 ? '--warn' : '--s1'}) ${Math.round(Math.abs(c) * 75)}%,var(--surface))">${i === j ? '1' : nf(c, 2)}</td>`).join('')}</tr>`).join('')}</tbody>`;
    const off = []; M.forEach((r, i) => r.forEach((c, j) => { if (j > i) off.push(c); }));
    const ac = avg(off);
    $('#pf-cornote').textContent = `Korelasi rata-rata ${nf(ac, 2)}. ${ac > 0.5 ? 'Aset cenderung bergerak searah; pertimbangkan aset beda kelas (mis. Emas/Saham defensif).' : ac > 0.2 ? 'Diversifikasi cukup membantu meredam gejolak.' : 'Korelasi rendah — sebaran lintas kelas aset bekerja efektif menekan risiko.'}`;
  } else {
    $('#pf-cor').innerHTML = ''; $('#pf-cornote').textContent = 'Butuh minimal dua aset untuk matriks korelasi.';
  }

  $('#pf-tbl').innerHTML = `<thead><tr><th>Aset</th><th class="r">Jumlah</th><th class="r hide-s">Rata-rata</th><th class="r">Harga</th><th class="r">Nilai</th><th class="r">Untung/rugi</th><th class="hide-s">Bobot</th><th></th></tr></thead><tbody>${
    rows.length ? sorted.map((r, i) => `<tr>
      <td class="asym">${r.a.id}<span class="mktag ${LL.mktTag(r.a)[0]}">${LL.mktTag(r.a)[1]}</span><small>${esc(r.a.name)}</small></td>
      <td class="r num">${nf(r.h.qty, r.h.qty < 1 ? 4 : r.a.market === 'IDX' ? 0 : 2)}${r.a.market === 'IDX' ? `<br><small class="sub">${nf(r.h.qty / 100, 1)} lot</small>` : ''}</td>
      <td class="r num hide-s">${moneyAsset(r.a, r.h.avg)}</td>
      <td class="r num">${moneyAsset(r.a)}</td>
      <td class="r num">${money(r.v)}</td>
      <td class="r num ${cls(r.pl)}">${money(r.pl, true)}<br><small>${pct(r.plp)}</small></td>
      <td class="hide-s"><span class="bar"><i style="width:${r.w * 100}%;background:var(--s${(i % 8) + 1})"></i></span></td>
      <td class="r"><button class="btn sm" data-act="pf-edit" data-id="${r.h.id}">Ubah</button> <button class="btn sm ghost" data-act="pf-del" data-id="${r.h.id}">Hapus</button></td>
    </tr>`).join('') : '<tr><td colspan="8" class="sub">Belum ada posisi.</td></tr>'
  }</tbody>`;
  if (!light || !$('#reb').dataset.n || +$('#reb').dataset.n !== PF.length) buildReb(); else updReb();
}

function buildReb() {
  const rows = pfRows(), eq = rows.length ? Math.round(1000 / rows.length) / 10 : 0;
  $('#reb').dataset.n = PF.length;
  $('#reb').innerHTML = `<thead><tr><th>Aset</th><th class="r">Sekarang</th><th class="r">Target</th><th class="r">Langkah</th></tr></thead><tbody>${rows.map((r) => `<tr><td class="asym">${r.a.id}</td><td class="r num" data-rw="${r.a.id}"></td><td class="r"><input type="number" class="tgt" data-id="${r.a.id}" min="0" max="100" step="any" value="${PT[r.a.id] !== undefined ? PT[r.a.id] : eq}" aria-label="Target ${r.a.id}"> %</td><td class="r num" data-reb="${r.a.id}"></td></tr>`).join('')}</tbody>`;
  updReb();
}
function updReb() {
  const rows = pfRows(), tot = sum(rows.map((r) => r.v)); let ts = 0;
  rows.forEach((r) => {
    const inp = $(`.tgt[data-id="${r.a.id}"]`), t = inp ? parseFloat(inp.value) || 0 : 0; ts += t;
    const diff = (tot * t) / 100 - r.v, w = $(`[data-rw="${r.a.id}"]`), o = $(`[data-reb="${r.a.id}"]`);
    if (w) w.textContent = nf(r.w * 100, 1) + '%';
    if (o) {
      o.className = 'r num ' + (diff > 0 ? 'up' : diff < 0 ? 'down' : '');
      o.textContent = Math.abs(diff) < tot * 0.0005 ? 'Pas' : (diff > 0 ? 'Beli ' : 'Jual ') + compact(Math.abs(diff));
    }
  });
  const e = $('#reb-sum');
  if (e) { e.textContent = 'Total target ' + nf(ts, 1) + '%'; e.className = 'sub ' + (Math.abs(ts - 100) > 0.05 ? 'down' : ''); }
}
function tickPF(n) { if (n % 4 === 0 && $('#pf-sum')) fillPF(true); }

/* ==========================================================================
   6. SIMULATOR MULTI-ASET + JURNAL TRADE NYATA
   ========================================================================== */
const newSim = () => ({ cash: START_USD, pos: {}, orders: [], trades: [], eq: [], real: 0, wins: 0, sells: 0, fees: 0, peak: START_USD, mdd: 0, oid: 1 });
let SIM = store.get('sim', null) || newSim();
let JRN = store.get('jrn', []);
let simBuilt = false;
const SS = { tab: 'paper', side: 'buy', type: 'market', asset: 'BBCA' };
const saveSim = () => store.set('sim', SIM);
const saveJrn = () => store.set('jrn', JRN);
const feeOf = (id) => (A[id] && A[id].market === 'IDX' ? FEE_IDX : FEE_CRYPTO);

function equity() {
  let v = SIM.cash;
  for (const id in SIM.pos) if (A[id]) v += SIM.pos[id].qty * A[id].price;
  SIM.orders.forEach((o) => { if (A[o.id]) v += o.side === 'buy' ? o.qty * o.price * (1 + feeOf(o.id)) : o.qty * A[o.id].price; });
  return v;
}

function execute(id, side, qty, price, type, reserved, avgIn, meta) {
  const p = SIM.pos[id] || (SIM.pos[id] = { qty: 0, avg: 0, sl: 0, tp: 0 });
  const feRate = feeOf(id); let pl = null, fee; meta = meta || {};
  if (side === 'buy') {
    const cost = qty * price; fee = cost * feRate;
    if (!reserved) SIM.cash -= cost + fee;
    p.avg = (p.qty * p.avg + cost) / (p.qty + qty);
    p.qty += qty;
    if (meta.sl) p.sl = meta.sl;
    if (meta.tp) p.tp = meta.tp;
  } else {
    const pr = qty * price; fee = pr * (A[id] && A[id].market === 'IDX' ? 0.0025 : feRate);
    if (!reserved) p.qty -= qty;
    SIM.cash += pr - fee;
    const avgP = reserved ? avgIn : p.avg;
    pl = (price - avgP) * qty - fee;
    SIM.real += pl; SIM.sells++; if (pl > 0) SIM.wins++;
    if (p.qty < 1e-12) { p.sl = 0; p.tp = 0; }
  }
  SIM.fees += fee;
  SIM.trades.unshift({ t: Date.now(), id, side, qty, price, fee, type, pl, note: meta.note || '' });
  if (SIM.trades.length > 80) SIM.trades.pop();
}

function placeOrder() {
  const id = $('#so-a').value, a = A[id]; if (!a) return;
  if (!isReady(a)) { toast('Harga ' + id + ' belum termuat dari pasar, tunggu sebentar', 'bad'); return; }
  let qty = num('so-q');
  const lim = SS.type === 'limit', px = lim ? toUsd(num('so-p')) : a.price;
  if (!(qty > 0)) { const nom = toUsd(num('so-n')); if (nom > 0) qty = nom / px; }
  if (a.market === 'IDX' && qty > 0) qty = Math.max(100, Math.floor(qty / 100) * 100); // bulat ke lot (100 lembar)
  if (!(qty > 0)) return toast('Isi jumlah atau nominal dulu', 'bad');
  if (!(px > 0)) return toast('Isi harga limit', 'bad');
  const sl = SS.side === 'buy' && num('so-sl') > 0 ? toUsd(num('so-sl')) : 0;
  const tp = SS.side === 'buy' && num('so-tp') > 0 ? toUsd(num('so-tp')) : 0;
  const note = $('#so-note').value.trim().slice(0, 80);
  if (sl && sl >= px) return toast('Stop loss harus di bawah harga beli', 'bad');
  if (tp && tp <= px) return toast('Target profit harus di atas harga beli', 'bad');
  const fe = feeOf(id);
  if (SS.side === 'buy') {
    const need = qty * px * (1 + fe);
    if (need > SIM.cash + 1e-9) return toast('Saldo tidak cukup. Butuh ' + money(need) + ', tersedia ' + money(SIM.cash), 'bad');
  } else {
    const have = SIM.pos[id] ? SIM.pos[id].qty : 0;
    if (qty > have + 1e-12) return toast('Jumlah ' + id + ' tidak cukup. Tersedia ' + nf(have, a.market === 'IDX' ? 0 : 6), 'bad');
  }
  const meta = { sl, tp, note };
  if (!lim) {
    execute(id, SS.side, qty, px, 'market', false, null, meta);
    toast((SS.side === 'buy' ? 'Beli ' : 'Jual ') + nf(qty, a.market === 'IDX' ? 0 : 6) + ' ' + id + ' di ' + moneyAsset(a, px), 'good');
  } else {
    if (SS.side === 'buy') { SIM.cash -= qty * px * (1 + fe); SIM.orders.push({ oid: SIM.oid++, id, side: 'buy', qty, price: px, sl, tp, note }); }
    else { const p = SIM.pos[id]; p.qty -= qty; SIM.orders.push({ oid: SIM.oid++, id, side: 'sell', qty, price: px, avg: p.avg, note }); }
    toast('Order limit dipasang untuk ' + id, 'good');
  }
  $('#so-q').value = ''; $('#so-n').value = ''; $('#so-note').value = '';
  saveSim(); fillSim(); prevOrder();
}

function checkOrders() {
  let ch = false;
  SIM.orders = SIM.orders.filter((o) => {
    if (!A[o.id]) return false;
    if (!isReady(A[o.id])) return true;
    const p = A[o.id].price, hit = o.side === 'buy' ? p <= o.price : p >= o.price;
    if (!hit) return true;
    execute(o.id, o.side, o.qty, o.price, 'limit', true, o.avg, { sl: o.sl, tp: o.tp, note: o.note });
    toast(`Order limit ${o.side === 'buy' ? 'beli' : 'jual'} ${o.id} terisi di ${moneyAsset(A[o.id], o.price)}`, 'good');
    ch = true; return false;
  });
  for (const id in SIM.pos) {
    const p = SIM.pos[id]; if (!A[id] || !isReady(A[id]) || p.qty <= 1e-12 || (!p.sl && !p.tp)) continue;
    const pr = A[id].price;
    if (p.sl && pr <= p.sl) { execute(id, 'sell', p.qty, pr, 'SL', false); toast(`Stop loss ${id} terpicu di ${moneyAsset(A[id], pr)}`, 'bad'); ch = true; }
    else if (p.tp && pr >= p.tp) { execute(id, 'sell', p.qty, pr, 'TP', false); toast(`Target profit ${id} tercapai di ${moneyAsset(A[id], pr)}`, 'good'); ch = true; }
  }
  if (ch) { saveSim(); fillSim(); }
}

const simPricesReady = () => Object.keys(SIM.pos).every((id) => !A[id] || isReady(A[id])) && SIM.orders.every((o) => !A[o.id] || isReady(A[o.id]));
function recordEq(n) {
  if (n % 4) return;
  if (!simPricesReady()) return; // jangan catat nilai akun sebelum harga asli masuk
  const e = equity(); SIM.eq.push(e); if (SIM.eq.length > 300) SIM.eq.shift();
  if (e > SIM.peak) SIM.peak = e; SIM.mdd = Math.max(SIM.mdd, 1 - e / (SIM.peak || 1));
  if (n % 20 === 0) saveSim();
}


function renderSimulator(force) {
  if (simBuilt && !force) { fillSim(); return; }
  simBuilt = true;
  $('#v-simulator').innerHTML = `${vh('Simulator', '&amp; Jurnal', 'Trade', 'Berlatih eksekusi saham IDX (aturan lot &amp; fee sekuritas) maupun kripto dengan saldo virtual, atau beralih ke Jurnal Trade Nyata untuk mengevaluasi win rate, profit factor, dan psikologi trading aslimu.')}
  <div class="seg" id="simtabs" style="margin-top:18px">
    <button class="${SS.tab === 'paper' ? 'on' : ''}" data-act="simtab" data-v="paper">Paper Trading (Virtual)</button>
    <button class="${SS.tab === 'journal' ? 'on' : ''}" data-act="simtab" data-v="journal">Jurnal Trade Nyata</button>
  </div>
  <div id="sim-paper" ${SS.tab !== 'paper' ? 'hidden' : ''}>
    <div class="ledger" id="sim-sum" style="margin-top:18px"></div>
    <div class="split sec">
      <div class="panel">
        <div class="sh"><h3>Buat order</h3><span class="sub" id="so-fee-info"></span></div>
        <form class="form" data-form="sim">
          <div class="seg" style="grid-column:1/-1;width:100%" id="so-side"><button type="button" style="flex:1" data-act="so-side" data-v="buy">Beli</button><button type="button" style="flex:1" data-act="so-side" data-v="sell">Jual</button></div>
          <label class="f"><span class="fl">Aset</span><select id="so-a">${assetOpts(SS.asset)}</select></label>
          <div class="f"><span class="fl">Jenis</span><span class="seg" id="so-type" style="width:100%"><button type="button" style="flex:1" data-act="so-type" data-v="market">Market</button><button type="button" style="flex:1" data-act="so-type" data-v="limit">Limit</button></span></div>
          <label class="f w2" id="so-pw" hidden><span class="fl">Harga limit (<span class="cur-l"></span>)</span><input type="number" id="so-p" step="any" min="0"></label>
          <label class="f"><span class="fl">Nominal (<span class="cur-l"></span>)</span><input type="number" id="so-n" step="any" min="0"></label>
          <label class="f"><span class="fl" id="so-qlbl">Jumlah</span><input type="number" id="so-q" step="any" min="0"></label>
          <div class="row" style="grid-column:1/-1">${[25, 50, 75, 100].map((p) => `<button type="button" class="btn sm" data-act="so-pct" data-v="${p}">${p}%</button>`).join('')}</div>
          <label class="f" id="so-slw"><span class="fl">Stop loss (<span class="cur-l"></span>)</span><input type="number" id="so-sl" step="any" min="0" placeholder="opsional"></label>
          <label class="f" id="so-tpw"><span class="fl">Target profit (<span class="cur-l"></span>)</span><input type="number" id="so-tp" step="any" min="0" placeholder="opsional"></label>
          <label class="f w2"><span class="fl">Catatan setup</span><input type="text" id="so-note" maxlength="80" placeholder="mis. Golden Pocket + Hammer di support" style="font-family:var(--fb)"></label>
          <div class="sub" id="so-prev" style="grid-column:1/-1"></div>
          <button class="btn primary wide" id="so-go" style="grid-column:1/-1">Kirim order</button>
        </form>
        <div class="sh2"><span>Order limit aktif</span></div><ul class="list" id="sim-ord"></ul>
        <p style="margin-top:14px"><button class="btn sm ghost" data-act="sim-reset">Reset simulator</button></p>
      </div>
      <div>
        <div class="sh"><h3>Nilai akun</h3><span class="sub">garis putus-putus = modal awal</span></div>
        <div class="chartbox" id="sim-ch"></div>
        <div class="sec"><div class="sh"><h3>Posisi terbuka</h3></div><div class="scroll"><table id="sim-pos"></table></div></div>
      </div>
    </div>
    <div class="grid2 sec">
      <div><div class="sh"><h3>Riwayat transaksi</h3><button class="btn sm ghost" data-act="csv-j">Unduh CSV</button></div><div class="scroll"><table id="sim-his"></table></div></div>
      <div><div class="sh"><h3>Statistik akun</h3><span class="sub">dari transaksimu sendiri</span></div><table id="sim-lb"></table></div>
    </div>
  </div>
  <div id="sim-journal" ${SS.tab !== 'journal' ? 'hidden' : ''}>
    <div class="ledger" id="jrn-sum" style="margin-top:18px"></div>
    <div class="grid2 sec">
      <div class="panel">
        <div class="sh"><h3>Catat Trade Nyata</h3></div>
        <form class="form" data-form="jrn">
          <label class="f"><span class="fl">Ticker (IDX / Kripto)</span><input type="text" id="j-tk" placeholder="mis. BBCA atau BTC" required style="text-transform:uppercase"></label>
          <label class="f"><span class="fl">Strategi</span><select id="j-st"><option>Golden Pocket</option><option>Breakout</option><option>Swing MA20</option><option>RSI Reversal</option><option>Dividen / News</option><option>Scalping</option></select></label>
          <label class="f"><span class="fl">Harga Masuk (Rp)</span><input type="number" id="j-en" step="any" min="0" required></label>
          <label class="f"><span class="fl">Harga Keluar (Rp)</span><input type="number" id="j-ex" step="any" min="0" required></label>
          <label class="f"><span class="fl">Jumlah (lembar / unit)</span><input type="number" id="j-q" step="any" min="0" required placeholder="mis. 500 (5 lot)"></label>
          <label class="f"><span class="fl">Psikologi / Evaluasi</span><select id="j-psy"><option>Disiplin Rencana</option><option>FOMO</option><option>Cutloss Telat</option><option>Take Profit Terlalu Cepat</option><option>Overtrading</option><option>Average Down Tanpa Rencana</option></select></label>
          <label class="f w2"><span class="fl">Catatan Pelajaran</span><input type="text" id="j-nt" maxlength="100" placeholder="Apa yang berjalan baik atau perlu diperbaiki?" style="font-family:var(--fb)"></label>
          <button class="btn primary wide" style="grid-column:1/-1">Simpan ke Jurnal</button>
        </form>
      </div>
      <div>
        <div class="sh"><h3>Evaluasi Psikologi &amp; Strategi</h3><button class="btn sm ghost" data-act="csv-real">Unduh CSV Jurnal</button></div>
        <div id="jrn-ins" class="insight" style="margin-top:0"></div>
        <div class="scroll" style="margin-top:14px"><table id="jrn-tbl"></table></div>
      </div>
    </div>
  </div>`;
  fillSim(); prevOrder(); fillJournal();
}

function refPx() { const id = $('#so-a').value; return SS.type === 'limit' && num('so-p') > 0 ? toUsd(num('so-p')) : A[id].price; }
function pctOrder(p) {
  const id = $('#so-a').value, a = A[id], px = refPx(), fe = feeOf(id);
  if (SS.side === 'buy') {
    const nom = (SIM.cash * p) / 100 / (1 + fe);
    let q = nom / px;
    if (a.market === 'IDX') q = Math.floor(q / 100) * 100;
    $('#so-q').value = a.market === 'IDX' ? q : +q.toPrecision(6);
    $('#so-n').value = +toDisp(q * px).toFixed(getCur() === 'IDR' ? 0 : 2);
  } else {
    let q = ((SIM.pos[id] ? SIM.pos[id].qty : 0) * p) / 100;
    if (a.market === 'IDX') q = Math.floor(q / 100) * 100;
    $('#so-q').value = a.market === 'IDX' ? q : +q.toPrecision(8);
    $('#so-n').value = +toDisp(q * px).toFixed(getCur() === 'IDR' ? 0 : 2);
  }
  prevOrder();
}
function prevOrder() {
  const e = $('#so-prev'); if (!e) return;
  const id = $('#so-a').value, a = A[id]; if (!a) return;
  let q = num('so-q'); if (!(q > 0) && num('so-n') > 0) q = toUsd(num('so-n')) / refPx();
  $$('#so-side button').forEach((b) => b.classList.toggle('on', b.dataset.v === SS.side));
  $$('#so-type button').forEach((b) => b.classList.toggle('on', b.dataset.v === SS.type));
  $('#so-pw').hidden = SS.type !== 'limit';
  $('#so-slw').hidden = $('#so-tpw').hidden = SS.side !== 'buy';
  const ql = $('#so-qlbl'); if (ql) ql.textContent = a.market === 'IDX' ? 'Jumlah lembar (1 lot = 100)' : a.market === 'US' ? 'Jumlah saham / unit ETF' : 'Jumlah koin';
  const fi = $('#so-fee-info'); if (fi) fi.textContent = a.market === 'IDX' ? 'Fee IDX: 0,15% beli · 0,25% jual' : a.market === 'US' ? 'Fee saham AS: 0,10%' : 'Fee kripto: 0,10%';
  const g = $('#so-go'); g.className = 'btn wide ' + (SS.side === 'buy' ? 'buy' : 'sell'); g.textContent = (SS.side === 'buy' ? 'Beli ' : 'Jual ') + id;
  const val = q * refPx(), fe = feeOf(id);
  e.innerHTML = `Harga pasar ${id}: <b class="num" data-p="${id}">${moneyAsset(a)}</b>. Kas: ${money(SIM.cash)}${SIM.pos[id] && SIM.pos[id].qty > 1e-12 ? `, tersedia ${nf(SIM.pos[id].qty, a.market === 'IDX' ? 0 : 6)} ${id}` : ''}.${q > 0 ? ` Estimasi ${money(val)} + biaya ${money(val * fe)}.` : ''}`;
}
function fillSim() {
  if (!$('#sim-sum')) return;
  $$('.cur-l').forEach((e) => { e.textContent = getCur(); });
  $$('#simtabs button').forEach((b) => b.classList.toggle('on', b.dataset.v === SS.tab));
  $('#sim-paper').hidden = SS.tab !== 'paper';
  $('#sim-journal').hidden = SS.tab !== 'journal';

  const eq = equity(), ret = eq / START_USD - 1, wr = SIM.sells ? SIM.wins / SIM.sells : null;
  $('#sim-sum').innerHTML = `
    <div><div class="k">Nilai akun</div><div class="v num">${money(eq)}</div><div class="num ${cls(ret)}">${pct(ret)}</div></div>
    <div><div class="k">Kas tersedia</div><div class="v num">${money(SIM.cash)}</div></div>
    <div><div class="k">Laba terealisasi</div><div class="v num ${cls(SIM.real)}">${money(SIM.real, true)}</div><div class="sub">biaya total ${money(SIM.fees)}</div></div>
    <div><div class="k">Win rate · drawdown</div><div class="v num">${wr === null ? '—' : nf(wr * 100, 0) + '%'} · ${nf(SIM.mdd * 100, 1)}%</div><div class="sub">${SIM.sells} penjualan</div></div>`;
  const ser = SIM.eq.length > 1 ? SIM.eq : [START_USD, eq];
  drawChart($('#sim-ch'), [{ name: 'Nilai akun', data: ser, c: '--accent', area: true }, { name: 'Modal awal', data: [START_USD, START_USD], c: '--muted', dash: true, dot: false, w: 1.4 }], {
    h: 220, yfmt: axisMoney, tfmt: (v) => money(v), xl: (i, n) => (i === n - 1 ? 'sekarang' : '−' + Math.round((n - 1 - i) * 6) + ' d'), label: 'Nilai akun simulator',
  });
  const ps = Object.keys(SIM.pos).filter((id) => A[id] && SIM.pos[id].qty > 1e-12);
  $('#sim-pos').innerHTML = `<thead><tr><th>Aset</th><th class="r">Jumlah</th><th class="r hide-s">Rata-rata</th><th class="r">Nilai</th><th class="r">U/R</th><th class="r hide-s">SL / TP</th></tr></thead><tbody>${
    ps.length ? ps.map((id) => {
      const p = SIM.pos[id], a = A[id], pl = (a.price - p.avg) * p.qty;
      return `<tr><td class="asym">${id}</td><td class="r num">${nf(p.qty, a.market === 'IDX' ? 0 : 6)}</td><td class="r num hide-s">${moneyAsset(a, p.avg)}</td><td class="r num">${money(p.qty * a.price)}</td><td class="r num ${cls(pl)}">${money(pl, true)}</td><td class="r num hide-s sub">${p.sl ? moneyAsset(a, p.sl) : '—'} / ${p.tp ? moneyAsset(a, p.tp) : '—'}</td></tr>`;
    }).join('') : '<tr><td colspan="6" class="sub">Belum ada posisi terbuka.</td></tr>'
  }</tbody>`;
  $('#sim-ord').innerHTML = SIM.orders.length ? SIM.orders.map((o) => `<li><span><b>${o.side === 'buy' ? 'Beli' : 'Jual'} ${o.id}</b> ${nf(o.qty, A[o.id]?.market === 'IDX' ? 0 : 6)} @ <span class="num">${moneyAsset(A[o.id], o.price)}</span></span><button class="btn sm ghost" data-act="so-cancel" data-i="${o.oid}">Batal</button></li>`).join('') : '<li class="sub">Tidak ada order limit.</li>';
  { const closed = SIM.trades.filter((t) => t.pl !== null && t.pl !== undefined), gw = sum(closed.filter((t) => t.pl > 0).map((t) => t.pl)), gl = -sum(closed.filter((t) => t.pl < 0).map((t) => t.pl));
    const rows = [['Return akun', `<span class="${cls(ret)}">${pct(ret, 2)}</span>`], ['Jumlah transaksi', nf(SIM.trades.length)], ['Posisi ditutup', nf(closed.length)],
      ['Win rate', closed.length ? nf(closed.filter((t) => t.pl > 0).length / closed.length * 100, 0) + '%' : '—'], ['Profit factor', gl > 0 ? nf(gw / gl, 2) : (gw > 0 ? '∞' : '—')],
      ['Total biaya', money(SIM.fees || 0)], ['Drawdown maks.', SIM.mdd ? '−' + nf(SIM.mdd * 100, 1) + '%' : '—']];
    $('#sim-lb').innerHTML = `<tbody>${rows.map((r) => `<tr><td>${r[0]}</td><td class="r num">${r[1]}</td></tr>`).join('')}</tbody>`; }
  $('#sim-his').innerHTML = `<thead><tr><th>Waktu</th><th>Aksi</th><th class="r">Harga</th><th class="r">U/R</th><th class="hide-s">Catatan</th></tr></thead><tbody>${
    SIM.trades.length ? SIM.trades.slice(0, 12).map((t) => `<tr><td class="num">${new Date(t.t).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}</td><td class="${t.side === 'buy' ? 'up' : 'down'}">${t.side === 'buy' ? 'Beli' : 'Jual'} ${t.id}${t.type !== 'market' ? ' (' + t.type + ')' : ''}</td><td class="r num">${moneyAsset(A[t.id], t.price)}</td><td class="r num ${cls(t.pl)}">${t.pl === null ? '—' : money(t.pl, true)}</td><td class="hide-s sub">${esc(t.note || '')}</td></tr>`).join('') : '<tr><td colspan="5" class="sub">Belum ada transaksi.</td></tr>'
  }</tbody>`;
}

function fillJournal() {
  if (!$('#jrn-sum')) return;
  const totalPl = sum(JRN.map((x) => x.pl));
  const wins = JRN.filter((x) => x.pl > 0);
  const losses = JRN.filter((x) => x.pl < 0);
  const wr = JRN.length ? wins.length / JRN.length : 0;
  const grossWin = sum(wins.map((x) => x.pl));
  const grossLoss = Math.abs(sum(losses.map((x) => x.pl)));
  const pf = grossLoss > 0 ? grossWin / grossLoss : grossWin > 0 ? 9.9 : 0;

  $('#jrn-sum').innerHTML = `
    <div><div class="k">Total P/L Nyata</div><div class="v num ${cls(totalPl)}">${rp(totalPl)}</div></div>
    <div><div class="k">Win Rate</div><div class="v num">${JRN.length ? nf(wr * 100, 0) + '%' : '—'}</div><div class="sub">${wins.length}W / ${losses.length}L</div></div>
    <div><div class="k">Profit Factor</div><div class="v num ${pf >= 1.5 ? 'up' : pf > 0 && pf < 1 ? 'down' : ''}">${JRN.length ? nf(pf, 2) : '—'}</div></div>
    <div><div class="k">Total Catatan</div><div class="v num">${JRN.length}</div></div>`;

  // Insight psikologi
  const byPsy = {};
  JRN.forEach((x) => { byPsy[x.psy] = (byPsy[x.psy] || 0) + x.pl; });
  const worst = Object.entries(byPsy).sort((a, b) => a[1] - b[1])[0];
  const best = Object.entries(byPsy).sort((a, b) => b[1] - a[1])[0];
  $('#jrn-ins').innerHTML = JRN.length
    ? `<b>Evaluasi otomatis:</b> Pola paling menguntungkan adalah <b>${esc(best[0])}</b> (${rp(best[1])}). ${worst && worst[1] < 0 ? `Kebocoran modal terbesar berasal dari <b>${esc(worst[0])}</b> (${rp(worst[1])}).` : 'Belum ada pola psikologi merugikan.'}`
    : 'Catat transaksi aslimu (IDX atau kripto) di formulir kiri untuk mulai melacak Profit Factor dan pola psikologi yang paling sering menggerus profit.';

  $('#jrn-tbl').innerHTML = `<thead><tr><th>Ticker</th><th>Strategi</th><th class="r">Masuk → Keluar</th><th class="r">P/L</th><th>Psikologi</th><th></th></tr></thead><tbody>${
    JRN.length ? JRN.map((x, i) => `<tr>
      <td><b>${esc(x.tk)}</b><div class="sub">${new Date(x.t).toLocaleDateString('id-ID')}</div></td>
      <td>${esc(x.st)}</td>
      <td class="r num">${rp(x.en)} → ${rp(x.ex)}<div class="sub">qty ${nf(x.q, x.q < 1 ? 4 : 0)}</div></td>
      <td class="r num ${cls(x.pl)}"><b>${rp(x.pl)}</b><div class="sub">${pct(x.pct, 1)}</div></td>
      <td><span class="badge ${x.psy === 'Disiplin Rencana' ? 'bull' : 'bear'}">${esc(x.psy)}</span></td>
      <td class="r"><button class="btn sm ghost" data-act="jrn-del" data-i="${i}">Hapus</button></td>
    </tr>`).join('') : '<tr><td colspan="6" class="sub">Belum ada catatan trade nyata.</td></tr>'
  }</tbody>`;
}

function tickSim(n) { if (!$('#sim-sum') || SS.tab !== 'paper') return; if (n % 3 === 0) fillSim(); const e = $('#so-prev'); if (e && n % 3 === 0 && document.activeElement.tagName !== 'INPUT') prevOrder(); }

/* ==========================================================================
   7. LAB STRATEGI MULTI-ASET (Backtest MA/RSI/Fibo + Monte Carlo + Banding)
   ========================================================================== */
let LT = 'bt', labBuilt = false;
const BT_CFG = { asset: 'BBCA', strat: 'fibo' };
const CMP = { ids: ['BBCA', 'BBRI', 'BTC', 'XAU'] };

function renderLab(force) {
  if (labBuilt && !force) { labAll(); return; }
  labBuilt = true;
  $('#v-lab').innerHTML = `${vh('Lab', 'strategi', 'kuantitatif', 'Uji strategi MA Crossover, RSI Reversal, dan Fibo Golden Pocket di data historis saham IDX maupun kripto, jalankan 800 jalur Monte Carlo, dan bandingkan kinerja lintas kelas aset.')}
  <div class="seg" id="ltabs" style="margin-top:20px"><button data-act="ltab" data-v="bt">Backtest</button><button data-act="ltab" data-v="mc">Monte Carlo</button><button data-act="ltab" data-v="cmp">Banding aset</button></div>
  <div class="grid2 lab sec" id="bt">
    <div>
      <div class="sh"><h3>Backtest strategi</h3></div>
      <div class="form">
        <label class="f"><span class="fl">Aset (IDX / Kripto)</span><select id="bt-a">${assetOpts(BT_CFG.asset)}</select></label>
        <label class="f"><span class="fl">Periode</span><select id="bt-d"><option value="30">30 hari</option><option value="45">45 hari</option><option value="60" selected>60 hari</option></select></label>
        <label class="f w2"><span class="fl">Strategi</span><select id="bt-s"><option value="fibo" ${BT_CFG.strat === 'fibo' ? 'selected' : ''}>Fibo Pullback (Golden Pocket 50%–65%)</option><option value="ma" ${BT_CFG.strat === 'ma' ? 'selected' : ''}>Silang Moving Average</option><option value="rsi" ${BT_CFG.strat === 'rsi' ? 'selected' : ''}>RSI Balik Arah</option></select></label>
        <span id="bt-ma" style="display:contents">${fld('bt-f', 'MA cepat (bar)', 5)}${fld('bt-sl', 'MA lambat (bar)', 15)}</span>
        <span id="bt-rsi" style="display:contents" hidden>${fld('bt-lo', 'Beli RSI di bawah', 32)}${fld('bt-hi', 'Jual RSI di atas', 68)}</span>
        <span id="bt-fibo" style="display:contents" hidden>${fld('bt-lb', 'Lookback Swing (bar)', 15)}${fld('bt-tp', 'Target Profit (%)', 8)}</span>
        ${fld('bt-c', 'Modal (Rp)', 10000000)}${fld('bt-fee', 'Biaya per transaksi (%)', 0.15)}
      </div>
      <p class="sub" style="margin-top:10px">Mendukung saham IDX (bar harian) dan kripto (bar harian tersinkron). Strategi historis adalah alat uji, bukan jaminan kinerja masa depan.</p>
    </div>
    <div><div class="sh"><h3>Hasil Uji</h3></div><div id="bt-res"></div><div class="chartbox" id="bt-ch"></div><div class="scroll"><table id="bt-tr"></table></div></div>
  </div>
  <div class="grid2 lab sec" id="mc" hidden>
    <div><div class="sh"><h3>Proyeksi Monte Carlo</h3></div><div class="form">${fld('mc-p0', 'Modal awal (Rp)', 10000000)}${fld('mc-pm', 'Setoran per bulan (Rp)', 1000000)}${fld('mc-mu', 'Return rata-rata/thn (%)', 12)}${fld('mc-sg', 'Volatilitas/thn (%)', 18)}${fld('mc-y', 'Lama (tahun)', 10, 'max="40"')}${fld('mc-t', 'Target dana (Rp)', 250000000)}</div><p class="sub" style="margin-top:10px">800 jalur acak dengan seed tetap. Pita gelap = persentil 25–75%, pita terang = 10–90%.</p></div>
    <div><div class="sh"><h3>Sebaran hasil</h3></div><div class="res" id="mc-res"></div><div class="chartbox" id="mc-ch"></div></div>
  </div>
  <div class="grid2 lab sec" id="cmp" hidden>
    <div><div class="sh"><h3>Banding lintas aset</h3></div><p class="sub" style="margin-bottom:8px">Pilih hingga 5 aset (gabungkan Saham IDX, Kripto, &amp; Emas). Semua dinormalisasi mulai dari 100.</p><div class="nwbar" id="cmp-chips"></div><div class="form"><label class="f"><span class="fl">Periode</span><select id="cmp-d"><option value="14">14 hari</option><option value="30" selected>30 hari</option><option value="60">60 hari</option></select></label></div></div>
    <div><div class="sh"><h3>Kinerja relatif</h3></div><div class="chartbox" id="cmp-ch"></div><div class="scroll"><table id="cmp-tb"></table></div></div>
  </div>`;
  labAll();
}

function labAll() {
  $$('#ltabs button').forEach((b) => b.classList.toggle('on', b.dataset.v === LT));
  $('#bt').hidden = LT !== 'bt'; $('#mc').hidden = LT !== 'mc'; $('#cmp').hidden = LT !== 'cmp';
  LT === 'bt' ? labBT() : LT === 'mc' ? labMC() : labCMP();
}

function labBT() {
  const a = A[$('#bt-a').value]; if (!a || !isReady(a)) { const r = $('#bt-res'); if (r) r.innerHTML = '<p class="sub">Menunggu data harga asli…</p>'; return; }
  BT_CFG.asset = a.id;
  const days = +$('#bt-d').value || 60, strat = $('#bt-s').value;
  BT_CFG.strat = strat;
  $('#bt-ma').hidden = strat !== 'ma'; $('#bt-rsi').hidden = strat !== 'rsi'; $('#bt-fibo').hidden = strat !== 'fibo';

  const fast = clamp(Math.round(num('bt-f')) || 5, 2, 40), slow = clamp(Math.round(num('bt-sl')) || 15, 3, 60);
  const lo = num('bt-lo') || 32, hi = num('bt-hi') || 68;
  const lb = clamp(Math.round(num('bt-lb')) || 15, 5, 35), tpPct = (num('bt-tp') || 8) / 100;
  const cap = num('bt-c') || 10000000, fee = num('bt-fee') / 100;

  const full = dailyCloses(a, Math.max(days + 25, 65));
  const warm = Math.max(15, full.length - days);
  const f = sma(full, fast), sl = sma(full, slow), rs = rsi(full, 14);
  let cash = cap, qty = 0, inPos = false, entryPx = 0, bars = 0, pk = cap, mdd = 0, bpk = cap, bmdd = 0;
  const eq = [], bh = [], tr = [], px0 = full[warm];

  for (let i = warm; i < full.length; i++) {
    const px = full[i]; let sig = null;
    if (strat === 'ma') {
      if (f[i - 1] != null && sl[i - 1] != null && f[i] != null && sl[i] != null) {
        if (f[i - 1] <= sl[i - 1] && f[i] > sl[i]) sig = 'b';
        else if (f[i - 1] >= sl[i - 1] && f[i] < sl[i]) sig = 's';
      }
    } else if (strat === 'rsi') {
      if (rs[i] != null) { if (!inPos && rs[i] < lo) sig = 'b'; else if (inPos && rs[i] > hi) sig = 's'; }
    } else {
      // Fibo Golden Pocket pullback strategy
      const win = full.slice(Math.max(0, i - lb), i);
      const sHi = Math.max(...win), sLo = Math.min(...win), span = Math.max(sHi - sLo, px * 0.01);
      const ret = (sHi - px) / span;
      if (!inPos && ret >= 0.45 && ret <= 0.72) sig = 'b';
      else if (inPos && (px >= entryPx * (1 + tpPct) || px <= entryPx * (1 - tpPct * 0.65))) sig = 's';
    }
    if (sig === 'b' && !inPos) { qty = (cash * (1 - fee)) / px; cash = 0; inPos = true; entryPx = px; tr.push({ i: i - warm, e: px }); }
    else if (sig === 's' && inPos) { cash = qty * px * (1 - fee); const t = tr[tr.length - 1]; t.x = px; t.xi = i - warm; t.r = px / t.e - 1 - 2 * fee; qty = 0; inPos = false; }
    if (inPos) bars++;
    const v = cash + qty * px, b = (cap / px0) * px;
    eq.push(v); bh.push(b); pk = Math.max(pk, v); mdd = Math.max(mdd, 1 - v / pk); bpk = Math.max(bpk, b); bmdd = Math.max(bmdd, 1 - b / bpk);
  }
  const done = tr.filter((t) => t.x !== undefined), wins = done.filter((t) => t.r > 0).length, L = eq.length;
  const r1 = eq[L - 1] / cap - 1, r2 = bh[L - 1] / cap - 1;
  $('#bt-res').innerHTML = `<table><thead><tr><th></th><th class="r">Strategi</th><th class="r">Buy &amp; hold</th></tr></thead><tbody>
    <tr><td>Return</td><td class="r num ${cls(r1)}">${pct(r1, 1)}</td><td class="r num ${cls(r2)}">${pct(r2, 1)}</td></tr>
    <tr><td>Nilai akhir</td><td class="r num">${rp(eq[L - 1])}</td><td class="r num">${rp(bh[L - 1])}</td></tr>
    <tr><td>Drawdown maks.</td><td class="r num down">−${nf(mdd * 100, 1)}%</td><td class="r num down">−${nf(bmdd * 100, 1)}%</td></tr>
    <tr><td>Trade selesai</td><td class="r num">${done.length}${done.length ? ' · menang ' + nf((wins / done.length) * 100, 0) + '%' : ''}</td><td class="r num">—</td></tr>
    <tr><td>Waktu di pasar</td><td class="r num">${nf((bars / L) * 100, 0)}%</td><td class="r num">100%</td></tr>
  </tbody></table>`;
  drawChart($('#bt-ch'), [{ name: 'Strategi', data: eq, c: '--accent', w: 2 }, { name: 'Buy & hold', data: bh, c: '--warn', w: 1.6 }], {
    h: 225, yfmt: (v) => nf(v / 1e6, 1) + ' jt', tfmt: rp, xl: (i, m) => agoD(m - 1 - i), label: 'Backtest dibanding buy and hold',
  });
  $('#bt-tr').innerHTML = `<thead><tr><th>Masuk</th><th>Keluar</th><th class="r">Hasil</th></tr></thead><tbody>${
    tr.length ? tr.slice(-8).reverse().map((t) => `<tr><td class="num">${agoD(L - 1 - t.i)} · ${moneyAsset(a, t.e)}</td><td class="num">${t.x !== undefined ? agoD(L - 1 - t.xi) + ' · ' + moneyAsset(a, t.x) : 'masih terbuka'}</td><td class="r num ${cls(t.r || 0)}">${t.r !== undefined ? pct(t.r, 1) : '—'}</td></tr>`).join('') : '<tr><td colspan="3" class="sub">Tidak ada sinyal pada periode ini. Coba ubah parameter.</td></tr>'
  }</tbody>`;
}

function labMC() {
  const p0 = num('mc-p0'), pm = num('mc-pm'), mu = num('mc-mu') / 100, sg = num('mc-sg') / 100, yrs = clamp(Math.round(num('mc-y')) || 1, 1, 40), tg = num('mc-t');
  const paths = 800, months = yrs * 12, r = rng(42), bal = Array(paths).fill(p0);
  const drift = (mu - 0.5 * sg * sg) / 12, vs = sg / Math.sqrt(12), B = [[p0], [p0], [p0], [p0], [p0]], q = [0.1, 0.25, 0.5, 0.75, 0.9];
  let last = null;
  for (let m = 1; m <= months; m++) {
    for (let k = 0; k < paths; k++) bal[k] = bal[k] * Math.exp(drift + vs * gauss(r)) + pm;
    const s = [...bal].sort((a, b) => a - b);
    q.forEach((x, j) => B[j].push(s[Math.floor(x * (paths - 1))]));
    last = s;
  }
  const dep = p0 + pm * months, pt = last.filter((v) => v >= tg).length / paths, pl = last.filter((v) => v < dep).length / paths;
  $('#mc-res').innerHTML = tile('Median akhir', rp(B[2][months])) + tile('Skenario buruk (10%)', rp(B[0][months]), 'down') + tile('Skenario baik (90%)', rp(B[4][months]), 'up') + tile('Total setoran', rp(dep)) + tile('Peluang capai target', nf(pt * 100, 0) + '%') + tile('Peluang di bawah setoran', nf(pl * 100, 0) + '%', pl > 0.2 ? 'down' : '');
  const depl = Array.from({ length: months + 1 }, (_, i) => p0 + pm * i);
  drawChart($('#mc-ch'), [{ name: 'Median', data: B[2], c: '--accent', w: 2 }, { band: [B[0], B[4]], data: [], c: '--accent', op: 0.12 }, { band: [B[1], B[3]], data: [], c: '--accent', op: 0.2 }, { name: 'Total setoran', data: depl, c: '--muted', dash: true, dot: false, w: 1.4 }], {
    h: 250, min: 0, yfmt: (v) => (v >= 1e9 ? nf(v / 1e9, 1) + ' M' : nf(v / 1e6, 0) + ' jt'), tfmt: rp, xl: (i) => 'Thn ' + nf(i / 12, 1), label: 'Sebaran proyeksi investasi',
  });
}

function labCMP() {
  const d = +$('#cmp-d').value || 30, ids = CMP.ids.filter((x) => A[x] && isReady(A[x]));
  const topAssets = [...ASSETS.filter((a) => a.market === 'IDX' && isReady(a)).slice(0, 12), ...ASSETS.filter((a) => a.market !== 'IDX' && isReady(a)).slice(0, 40), ...ids.filter((x) => A[x]).map((x) => A[x])].filter((a, i, arr) => arr.indexOf(a) === i);
  $('#cmp-chips').innerHTML = topAssets.map((a) => `<button class="chip ${ids.includes(a.id) ? 'on' : ''}" data-act="cmpa" data-v="${a.id}">${a.id}</button>`).join('');
  if (!ids.length) { $('#cmp-ch').innerHTML = ''; $('#cmp-tb').innerHTML = '<tbody><tr><td class="sub">Pilih minimal satu aset.</td></tr></tbody>'; return; }
  const ser = ids.map((id) => { const x = dailyCloses(A[id], d + 1); return { id, x, r: x.map((v) => (v / (x[0] || 1)) * 100) }; });
  drawChart($('#cmp-ch'), ser.map((q, i) => ({ data: q.r, c: '--s' + (i + 1), name: q.id, w: 2 })), { h: 255, yfmt: (v) => nf(v, 0), xl: (i, m) => agoD(m - 1 - i), label: 'Kinerja relatif lintas aset' });
  const lr = (x) => { const r = []; for (let i = 1; i < x.length; i++) r.push(Math.log(x[i] / (x[i - 1] || 1))); return r; };
  const cor = (a, b) => { const ma = avg(a), mb = avg(b); let c = 0, va = 0, vb = 0; for (let i = 0; i < a.length; i++) { c += (a[i] - ma) * (b[i] - mb); va += (a[i] - ma) ** 2; vb += (b[i] - mb) ** 2; } return c / Math.sqrt(va * vb || 1); };
  const base = lr(ser[0].x);
  $('#cmp-tb').innerHTML = `<thead><tr><th>Aset</th><th class="r">Return</th><th class="r">Volatilitas/thn</th><th class="r">Drawdown maks.</th><th class="r hide-s">Korelasi vs ${ser[0].id}</th></tr></thead><tbody>${ser.map((q, i) => {
    const r = lr(q.x), m = avg(r), sd = Math.sqrt(avg(r.map((v) => (v - m) ** 2)));
    let pk = q.x[0], dd = 0; q.x.forEach((v) => { pk = Math.max(pk, v); dd = Math.max(dd, 1 - v / (pk || 1)); });
    const rt = q.x[q.x.length - 1] / (q.x[0] || 1) - 1;
    return `<tr><td><i style="display:inline-block;width:10px;height:10px;background:var(--s${i + 1});margin-right:6px"></i><b>${q.id}</b></td><td class="r num ${cls(rt)}">${pct(rt, 1)}</td><td class="r num">${nf(sd * Math.sqrt(252) * 100, 0)}%</td><td class="r num down">−${nf(dd * 100, 1)}%</td><td class="r num hide-s">${i ? nf(cor(base, r), 2) : '1,00'}</td></tr>`;
  }).join('')}</tbody>`;
}

/* ==========================================================================
   8. 7 KALKULATOR TRADER & INVESTOR + SHAREABLE LINK
   ========================================================================== */
let calcBuilt = false, CT = 'c5';

function renderKalkulator() {
  if (calcBuilt) { calcAll(); return; }
  calcBuilt = true;
  $('#v-kalkulator').innerHTML = `${vh('7 Alat', 'hitung', 'trader &amp; investor', 'Dari analisa posisi nyangkut, average down, cutloss recovery, fee IDX &amp; ARA/ARB, risk sizing, bunga majemuk, hingga uji DCA historis — semua bisa dibagikan lewat tautan.')}
  <div class="row" style="margin-top:20px;justify-content:space-between;flex-wrap:wrap">
    <div class="seg" id="ctabs">
      <button data-act="ctab" data-v="c5">Analisa Posisi &amp; Avg Down</button>
      <button data-act="ctab" data-v="c6">Cutloss Recovery</button>
      <button data-act="ctab" data-v="c7">Target &amp; Fee IDX / ARA</button>
      <button data-act="ctab" data-v="c4">Ukuran Posisi</button>
      <button data-act="ctab" data-v="c1">Bunga Majemuk</button>
      <button data-act="ctab" data-v="c2">Target Dana</button>
      <button data-act="ctab" data-v="c3">DCA vs Sekaligus</button>
    </div>
    <button class="btn sm primary" data-act="calc-share">Salin Tautan Perhitungan</button>
  </div>

  <!-- c5: Analisa Posisi & Average Down -->
  <div class="grid2 calc sec" id="c5">
    <div>
      <div class="sh"><h3>Analisa Posisi &amp; Simulasi Average Down</h3></div>
      <div class="form">
        ${fld('c5-avg', 'Harga rata-rata sekarang (Rp)', 8500)}
        ${fld('c5-lot', 'Jumlah lot sekarang (1 lot = 100)', 20)}
        ${fld('c5-cur', 'Harga pasar sekarang (Rp)', 6800)}
        ${fld('c5-add', 'Tambahan lot (Average Down)', 20)}
        ${fld('c5-apx', 'Harga beli tambahan (Rp)', 6800)}
        ${fld('c5-tavg', 'Target harga rata-rata (Top-Down)', 7400)}
      </div>
      <div class="insight"><b>Tips Average Down:</b> Metode <i>Bottom-Up</i> menghitung hasil dari tambahan lot kamu; metode <i>Top-Down</i> menghitung berapa lot tambahan yang dibutuhkan untuk mencapai target rata-rata baru.</div>
    </div>
    <div><div class="res" id="c5-res"></div><div class="insight" id="c5-note"></div></div>
  </div>

  <!-- c6: Cutloss & Drawdown Recovery -->
  <div class="grid2 calc sec" id="c6" hidden>
    <div>
      <div class="sh"><h3>Kalkulator Cutloss &amp; Pemulihan Drawdown</h3></div>
      <div class="form">
        ${fld('c6-m', 'Modal awal (Rp)', 50000000)}
        ${fld('c6-dd', 'Penurunan / Rugi saat ini (%)', 25, 'max="99"')}
        ${fld('c6-rg', 'Target return per trade / bulan (%)', 8)}
      </div>
      <p class="sub" style="margin-top:10px">Semakin dalam kerugian, semakin asimetris kenaikan yang dibutuhkan sekadar untuk balik modal (BEP).</p>
    </div>
    <div><div class="res" id="c6-res"></div><h4>Tabel Asimetri Drawdown</h4><div class="scroll"><table id="c6-tbl"></table></div></div>
  </div>

  <!-- c7: Target Harga, Fee IDX & ARA/ARB -->
  <div class="grid2 calc sec" id="c7" hidden>
    <div>
      <div class="sh"><h3>Target Harga, Fee Sekuritas IDX &amp; ARA/ARB</h3></div>
      <div class="form">
        ${fld('c7-b', 'Harga beli (Rp)', 5875)}
        ${fld('c7-s', 'Target harga jual (Rp)', 6500)}
        ${fld('c7-lot', 'Jumlah lot', 10)}
        ${fld('c7-fb', 'Fee beli sekuritas (%)', 0.15)}
        ${fld('c7-fs', 'Fee jual + pajak (%)', 0.25)}
      </div>
      <p class="sub" style="margin-top:10px">Batas ARA simetris BEI: Rp50–200 (±35%), Rp200–5.000 (±25%), di atas Rp5.000 (±20%); ARB simetris mengikuti aturan fraksi/papan.</p>
    </div>
    <div><div class="res" id="c7-res"></div><div class="insight" id="c7-note"></div></div>
  </div>

  <!-- c4: Ukuran Posisi -->
  <div class="grid2 calc sec" id="c4" hidden>
    <div><div class="sh"><h3>Ukuran posisi dari batas risiko</h3></div><div class="form">${fld('c4-m', 'Modal (Rp)', 50000000)}${fld('c4-k', 'Risiko per trade (%)', 1, 'max="100"')}${fld('c4-e', 'Harga masuk', 5875)}${fld('c4-s', 'Stop loss', 5600)}${fld('c4-tp', 'Target profit', 6600)}${fld('c4-f', 'Biaya per transaksi (%)', 0.15)}</div><p class="sub" style="margin-top:10px">Stop loss di bawah harga masuk dihitung sebagai posisi beli (long); di atasnya sebagai short.</p></div>
    <div><div class="res" id="c4-res"></div><div class="insight" id="c4-note"></div></div>
  </div>

  <!-- c1: Bunga Majemuk -->
  <div class="grid2 calc sec" id="c1" hidden>
    <div><div class="sh"><h3>Bunga majemuk + setoran bulanan</h3></div><div class="form">${fld('c1-p0', 'Modal awal (Rp)', 10000000)}${fld('c1-pm', 'Setoran per bulan (Rp)', 1000000)}${fld('c1-r', 'Return per tahun (%)', 12)}${fld('c1-y', 'Lama (tahun)', 10, 'max="60"')}${fld('c1-i', 'Inflasi per tahun (%)', 3)}</div></div>
    <div><div class="res" id="c1-res"></div><div class="chartbox" id="c1-ch"></div></div>
  </div>

  <!-- c2: Target Dana -->
  <div class="grid2 calc sec" id="c2" hidden>
    <div><div class="sh"><h3>Berapa setoran per bulan?</h3></div><div class="form">${fld('c2-t', 'Target dana (Rp)', 500000000)}${fld('c2-p0', 'Modal awal (Rp)', 20000000)}${fld('c2-y', 'Waktu (tahun)', 10, 'max="60"')}${fld('c2-r', 'Asumsi return/thn (%)', 10)}</div></div>
    <div><div class="res" id="c2-res"></div><h4>Skenario return</h4><div class="scroll"><table id="c2-tbl"></table></div></div>
  </div>

  <!-- c3: DCA vs Sekaligus -->
  <div class="grid2 calc sec" id="c3" hidden>
    <div><div class="sh"><h3>DCA atau masuk sekaligus?</h3></div><div class="form"><label class="f"><span class="fl">Aset</span><select id="c3-a">${assetOpts('BBCA')}</select></label><label class="f"><span class="fl">Periode</span><select id="c3-d"><option value="30">30 hari</option><option value="45">45 hari</option><option value="60" selected>60 hari</option></select></label>${fld('c3-t', 'Total dana (Rp)', 12000000)}<label class="f"><span class="fl">Beli setiap</span><select id="c3-g"><option value="1">1 hari</option><option value="5" selected>5 hari</option><option value="10">10 hari</option><option value="20">20 hari</option></select></label></div><p class="sub" style="margin-top:10px">Menguji DCA vs Lump Sum memakai riwayat harga pasar saham IDX &amp; kripto di halaman ini.</p></div>
    <div><div class="res" id="c3-res"></div><div class="chartbox" id="c3-ch"></div></div>
  </div>`;
  calcAll();
}

function calcAll() {
  if (!$('#ctabs')) return;
  $$('#ctabs button').forEach((b) => b.classList.toggle('on', b.dataset.v === CT));
  $$('.calc').forEach((e) => { e.hidden = e.id !== CT; });
  ({ c1: calc1, c2: calc2, c3: calc3, c4: calc4, c5: calc5, c6: calc6, c7: calc7 })[CT]();
}

function calc5() {
  const avgP = num('c5-avg'), lot = num('c5-lot'), cur = num('c5-cur'), addLot = num('c5-add'), addPx = num('c5-apx'), tgtAvg = num('c5-tavg');
  const sh = lot * 100, cost = sh * avgP, val = sh * cur, pl = val - cost, plp = cost > 0 ? pl / cost : 0;
  const gainBep = cur > 0 ? Math.max(0, avgP / cur - 1) : 0;
  const newSh = (lot + addLot) * 100, addCost = addLot * 100 * addPx, newAvg = newSh > 0 ? (cost + addCost) / newSh : 0;
  const newGainBep = cur > 0 ? Math.max(0, newAvg / cur - 1) : 0;

  let topDownTxt = 'Target rata-rata harus berada di antara harga beli tambahan dan harga rata-rata lama.';
  if (tgtAvg > addPx && tgtAvg < avgP && lot > 0) {
    const needLot = Math.ceil((lot * (avgP - tgtAvg)) / (tgtAvg - addPx));
    topDownTxt = `<b>Mode Top-Down:</b> Untuk menurunkan rata-rata ke <b>${rp(tgtAvg)}</b> di harga <b>${rp(addPx)}</b>, butuh tambahan <b>${nf(needLot, 0)} lot</b> (modal tambahan <b>${rp(needLot * 100 * addPx)}</b>).`;
  }
  $('#c5-res').innerHTML =
    tile('Floating P/L saat ini', rp(pl) + ' (' + pct(plp, 1) + ')', cls(pl)) +
    tile('Kenaikan wajib ke BEP', '+' + nf(gainBep * 100, 1) + '%', gainBep > 0.25 ? 'down' : '') +
    tile('Rata-rata baru (Bottom-Up)', rp(newAvg)) +
    tile('Total lot &amp; modal baru', nf(lot + addLot, 0) + ' lot · ' + rp(cost + addCost)) +
    tile('BEP baru setelah Avg Down', '+' + nf(newGainBep * 100, 1) + '%', 'up') +
    tile('Modal tambahan dibutuhkan', rp(addCost));
  $('#c5-note').innerHTML = topDownTxt;
}

function calc6() {
  const m = num('c6-m'), dd = clamp(num('c6-dd'), 1, 99) / 100, rg = Math.max(0.5, num('c6-rg')) / 100;
  const rem = m * (1 - dd), need = dd / (1 - dd), periods = Math.ceil(Math.log(1 + need) / Math.log(1 + rg));
  $('#c6-res').innerHTML =
    tile('Sisa modal', rp(rem), 'down') +
    tile('Kerugian nominal', rp(-(m - rem)), 'down') +
    tile('Kenaikan wajib untuk BEP', '+' + nf(need * 100, 1) + '%', need > 0.5 ? 'down' : 'warn') +
    tile('Estimasi periode pulih', periods + '× profit @ ' + nf(rg * 100, 1) + '%');
  const rows = [5, 10, 15, 20, 30, 40, 50, 60, 75, 80];
  $('#c6-tbl').innerHTML = `<thead><tr><th>Drawdown</th><th class="r">Kenaikan Wajib BEP</th><th class="r">Sisa dari ${rp(m)}</th></tr></thead><tbody>${rows.map((d) => {
    const r = d / (100 - d);
    return `<tr class="${Math.abs(d - dd * 100) < 3 ? 'sel' : ''}"><td class="num down">−${d}%</td><td class="r num"><b>+${nf(r * 100, 1)}%</b></td><td class="r num">${rp(m * (1 - d / 100))}</td></tr>`;
  }).join('')}</tbody>`;
}

function calc7() {
  const b = num('c7-b'), s = num('c7-s'), lot = num('c7-lot'), fb = num('c7-fb') / 100, fs = num('c7-fs') / 100;
  const sh = lot * 100, buyGross = b * sh, buyFee = buyGross * fb, buyNet = buyGross + buyFee;
  const sellGross = s * sh, sellFee = sellGross * fs, sellNet = sellGross - sellFee;
  const netPl = sellNet - buyNet, netPct = buyNet > 0 ? netPl / buyNet : 0;
  const bep = (b * (1 + fb)) / Math.max(0.0001, 1 - fs);
  const araPct = b <= 200 ? 0.35 : b <= 5000 ? 0.25 : 0.20;
  const araPx = Math.floor(b * (1 + araPct)), arbPx = Math.ceil(b * (1 - araPct));
  $('#c7-res').innerHTML =
    tile('Net Profit / Loss', rp(netPl) + ' (' + pct(netPct, 2) + ')', cls(netPl)) +
    tile('Harga Impas (BEP + Fee)', rp(Math.ceil(bep))) +
    tile('Total Beli (termasuk fee)', rp(buyNet)) +
    tile('Total Terima Jual (bersih)', rp(sellNet)) +
    tile('Total Biaya Sekuritas', rp(buyFee + sellFee), 'down') +
    tile('Batas ARA / ARB (±' + nf(araPct * 100, 0) + '%)', rp(araPx) + ' / ' + rp(arbPx));
  $('#c7-note').innerHTML = `Dengan total biaya transaksi ${nf((fb + fs) * 100, 2)}%, saham harus naik minimal <b>+${nf((bep / (b || 1) - 1) * 100, 2)}%</b> (ke ${rp(Math.ceil(bep))}) agar benar-benar impas.`;
}

function calc1() {
  const p0 = num('c1-p0'), pm = num('c1-pm'), r = num('c1-r'), y = clamp(Math.round(num('c1-y')), 1, 60), inf = num('c1-i'), m = r / 1200;
  let b = p0, dep = p0; const bal = [p0], dp = [p0];
  for (let k = 1; k <= y * 12; k++) { b = b * (1 + m) + pm; dep += pm; if (k % 12 === 0) { bal.push(b); dp.push(dep); } }
  $('#c1-res').innerHTML = tile('Nilai akhir', rp(b)) + tile('Total setoran', rp(dep)) + tile('Keuntungan', rp(b - dep), 'up') + tile('Daya beli hari ini', rp(b / Math.pow(1 + inf / 100, y)));
  drawChart($('#c1-ch'), [{ name: 'Nilai', data: bal, c: '--accent', area: true }, { name: 'Setoran', data: dp, c: '--muted', dash: true, dot: false, w: 1.4 }], {
    h: 230, yfmt: (v) => (v >= 1e9 ? nf(v / 1e9, 1) + ' M' : nf(v / 1e6, 0) + ' jt'), tfmt: rp, xl: (i) => 'Thn ' + i, label: 'Pertumbuhan investasi',
  });
}
function calc2() {
  const t = num('c2-t'), p0 = num('c2-p0'), y = clamp(Math.round(num('c2-y')), 1, 60), r = num('c2-r'), n = y * 12;
  const need = (rr) => { const m = rr / 1200, fv0 = p0 * Math.pow(1 + m, n); if (fv0 >= t) return 0; return m === 0 ? (t - p0) / n : ((t - fv0) * m) / (Math.pow(1 + m, n) - 1); };
  const base = need(r);
  $('#c2-res').innerHTML = tile('Setoran per bulan', rp(base)) + tile('Total disetor', rp(base * n + p0)) + tile('Hasil investasi', rp(Math.max(0, t - base * n - p0)), 'up') + tile('Tanpa investasi (0%)', rp(need(0)));
  $('#c2-tbl').innerHTML = `<thead><tr><th>Return/tahun</th><th class="r">Setoran/bulan</th><th class="r">Selisih</th></tr></thead><tbody>${[Math.max(0, r - 4), r, r + 4].map((x) => { const v = need(x); return `<tr><td class="num">${nf(x, 1)}%</td><td class="r num">${rp(v)}</td><td class="r num ${cls(base - v)}">${x === r ? '—' : rp(v - base)}</td></tr>`; }).join('')}</tbody>`;
}
function calc3() {
  const a = A[$('#c3-a').value]; if (!a) return;
  const days = +$('#c3-d').value || 60, gap = +$('#c3-g').value || 5, tot = num('c3-t');
  const s = dailyCloses(a, days), nb = Math.max(1, Math.floor(days / gap)), per = tot / nb, pend = [];
  for (let k = 0; k < nb; k++) pend.push(k * gap);
  const lump = s.map((v) => (tot / (s[0] || 1)) * v); let u = 0, sp = 0;
  const dca = s.map((v, i) => { while (pend.length && pend[0] <= i) { u += per / (s[pend[0]] || 1); sp += per; pend.shift(); } return u * v + (tot - sp); });
  const l = lump[s.length - 1], d = dca[s.length - 1], avgP = sp / (u || 1);
  $('#c3-res').innerHTML = tile('Sekaligus', rp(l) + ' (' + pct(l / tot - 1, 1) + ')', cls(l - tot)) + tile('DCA ' + nb + '× beli', rp(d) + ' (' + pct(d / tot - 1, 1) + ')', cls(d - tot)) + tile('Pemenang', d > l ? 'DCA' : 'Sekaligus') + tile('Rata-rata DCA vs awal', pct(avgP / (s[0] || 1) - 1, 1));
  drawChart($('#c3-ch'), [{ name: 'Sekaligus', data: lump, c: '--accent', w: 1.8 }, { name: 'DCA', data: dca, c: '--s3', w: 1.8 }], { h: 230, yfmt: (v) => nf(v / 1e6, 1) + ' jt', tfmt: rp, xl: (i, m) => agoD(m - 1 - i), label: 'DCA dibanding sekaligus' });
}
function calc4() {
  const m = num('c4-m'), k = num('c4-k') / 100, e = num('c4-e'), s = num('c4-s'), tp = num('c4-tp'), f = num('c4-f') / 100;
  const dist = Math.abs(e - s);
  if (!(e > 0) || !dist) { $('#c4-res').innerHTML = ''; $('#c4-note').textContent = 'Isi harga masuk dan stop loss yang berbeda.'; return; }
  const long = s < e, risk = m * k, units = risk / (dist + e * f * 2), val = units * e, reward = long ? tp - e : e - tp, rr = reward / dist, gain = units * reward - val * f * 2;
  $('#c4-res').innerHTML = tile('Jumlah lembar / unit', nf(units, units < 1 ? 6 : 0) + (units >= 100 ? ` (${nf(Math.floor(units / 100), 0)} lot)` : '')) + tile('Nilai posisi', rp(val)) + tile('Rugi maksimum', rp(-risk), 'down') + tile('Laba di target', reward > 0 ? rp(gain) : 'target salah arah', reward > 0 ? 'up' : 'down') + tile('Rasio risk:reward', '1 : ' + nf(Math.max(rr, 0), 2)) + tile('Win rate impas', rr > 0 ? nf(100 / (1 + rr), 0) + '%' : '—');
  $('#c4-note').innerHTML = (val > m ? `<b>Posisi lebih besar dari modal (${nf(val / m, 1)}×).</b> Perkecil risiko % atau perlebar jarak stop loss.` : `Posisi memakai ${nf((val / m) * 100, 0)}% dari modal.`) + (rr > 0 && rr < 1.5 ? ` Rasio ${nf(rr, 2)} tergolong tipis; butuh win rate di atas ${nf(100 / (1 + rr), 0)}% untuk impas.` : '');
}

function shareCalcUrl() {
  const sec = $('#' + CT); if (!sec) return;
  const params = new URLSearchParams({ tab: CT });
  $$('input,select', sec).forEach((el) => { if (el.id) params.set(el.id, el.value); });
  const url = location.origin + location.pathname + '#kalkulator?' + params.toString();
  try { navigator.clipboard.writeText(url).then(() => toast('Tautan perhitungan disalin ke clipboard!', 'good'), () => toast('Salin URL dari address bar', 'good')); } catch (e) {}
  history.replaceState(null, '', '#kalkulator?' + params.toString());
}

function applyCalcParams(qs) {
  const p = new URLSearchParams(qs);
  const tab = p.get('tab');
  if (tab && /^c[1-7]$/.test(tab)) CT = tab;
  if (!calcBuilt) renderKalkulator();
  p.forEach((v, k) => { if (k !== 'tab') { const el = document.getElementById(k); if (el) el.value = v; } });
  calcAll();
}

/* ==========================================================================
   9. RUANG BELAJAR & 10. TENTANG
   ========================================================================== */
const GLOS = [
  ['IHSG (IDX Composite)', 'Indeks Harga Saham Gabungan yang mengukur kinerja keseluruhan saham tercatat di Bursa Efek Indonesia (BEI).'],
  ['Lot (Saham IDX)', 'Satuan perdagangan saham di BEI. 1 lot sama dengan 100 lembar saham.'],
  ['ARA & ARB', 'Auto Rejection Atas & Bawah — batas maksimum kenaikan dan penurunan harga saham dalam satu hari bursa (20%–35% tergantung fraksi harga).'],
  ['Golden Pocket (Fibonacci)', 'Zona retracement antara 50% hingga 61,8% dari ayunan harga (swing low ke swing high) yang sering dipantau trader untuk mencari titik pantulan tren.'],
  ['Regime Pasar (Bull / Bear)', 'Kondisi tren makro pasar secara menyeluruh berdasarkan kombinasi IHSG, S&P 500, VIX, kurs USD/IDR, dan DXY untuk menentukan batas eksposur modal.'],
  ['Average Down', 'Menambah pembelian aset yang harganya sedang turun agar harga rata-rata kepemilikan lebih rendah. Berbahaya jika dilakukan tanpa batas risiko pada aset berfundamental lemah.'],
  ['Drawdown & Recovery', 'Penurunan nilai dari puncak ke lembah. Sifatnya asimetris: rugi 50% butuh kenaikan 100% hanya untuk kembali impas.'],
  ['DCA (Dollar Cost Averaging)', 'Membeli dengan nominal tetap secara berkala tanpa menebak waktu terbaik.'],
  ['VaR (Value at Risk)', 'Perkiraan rugi harian yang hanya terlampaui pada sebagian kecil hari (mis. 5%). Bukan batas rugi terburuk.'],
  ['Korelasi', 'Ukuran kesearahan gerak dua aset (−1 sampai +1). Menggabungkan saham IDX, emas, dan kripto membantu menurunkan korelasi portofolio.'],
  ['Profit Factor', 'Perbandingan total laba kotor dibagi total rugi kotor pada jurnal trading. Di atas 1,5 menandakan keunggulan sistem yang sehat.'],
  ['RSI & Moving Average', 'RSI mengukur kejenuhan momentum (0–100); MA menghaluskan arah tren rata-rata N periode terakhir.'],
  ['Backtest & Overfitting', 'Menguji aturan pada data historis. Overfitting terjadi saat parameter terlalu dipaksakan pas dengan masa lalu sehingga gagal di masa depan.'],
  ['Monte Carlo', 'Simulasi ratusan jalur acak untuk melihat rentang probabilitas hasil, bukan satu angka tunggal.'],
];
const CHK = [
  'Dana darurat 3–6 bulan pengeluaran sudah aman di luar pasar',
  'Sudah mengecek Regime Risiko Makro hari ini sebelum menentukan besar eksposur',
  'Ada rencana tertulis sebelum klik beli: harga masuk, stop loss, dan ukuran posisi',
  'Uang investasi bukan dana kebutuhan mendesak atau hasil utang/pinjol',
  'Tidak mengejar harga karena FOMO atau pom-pom tanpa mengecek risiko',
  'Mencatat transaksi di Jurnal untuk mengevaluasi win rate dan disiplin',
];
const QUIZ = [
  { q: 'Jika sebuah portofolio turun 50%, berapa persen kenaikan yang dibutuhkan sekadar untuk balik modal (BEP)?', o: ['50%', '75%', '100%', '150%'], a: 2, e: 'Dari 100 turun 50% menjadi 50. Untuk kembali ke 100, 50 harus naik 50 lagi alias +100%.' },
  { q: 'Di Bursa Efek Indonesia (BEI), 1 lot saham setara dengan…', o: ['10 lembar', '50 lembar', '100 lembar', '1.000 lembar'], a: 2, e: 'Satuan standar transaksi pasar reguler di BEI adalah 1 lot = 100 lembar saham.' },
  { q: 'Zona "Golden Pocket" pada Fibonacci Retracement umumnya berada di kisaran…', o: ['0% – 10%', '23,6% – 38,2%', '50% – 61,8%', '90% – 100%'], a: 2, e: 'Area 50% sampai 61,8% sering menjadi zona keseimbangan tempat pelaku pasar mencari pullback tren.' },
  { q: 'Saat indeks VIX melonjak tinggi dan IHSG di bawah MA20, langkah manajemen risiko yang tepat adalah…', o: ['All-in dengan margin', 'Menurunkan eksposur modal dan memperbesar kas/aset defensif', 'Menghapus stop loss', 'Membeli saham paling tidak likuid'], a: 1, e: 'Regime risiko tinggi/ekstrem menuntut perlindungan modal melalui ukuran posisi lebih kecil dan cadangan kas.' },
  { q: 'Apa tujuan utama diversifikasi lintas aset (mis. Saham IDX + Emas + Kripto)?', o: ['Menjamin profit tiap hari', 'Menurunkan korelasi agar satu kejatuhan sektor tidak menghancurkan seluruh portofolio', 'Menghindari fee sekuritas', 'Menggandakan volatilitas'], a: 1, e: 'Aset berkorelasi rendah/negatif (seperti emas terhadap aset berisiko) membantu menstabilkan drawdown.' },
  { q: 'Fungsi utama Profit Factor pada jurnal trading adalah…', o: ['Mengukur jumlah berita per hari', 'Membandingkan total laba kotor terhadap total rugi kotor', 'Menghitung batas ARA', 'Menentukan kurs USD/IDR'], a: 1, e: 'Profit Factor > 1 berarti sistem menghasilkan lebih banyak uang saat menang dibanding yang hilang saat kalah.' },
  { q: 'Backtest menghasilkan return +80% di data 60 hari terakhir. Artinya…', o: ['Strategi pasti untung bulan depan', 'Bisa jadi hasil overfitting atau cocok hanya di satu regime pasar', 'Tidak perlu stop loss lagi', 'Langsung aman pakai leverage 10×'], a: 1, e: 'Backtest adalah uji kewajaran, bukan ramalan. Selalu perhatikan drawdown dan kondisi regime pasar.' },
];
let QZ = { i: 0, score: 0, pick: null, done: false }, belBuilt = false, tenBuilt = false;

function quizHTML() {
  if (QZ.done) return `<div class="insight"><b class="num">Skor ${QZ.score}/${QUIZ.length}</b><p style="margin:6px 0 0">${QZ.score === QUIZ.length ? 'Sempurna!' : QZ.score >= QUIZ.length * 0.6 ? 'Bagus. Tinjau ulang istilah yang terlewat di samping.' : 'Pelajari daftar istilah dan coba lagi.'}</p></div><p style="margin-top:10px"><button class="btn sm" data-act="qz-restart">Ulangi kuis</button></p>`;
  const q = QUIZ[QZ.i];
  return `<div class="sub">Pertanyaan ${QZ.i + 1} dari ${QUIZ.length}</div><h4>${q.q}</h4><div class="opts">${q.o.map((t, k) => `<button class="opt ${QZ.pick === null ? '' : k === q.a ? 'ok' : k === QZ.pick ? 'bad' : ''}" data-act="qz-pick" data-k="${k}" ${QZ.pick !== null ? 'disabled' : ''}>${t}</button>`).join('')}</div>${QZ.pick !== null ? `<p class="exp">${q.e}</p><button class="btn primary" data-act="qz-next">${QZ.i === QUIZ.length - 1 ? 'Lihat skor' : 'Lanjut'}</button>` : ''}`;
}
function renderBelajar() {
  if (belBuilt) return; belBuilt = true;
  const ck = store.get('chk', []);
  $('#v-belajar').innerHTML = `${vh('Ruang', 'belajar', '', 'Glosarium pasar saham IDX, kripto, manajemen risiko makro, daftar cek disiplin, dan kuis singkat.')}
  <div class="grid2 sec">
    <div><div class="sh"><h3>Kuis Cepat</h3></div><div id="quiz">${quizHTML()}</div><div class="sh" style="margin-top:26px"><h3>Checklist Sebelum Eksekusi</h3></div>${CHK.map((t, i) => `<label class="chk"><input type="checkbox" data-chk="${i}" ${ck.includes(i) ? 'checked' : ''}> ${t}</label>`).join('')}</div>
    <div class="acc"><div class="sh"><h3>Glosarium (${GLOS.length} Istilah)</h3></div>${GLOS.map((g) => `<details><summary>${g[0]}</summary><p class="sub" style="font-size:.88rem;margin-top:6px">${g[1]}</p></details>`).join('')}</div>
  </div>`;
}

function renderTentang() {
  if (tenBuilt) return; tenBuilt = true;
  $('#v-tentang').innerHTML = `${vh('Tentang', 'Ledgerline', '', 'Terminal riset, manajemen risiko makro, Fibo scanner, berita bersentimen, portofolio VaR, simulator, dan lab kuantitatif multi-aset tanpa login dan tanpa framework berat.')}
  <div class="grid2 sec">
    <div>
      <div class="sh"><h3>Keunggulan Fitur</h3></div>
      <ul class="plain">
        <li><b>Multi-Aset Terintegrasi:</b> 30+ saham likuid IDX (plus muat on-demand kode BEI apa pun), 10 kripto utama Binance live, dan emas (PAXG/gram).</li>
        <li><b>Manajemen Risiko Makro:</b> 10 indikator global/lokal (<code>IHSG</code>, <code>S&amp;P 500</code>, <code>VIX</code>, <code>USD/IDR</code>, <code>DXY</code>, <code>US 10Y</code>, <code>Minyak</code>, <code>Emas</code>, <code>Nasdaq</code>, <code>BTC</code>) terhubung langsung ke rekomendasi eksposur &amp; cek portofolio.</li>
        <li><b>Fibo Scanner &amp; Peringkat:</b> Pemindaian zona Fibonacci, pola candlestick, skor setup <code>/100</code>, peringkat konsistensi, dan tombol <i>One-Click Backtest</i>.</li>
        <li><b>Berita &amp; Peta Sentimen:</b> Feed media finansial Indonesia &amp; kripto dengan deteksi aksi korporasi, skor sentimen, dan penanda berita langsung di grafik harga.</li>
        <li><b>7 Kalkulator + Tautan Bagikan:</b> Analisa Posisi &amp; Average Down, Cutloss Recovery, Target/Fee IDX &amp; ARA/ARB, Risk Sizing, Bunga Majemuk, Target Dana, dan DCA vs Sekaligus.</li>
        <li><b>Eksekusi &amp; Lab Kuantitatif:</b> Portofolio (VaR 95%, korelasi, rebalancing), Paper Trading + Jurnal Trade Nyata (Profit Factor &amp; evaluasi psikologi), Backtest (Fibo/MA/RSI), dan Monte Carlo 800 jalur.</li>
      </ul>
    </div>
    <div>
      <div class="sh"><h3>Arsitektur &amp; Sumber Data</h3></div>
      <ul class="plain">
        <li><b>Tanpa Framework &amp; Library Grafik:</b> Seluruh grafik garis, candlestick, overlay Fibonacci, marker berita, donut, dan treemap squarified dibangun dengan SVG murni.</li>
        <li><b>Saham IDX &amp; Makro:</b> Endpoint publik Yahoo Finance via Netlify Function (<code>/.netlify/functions/market</code>) dengan cache CDN 5 menit.</li>
        <li><b>Kripto &amp; Emas:</b> Binance REST + WebSocket real-time dan Order Book langsung; kurs via ExchangeRate-API.</li>
        <li><b>Berita &amp; Sentimen:</b> RSS CNBC Indonesia, Antara Bursa, Detik Finance, Sindonews Ekbis, Cointelegraph, Decrypt, dan CoinDesk via <code>/.netlify/functions/news</code>.</li>
        <li><b>Pintasan Keyboard:</b> <kbd>Ctrl+K</kbd> / <kbd>/</kbd> cari cepat · <kbd>1–9</kbd> <kbd>0</kbd> pindah menu · <kbd>C</kbd> tukar IDR/USD · <kbd>T</kbd> ganti tema · <kbd>L</kbd> jeda/lanjut live.</li>
      </ul>
      <div class="notice"><b>Disclaimer Finansial:</b> Seluruh data, skor setup, sentimen berita, hasil backtest, dan kalkulasi pada Ledgerline bersifat informatif dan edukatif, bukan ajakan membeli atau menjual efek/aset kripto tertentu.</div>
    </div>
  </div>`;
}

function csvJ() {
  if (!SIM.trades.length) return toast('Belum ada transaksi simulator', 'bad');
  dlCSV('ledgerline-simulator.csv', [['waktu', 'aksi', 'aset', 'jenis', 'jumlah', 'harga_usd', 'biaya_usd', 'pl_usd', 'catatan'], ...SIM.trades.map((t) => [new Date(t.t).toISOString(), t.side, t.id, t.type, t.qty, t.price, t.fee, t.pl === null ? '' : t.pl, t.note || ''])]);
}
function csvReal() {
  if (!JRN.length) return toast('Belum ada catatan jurnal nyata', 'bad');
  dlCSV('ledgerline-jurnal-nyata.csv', [['tanggal', 'ticker', 'strategi', 'masuk_idr', 'keluar_idr', 'jumlah', 'pl_idr', 'return_pct', 'psikologi', 'catatan'], ...JRN.map((x) => [new Date(x.t).toISOString(), x.tk, x.st, x.en, x.ex, x.q, x.pl, (x.pct * 100).toFixed(2), x.psy, x.nt || ''])]);
}
function csvP() {
  const rows = pfRows(); if (!rows.length) return toast('Portofolio kosong', 'bad');
  dlCSV('ledgerline-portofolio.csv', [['aset', 'pasar', 'jumlah', 'avg_usd', 'harga_usd', 'nilai_usd', 'pl_usd', 'pl_pct', 'bobot_pct'], ...rows.map((r) => [r.h.id, r.a.market, r.h.qty, r.h.avg, r.a.price, r.v, r.pl, (r.plp * 100).toFixed(2), (r.w * 100).toFixed(2)])]);
}

Object.assign(LL, {
  SS, BT_CFG, CMP, QZ, QUIZ,
  getPF: () => PF, setPF: (v) => { PF = v; savePF(); }, getPfEdit: () => pfEdit, setPfEdit: (v) => { pfEdit = v; },
  getPT: () => PT, getPfExposure, pfCancel: () => { pfEdit = null; if ($('#pf-ft')) { $('#pf-ft').textContent = 'Tambah posisi'; $('#pf-sub').textContent = 'Tambah ke posisi'; $('#pf-cx').hidden = true; } },
  getSIM: () => SIM, resetSIM: () => { SIM = newSim(); saveSim(); }, saveSim,
  getJRN: () => JRN, addJRN: (x) => { JRN.unshift(x); saveJrn(); }, delJRN: (i) => { JRN.splice(i, 1); saveJrn(); },
  setLT: (v) => { LT = v; }, setCT: (v) => { CT = v; },
  resetToolsBuilt: () => { pfBuilt = simBuilt = labBuilt = false; },
  renderPortofolio, fillPF, updReb, tickPF,
  renderSimulator, fillSim, fillJournal, prevOrder, refPx, pctOrder, placeOrder, checkOrders, recordEq, tickSim,
  renderLab, labAll, labBT, labMC, labCMP,
  renderKalkulator, calcAll, shareCalcUrl, applyCalcParams,
  renderBelajar, quizHTML, renderTentang,
  csvJ, csvReal, csvP,
});
})();
