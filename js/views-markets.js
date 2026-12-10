/* Ledgerline · Semua Pasar (#semua)
   Direktori lengkap: semua pasangan USDT di Binance, semua emiten IDX, saham AS & ETF,
   indeks dunia, valas, komoditas, obligasi, dan pencarian Yahoo Finance.
   Semua angka berasal dari sumber asli; aset dimuat lengkap (grafik + teknikal) saat dibuka. */
(function () {
'use strict';
const LL = window.LL;
const {
  $, nf, pct, cls, esc, toast, vh, tile, money, moneyAsset, compact, compactIdr, spark,
  NET, ASSETS, A, isReady, chg, mktTag, ptFmt,
  loadBinanceDirectory, loadIdxDirectory, searchYahoo, loadYahooOnDemand, loadCryptoOnDemand, loadStockOnDemand, DIR,
} = LL;

const MX = { tab: 'kripto', q: '', sort: 'vol', limit: 100, gtab: 'Indeks', search: [], searching: false, sq: '', cErr: false, iErr: false, loading: false };

function tabs() {
  const T = [['kripto', 'Kripto'], ['idx', 'Saham IDX'], ['us', 'Saham AS & ETF'], ['global', 'Indeks · Valas · Komoditas'], ['cari', 'Cari apa saja']];
  return `<div class="seg mx-tabs" role="tablist">${T.map(([k, l]) => `<button class="${MX.tab === k ? 'on' : ''}" data-mx="tab" data-v="${k}" role="tab">${l}</button>`).join('')}</div>`;
}
function counts() {
  const c = DIR.crypto ? DIR.crypto.length : null;
  const i = DIR.idx ? DIR.idx.length : null;
  const us = ASSETS.filter((a) => a.market === 'US' && isReady(a)).length;
  const gl = ASSETS.filter((a) => a.market === 'GLOBAL' && isReady(a)).length;
  return `<div class="res mx-count">
    ${tile('Kripto (Binance USDT)', c == null ? (MX.cErr ? 'gagal dimuat' : '…') : nf(c))}
    ${tile('Emiten IDX', i == null ? (MX.iErr ? 'lewat pencarian' : '…') : nf(i))}
    ${tile('Saham AS &amp; ETF', us ? nf(us) : (NET.global === 'err' ? 'gagal dimuat' : '…'))}
    ${tile('Indeks, valas, komoditas', gl ? nf(gl) : (NET.global === 'err' ? 'gagal dimuat' : '…'))}
  </div>`;
}

function renderSemua() {
  const el = $('#v-semua'); if (!el) return;
  const qs = new URLSearchParams(location.hash.split('?')[1] || '');
  if (qs.get('tab')) MX.tab = qs.get('tab');
  el.innerHTML = `${vh('Semua', 'pasar', '', 'Direktori lengkap aset yang bisa dibuka di Ledgerline. Harga dan statistik diambil langsung dari Binance dan Yahoo Finance; klik Buka untuk memuat grafik, teknikal, analisis, dan simulator aset itu.')}
    ${counts()}
    ${tabs()}
    <div class="tools mx-tools"><input type="search" id="mx-q" placeholder="Saring kode atau nama…" value="${esc(MX.q)}" aria-label="Saring daftar"><span id="mx-sortbar"></span></div>
    <div id="mx-body" class="sec"></div>`;
  fillSemua();
  if (!DIR.crypto && !MX.cErr) loadBinanceDirectory().then(() => { MX.cErr = false; fillSemua(true); }).catch(() => { MX.cErr = true; fillSemua(true); });
  if (!DIR.idx && !MX.iErr) loadIdxDirectory().then(() => fillSemua(true)).catch(() => { MX.iErr = true; fillSemua(true); });
}
function refreshCounts() { const c = $('.mx-count'); if (c) c.outerHTML = counts(); }

function sortBar(opts) {
  const b = $('#mx-sortbar'); if (!b) return;
  b.innerHTML = opts.length ? 'Urutkan: ' + opts.map(([k, l]) => `<button class="chip ${MX.sort === k ? 'on' : ''}" data-mx="sort" data-v="${k}">${l}</button>`).join('') : '';
}
const openBtn = (kind, sym, mkt, id) => {
  const a = id && A[id];
  if (a && isReady(a)) return `<a class="btn sm" href="#pasar?id=${encodeURIComponent(a.id)}">Buka</a>`;
  return `<button class="btn sm ghost" data-mx="open" data-k="${kind}" data-s="${esc(sym)}" data-m="${mkt || ''}">Muat</button>`;
};
const more = (n) => (n > MX.limit ? `<p class="sub" style="margin-top:10px">Menampilkan ${nf(MX.limit)} dari ${nf(n)}. <button class="btn sm ghost" data-mx="more">Tampilkan 100 lagi</button></p>` : '');

function fillSemua(countsToo) {
  const body = $('#mx-body'); if (!body) return;
  if (countsToo) refreshCounts();
  $$tabs();
  const q = MX.q.toLowerCase().trim();

  if (MX.tab === 'kripto') {
    sortBar([['vol', 'Volume'], ['up', 'Naik'], ['down', 'Turun'], ['az', 'A–Z']]);
    if (MX.cErr && !DIR.crypto) { body.innerHTML = '<p class="sub">Daftar Binance belum bisa dimuat. <button class="btn sm ghost" data-mx="retry-c">Coba lagi</button></p>'; return; }
    if (!DIR.crypto) { body.innerHTML = '<p class="sub">Memuat semua pasangan USDT dari Binance…</p>'; return; }
    let l = DIR.crypto.filter((x) => !q || x.base.toLowerCase().includes(q));
    l = l.slice().sort(MX.sort === 'up' ? (a, b) => b.chg - a.chg : MX.sort === 'down' ? (a, b) => a.chg - b.chg : MX.sort === 'az' ? (a, b) => (a.base < b.base ? -1 : 1) : (a, b) => b.qv - a.qv);
    body.innerHTML = `<div class="scroll"><table class="mx-t"><thead><tr><th>#</th><th>Koin</th><th class="r">Harga</th><th class="r">24 jam</th><th class="r hide-s">Tertinggi</th><th class="r hide-s">Terendah</th><th class="r">Volume 24j</th><th></th></tr></thead><tbody>
      ${l.slice(0, MX.limit).map((x, i) => { const a = Object.values(A).find((y) => y.sym === x.sym && y.src === 'binance'); return `<tr><td class="num sub">${i + 1}</td><td><b>${esc(x.base)}</b><span class="sub">/USDT</span></td><td class="r num">${money(x.price)}</td><td class="r num ${cls(x.chg)}">${pct(x.chg, 2)}</td><td class="r num hide-s">${money(x.hi)}</td><td class="r num hide-s">${money(x.lo)}</td><td class="r num">${compact(x.qv)}</td><td class="r">${openBtn('crypto', x.base, '', a && a.id)}</td></tr>`; }).join('')}
      </tbody></table></div>${more(l.length)}<p class="sub" style="margin-top:8px">Sumber: Binance, statistik 24 jam bergulir. Koin stabil dan token leverage disembunyikan. Diperbarui ${new Date(DIR.cryptoAt).toLocaleTimeString('id-ID')}. <button class="btn sm ghost" data-mx="retry-c">Segarkan</button></p>`;
    return;
  }

  if (MX.tab === 'idx') {
    sortBar([]);
    if (!DIR.idx) {
      body.innerHTML = MX.iErr
        ? `<p class="notice">Daftar resmi semua emiten dari idx.co.id sedang tidak bisa dijangkau dari server. Semua saham IDX tetap bisa dibuka: ketik kode atau nama di kolom saring lalu tekan Enter untuk mencari lewat Yahoo Finance, atau langsung buka kode 4 huruf.</p>${idxSearchBlock()}`
        : '<p class="sub">Memuat daftar emiten dari idx.co.id…</p>';
      return;
    }
    const l = DIR.idx.filter((x) => !q || x.id.toLowerCase().includes(q) || x.name.toLowerCase().includes(q));
    body.innerHTML = `<div class="scroll"><table class="mx-t"><thead><tr><th>Kode</th><th>Nama</th><th class="hide-s">Papan</th><th class="hide-s">Tercatat</th><th class="r">Harga</th><th class="r">1H</th><th></th></tr></thead><tbody>
      ${l.slice(0, MX.limit).map((x) => { const a = A[x.id] && A[x.id].market === 'IDX' ? A[x.id] : null; const ok = a && isReady(a); return `<tr><td><b>${esc(x.id)}</b></td><td>${esc(x.name)}</td><td class="hide-s sub">${esc(x.board)}</td><td class="hide-s sub">${esc(String(x.listed).slice(0, 10))}</td><td class="r num">${ok ? moneyAsset(a) : '<span class="sub">—</span>'}</td><td class="r num ${ok ? cls(chg(a, 1)) : ''}">${ok ? pct(chg(a, 1), 2) : ''}</td><td class="r">${openBtn('idx', x.id, 'IDX', ok ? a.id : null)}</td></tr>`; }).join('')}
      </tbody></table></div>${more(l.length)}<p class="sub" style="margin-top:8px">Sumber daftar: idx.co.id (${nf(DIR.idx.length)} emiten). Harga dimuat dari Yahoo Finance saat emiten dibuka.</p>`;
    return;
  }

  if (MX.tab === 'us') {
    sortBar([['c1', '1H'], ['c30', '30H'], ['az', 'A–Z']]);
    if (MX.sort === 'vol' || MX.sort === 'up' || MX.sort === 'down') MX.sort = 'c1';
    const l = ASSETS.filter((a) => a.market === 'US' && isReady(a) && (!q || a.id.toLowerCase().includes(q) || a.name.toLowerCase().includes(q)))
      .sort(MX.sort === 'az' ? (a, b) => (a.id < b.id ? -1 : 1) : MX.sort === 'c30' ? (a, b) => chg(b, 30) - chg(a, 30) : (a, b) => chg(b, 1) - chg(a, 1));
    const st = NET.global === 'err' ? '<p class="notice">Data Yahoo Finance untuk pasar AS gagal dimuat, mencoba lagi otomatis.</p>' : NET.global !== 'live' && !l.length ? '<p class="sub">Memuat saham AS dan ETF…</p>' : '';
    body.innerHTML = st + (l.length ? `<div class="scroll"><table class="mx-t"><thead><tr><th>Kode</th><th>Nama</th><th class="hide-s">Sektor</th><th class="r">Harga</th><th class="r">1H</th><th class="r hide-s">30H</th><th class="hide-s">30 hari</th><th></th></tr></thead><tbody>
      ${l.map((a) => `<tr><td><b>${esc(a.id)}</b> <span class="mktag ${mktTag(a)[0]}">${mktTag(a)[1]}</span></td><td>${esc(a.name)}</td><td class="hide-s sub">${esc(a.cat)}</td><td class="r num">${moneyAsset(a)}</td><td class="r num ${cls(chg(a, 1))}">${pct(chg(a, 1), 2)}</td><td class="r num hide-s ${cls(chg(a, 30))}">${pct(chg(a, 30), 1)}</td><td class="hide-s">${spark(a.s.slice(-30), 90, 22)}</td><td class="r"><a class="btn sm" href="#pasar?id=${encodeURIComponent(a.id)}">Buka</a></td></tr>`).join('')}
      </tbody></table></div>` : '') + `<div class="sec">${usSearchBlock()}</div>`;
    return;
  }

  if (MX.tab === 'global') {
    sortBar([]);
    const groups = ['Indeks', 'Valas', 'Komoditas', 'Obligasi'];
    const all = ASSETS.filter((a) => a.market === 'GLOBAL' && isReady(a) && (!q || a.id.toLowerCase().includes(q) || a.name.toLowerCase().includes(q)));
    if (!all.length) { body.innerHTML = NET.global === 'err' ? '<p class="notice">Data global dari Yahoo Finance gagal dimuat, mencoba lagi otomatis.</p>' : '<p class="sub">Memuat indeks dunia, valas, dan komoditas…</p>'; return; }
    body.innerHTML = groups.map((g) => {
      const l = all.filter((a) => a.cat === g); if (!l.length) return '';
      return `<div class="sh"><h3>${g === 'Indeks' ? 'Indeks saham dunia' : g === 'Valas' ? 'Valuta asing' : g === 'Komoditas' ? 'Komoditas' : 'Obligasi & suku bunga'}</h3></div>
      <div class="scroll"><table class="mx-t"><thead><tr><th>Kode</th><th>Nama</th><th class="r">Harga</th><th class="r">1H</th><th class="r hide-s">7H</th><th class="r">30H</th><th class="hide-s">30 hari</th><th></th></tr></thead><tbody>
      ${l.map((a) => `<tr><td><b>${esc(a.id)}</b></td><td>${esc(a.name)}${a.ccy && a.ccy !== 'USD' ? ` <span class="sub">(${esc(a.ccy)})</span>` : ''}</td><td class="r num">${ptFmt(a.price)}</td><td class="r num ${cls(chg(a, 1))}">${pct(chg(a, 1), 2)}</td><td class="r num hide-s ${cls(chg(a, 7))}">${pct(chg(a, 7), 1)}</td><td class="r num ${cls(chg(a, 30))}">${pct(chg(a, 30), 1)}</td><td class="hide-s">${spark(a.s.slice(-30), 90, 22)}</td><td class="r"><a class="btn sm ghost" href="#pasar?id=${encodeURIComponent(a.id)}">Grafik</a></td></tr>`).join('')}
      </tbody></table></div>`;
    }).join('') + '<p class="sub" style="margin-top:8px">Sumber: Yahoo Finance (harian, bisa tertunda). Indeks, valas, dan komoditas bisa dipantau, dianalisis, dan diberi alert, tetapi tidak diperdagangkan di simulator.</p>';
    return;
  }

  // cari apa saja
  sortBar([]);
  body.innerHTML = `<p class="sub">Ketik nama atau kode di kolom saring lalu tekan Enter. Pencarian memakai Yahoo Finance (saham IDX dan dunia, ETF, indeks, valas, futures) sekaligus daftar koin Binance.</p>${resultsBlock()}`;
}
function $$tabs() { document.querySelectorAll('.mx-tabs button').forEach((b) => b.classList.toggle('on', b.dataset.v === MX.tab)); }

function resultsBlock(filter) {
  if (MX.searching) return '<p class="sub">Mencari…</p>';
  if (!MX.sq) return '';
  const l = MX.search.filter((x) => !filter || filter(x));
  const q = MX.sq.toLowerCase();
  const coins = !filter && DIR.crypto ? DIR.crypto.filter((x) => x.base.toLowerCase() === q || x.base.toLowerCase().startsWith(q)).slice(0, 5) : [];
  if (!l.length && !coins.length) return `<p class="sub">Tidak ada hasil untuk “${esc(MX.sq)}”.</p>`;
  return `<div class="scroll"><table class="mx-t"><thead><tr><th>Simbol</th><th>Nama</th><th>Jenis</th><th class="hide-s">Bursa</th><th></th></tr></thead><tbody>
    ${coins.map((x) => `<tr><td><b>${esc(x.base)}</b></td><td>${esc(x.base)}/USDT · ${money(x.price)} <span class="${cls(x.chg)}">${pct(x.chg, 1)}</span></td><td>Kripto</td><td class="hide-s">Binance</td><td class="r">${openBtn('crypto', x.base, '', null)}</td></tr>`).join('')}
    ${l.map((x) => `<tr><td><b>${esc(x.sym)}</b></td><td>${esc(x.name)}</td><td>${esc({ EQUITY: 'Saham', ETF: 'ETF', INDEX: 'Indeks', CURRENCY: 'Valas', FUTURE: 'Futures', MUTUALFUND: 'Reksa dana' }[x.type] || x.type)}</td><td class="hide-s sub">${esc(x.exch)}</td><td class="r">${openBtn('yahoo', x.sym, x.market, null)}</td></tr>`).join('')}
  </tbody></table></div><p class="sub" style="margin-top:6px">Hasil pencarian dari Yahoo Finance. Aset dengan mata uang selain rupiah dan dolar AS ditampilkan dalam satuan aslinya.</p>`;
}
const idxSearchBlock = () => resultsBlock((x) => x.market === 'IDX');
const usSearchBlock = () => `<div class="sh"><h3>Cari saham atau ETF lain</h3><span class="sub">ketik di kolom saring lalu Enter</span></div>${resultsBlock((x) => x.market !== 'IDX')}`;

async function runSearch(q) {
  q = q.trim(); if (!q) return;
  // kode 4 huruf di tab IDX: buka langsung
  if (MX.tab === 'idx' && /^[A-Za-z]{4}$/.test(q) && !DIR.idx) { openAsset('idx', q.toUpperCase(), 'IDX'); return; }
  MX.searching = true; MX.sq = q; fillSemua();
  try { MX.search = await searchYahoo(q); } catch (e) { MX.search = []; toast('Pencarian Yahoo Finance gagal', 'bad'); }
  MX.searching = false; fillSemua();
}
async function openAsset(kind, sym, mkt) {
  let a = null;
  if (kind === 'crypto') a = await loadCryptoOnDemand(sym);
  else if (kind === 'idx') a = await loadStockOnDemand(sym);
  else a = await loadYahooOnDemand(sym, mkt === 'IDX' ? '' : mkt);
  if (a) location.hash = '#pasar?id=' + encodeURIComponent(a.id);
}

document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-mx]'); if (!b) return;
  const k = b.dataset.mx, v = b.dataset.v;
  if (k === 'tab') { MX.tab = v; MX.limit = 100; MX.sort = v === 'kripto' ? 'vol' : v === 'us' ? 'c1' : MX.sort; fillSemua(); }
  else if (k === 'sort') { MX.sort = v; fillSemua(); }
  else if (k === 'more') { MX.limit += 100; fillSemua(); }
  else if (k === 'retry-c') { MX.cErr = false; loadBinanceDirectory(true).then(() => fillSemua(true)).catch(() => { MX.cErr = true; fillSemua(); }); }
  else if (k === 'open') { b.disabled = true; b.textContent = 'Memuat…'; openAsset(b.dataset.k, b.dataset.s, b.dataset.m).finally(() => { b.disabled = false; b.textContent = 'Muat'; }); }
});
document.addEventListener('input', (e) => {
  if (e.target.id !== 'mx-q') return;
  MX.q = e.target.value; MX.limit = 100;
  if (MX.tab !== 'cari') fillSemua();
});
document.addEventListener('keydown', (e) => {
  if (e.target.id === 'mx-q' && e.key === 'Enter') { e.preventDefault(); runSearch(e.target.value); }
});

Object.assign(LL, { renderSemua, fillSemua });
})();
