/* Ledgerline · halaman isi: Analisis Emiten (#emiten?id=KODE) dan Laporan Pasar Harian (#laporan).
   Semua teks analisis disusun otomatis dari data yang sedang dimuat (harga, teknikal,
   berita, makro). Tidak ada teks yang dikarang di luar data itu. */
(function () {
'use strict';
const LL = window.LL;
const {
  $, $$, nf, pct, cls, clamp, sum, avg, esc, toast, vh, tile,
  getCur, money, moneyAsset, axisMoney, rp,
  NET, MACRO, NEWS, ASSETS, A, isReady,
  chg, dailyCloses, volDaily, computeTech, drawChart, spark, loadStockOnDemand,
} = LL;

/* ---------- util ---------- */
const HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const tglPanjang = (d) => `${HARI[d.getDay()]}, ${d.getDate()} ${BULAN[d.getMonth()]} ${d.getFullYear()}`;
const ready = () => ASSETS.filter((a) => isReady(a) && a.s && a.s.length > 5);
const newsOf = (id) => NEWS.items.filter((x) => x.g && x.g.includes(id));
const sameDay = (t, d) => { const x = new Date(t); return x.getFullYear() === d.getFullYear() && x.getMonth() === d.getMonth() && x.getDate() === d.getDate(); };
const pctTxt = (f, d = 1) => (f >= 0 ? 'naik ' : 'turun ') + nf(Math.abs(f * 100), d) + '%';
const mkt = (a) => (a.market === 'IDX' ? 'saham' : a.market === 'CRYPTO' ? 'aset kripto' : 'aset');
const reg = () => (MACRO.ok && MACRO.regimes && (MACRO.regimes[MACRO.tf] || MACRO.regimes.weekly)) || null;
const macro = (id) => (MACRO.ok ? (MACRO.items || []).find((x) => x.id === id) : null);
async function copyText(t, okMsg) {
  try { await navigator.clipboard.writeText(t); toast(okMsg, 'good'); }
  catch (e) {
    const ta = document.createElement('textarea'); ta.value = t; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); toast(okMsg, 'good'); } catch (_) { toast('Gagal menyalin', 'bad'); }
    ta.remove();
  }
}

/* ---------- inti analisis per aset ---------- */
const LV_ORDER = ['0%', '23.6%', '38.2%', '50%', '61.8%', '78.6%', '100%'];
function analyze(a) {
  const t = computeTech(a);
  const p = a.price;
  const dc = dailyCloses(a, 60);
  const ma20 = t.ma20 || avg(dc.slice(-20));
  const ma50 = avg(dc.slice(-50));
  const c1 = chg(a, 1), c7 = chg(a, 7), c30 = chg(a, 30);
  const atr = (t.atrPct || volDaily(a, 14) * 100) / 100;
  const lv = LV_ORDER.map((k) => ({ k, v: t.fiboLevels[k] })).filter((x) => x.v > 0);
  // target naik minimal setengah ATR dari harga, supaya resisten yang menempel harga tidak dipakai sebagai target
  const above = lv.filter((x) => x.v > p * (1 + Math.max(0.5 * atr, 0.004))).sort((x, y) => x.v - y.v);
  const below = lv.filter((x) => x.v < p * 0.998).sort((x, y) => y.v - x.v);
  const res1 = above[0] || { k: 'swing high', v: Math.max(t.swingHi, p * (1 + 2 * atr)) };
  const res2 = above[1] || null;
  const sup1 = below[0] || { k: 'swing low', v: Math.min(t.swingLo, p * (1 - 2 * atr)) };
  const stop = sup1.v * (1 - Math.max(atr, 0.01));
  const risk = Math.max(p - stop, p * 0.005), reward = Math.max(res1.v - p, 0);
  const rr = reward / risk;

  // Komponen skor setup (dibaca dari aturan computeTech, dipakai untuk penjelasan)
  const rsi = t.rsi14;
  const parts = [];
  const zonePts = { 'Golden Pocket': 18, 'Breakout': 16, 'Koreksi Sehat': 14, 'Equilibrium': 8, 'Diskon Dalam': 6, 'Breakdown': -18 }[t.fiboZone] || 0;
  parts.push({ k: 'Zona Fibonacci: ' + t.fiboZone, v: zonePts });
  parts.push({ k: p > ma20 ? 'Harga di atas MA20' : 'Harga di bawah MA20', v: p > ma20 ? 8 : -6 });
  if (ma20 > ma50) parts.push({ k: 'MA20 di atas MA50 (tren menengah naik)', v: 6 });
  parts.push({ k: `RSI 14 di ${nf(rsi, 0)}`, v: rsi >= 32 && rsi <= 58 ? 8 : rsi > 75 ? -10 : 0 });
  (t.candles || []).forEach((c) => parts.push({ k: 'Pola candle ' + c.name, v: c.bias === 'bull' ? 7 : c.bias === 'bear' ? -7 : 0 }));
  // Saham IDX: skor dihitung di server, jadi pakai rinciannya langsung agar angkanya selalu cocok
  if (a.market === 'IDX' && a.scoreParts && a.scoreParts.length) parts.splice(0, parts.length, ...a.scoreParts);

  // Berita
  const nw = newsOf(a.id);
  const ns = nw.length ? Math.round(avg(nw.map((x) => x.sc || 50))) : null;
  const acts = {};
  nw.forEach((x) => (x.act || []).forEach((ac) => { if (ac !== 'Makro & BI') acts[ac] = (acts[ac] || 0) + 1; }));

  // Peer: kategori/sektor yang sama
  const peers = ready().filter((x) => x.market === a.market && x.cat === a.cat && x.id !== a.id);

  return { a, t, p, dc, ma20, ma50, c1, c7, c30, atr, lv, res1, res2, sup1, stop, rr, rsi, parts, nw, ns, acts, peers };
}

function trendText(z) {
  const { a, p, ma20, ma50, c30 } = z;
  if (p > ma20 && ma20 > ma50) return `Tren jangka pendek dan menengah ${a.id} sama-sama naik: harga di atas MA20 dan MA20 di atas MA50. Dalam 30 hari harganya ${pctTxt(c30)}.`;
  if (p > ma20 && ma20 <= ma50) return `${a.id} sedang mencoba berbalik naik. Harga sudah di atas MA20, tapi MA20 masih di bawah MA50, jadi tren menengahnya belum terkonfirmasi. Dalam 30 hari harganya ${pctTxt(c30)}.`;
  if (p <= ma20 && ma20 > ma50) return `Tren menengah ${a.id} masih naik (MA20 di atas MA50), tapi harga sedang koreksi di bawah MA20. Dalam 30 hari harganya ${pctTxt(c30)}.`;
  return `Tekanan jual mendominasi ${a.id}: harga di bawah MA20 dan MA20 di bawah MA50. Dalam 30 hari harganya ${pctTxt(c30)}.`;
}
const ZONE_TXT = {
  'Breakout': 'Harga menembus swing high terakhir. Lanjutan naik mungkin, tapi waspadai breakout palsu bila volume tidak ikut naik.',
  'Pullback Dangkal': 'Harga hanya terkoreksi tipis dari puncak. Pembeli masih kuat, tapi ruang naik ke puncak sudah dekat.',
  'Koreksi Sehat': 'Harga berada di zona koreksi klasik 23,6 sampai 38,2%. Area ini sering dipakai untuk masuk bila muncul konfirmasi candle naik.',
  'Equilibrium': 'Harga berada di tengah rentang naik terakhir. Pasar belum memilih arah, lebih aman menunggu konfirmasi.',
  'Golden Pocket': 'Harga berada di golden pocket (50 sampai 61,8%), area pantulan yang paling sering diperhatikan trader.',
  'Diskon Dalam': 'Koreksi sudah dalam (61,8 sampai 78,6%). Peluang pantulan ada, tapi risiko tren berbalik juga besar.',
  'Zona Bottom': 'Harga mendekati swing low. Bila swing low jebol, struktur naik dianggap gagal.',
  'Breakdown': 'Harga menembus di bawah swing low. Struktur naik sebelumnya batal sampai harga kembali ke atas level itu.',
};
function momentumText(z) {
  const r = z.rsi;
  if (r >= 70) return `RSI 14 di ${nf(r, 0)} menandakan kondisi jenuh beli. Kenaikan bisa berlanjut, tapi risiko aksi ambil untung meningkat.`;
  if (r <= 30) return `RSI 14 di ${nf(r, 0)} menandakan kondisi jenuh jual. Pantulan teknikal sering terjadi di sini, tapi belum tentu awal tren naik.`;
  if (r >= 55) return `RSI 14 di ${nf(r, 0)} menunjukkan momentum naik yang sehat dan belum jenuh.`;
  if (r <= 45) return `RSI 14 di ${nf(r, 0)} menunjukkan momentum masih lemah.`;
  return `RSI 14 di ${nf(r, 0)} netral, momentum belum berpihak.`;
}
function volText(z) {
  const v = z.atr * 100;
  const lvl = z.a.market === 'IDX' ? (v >= 4 ? 'tinggi' : v >= 2 ? 'sedang' : 'rendah') : (v >= 6 ? 'tinggi' : v >= 3 ? 'sedang' : 'rendah');
  return `Rata-rata gerak harian sekitar ${nf(v, 1)}% (volatilitas ${lvl}). Artinya untuk modal Rp10 juta, ayunan harian wajar sekitar ${rp(1e7 * z.atr)}.`;
}
function newsText(z) {
  if (!z.nw.length) return `Belum ada judul berita yang menyebut ${z.a.id} di arsip 7 hari terakhir.`;
  const pos = z.nw.filter((x) => x.st === 'Positif').length, neg = z.nw.filter((x) => x.st === 'Negatif').length;
  const tone = z.ns >= 56 ? 'cenderung positif' : z.ns <= 44 ? 'cenderung negatif' : 'campuran';
  const ac = Object.keys(z.acts);
  return `${z.nw.length} judul berita menyebut ${z.a.id} (${pos} positif, ${neg} negatif), nadanya ${tone} dengan skor rata-rata ${z.ns}%.` +
    (ac.length ? ` Aksi korporasi yang terdeteksi di judul: ${ac.join(', ')}.` : '');
}
function macroText(z) {
  const r = reg(); if (!r) return '';
  if (z.a.market === 'IDX') {
    const ih = macro('IHSG');
    return `Konteks makro: regime ${r.regime} dengan risiko ${r.riskLevel.toLowerCase()}, batas eksposur aset berisiko yang disarankan ${r.exposure}%.` + (ih ? ` IHSG ${pctTxt(ih.c1d, 2)} hari ini.` : '');
  }
  return `Konteks makro: regime ${r.regime} dengan risiko ${r.riskLevel.toLowerCase()}. Aset kripto biasanya ikut tertekan saat selera risiko global turun.`;
}
function verdict(z) {
  const s = z.t.setupScore;
  const lab = s >= 70 ? 'Kuat' : s >= 55 ? 'Baik' : s >= 40 ? 'Sedang' : 'Lemah';
  const cls2 = s >= 70 ? 'up' : s >= 55 ? 'up' : s >= 40 ? 'warn' : 'down';
  let txt;
  if (s >= 70 && z.rr < 1.5) txt = `Setup teknikal ${z.a.id} kuat, tapi ruang naik ke resisten ${moneyAsset(z.a, z.res1.v)} hanya sekitar 1:${nf(z.rr, 1)} dibanding risikonya. Lebih baik menunggu harga kembali dekat support ${moneyAsset(z.a, z.sup1.v)} atau menembus resisten dengan meyakinkan.`;
  else if (s >= 70) txt = `Setup teknikal ${z.a.id} tergolong kuat dan rasio untung-rugi ke resisten terdekat sekitar 1:${nf(z.rr, 1)}. Skenario beli bertahap layak dipantau selama harga bertahan di atas ${moneyAsset(z.a, z.sup1.v)}.`;
  else if (s >= 55) txt = `Setup ${z.a.id} cukup baik, tapi belum ideal${z.rr < 1.5 ? ' karena jarak ke resisten terdekat pendek dibanding risikonya' : ''}. Lebih aman menunggu konfirmasi candle naik di dekat support.`;
  else if (s >= 40) txt = `Setup ${z.a.id} netral. Belum ada keunggulan yang jelas, jadi wajar untuk menunggu harga mendekati support atau menembus resisten.`;
  else txt = `Setup ${z.a.id} lemah. Struktur harga dan momentum belum mendukung posisi beli baru.`;
  return { lab, cls: cls2, txt };
}
function plainSummary(z) {
  const v = verdict(z), a = z.a;
  return [
    `${a.id} · ${a.name} — ${moneyAsset(a)} (${pct(z.c1, 2)} hari ini)`,
    `Setup ${z.t.setupScore}/100 (${v.lab}) · Zona ${z.t.fiboZone} · RSI ${nf(z.rsi, 0)}`,
    `Support ${moneyAsset(a, z.sup1.v)} · Resisten ${moneyAsset(a, z.res1.v)} · Batas rugi ${moneyAsset(a, z.stop)}`,
    v.txt,
    `Analisis otomatis Ledgerline, bukan saran keuangan. ${location.origin}${location.pathname}#emiten?id=${a.id}`,
  ].join('\n');
}

/* ---------- Halaman Analisis Emiten ---------- */
const EM = { id: 'BBCA' };
function emitenFromHash() {
  const qs = location.hash.split('?')[1] || '';
  const id = (new URLSearchParams(qs).get('id') || '').toUpperCase();
  return id;
}
async function renderEmiten() {
  const want = emitenFromHash();
  if (want) EM.id = want;
  if (!A[EM.id] && /^[A-Z]{4}$/.test(EM.id)) {
    $('#v-emiten').innerHTML = `${vh('Analisis', esc(EM.id), '', 'Memuat data emiten…')}`;
    await loadStockOnDemand(EM.id);
  }
  if (!A[EM.id]) EM.id = (ready()[0] || ASSETS[0]).id;
  fillEmiten();
}
function fillEmiten() {
  const el = $('#v-emiten'); if (!el) return;
  const a = A[EM.id];
  const opts = ['IDX', 'US', 'CRYPTO', 'GLOBAL', 'KOMODITAS'].map((m) => {
    const l = ASSETS.filter((x) => (isReady(x) || x.id === a.id) && x.market === m);
    return l.length ? `<optgroup label="${{ IDX: 'Saham IDX', US: 'Saham AS & ETF', CRYPTO: 'Kripto', GLOBAL: 'Indeks, valas & komoditas', KOMODITAS: 'Emas' }[m]}">${l.map((x) => `<option value="${x.id}" ${x.id === a.id ? 'selected' : ''}>${x.id} · ${esc(x.name)}</option>`).join('')}</optgroup>` : '';
  }).join('');
  const head = `${vh('Analisis', esc(a.id), '', `${esc(a.name)} · ${{ IDX: 'Bursa Efek Indonesia', US: 'Bursa AS', CRYPTO: 'Binance', GLOBAL: 'Pasar global', KOMODITAS: 'Emas (PAXG)' }[a.market] || a.market} · ${esc(a.cat || '')}. Ringkasan yang disusun otomatis dari harga, teknikal, berita, dan kondisi makro terbaru.`)}
    <div class="em-bar">
      <label class="f"><span class="fl">Pilih aset</span><select id="em-sel">${opts}</select></label>
      <label class="f"><span class="fl">Kode BEI lain</span><input id="em-code" maxlength="4" placeholder="mis. ADRO" autocomplete="off"></label>
      <button class="btn sm" data-cx="em-load">Muat</button>
      <span class="grow"></span>
      <button class="btn sm ghost" data-cx="em-link">Salin tautan</button>
      <button class="btn sm ghost" data-cx="em-text">Salin ringkasan</button>
      <a class="btn sm ghost" href="#pasar?id=${a.id}">Grafik interaktif</a>
      ${a.market === 'IDX' ? `<a class="btn sm ghost" href="/analisis/${a.id.toLowerCase()}">Arsip artikel ${a.id}</a>` : ''}
    </div>`;
  if (!isReady(a) || !a.s || a.s.length < 10) { el.innerHTML = head + '<p class="sub sec">Data harga belum siap. Coba sebentar lagi.</p>'; return; }

  const z = analyze(a), v = verdict(z), t = z.t;
  const lvRows = z.lv.map((x) => {
    const d = x.v / z.p - 1, near = Math.abs(d) < 0.015;
    return `<tr class="${near ? 'sel' : ''}"><td>Fibo ${x.k}${x.k === '0%' ? ' (swing high)' : x.k === '100%' ? ' (swing low)' : ''}</td><td class="r num">${moneyAsset(a, x.v)}</td><td class="r num ${cls(d)}">${pct(d, 1)}</td><td class="hide-s sub">${x.v > z.p ? 'resisten' : 'support'}</td></tr>`;
  }).join('');
  const modal = 1e7, riskRp = modal * 0.01, perUnit = Math.max((z.p - z.stop) * (LL.getRate ? LL.getRate() : 16000), 1e-9);
  let unitTxt;
  if (a.market === 'IDX') { const lot = Math.floor(riskRp / perUnit / 100); unitTxt = `${nf(Math.max(lot, 0))} lot (${nf(Math.max(lot, 0) * 100)} lembar)`; }
  else unitTxt = `${nf(riskRp / perUnit, 4)} ${a.id}`;
  const scoreSum = 50 + sum(z.parts.map((p) => p.v));

  el.innerHTML = head + `
  <div class="em-top sec">
    <div class="panel">
      <div class="row" style="justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:10px">
        <div><div class="big num">${moneyAsset(a)}</div>
          <div class="row" style="gap:6px;flex-wrap:wrap;margin-top:6px">
            <span class="badge ${z.c1 >= 0 ? 'bull' : 'bear'}">1H ${pct(z.c1, 2)}</span><span class="badge">7H ${pct(z.c7, 1)}</span><span class="badge">30H ${pct(z.c30, 1)}</span>
          </div></div>
        <div class="em-score ${v.cls}"><b class="num">${t.setupScore}</b><span>/100 · ${v.lab}</span></div>
      </div>
      <div class="chartbox" id="em-ch" style="margin-top:12px"></div>
      <p class="sub">Harga penutupan harian 60 hari, MA20 (putus-putus), dan level Fibonacci dari swing terakhir.</p>
    </div>
    <div class="panel em-verdict">
      <div class="sub">KESIMPULAN OTOMATIS</div>
      <h3 class="${v.cls}" style="margin:6px 0 8px">${v.lab.toUpperCase()} · ${esc(t.fiboZone)}</h3>
      <p>${esc(v.txt)}</p>
      <div class="res" style="margin-top:12px">
        ${tile('Support terdekat', moneyAsset(a, z.sup1.v))}
        ${tile('Resisten terdekat', moneyAsset(a, z.res1.v))}
        ${tile('Batas rugi (support − 1 ATR)', moneyAsset(a, z.stop), 'down')}
        ${tile('Rasio untung : rugi', '1 : ' + nf(z.rr, 1), z.rr >= 1.5 ? 'up' : 'warn')}
      </div>
      <p class="sub" style="margin-top:10px">Contoh ukuran posisi: modal Rp10 juta dengan risiko 1% (Rp100 ribu) sampai batas rugi = <b>${unitTxt}</b>.</p>
    </div>
  </div>

  <div class="sec em-art">
    <div class="sh"><h3>Analisis</h3><span class="sub">diperbarui ${new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })} WIB</span></div>
    <h4>Tren</h4><p>${esc(trendText(z))}</p>
    <h4>Posisi Fibonacci</h4><p>Harga berada di ${nf((1 - (t.fiboPos || 0)) * 100, 1)}% retracement dari swing high ${moneyAsset(a, t.swingHi)} ke swing low ${moneyAsset(a, t.swingLo)}. ${esc(ZONE_TXT[t.fiboZone] || '')}</p>
    <h4>Momentum &amp; volatilitas</h4><p>${esc(momentumText(z))} ${esc(volText(z))}</p>
    ${(t.candles || []).length ? `<h4>Pola candle terakhir</h4><p>${t.candles.map((c) => `${esc(c.name)} (${c.bias === 'bull' ? 'condong naik' : c.bias === 'bear' ? 'condong turun' : 'netral'})`).join(', ')}.</p>` : ''}
    <h4>Berita &amp; sentimen</h4><p>${esc(newsText(z))}</p>
    ${macroText(z) ? `<h4>Makro</h4><p>${esc(macroText(z))}</p>` : ''}
    <h4>Skenario</h4>
    <ul class="plain">
      <li><b class="up">Naik:</b> bila bertahan di atas ${moneyAsset(a, z.sup1.v)}, target pertama ${moneyAsset(a, z.res1.v)} (${pct(z.res1.v / z.p - 1, 1)})${z.res2 ? `, lalu ${moneyAsset(a, z.res2.v)} (${pct(z.res2.v / z.p - 1, 1)})` : ''}.</li>
      <li><b class="down">Turun:</b> bila ditutup di bawah ${moneyAsset(a, z.stop)}, skenario naik batal dan risiko lanjut ke ${moneyAsset(a, t.swingLo)}.</li>
    </ul>
  </div>

  ${a.market === 'IDX' || a.market === 'US' ? '<div class="sec" id="em-fund"><div class="sh"><h3>Fundamental</h3><span class="sub">Yahoo Finance</span></div><p class="sub">Memuat data fundamental…</p></div>' : ''}

  <div class="grid2 sec">
    <div><div class="sh"><h3>Level Kunci</h3><span class="sub">disorot = dalam 1,5% dari harga</span></div>
      <div class="scroll"><table><thead><tr><th>Level</th><th class="r">Harga</th><th class="r">Jarak</th><th class="hide-s">Peran</th></tr></thead><tbody>${lvRows}</tbody></table></div></div>
    <div><div class="sh"><h3>Kenapa skor ${t.setupScore}?</h3></div>
      <div class="scroll"><table><tbody><tr><td>Nilai awal</td><td class="r num">50</td></tr>
      ${z.parts.map((p) => `<tr><td>${esc(p.k)}</td><td class="r num ${cls(p.v)}">${p.v > 0 ? '+' : p.v < 0 ? '−' : ''}${Math.abs(p.v)}</td></tr>`).join('')}
      </tbody><tfoot><tr><td><b>Total</b> (dibatasi 12–98)</td><td class="r num"><b>${clamp(Math.round(scoreSum), 12, 98)}</b></td></tr></tfoot></table></div>
</div>
  </div>

  <div class="grid2 sec">
    <div><div class="sh"><h3>Berita ${esc(a.id)}</h3><a class="sub" href="#berita">semua berita →</a></div>
      <ul class="list anews">${z.nw.length ? z.nw.slice(0, 8).map((x) => `<li><a href="${esc(x.u)}" target="_blank" rel="noopener noreferrer"><b>${esc(x.t)}</b><span class="sub">${esc(x.s)} · ${LL.agoN(x.d)} · <span class="${x.st === 'Positif' ? 'up' : x.st === 'Negatif' ? 'down' : ''}">${x.st}</span>${(x.act || []).filter((c) => c !== 'Makro & BI').map((c) => ' · ' + esc(c)).join('')}</span></a></li>`).join('') : '<li class="sub">Belum ada berita yang menyebut kode ini.</li>'}</ul></div>
    <div><div class="sh"><h3>Pembanding ${esc(a.cat || '')}</h3></div>
      ${z.peers.length ? `<div class="scroll"><table><thead><tr><th>Kode</th><th class="r">1H</th><th class="r">30H</th><th class="r">Setup</th><th class="hide-s">Zona</th></tr></thead><tbody>
      ${[a, ...z.peers].slice(0, 8).map((x) => { const tx = computeTech(x); return `<tr class="${x.id === a.id ? 'sel' : ''}"><td><a href="#emiten?id=${x.id}"><b>${x.id}</b></a></td><td class="r num ${cls(chg(x, 1))}">${pct(chg(x, 1), 1)}</td><td class="r num ${cls(chg(x, 30))}">${pct(chg(x, 30), 1)}</td><td class="r num">${tx.setupScore}</td><td class="hide-s sub">${esc(tx.fiboZone)}</td></tr>`; }).join('')}
      </tbody></table></div>` : '<p class="sub">Belum ada aset lain di kategori yang sama.</p>'}</div>
  </div>
  <p class="sub sec">Analisis ini disusun otomatis oleh aturan yang terbuka di halaman ini, bukan oleh analis manusia, dan bukan saran keuangan. Keputusan beli atau jual tetap tanggung jawab masing-masing.</p>`;

  if (a.market === 'IDX' || a.market === 'US') fillFund(a);
  const lvRefs = z.lv.map((x) => x.v);
  const ma = z.dc.map((_, i) => (i < 19 ? null : avg(z.dc.slice(i - 19, i + 1))));
  drawChart($('#em-ch'), [
    { data: z.dc, c: z.dc[z.dc.length - 1] >= z.dc[0] ? '--up' : '--down', name: a.id, area: true },
    { data: ma, c: '--muted', name: 'MA20', dash: true, w: 1.5, dot: false },
  ], { h: 260, refs: lvRefs, yfmt: a.unit === 'pt' ? LL.ptFmt : axisMoney, xl: (i, n, full) => (n - 1 - i === 0 ? 'hari ini' : (n - 1 - i) + ' hr lalu'), label: 'Harga harian ' + a.id });
}

/* ---------- Fundamental (Yahoo Finance lewat fungsi server) ---------- */
const FUND = {};
function fundRows(f) {
  const cur = f.currency === 'IDR' ? 'Rp' : f.currency === 'USD' ? 'US$' : (f.currency ? f.currency + ' ' : '');
  const big = (v) => { const x = Math.abs(v); return x >= 1e12 ? nf(v / 1e12, 1) + ' T' : x >= 1e9 ? nf(v / 1e9, 1) + ' M' : x >= 1e6 ? nf(v / 1e6, 1) + ' jt' : nf(v, 0); };
  const P = (v, d = 1) => nf(v * 100, d) + '%';
  return [
    ['Kapitalisasi pasar', f.marketCap != null && cur + big(f.marketCap)],
    ['PER (trailing)', f.pe != null && nf(f.pe, 1) + 'x'], ['PER (forward)', f.fwdPe != null && nf(f.fwdPe, 1) + 'x'],
    ['PBV', f.pbv != null && nf(f.pbv, 2) + 'x'], ['ROE', f.roe != null && P(f.roe)], ['ROA', f.roa != null && P(f.roa)],
    ['Margin laba bersih', f.npm != null && P(f.npm)], ['Margin operasi', f.opm != null && P(f.opm)],
    ['Dividend yield', f.divYield != null && P(f.divYield, 2)], ['Rasio dividen', f.payout != null && P(f.payout)],
    ['DER', f.der != null && nf(f.der, 1) + '%'], ['Rasio lancar', f.currentRatio != null && nf(f.currentRatio, 2)],
    ['Pertumbuhan pendapatan', f.revGrowth != null && P(f.revGrowth)], ['Pertumbuhan laba', f.epsGrowth != null && P(f.epsGrowth)],
    ['EPS', f.eps != null && cur + nf(f.eps, 2)], ['Pendapatan (TTM)', f.revenue != null && cur + big(f.revenue)],
    ['Laba bersih (TTM)', f.netIncome != null && cur + big(f.netIncome)], ['Kas', f.cash != null && cur + big(f.cash)],
    ['Utang', f.debt != null && cur + big(f.debt)], ['Beta', f.beta != null && nf(f.beta, 2)],
    ['Rentang 52 minggu', f.lo52 != null && f.hi52 != null && cur + nf(f.lo52, f.lo52 < 100 ? 2 : 0) + ' – ' + cur + nf(f.hi52, f.hi52 < 100 ? 2 : 0)],
  ].filter((r) => r[1]);
}
async function fillFund(a) {
  const el = $('#em-fund'); if (!el) return;
  const sym = a.market === 'IDX' ? a.id + '.JK' : a.sym || a.id;
  let f = FUND[sym];
  if (!f) {
    try {
      const r = await fetch('/.netlify/functions/market?type=fund&sym=' + encodeURIComponent(sym));
      if (!r.ok) throw new Error(r.status);
      f = FUND[sym] = (await r.json()).item;
    } catch (e) { f = FUND[sym] = { err: true }; }
  }
  const box = $('#em-fund'); if (!box || EM.id !== a.id) return;
  if (f.err) { box.innerHTML = '<div class="sh"><h3>Fundamental</h3></div><p class="sub">Data fundamental belum tersedia untuk aset ini dari Yahoo Finance.</p>'; return; }
  const rows = fundRows(f);
  box.innerHTML = `<div class="sh"><h3>Fundamental</h3><span class="sub">Yahoo Finance · ${esc([f.sector, f.industry].filter(Boolean).join(' · '))}</span></div>
    <div class="res fund-grid">${rows.map(([k, v]) => tile(k, esc(v))).join('')}</div>
    ${f.summary ? `<details style="margin-top:10px"><summary class="sub">Profil usaha (bahasa Inggris)</summary><p class="sub" style="margin-top:6px">${esc(f.summary)}</p></details>` : ''}
    <p class="sub" style="margin-top:8px">Rasio dari laporan keuangan terakhir (trailing 12 bulan), bisa berbeda dengan sumber lain. ${a.market === 'IDX' ? `<a href="/analisis/${a.id.toLowerCase()}">Lihat arsip artikel ${a.id} →</a>` : ''}</p>`;
}

/* ---------- Laporan Pasar Harian ---------- */
function renderLaporan() { fillLaporan(); }
function topBy(list, f, n, desc = true) { return list.slice().sort((x, y) => (desc ? f(y) - f(x) : f(x) - f(y))).slice(0, n); }
function laporanData() {
  const now = new Date();
  const all = ready();
  const idx = all.filter((a) => a.market === 'IDX'), cr = all.filter((a) => a.market === 'CRYPTO');
  const tech = Object.fromEntries(all.map((a) => [a.id, computeTech(a)]));
  const sectors = {};
  idx.forEach((a) => { const k = a.cat || 'Lainnya'; (sectors[k] = sectors[k] || []).push(chg(a, 1)); });
  const sec = Object.entries(sectors).map(([k, v]) => ({ k, v: avg(v), n: v.length })).sort((x, y) => y.v - x.v);
  let today = NEWS.items.filter((x) => sameDay(x.d, now));
  const newsDay = today.length ? 'hari ini' : '24 jam terakhir';
  if (!today.length) today = NEWS.items.filter((x) => Date.now() - x.d < 86400000);
  const actG = {};
  today.forEach((x) => (x.act || []).forEach((ac) => { if (ac !== 'Makro & BI') (actG[ac] = actG[ac] || []).push(x); }));
  const tick = {};
  today.forEach((x) => (x.g || []).forEach((g) => { (tick[g] = tick[g] || []).push(x.sc || 50); }));
  const tickS = Object.entries(tick).filter(([, v]) => v.length >= 2).map(([k, v]) => ({ k, v: avg(v), n: v.length }));
  const near = all.map((a) => {
    const t = tech[a.id];
    const hits = ['38.2%', '50%', '61.8%'].map((k) => ({ k, d: t.fiboLevels[k] / a.price - 1 })).filter((x) => Math.abs(x.d) <= 0.012);
    return hits.length ? { a, k: hits[0].k, d: hits[0].d } : null;
  }).filter(Boolean).slice(0, 8);
  return {
    now, all, idx, cr, tech, sec, today, newsDay, actG, tickS, near,
    upIdx: topBy(idx, (a) => chg(a, 1), 5), dnIdx: topBy(idx, (a) => chg(a, 1), 5, false),
    upCr: topBy(cr, (a) => chg(a, 1), 3), dnCr: topBy(cr, (a) => chg(a, 1), 3, false),
    setups: topBy(all.filter((a) => tech[a.id].setupScore >= 60), (a) => tech[a.id].setupScore, 6),
    breadth: idx.length ? idx.filter((a) => chg(a, 1) > 0).length / idx.length : null,
    pos: today.filter((x) => x.st === 'Positif').length, neg: today.filter((x) => x.st === 'Negatif').length,
  };
}
function leadText(D) {
  const r = reg(), ih = macro('IHSG'), idr = macro('USDIDR'), btc = A.BTC;
  const s = [];
  if (ih) s.push(`IHSG ${pctTxt(ih.c1d, 2)} ke ${nf(ih.price, 1)}${ih.aboveMa20 ? ', masih di atas MA20' : ', di bawah MA20'}.`);
  if (D.breadth != null) s.push(`Dari ${D.idx.length} saham likuid yang dipantau, ${Math.round(D.breadth * D.idx.length)} naik dan ${D.idx.length - Math.round(D.breadth * D.idx.length)} turun.`);
  if (D.sec.length) s.push(`Sektor terkuat ${D.sec[0].k} (${pct(D.sec[0].v, 1)}), terlemah ${D.sec[D.sec.length - 1].k} (${pct(D.sec[D.sec.length - 1].v, 1)}).`);
  if (idr) s.push(`Rupiah di Rp${nf(idr.price, 0)} per dolar (${idr.c1d > 0 ? 'melemah' : 'menguat'} ${nf(Math.abs(idr.c1d * 100), 2)}%).`);
  if (btc && isReady(btc)) s.push(`Bitcoin ${pctTxt(chg(btc, 1), 2)} dalam 24 jam.`);
  if (r) s.push(`Sistem keputusan membaca regime ${r.regime} dengan risiko ${r.riskLevel.toLowerCase()}, sehingga batas eksposur aset berisiko yang disarankan ${r.exposure}%.`);
  if (D.today.length) s.push(`Dari ${D.today.length} berita ${D.newsDay}, ${D.pos} bernada positif dan ${D.neg} negatif.`);
  return s.join(' ') || 'Data pasar belum masuk. Halaman ini akan terisi otomatis begitu harga dari Yahoo Finance dan Binance tersedia.';
}
function moverRows(l) {
  return l.map((a) => `<tr><td><a href="#emiten?id=${a.id}"><b>${a.id}</b></a><div class="sub">${esc(a.name)}</div></td><td class="r num">${moneyAsset(a)}</td><td class="r num ${cls(chg(a, 1))}">${pct(chg(a, 1), 2)}</td></tr>`).join('') || '<tr><td class="sub" colspan="3">Belum ada data.</td></tr>';
}
function fillLaporan() {
  const el = $('#v-laporan'); if (!el) return;
  const D = laporanData();
  const r = reg(), ih = macro('IHSG'), idr = macro('USDIDR');
  const mxSec = Math.max(0.001, ...D.sec.map((x) => Math.abs(x.v)));
  el.innerHTML = `${vh('Catatan', 'pasar', 'harian', `${tglPanjang(D.now)}. Ringkasan otomatis pergerakan saham IDX, kripto, makro, dan berita, disusun dari data yang sedang dimuat.`)}
  <div class="row no-print" style="gap:6px;flex-wrap:wrap;margin-top:14px">
    <button class="btn sm" data-cx="lp-copy">Salin untuk WhatsApp / Telegram</button>
    <button class="btn sm ghost" data-cx="lp-print">Cetak / simpan PDF</button>
    <a class="btn sm ghost" href="/catatan">Arsip catatan harian</a>
    <span class="sub" style="align-self:center">Data: ${NET.idx === 'live' ? 'IDX langsung' : NET.idx === 'err' ? 'IDX gagal dimuat' : 'IDX memuat…'} · ${NET.crypto === 'live' ? 'kripto langsung' : NET.crypto === 'err' ? 'kripto gagal dimuat' : 'kripto memuat…'} · ${MACRO.ok ? 'makro langsung' : NET.macro === 'err' ? 'makro gagal dimuat' : 'makro memuat…'}</span>
  </div>
  <div class="lp-lead sec"><p>${esc(leadText(D))}</p></div>
  <div class="res lp-tiles">
    ${ih ? tile('IHSG', nf(ih.price, 1) + ` <small class="${cls(ih.c1d)}">${pct(ih.c1d, 2)}</small>`) : ''}
    ${idr ? tile('USD/IDR', 'Rp' + nf(idr.price, 0) + ` <small class="${cls(-idr.c1d)}">${pct(idr.c1d, 2)}</small>`) : ''}
    ${A.BTC && isReady(A.BTC) ? tile('Bitcoin', moneyAsset(A.BTC) + ` <small class="${cls(chg(A.BTC, 1))}">${pct(chg(A.BTC, 1), 2)}</small>`) : ''}
    ${r ? tile('Regime · eksposur', `${r.regime} · ${r.exposure}%`, r.regime === 'Bull' ? 'up' : r.regime === 'Bear' ? 'down' : 'warn') : ''}
    ${NET.fng ? tile('Fear &amp; Greed kripto', `${NET.fng.v} · ${esc(LL.fngLabel(NET.fng.l))}`) : ''}
    ${D.breadth != null ? tile('Saham naik : turun', `${Math.round(D.breadth * D.idx.length)} : ${D.idx.length - Math.round(D.breadth * D.idx.length)}`) : ''}
  </div>

  <div class="grid2 sec">
    <div><div class="sh"><h3>Penguat IDX</h3></div><div class="scroll"><table><tbody>${moverRows(D.upIdx)}</tbody></table></div></div>
    <div><div class="sh"><h3>Pelemah IDX</h3></div><div class="scroll"><table><tbody>${moverRows(D.dnIdx)}</tbody></table></div></div>
  </div>

  <div class="grid2 sec">
    <div><div class="sh"><h3>Kinerja Sektor</h3><span class="sub">rata-rata perubahan harian</span></div>
      ${D.sec.length ? `<div class="secbars">${D.sec.map((x) => `<div class="sb"><span>${esc(x.k)} <span class="sub">(${x.n})</span></span><span class="wbar"><i class="${x.v >= 0 ? 'pos' : 'neg'}" style="width:${(Math.abs(x.v) / mxSec * 50).toFixed(1)}%"></i></span><b class="num ${cls(x.v)}">${pct(x.v, 2)}</b></div>`).join('')}</div>` : '<p class="sub">Data sektor belum tersedia.</p>'}</div>
    <div><div class="sh"><h3>Kripto</h3><span class="sub">24 jam</span></div><div class="scroll"><table><tbody>${moverRows(D.upCr)}${moverRows(D.dnCr)}</tbody></table></div></div>
  </div>

  <div class="sec"><div class="sh"><h3>Setup Teknikal Terkuat</h3><a class="sub" href="#scanner">buka scanner →</a></div>
    ${D.setups.length ? `<div class="lp-cards">${D.setups.map((a) => { const t = D.tech[a.id]; return `<a class="lp-card" href="#emiten?id=${a.id}"><div class="row" style="justify-content:space-between"><b>${a.id}</b><span class="badge ${t.setupScore >= 70 ? 'bull' : ''}">${t.setupScore}/100</span></div><div class="sub">${esc(t.fiboZone)}${(t.candles || []).length ? ' · ' + esc(t.candles[0].name) : ''}</div><div class="num">${moneyAsset(a)} <span class="${cls(chg(a, 1))}">${pct(chg(a, 1), 1)}</span></div><span class="sub">baca analisis →</span></a>`; }).join('')}</div>` : '<p class="sub">Belum ada aset dengan skor setup 60 ke atas hari ini.</p>'}
  </div>

  <div class="grid2 sec">
    <div><div class="sh"><h3>Aksi Korporasi di Berita</h3><span class="sub">${D.newsDay}</span></div>
      ${Object.keys(D.actG).length ? Object.entries(D.actG).map(([k, l]) => `<div class="lp-act"><span class="badge gold">${esc(k)}</span><ul class="list anews">${l.slice(0, 4).map((x) => `<li><a href="${esc(x.u)}" target="_blank" rel="noopener noreferrer"><b>${esc(x.t)}</b><span class="sub">${esc(x.s)} · ${LL.agoN(x.d)}</span></a></li>`).join('')}</ul></div>`).join('') : '<p class="sub">Belum ada aksi korporasi yang terdeteksi di judul berita.</p>'}</div>
    <div><div class="sh"><h3>Sentimen per Kode</h3><span class="sub">minimal 2 berita</span></div>
      ${D.tickS.length ? `<div class="scroll"><table><tbody>${D.tickS.sort((x, y) => y.v - x.v).slice(0, 10).map((x) => `<tr><td>${A[x.k] ? `<a href="#emiten?id=${x.k}"><b>${x.k}</b></a>` : `<b>${esc(x.k)}</b>`}</td><td class="r sub">${x.n} berita</td><td class="r num ${x.v >= 56 ? 'up' : x.v <= 44 ? 'down' : ''}">${Math.round(x.v)}%</td></tr>`).join('')}</tbody></table></div>` : '<p class="sub">Belum cukup berita per kode.</p>'}
      <div class="sh" style="margin-top:18px"><h3>Dekat Level Penting</h3><span class="sub">dalam 1,2% dari Fibo 38,2 / 50 / 61,8</span></div>
      ${D.near.length ? `<ul class="plain">${D.near.map((x) => `<li><a href="#emiten?id=${x.a.id}"><b>${x.a.id}</b></a> berada ${nf(Math.abs(x.d * 100), 1)}% ${x.d > 0 ? 'di bawah' : 'di atas'} Fibo ${x.k} (${moneyAsset(x.a, D.tech[x.a.id].fiboLevels[x.k])})</li>`).join('')}</ul>` : '<p class="sub">Tidak ada aset yang sedang menempel level Fibo utama.</p>'}
    </div>
  </div>
  <p class="sub sec">Catatan ini disusun otomatis dari data publik dan aturan yang bisa dilihat di halaman Analisis tiap emiten. Bukan saran keuangan.</p>`;
}
function laporanText() {
  const D = laporanData();
  const L = [`*Catatan Pasar Ledgerline · ${tglPanjang(D.now)}*`, '', leadText(D), ''];
  if (D.upIdx.length) L.push('*Penguat IDX:* ' + D.upIdx.map((a) => `${a.id} ${pct(chg(a, 1), 1)}`).join(', '));
  if (D.dnIdx.length) L.push('*Pelemah IDX:* ' + D.dnIdx.map((a) => `${a.id} ${pct(chg(a, 1), 1)}`).join(', '));
  if (D.sec.length) L.push('*Sektor:* ' + D.sec.slice(0, 3).map((x) => `${x.k} ${pct(x.v, 1)}`).join(', ') + ' … ' + D.sec.slice(-2).map((x) => `${x.k} ${pct(x.v, 1)}`).join(', '));
  if (D.upCr.length) L.push('*Kripto:* ' + [...D.upCr, ...D.dnCr].map((a) => `${a.id} ${pct(chg(a, 1), 1)}`).join(', '));
  if (D.setups.length) L.push('*Setup terkuat:* ' + D.setups.map((a) => `${a.id} ${D.tech[a.id].setupScore}/100 (${D.tech[a.id].fiboZone})`).join(', '));
  const ac = Object.entries(D.actG);
  if (ac.length) { L.push('', '*Aksi korporasi di berita:*'); ac.forEach(([k, l]) => L.push(`• ${k}: ${l[0].t}`)); }
  L.push('', 'Analisis otomatis, bukan saran keuangan.', location.origin + location.pathname + '#laporan');
  return L.join('\n');
}

/* ---------- aksi ---------- */
document.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-cx]'); if (!b) return;
  const k = b.dataset.cx;
  if (k === 'em-link') copyText(`${location.origin}${location.pathname}#emiten?id=${EM.id}`, 'Tautan analisis disalin');
  else if (k === 'em-text') { const a = A[EM.id]; if (a) copyText(plainSummary(analyze(a)), 'Ringkasan disalin'); }
  else if (k === 'em-load') {
    const c = ($('#em-code').value || '').toUpperCase().trim();
    if (!/^[A-Z]{4}$/.test(c)) { toast('Isi 4 huruf kode BEI, mis. ADRO', 'bad'); return; }
    location.hash = '#emiten?id=' + c;
  }
  else if (k === 'lp-copy') copyText(laporanText(), 'Catatan pasar disalin');
  else if (k === 'lp-print') window.print();
});
document.addEventListener('change', (e) => {
  if (e.target.id === 'em-sel') location.hash = '#emiten?id=' + e.target.value;
});
document.addEventListener('keydown', (e) => {
  if (e.target.id === 'em-code' && e.key === 'Enter') { e.preventDefault(); const b = document.querySelector('[data-cx="em-load"]'); if (b) b.click(); }
});

Object.assign(LL, { renderEmiten, fillEmiten, renderLaporan, fillLaporan, analyzeAsset: analyze, laporanText });
})();
