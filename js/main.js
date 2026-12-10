(function () {
'use strict';
const LL = window.LL;
const {
  $, $$, store, clamp, num, esc, toast, armed,
  getCur, setCurVal, toDisp, toUsd, moneyAsset, inVal,
  NET, MACRO, NEWS, ASSETS, A, isReady, gauss,
  buildTape, updatePrices, goLive, loadIDX, loadMacro, loadNews, loadFng, loadStockOnDemand,
  pollCryptoPrices, syncSrc, syncRailRegime,
  S, SC, RDN, SS, BT_CFG, CMP, QZ, QUIZ,
  renderPasar, fillAllPasar, fillBrief, fillHeat, fillTable, fillDetail, drawDetail, fillAlerts, checkAlerts, fillAssetNews, pollBook, tickPasar,
  renderRisiko, fillRisiko,
  renderScanner, fillScanner,
  renderBerita, fillNews,
  renderPortofolio, fillPF, updReb, tickPF,
  renderSimulator, fillSim, fillJournal, prevOrder, refPx, pctOrder, placeOrder, checkOrders, recordEq, tickSim,
  renderLab, labAll, labCMP,
  renderKalkulator, calcAll, shareCalcUrl, applyCalcParams,
  renderBelajar, quizHTML, renderTentang,
  csvJ, csvReal, csvP,
  renderEmiten, fillEmiten, renderLaporan, fillLaporan, renderSemua, fillSemua, loadGlobal,
} = LL;

const VIEWS = ['pasar', 'risiko', 'scanner', 'berita', 'portofolio', 'simulator', 'lab', 'kalkulator', 'belajar', 'tentang', 'laporan', 'emiten', 'semua'];
const TITLES = {
  pasar: 'Pasar', risiko: 'Risiko Makro', scanner: 'Scanner & Rank', berita: 'Berita & Sentimen',
  portofolio: 'Portofolio', simulator: 'Simulator & Jurnal', lab: 'Lab Strategi', kalkulator: '7 Kalkulator',
  belajar: 'Belajar', tentang: 'Tentang', laporan: 'Laporan Harian', emiten: 'Analisis Emiten', semua: 'Semua Pasar',
};

const R = {
  pasar: { r: renderPasar, t: tickPasar },
  risiko: { r: renderRisiko },
  scanner: { r: renderScanner },
  berita: { r: renderBerita },
  portofolio: { r: renderPortofolio, t: tickPF },
  simulator: { r: renderSimulator, t: tickSim },
  lab: { r: renderLab },
  kalkulator: { r: renderKalkulator },
  belajar: { r: renderBelajar },
  tentang: { r: renderTentang },
  laporan: { r: renderLaporan },
  emiten: { r: renderEmiten },
  semua: { r: renderSemua },
};

let CURV = 'pasar', timer = null, running = true, tickN = 0;
LL.getCurView = () => CURV;

function go(v, qs) {
  const hash = '#' + v + (qs ? '?' + qs : '');
  if (location.hash === hash) route();
  else location.hash = hash;
}

function route() {
  const raw = location.hash.slice(1);
  const [vRaw, qs] = raw.split('?');
  const v = VIEWS.includes(vRaw) ? vRaw : 'pasar';
  CURV = v;
  VIEWS.forEach((n) => { $('#v-' + n).hidden = n !== v; });
  $$('#nav a').forEach((a) => a.classList.toggle('on', a.dataset.v === v));
  R[v].r();
  if (v === 'kalkulator' && qs) applyCalcParams(qs);
  if (v === 'pasar' && qs) {
    const p = new URLSearchParams(qs);
    const id = (p.get('id') || '').toUpperCase();
    if (id && A[id]) { S.sel = id; fillTable(); fillDetail(); }
  }
  updatePrices();
  try { window.scrollTo(0, 0); } catch (e) {}
}

function setCur(v) {
  setCurVal(v);
  syncCur();
  LL.resetResearchBuilt();
  LL.resetToolsBuilt();
  R[CURV].r(true);
  updatePrices();
}

function syncCur() { $$('#cur button').forEach((b) => b.classList.toggle('on', b.dataset.v === getCur())); }

/* ---------- tema ---------- */
let THEME = store.get('theme', 'auto');
function applyTheme() {
  const root = document.documentElement;
  if (THEME === 'auto') root.removeAttribute('data-theme');
  else root.setAttribute('data-theme', THEME);
  const b = $('#thm');
  if (b) b.textContent = THEME === 'dark' ? 'Gelap' : THEME === 'light' ? 'Terang' : 'Auto';
}
function cycleTheme() {
  THEME = THEME === 'auto' ? 'dark' : THEME === 'dark' ? 'light' : 'auto';
  store.set('theme', THEME);
  applyTheme();
}

/* ---------- pencarian cepat (Ctrl+K) ---------- */
const PAL = { i: 0, items: [] };
function palItems(q) {
  const cleanQ = q.trim().toUpperCase();
  const base = [
    ...VIEWS.map((v, i) => ({ t: 'Buka ' + TITLES[v], h: i < 10 ? 'tombol ' + (i === 9 ? '0' : i + 1) : 'menu', k: v + ' ' + TITLES[v], run: () => go(v) })),
    ...ASSETS.map((a) => ({
      t: a.id + ' · ' + a.name,
      h: (a.market === 'IDX' ? 'IDX · ' : '') + (isReady(a) ? moneyAsset(a) : '…'),
      k: a.id + ' ' + a.name + ' ' + a.cat + ' ' + a.market,
      run: () => { S.sel = a.id; SS.asset = a.id; go('pasar'); fillTable(); fillDetail(); },
    })),
    ...ASSETS.map((a) => ({ t: 'Analisis ' + a.id, h: 'analisis otomatis', k: 'analisis emiten ' + a.id + ' ' + a.name, run: () => go('emiten', 'id=' + a.id) })),
    { t: 'Ganti mata uang ke ' + (getCur() === 'IDR' ? 'USD' : 'IDR'), h: 'C', k: 'mata uang idr usd kurs', run: () => setCur(getCur() === 'IDR' ? 'USD' : 'IDR') },
    { t: 'Ganti tema (Auto / Gelap / Terang)', h: 'T', k: 'tema dark light mode', run: () => cycleTheme() },
    { t: running ? 'Jeda pembaruan live' : 'Lanjutkan pembaruan live', h: 'L', k: 'jeda live pause lanjut', run: () => setRun(!running) },
  ];
  const w = q.toLowerCase().split(/\s+/).filter(Boolean);
  const res = base.filter((x) => w.every((t) => (x.k + ' ' + x.t).toLowerCase().includes(t))).slice(0, 9);
  // Tawarkan muat on-demand jika user mengetik kode 4 huruf IDX yang belum ada
  if (/^[A-Z]{4}$/.test(cleanQ) && !A[cleanQ]) {
    res.unshift({
      t: `Muat saham BEI "${cleanQ}.JK" secara langsung`,
      h: 'IDX on-demand',
      k: cleanQ,
      run: async () => {
        const a = await loadStockOnDemand(cleanQ);
        if (a) { S.sel = a.id; go('pasar'); fillAllPasar(); }
      },
    });
  }
  return res;
}
function palRender() {
  PAL.items = palItems($('#pal-q').value);
  PAL.i = clamp(PAL.i, 0, Math.max(0, PAL.items.length - 1));
  $('#pal-l').innerHTML = PAL.items.map((x, i) => `<li role="option" aria-selected="${i === PAL.i}" class="${i === PAL.i ? 'on' : ''}" data-act="pal-run" data-i="${i}"><span>${esc(x.t)}</span><span class="sub num">${esc(x.h)}</span></li>`).join('') || '<li class="sub">Tidak ada hasil. Ketik 4 huruf kode IDX (mis. BUMI) untuk muat langsung.</li>';
}
function palOpen() { $('#pal').hidden = false; $('#pal-q').value = ''; PAL.i = 0; palRender(); $('#pal-q').focus(); }
function palClose() { $('#pal').hidden = true; }
function palRun(i) { const x = PAL.items[i]; if (!x) return; palClose(); x.run(); }

/* ---------- tick & live data callbacks ---------- */
function tick() {
  ASSETS.forEach((a) => {
    if (a.market === 'IDX') return; // Saham IDX diperbarui per interval cache server, tidak diacak
    if (NET.crypto === 'live') {
      if (a.px) a.price = a.px;
    } else return; // tanpa koneksi Binance harga tidak digerakkan (tidak ada harga karangan)
    a.s[a.s.length - 1] = a.price;
    a.live.push(a.price);
    if (a.live.length > 120) a.live.shift();
  });
  tickN++;
  updatePrices();
  checkAlerts();
  checkOrders();
  recordEq(tickN);
  const t = R[CURV].t;
  if (t) t(tickN);
}

LL.onDataUpdate = (kind) => {
  if ((CURV === 'laporan' || CURV === 'emiten') && kind !== 'news-start') { R[CURV].r(); syncRailRegime(); return; }
  if (CURV === 'semua' && kind !== 'news-start') { fillSemua(true); return; }
  if (kind === 'idx' || kind === 'crypto' || kind === 'stock') {
    buildTape();
    LL.resetResearchBuilt();
    LL.resetToolsBuilt();
    R[CURV].r(true);
    updatePrices();
  } else if (kind === 'macro') {
    if (CURV === 'risiko') fillRisiko();
    if (CURV === 'pasar') fillBrief();
    if (CURV === 'portofolio') fillPF(true);
  } else if (kind === 'news' || kind === 'news-start') {
    if (CURV === 'berita') fillNews();
    if (CURV === 'pasar') { fillAssetNews(); drawDetail(true); }
  } else if (kind === 'fng') {
    if (CURV === 'pasar') fillBrief();
  }
};

function setRun(on) {
  running = on; clearInterval(timer);
  if (on) timer = setInterval(tick, 1500);
  const b = $('#live');
  if (b) { b.classList.toggle('off', !on); b.lastChild.textContent = on ? 'Live' : 'Jeda'; }
}
function clock() {
  try { $('#clk').textContent = new Date().toLocaleTimeString('id-ID', { timeZone: 'Asia/Jakarta', hour12: false }).replace(/\./g, ':'); } catch (e) {}
}

function askNotif() {
  if (!('Notification' in window)) return toast('Browser tidak mendukung notifikasi', 'bad');
  Notification.requestPermission().then((p) => {
    toast(p === 'granted' ? 'Notifikasi aktif untuk alert harga' : 'Notifikasi tidak diizinkan', p === 'granted' ? 'good' : 'bad');
    fillAlerts();
  });
}

/* ---------- event delegation ---------- */
document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]'); if (!el) return;
  const act = el.dataset.act, v = el.dataset.v, id = el.dataset.id;
  const H = {
    cur() { setCur(v); },
    theme() { cycleTheme(); },
    live() { setRun(!running); },
    'pal-open'() { palOpen(); },
    'pal-close'() { if (e.target === el) palClose(); },
    'pal-run'() { palRun(+el.dataset.i); },

    // Pasar
    btab() { S.boardTab = v; renderPasar(true); },
    htab() { S.heatTab = v; renderPasar(true); },
    mkt() { S.market = v; S.cat = 'Semua'; renderPasar(true); },
    cat() { S.cat = v; $$('[data-act=cat]').forEach((b) => b.classList.toggle('on', b.dataset.v === v)); fillTable(); },
    watchonly() { S.watch = !S.watch; el.classList.toggle('on', S.watch); fillTable(); },
    sort() { if (S.sort === v) S.dir *= -1; else { S.sort = v; S.dir = -1; } fillTable(); },
    sel() { S.sel = id; SS.asset = id; fillTable(); fillDetail(); if (window.innerWidth <= 1100) $('#detail').scrollIntoView({ behavior: 'smooth', block: 'start' }); },
    'sel-jump'() { S.sel = id; SS.asset = id; go('pasar'); fillTable(); fillDetail(); },
    star() {
      e.stopPropagation();
      const w = LL.getWatch();
      LL.setWatch(w.includes(id) ? w.filter((x) => x !== id) : [...w, id]);
      fillTable();
      const s = $('#detail .star'); if (s && S.sel === id) s.classList.toggle('on', LL.getWatch().includes(id));
    },
    tf() { S.tf = v; fillDetail(); },
    ct() { S.ct = v; fillDetail(); },
    ind() { S[v] = el.checked; const r = $('#rsi'); if (r) r.hidden = !S.rsi; drawDetail(true); },
    'al-del'() { const al = LL.getAlerts(); al.splice(+el.dataset.i, 1); LL.setAlerts(al); fillAlerts(); },
    notif() { askNotif(); },

    // Cross-module jumps (killer workflow!)
    'jump-risiko'() { go('risiko'); },
    'jump-pf'() { go('portofolio'); },
    'jump-bt'() { BT_CFG.asset = id; BT_CFG.strat = 'fibo'; LL.setLT('bt'); LL.resetToolsBuilt(); go('lab'); },
    'jump-sim'() { SS.asset = id; SS.tab = 'paper'; LL.resetToolsBuilt(); go('simulator'); },
    'jump-calc-pos'() {
      const a = A[id]; LL.setCT('c4'); go('kalkulator');
      if (a) {
        const px = a.market === 'IDX' ? Math.round(a.priceIdr || a.price * LL.getRate()) : Math.round(a.price * LL.getRate());
        if ($('#c4-e')) { $('#c4-e').value = px; $('#c4-s').value = Math.round(px * 0.95); $('#c4-tp').value = Math.round(px * 1.12); calcAll(); }
      }
    },

    // Risiko Makro
    rtf() { MACRO.tf = v; syncRailRegime(); fillRisiko(); },
    'macro-reload'() { toast('Menyegarkan indikator makro…'); loadMacro(); },
    'rdn-sync'() { RDN.syncPf = !RDN.syncPf; store.set('rdn', RDN); renderRisiko(true); },

    // Scanner & Rank
    sctab() { SC.tab = v; fillScanner(); },
    scmkt() { SC.market = v; fillScanner(); },
    scsort() { SC.sort = v; fillScanner(); },
    sczone() { SC.zone = v; fillScanner(); },
    sccandle() { SC.candle = v; fillScanner(); },
    'sc-det'() { SC.open[id] = !SC.open[id]; fillScanner(); },
    rkper() { SC.rankPeriod = v; fillScanner(); },
    rkmode() { SC.rankMode = v; fillScanner(); },

    // Berita
    nmkt() { NEWS.market = v; fillNews(); },
    nact() { NEWS.action = v; fillNews(); },
    nsent() { NEWS.sent = v; fillNews(); },
    nday() { NEWS.day = NEWS.day === v ? '' : v; fillNews(); },
    ntopic() { NEWS.q = NEWS.q.toLowerCase() === v.toLowerCase() ? '' : v; fillNews(); },
    ncoin() { NEWS.coin = NEWS.coin === v ? 'Semua' : v; fillNews(); },
    nsrc() { NEWS.src = v; fillNews(); },
    nreload() { loadNews(true); },

    // Portofolio
    'pf-edit'() {
      const h = LL.getPF().find((x) => x.id === id); if (!h) return;
      LL.setPfEdit(id);
      $('#pf-a').value = id; $('#pf-q').value = h.qty; $('#pf-p').value = inVal(h.avg);
      $('#pf-ft').textContent = 'Ubah posisi ' + id; $('#pf-sub').textContent = 'Simpan perubahan'; $('#pf-cx').hidden = false; $('#pf-q').focus();
    },
    'pf-cancel'() { LL.pfCancel(); $('#pf-q').value = ''; $('#pf-p').value = ''; },
    'pf-del'() { LL.setPF(LL.getPF().filter((x) => x.id !== id)); const n = $('#pf-note'); if (n) n.remove(); fillPF(false); },
    'pf-fill'() { const a = A[$('#pf-a').value]; if (a) $('#pf-p').value = inVal(a.price); },
    'pf-export'() {
      const t = $('#pf-json'); t.value = JSON.stringify(LL.getPF()); t.select();
      try { navigator.clipboard.writeText(t.value).then(() => toast('Data JSON disalin', 'good'), () => toast('Tekan Ctrl+C untuk menyalin')); } catch (x) { toast('Tekan Ctrl+C untuk menyalin'); }
    },
    'pf-import'() {
      try {
        const d = JSON.parse($('#pf-json').value);
        if (!Array.isArray(d)) throw 0;
        const ok = d.filter((x) => A[x.id] && x.qty > 0 && x.avg > 0).map((x) => ({ id: x.id, qty: +x.qty, avg: +x.avg }));
        if (!ok.length) throw 0;
        LL.setPF(ok); const n = $('#pf-note'); if (n) n.remove(); fillPF(false);
        toast('Diimpor: ' + ok.length + ' posisi', 'good');
      } catch (x) { toast('Format JSON tidak valid', 'bad'); }
    },
    'pf-clear'() { if (!armed(el)) return; LL.setPF([]); fillPF(false); },

    // Simulator & Jurnal
    simtab() { SS.tab = v; fillSim(); fillJournal(); },
    'so-side'() { SS.side = v; prevOrder(); },
    'so-type'() { SS.type = v; prevOrder(); },
    'so-pct'() { pctOrder(+v); },
    'so-cancel'() {
      const SIM = LL.getSIM();
      const i = SIM.orders.findIndex((o) => o.oid === +el.dataset.i); if (i < 0) return;
      const o = SIM.orders.splice(i, 1)[0];
      if (o.side === 'buy') SIM.cash += o.qty * o.price * (1 + (A[o.id]?.market === 'IDX' ? LL.FEE_IDX : LL.FEE_CRYPTO));
      else SIM.pos[o.id].qty += o.qty;
      LL.saveSim(); fillSim(); prevOrder();
    },
    'sim-reset'() { if (!armed(el)) return; LL.resetSIM(); fillSim(); prevOrder(); toast('Simulator direset'); },
    'jrn-del'() { LL.delJRN(+el.dataset.i); fillJournal(); toast('Catatan dihapus'); },

    // Lab, Kalkulator, Belajar, CSV
    ltab() { LL.setLT(v); labAll(); },
    cmpa() { const i = CMP.ids.indexOf(v); if (i >= 0) CMP.ids.splice(i, 1); else if (CMP.ids.length < 5) CMP.ids.push(v); else toast('Maksimal 5 aset', 'bad'); labCMP(); },
    ctab() { LL.setCT(v); calcAll(); },
    'calc-share'() { shareCalcUrl(); },
    'csv-j'() { csvJ(); }, 'csv-real'() { csvReal(); }, 'csv-p'() { csvP(); },
    'qz-pick'() { QZ.pick = +el.dataset.k; if (QZ.pick === QUIZ[QZ.i].a) QZ.score++; $('#quiz').innerHTML = quizHTML(); },
    'qz-next'() { QZ.pick = null; if (QZ.i === QUIZ.length - 1) QZ.done = true; else QZ.i++; $('#quiz').innerHTML = quizHTML(); },
    'qz-restart'() { QZ.i = 0; QZ.score = 0; QZ.pick = null; QZ.done = false; $('#quiz').innerHTML = quizHTML(); },
  };
  if (H[act]) H[act]();
});

document.addEventListener('submit', async (e) => {
  const f = e.target.closest('[data-form]'); if (!f) return;
  e.preventDefault();
  const k = f.dataset.form;
  if (k === 'idx-lookup') {
    const inp = $('#idx-code'); if (!inp) return;
    const a = await loadStockOnDemand(inp.value);
    if (a) { inp.value = ''; S.sel = a.id; S.market = 'Semua'; S.cat = 'Semua'; fillAllPasar(); }
  }
  if (k === 'alert') {
    const t = toUsd(num('al-t')), a = A[S.sel];
    if (!(t > 0)) return toast('Isi harga target', 'bad');
    const al = LL.getAlerts();
    al.push({ id: a.id, t, dir: t >= a.price ? 'above' : 'below', done: false });
    LL.setAlerts(al); fillAlerts(); toast('Alert dipasang untuk ' + a.id, 'good');
  }
  if (k === 'pf') {
    const id = $('#pf-a').value, q = num('pf-q'), p = toUsd(num('pf-p'));
    if (!(q > 0 && p > 0)) return toast('Isi jumlah dan harga lebih dari nol', 'bad');
    let pf = LL.getPF().slice();
    const h = pf.find((x) => x.id === id), pe = LL.getPfEdit();
    if (pe) {
      const t = pf.find((x) => x.id === pe);
      if (pe === id) { t.qty = q; t.avg = p; }
      else { pf = pf.filter((x) => x !== t); if (h) { h.avg = (h.qty * h.avg + q * p) / (h.qty + q); h.qty += q; } else pf.push({ id, qty: q, avg: p }); }
      LL.pfCancel();
    } else if (h) { h.avg = (h.qty * h.avg + q * p) / (h.qty + q); h.qty += q; }
    else pf.push({ id, qty: q, avg: p });
    LL.setPF(pf);
    const n = $('#pf-note'); if (n) n.remove();
    $('#pf-q').value = ''; $('#pf-p').value = '';
    fillPF(false); toast('Posisi disimpan', 'good');
  }
  if (k === 'sim') placeOrder();
  if (k === 'jrn') {
    const tk = $('#j-tk').value.trim().toUpperCase(), st = $('#j-st').value, en = num('j-en'), ex = num('j-ex'), q = num('j-q'), psy = $('#j-psy').value, nt = $('#j-nt').value.trim();
    if (!tk || !(en > 0) || !(ex > 0) || !(q > 0)) return toast('Lengkapi ticker, harga masuk, keluar, dan jumlah', 'bad');
    const pl = (ex - en) * q, pPct = (ex - en) / en;
    LL.addJRN({ t: Date.now(), tk, st, en, ex, q, pl, pct: pPct, psy, nt });
    $('#j-tk').value = ''; $('#j-en').value = ''; $('#j-ex').value = ''; $('#j-q').value = ''; $('#j-nt').value = '';
    fillJournal(); toast('Trade nyata disimpan ke jurnal', 'good');
  }
});

document.addEventListener('input', (e) => {
  const t = e.target;
  if (t.id === 'pal-q') { PAL.i = 0; palRender(); }
  else if (t.id === 'q') { S.q = t.value; fillTable(); }
  else if (t.id === 'sc-q') { SC.q = t.value; fillScanner(); }
  else if (t.id === 'nq') { NEWS.q = t.value; fillNews(); }
  else if (t.id === 'rdn-tot' || t.id === 'rdn-used') {
    RDN.syncPf = false;
    const tot = Math.max(0, num('rdn-tot')), used = clamp(num('rdn-used'), 0, tot);
    RDN.used = used; RDN.cash = Math.max(0, tot - used); store.set('rdn', RDN); fillRisiko();
  }
  else if (t.classList.contains('tgt')) { const pt = LL.getPT(); pt[t.dataset.id] = parseFloat(t.value) || 0; store.set('pft', pt); updReb(); }
  else if (t.closest('.calc')) calcAll();
  else if (t.closest('.lab')) labAll();
  else if (t.id === 'so-n') { const q = toUsd(num('so-n')) / refPx(); $('#so-q').value = q > 0 ? +q.toPrecision(6) : ''; prevOrder(); }
  else if (t.id === 'so-q') { const n = num('so-q') * refPx(); $('#so-n').value = n > 0 ? +toDisp(n).toFixed(getCur() === 'IDR' ? 0 : 2) : ''; prevOrder(); }
  else if (t.id === 'so-p') prevOrder();
});

document.addEventListener('change', (e) => {
  const t = e.target;
  if (t.id === 'so-a') { SS.asset = t.value; prevOrder(); }
  else if (t.closest('.calc')) calcAll();
  else if (t.closest('.lab')) labAll();
  else if (t.dataset.chk !== undefined) {
    const ck = new Set(store.get('chk', []));
    t.checked ? ck.add(+t.dataset.chk) : ck.delete(+t.dataset.chk);
    store.set('chk', [...ck]);
  }
});

document.addEventListener('keydown', (e) => {
  if (!$('#pal').hidden) {
    if (e.key === 'Escape') palClose();
    else if (e.key === 'ArrowDown') { PAL.i = Math.min(PAL.items.length - 1, PAL.i + 1); palRender(); e.preventDefault(); }
    else if (e.key === 'ArrowUp') { PAL.i = Math.max(0, PAL.i - 1); palRender(); e.preventDefault(); }
    else if (e.key === 'Enter') { palRun(PAL.i); e.preventDefault(); }
    return;
  }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); palOpen(); return; }
  if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key === '/' || e.key === 'k') { e.preventDefault(); palOpen(); }
  else if (/^[1-9]$/.test(e.key)) go(VIEWS[+e.key - 1]);
  else if (e.key === '0') go(VIEWS[9]);
  else if (e.key === 'l') setRun(!running);
  else if (e.key === 'c') setCur(getCur() === 'IDR' ? 'USD' : 'IDR');
  else if (e.key === 't') cycleTheme();
});

let rz;
window.addEventListener('resize', () => {
  clearTimeout(rz);
  rz = setTimeout(() => {
    if (CURV === 'pasar' && $('#heat')) { fillHeat(); drawDetail(true); }
    else if (CURV === 'berita' && $('#sent-map')) fillNews();
    else if (CURV === 'portofolio' && $('#pf-sum')) fillPF(true);
    else if (CURV === 'simulator' && $('#sim-sum')) fillSim();
    else if (CURV === 'kalkulator') calcAll();
    else if (CURV === 'lab') labAll();
  }, 150);
});

window.addEventListener('hashchange', route);

/* ---------- boot ---------- */
applyTheme();
buildTape();
syncCur();
syncSrc();
clock();
setInterval(clock, 1000);
route();
setRun(true);

// Muat semua sumber data secara paralel
goLive();
loadIDX();
loadMacro();
loadGlobal();
loadNews();
loadFng();

// Periodic refresh
setInterval(() => { if (NET.crypto === 'live' && Date.now() - NET.last > 8000) pollCryptoPrices(); syncSrc(); }, 4000);
setInterval(pollBook, 3000);
setInterval(() => { loadIDX(); loadMacro(); loadNews(); loadGlobal(); }, 5 * 60 * 1000);
setInterval(loadFng, 30 * 60 * 1000);

if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
})();
