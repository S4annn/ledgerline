// Penyusun artikel harian Ledgerline.
// Semua angka berasal dari data pasar asli (Yahoo Finance lewat market.js, RSS lewat news.js).
// Kalimat disusun dari aturan + variasi frasa yang dipilih tetap per kode & tanggal,
// sehingga artikel tiap emiten tidak seragam tapi tetap bisa diulang (deterministik).
import market from '../functions/market.js';
import news from '../functions/news.js';
import { archive } from './store.mjs';

/* ---------- format ---------- */
const nf = (v, d = 0) => Number(v || 0).toLocaleString('id-ID', { minimumFractionDigits: d, maximumFractionDigits: d });
const rp = (v) => 'Rp' + nf(v, v < 100 ? 1 : 0);
const pc = (f, d = 1) => (f >= 0 ? '+' : '−') + nf(Math.abs(f * 100), d) + '%';
const nt = (f, d = 1) => (f >= 0 ? 'naik ' : 'turun ') + nf(Math.abs(f * 100), d) + '%';
const avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
export const tglID = (iso) => { const d = new Date(iso + 'T00:00:00Z'); return `${d.getUTCDate()} ${BULAN[d.getUTCMonth()]} ${d.getUTCFullYear()}`; };
export const hariID = (iso) => { const d = new Date(iso + 'T00:00:00Z'); return `${HARI[d.getUTCDay()]}, ${tglID(iso)}`; };
const wibDate = (ts) => new Date(ts + 7 * 3600e3).toISOString().slice(0, 10);
const wibMinutes = (ts) => { const d = new Date(ts + 7 * 3600e3); return d.getUTCHours() * 60 + d.getUTCMinutes(); };
function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
const pick = (seed, arr) => arr[hash(seed) % arr.length];
const fill = (t, o) => t.replace(/\{(\w+)\}/g, (_, k) => (o[k] !== undefined ? o[k] : ''));

/* ---------- ambil data ---------- */
async function call(h, q) {
  const r = await h({ queryStringParameters: q });
  if (r.statusCode !== 200) throw new Error((q.type || 'data') + ' ' + r.statusCode);
  return JSON.parse(r.body);
}
export async function fetchAll() {
  const [idx, mac, nw] = await Promise.allSettled([call(market.handler, { type: 'idx' }), call(market.handler, { type: 'macro' }), call(news.handler, {})]);
  if (idx.status !== 'fulfilled') throw new Error('Data saham IDX tidak bisa diambil');
  return {
    idx: idx.value.items,
    macro: mac.status === 'fulfilled' ? mac.value : null,
    news: nw.status === 'fulfilled' ? nw.value.items : [],
  };
}

/* ---------- analisis satu emiten ---------- */
const LV = ['0%', '23.6%', '38.2%', '50%', '61.8%', '78.6%', '100%'];
const ZONE_TITLE = {
  'Breakout': 'Tembus Swing High', 'Pullback Dangkal': 'Bertahan Dekat Puncak', 'Koreksi Sehat': 'di Zona Koreksi Sehat',
  'Equilibrium': 'Tertahan di Tengah Rentang', 'Golden Pocket': 'Masuk Golden Pocket', 'Diskon Dalam': 'di Zona Diskon Dalam',
  'Zona Bottom': 'Mendekati Swing Low', 'Breakdown': 'Jebol Swing Low',
};
const ZONE_TXT = {
  'Breakout': ['Harga menembus swing high terakhir. Kelanjutan naik terbuka, tapi breakout perlu dijaga oleh volume agar tidak jadi breakout palsu.', 'Swing high terakhir sudah ditembus. Area lama itu kini menjadi support pertama yang perlu dipertahankan.'],
  'Pullback Dangkal': ['Koreksi dari puncak masih tipis, tanda pembeli belum melepas kendali.', 'Harga hanya mundur sedikit dari puncak terakhir, sehingga struktur naik masih utuh.'],
  'Koreksi Sehat': ['Harga berada di zona koreksi klasik 23,6 sampai 38,2%, area yang sering dipakai untuk mencicil bila muncul konfirmasi candle naik.', 'Koreksinya masih tergolong sehat, belum sampai menggoyang struktur naik.'],
  'Equilibrium': ['Harga berada di tengah rentang naik terakhir; pembeli dan penjual relatif seimbang.', 'Di titik tengah rentang seperti ini, arah berikutnya biasanya menunggu katalis.'],
  'Golden Pocket': ['Harga masuk golden pocket (50 sampai 61,8%), area pantulan yang paling banyak diawasi trader teknikal.', 'Area 50 sampai 61,8% retracement sedang diuji; pantulan dari sini sering menjadi awal gelombang naik baru, bila didukung candle konfirmasi.'],
  'Diskon Dalam': ['Koreksinya sudah dalam (61,8 sampai 78,6%). Peluang pantulan ada, tapi risiko tren berbalik juga membesar.', 'Retracement yang dalam ini menguji keyakinan pembeli.'],
  'Zona Bottom': ['Harga mendekati swing low. Bila level itu jebol, struktur naik dianggap gagal.', 'Swing low kini menjadi garis pertahanan terakhir.'],
  'Breakdown': ['Harga turun di bawah swing low; struktur naik sebelumnya batal sampai harga kembali ke atasnya.', 'Swing low sudah ditembus ke bawah, jadi tekanan jual sedang mendominasi.'],
};

export function analyzeArticle(s, ctx) {
  const { date, news: nws, macro, prev } = ctx;
  const p = s.price, atr = (s.atrPct || 2) / 100, seed = s.id + date;
  const lv = LV.map((k) => ({ k, v: s.fiboLevels[k] })).filter((x) => x.v > 0);
  const above = lv.filter((x) => x.v > p * (1 + Math.max(0.5 * atr, 0.004))).sort((a, b) => a.v - b.v);
  const below = lv.filter((x) => x.v < p * 0.998).sort((a, b) => b.v - a.v);
  const res1 = above[0] || { k: 'proyeksi 2× rentang harian', v: p * (1 + 2 * atr) };
  const res2 = above[1] || null;
  const sup1 = below[0] || { k: 'proyeksi 2× rentang harian', v: p * (1 - 2 * atr) };
  const lvName = (x) => (/%$/.test(x.k) ? 'Fibo ' + x.k : x.k);
  const stop = sup1.v * (1 - Math.max(atr, 0.01));
  const rr = Math.max(res1.v - p, 0) / Math.max(p - stop, p * 0.005);
  const sc = s.setupScore, label = sc >= 70 ? 'Kuat' : sc >= 55 ? 'Baik' : sc >= 40 ? 'Sedang' : 'Lemah';
  const closes = (s.bars || []).map((b) => b[4]);
  const vr = s.volRatio || 1;

  // Berita terkait
  const related = nws.filter((x) => (x.g || []).includes(s.id)).slice(0, 8);
  const nsc = related.length ? Math.round(avg(related.map((x) => x.sc || 50))) : null;
  const acts = [...new Set(related.flatMap((x) => (x.act || []).filter((a) => a !== 'Makro & BI')))];

  // Judul
  const dir = s.c1d >= 0 ? 'Naik' : 'Turun';
  const title = `${s.id} ${dir} ${nf(Math.abs(s.c1d * 100), 1)}% ${ZONE_TITLE[s.fiboZone] || ''}, Skor Setup ${sc}/100`.replace(/\s+/g, ' ');

  // Paragraf
  const P = [];
  const volNote = vr >= 1.5 ? pick(seed + 'v', [`, dengan volume ${nf(vr, 1)} kali rata-rata 20 hari`, `. Transaksinya ramai, ${nf(vr, 1)} kali rata-rata harian`]) : vr <= 0.6 ? pick(seed + 'v', [', dengan volume yang sepi', '. Volumenya di bawah rata-rata, tanda pelaku pasar masih menunggu']) : '';
  const lead = fill(pick(seed + 'l', [
    '{name} ({id}) ditutup di {price} pada {tgl}, {chg} dari sesi sebelumnya{vol}. Secara teknikal saham ini berada di zona {zone} dengan skor setup {sc}/100 ({lab}).',
    'Saham {id} ({name}) bergerak {chg} ke {price} pada perdagangan {tgl}{vol}. Posisi harganya kini di zona {zone}, dan skor setup Ledgerline mencatat {sc}/100 ({lab}).',
    'Pada {tgl}, {id} {chg} dan ditutup di {price}{vol}. Zona Fibonacci-nya {zone}, sementara skor setup berada di {sc}/100, kategori {lab}.',
  ]), { name: s.name, id: s.id, price: rp(p), tgl: tglID(date), chg: nt(s.c1d, 2), vol: volNote, zone: s.fiboZone, sc, lab: label.toLowerCase() });

  let trend;
  if (p > s.ma20 && s.ma20 > s.ma50) trend = pick(seed + 't', [`Tren pendek dan menengah sama-sama naik: harga di atas MA20 (${rp(s.ma20)}) dan MA20 di atas MA50 (${rp(s.ma50)}).`, `Struktur trennya positif. Harga bertahan di atas MA20 ${rp(s.ma20)}, dan MA20 sudah berada di atas MA50 ${rp(s.ma50)}.`]);
  else if (p > s.ma20) trend = pick(seed + 't', [`Harga sudah kembali di atas MA20 (${rp(s.ma20)}), tetapi MA20 masih di bawah MA50 (${rp(s.ma50)}), jadi pembalikan tren menengah belum terkonfirmasi.`, `Ada upaya berbalik naik: harga di atas MA20 ${rp(s.ma20)}, walau tren menengah (MA50 ${rp(s.ma50)}) masih lebih tinggi.`]);
  else if (s.ma20 > s.ma50) trend = pick(seed + 't', [`Tren menengah masih naik (MA20 ${rp(s.ma20)} di atas MA50 ${rp(s.ma50)}), tetapi harga sedang terkoreksi di bawah MA20.`, `Harga turun di bawah MA20 ${rp(s.ma20)}, meski tren menengahnya belum rusak karena MA20 masih di atas MA50.`]);
  else trend = pick(seed + 't', [`Tekanan jual mendominasi: harga di bawah MA20 (${rp(s.ma20)}) dan MA20 di bawah MA50 (${rp(s.ma50)}).`, `Tren masih menurun. Harga berada di bawah MA20 ${rp(s.ma20)}, dan MA20 pun di bawah MA50 ${rp(s.ma50)}.`]);
  trend += ` Dalam sebulan terakhir harganya ${nt(s.c30d)}, dan dalam tiga bulan ${nt(s.c90d)}.`;

  const fib = `Dari swing high ${rp(s.swingHi)} ke swing low ${rp(s.swingLo)}, harga kini berada di ${nf((1 - s.fiboPos) * 100, 1)}% retracement. ${pick(seed + 'f', ZONE_TXT[s.fiboZone] || [''])} Support terdekat ada di ${rp(sup1.v)} (${lvName(sup1)}), resisten terdekat di ${rp(res1.v)} (${lvName(res1)}).`;

  const r = s.rsi14;
  const mom = (r >= 70 ? `RSI 14 di ${nf(r, 0)} menunjukkan kondisi jenuh beli; kenaikan bisa berlanjut, tapi risiko ambil untung meningkat.`
    : r <= 30 ? `RSI 14 di ${nf(r, 0)} menunjukkan jenuh jual; pantulan teknikal sering muncul di sini, walau belum tentu menjadi awal tren naik.`
      : r >= 55 ? `RSI 14 di ${nf(r, 0)} mencerminkan momentum naik yang sehat dan belum jenuh.`
        : r <= 45 ? `RSI 14 di ${nf(r, 0)} menandakan momentum masih lemah.` : `RSI 14 di ${nf(r, 0)} netral; momentum belum berpihak.`)
    + ` Rata-rata rentang geraknya sekitar ${nf(s.atrPct, 1)}% per hari, atau kira-kira ${rp(1e7 * atr)} untuk posisi senilai Rp10 juta.`;

  const cdl = (s.candles || []).length ? `Pola candle terakhir: ${s.candles.map((c) => `${c.name} (${c.bias === 'bull' ? 'condong naik' : c.bias === 'bear' ? 'condong turun' : 'netral'})`).join(', ')}.` : '';

  let nwt;
  if (!related.length) nwt = `Belum ada judul berita yang menyebut ${s.id} di sumber yang dipantau hari ini.`;
  else {
    const pos = related.filter((x) => x.st === 'Positif').length, neg = related.filter((x) => x.st === 'Negatif').length;
    nwt = `${related.length} judul berita menyebut ${s.id} (${pos} positif, ${neg} negatif), dengan skor sentimen rata-rata ${nsc}%.` + (acts.length ? ` Aksi korporasi yang terdeteksi: ${acts.join(', ')}.` : '');
  }

  let mac = '';
  const reg = macro && macro.regimes && macro.regimes.weekly;
  const ih = macro && (macro.items || []).find((x) => x.id === 'IHSG');
  if (reg) mac = `Sistem keputusan makro membaca regime ${reg.regime} dengan risiko ${String(reg.riskLevel).toLowerCase()}, sehingga batas eksposur aset berisiko yang disarankan ${reg.exposure}%.` + (ih ? ` Pada hari yang sama IHSG ${nt(ih.c1d, 2)}.` : '') + (ih && Math.sign(ih.c1d) !== Math.sign(s.c1d) ? ` ${s.id} bergerak berlawanan dengan indeks.` : '');

  let cmp = '';
  if (prev) {
    const dp = p / prev.price - 1;
    cmp = `Dibanding catatan ${tglID(prev.date)}, harga ${nt(dp, 1)}, skor setup berubah dari ${prev.score} menjadi ${sc}` + (prev.zone !== s.fiboZone ? `, dan zonanya bergeser dari ${prev.zone} ke ${s.fiboZone}.` : `, dengan zona yang sama (${s.fiboZone}).`);
  }

  let verdict;
  if (sc >= 70 && rr >= 1.5) verdict = `Setup ${s.id} tergolong kuat dengan rasio untung-rugi sekitar 1:${nf(rr, 1)} ke resisten terdekat. Skenario beli bertahap layak dipantau selama harga bertahan di atas ${rp(sup1.v)}.`;
  else if (sc >= 70) verdict = `Setup ${s.id} kuat, tapi jarak ke resisten ${rp(res1.v)} pendek dibanding risikonya (1:${nf(rr, 1)}). Lebih baik menunggu harga kembali dekat ${rp(sup1.v)} atau menembus resisten dengan meyakinkan.`;
  else if (sc >= 55) verdict = `Setup ${s.id} cukup baik, tetapi belum ideal. Konfirmasi candle naik di dekat support ${rp(sup1.v)} akan memperkuat skenario naik.`;
  else if (sc >= 40) verdict = `Setup ${s.id} netral. Belum ada keunggulan yang jelas, jadi wajar menunggu harga mendekati support atau menembus resisten.`;
  else verdict = `Setup ${s.id} lemah. Struktur harga dan momentum belum mendukung posisi beli baru.`;

  P.push({ h: 'Tren', p: trend }, { h: 'Posisi Fibonacci', p: fib }, { h: 'Momentum & volatilitas', p: mom });
  if (cdl) P.push({ h: 'Pola candle', p: cdl });
  P.push({ h: 'Berita & aksi korporasi', p: nwt });
  if (mac) P.push({ h: 'Konteks makro', p: mac });
  if (cmp) P.push({ h: 'Dibanding catatan sebelumnya', p: cmp });

  return {
    kind: 'emiten', id: s.id, name: s.name, sector: s.sector, date, title,
    desc: lead.slice(0, 155), lead, sections: P, verdict, label,
    price: p, c1d: s.c1d, c7d: s.c7d, c30d: s.c30d, score: sc, zone: s.fiboZone, rsi: s.rsi14, atrPct: s.atrPct, volRatio: vr,
    ma20: s.ma20, ma50: s.ma50, swingHi: s.swingHi, swingLo: s.swingLo,
    levels: lv, sup: sup1, res: res1, res2, stop, rr, scoreParts: s.scoreParts || [],
    scenario: {
      up: `Bila bertahan di atas ${rp(sup1.v)}, target pertama ${rp(res1.v)} (${pc(res1.v / p - 1)})` + (res2 ? `, lalu ${rp(res2.v)} (${pc(res2.v / p - 1)}).` : '.'),
      down: `Bila ditutup di bawah ${rp(stop)}, skenario naik batal dan risiko berlanjut ke ${rp(s.swingLo)}.`,
    },
    closes: closes.slice(-60), news: related.map((x) => ({ t: x.t, u: x.u, s: x.s, d: x.d, st: x.st, act: x.act })),
    newsScore: nsc, acts,
  };
}

/* ---------- catatan pasar harian ---------- */
export function buildCatatan(items, ctx) {
  const { date, news: nws, macro, arts } = ctx;
  const up = items.filter((x) => x.c1d > 0).length, dn = items.filter((x) => x.c1d < 0).length;
  const sorted = items.slice().sort((a, b) => b.c1d - a.c1d);
  const gain = sorted.slice(0, 5), lose = sorted.slice(-5).reverse();
  const secM = {};
  items.forEach((x) => { (secM[x.sector] = secM[x.sector] || []).push(x.c1d); });
  const sectors = Object.entries(secM).map(([k, v]) => ({ k, v: avg(v), n: v.length })).sort((a, b) => b.v - a.v);
  const setups = arts.filter((a) => a.score >= 60).sort((a, b) => b.score - a.score).slice(0, 6).map((a) => ({ id: a.id, name: a.name, score: a.score, zone: a.zone, c1d: a.c1d, title: a.title }));
  const mi = (id) => macro && (macro.items || []).find((x) => x.id === id);
  const ih = mi('IHSG'), idr = mi('USDIDR'), btc = mi('BTC'), vix = mi('VIX'), spx = mi('SPX'), gold = mi('GOLD');
  const reg = macro && macro.regimes && macro.regimes.weekly;
  const dayNews = nws.filter((x) => wibDate(x.d) === date);
  const pool = dayNews.length ? dayNews : nws.slice(0, 40);
  const actG = {};
  pool.forEach((x) => (x.act || []).forEach((a) => { if (a !== 'Makro & BI') (actG[a] = actG[a] || []).push({ t: x.t, u: x.u, s: x.s, g: x.g || [] }); }));
  const pos = pool.filter((x) => x.st === 'Positif').length, neg = pool.filter((x) => x.st === 'Negatif').length;
  const seed = 'cat' + date;

  const title = ih
    ? `IHSG ${ih.c1d >= 0 ? 'Naik' : 'Turun'} ${nf(Math.abs(ih.c1d * 100), 2)}%: ${sectors[0] ? sectors[0].k + ' Memimpin' : ''}${gain[0] ? ', ' + gain[0].id + ' Teratas' : ''}`
    : `Catatan Pasar ${tglID(date)}: ${up} Saham Naik, ${dn} Turun`;

  const L = [];
  if (ih) L.push(fill(pick(seed + 'a', ['IHSG ditutup {chg} ke {px} pada {tgl}{ma}.', 'Indeks Harga Saham Gabungan {chg} dan berakhir di {px} pada perdagangan {tgl}{ma}.']), { chg: nt(ih.c1d, 2), px: nf(ih.price, 2), tgl: hariID(date), ma: ih.aboveMa20 ? ', masih di atas rata-rata 20 harinya' : ', di bawah rata-rata 20 harinya' }));
  L.push(`Dari ${items.length} saham likuid yang dipantau Ledgerline, ${up} menguat dan ${dn} melemah.`);
  if (sectors.length > 1) L.push(`Sektor ${sectors[0].k} memimpin (${pc(sectors[0].v)}), sementara ${sectors[sectors.length - 1].k} paling tertekan (${pc(sectors[sectors.length - 1].v)}).`);
  if (gain[0] && lose[0]) L.push(`${gain[0].id} menjadi penguat terbesar (${pc(gain[0].c1d)}), dan ${lose[0].id} pelemah terdalam (${pc(lose[0].c1d)}).`);
  const lead = L.join(' ');

  const S = [];
  const g = [];
  if (idr) g.push(`Rupiah berada di Rp${nf(idr.price, 0)} per dolar AS (${idr.c1d > 0 ? 'melemah' : 'menguat'} ${nf(Math.abs(idr.c1d * 100), 2)}%).`);
  if (spx) g.push(`S&P 500 ${nt(spx.c1d, 2)}.`);
  if (vix) g.push(`Indeks volatilitas VIX di ${nf(vix.price, 1)}${vix.price > 25 ? ', level yang menandakan pasar global sedang tegang' : vix.price > 20 ? ', sedikit di atas normal' : ', relatif tenang'}.`);
  if (gold) g.push(`Emas dunia ${nt(gold.c1d, 2)}.`);
  if (btc) g.push(`Bitcoin ${nt(btc.c1d, 2)} ke US$${nf(btc.price, 0)}.`);
  if (g.length) S.push({ h: 'Global & makro', p: g.join(' ') });
  if (reg) S.push({ h: 'Sistem keputusan', p: `Skor makro mingguan ${reg.score}/100, regime ${reg.regime}, risiko ${String(reg.riskLevel).toLowerCase()}. Dengan kondisi ini, Ledgerline menyarankan eksposur aset berisiko paling banyak ${reg.exposure}% dari modal.` });
  if (pool.length) S.push({ h: 'Nada berita', p: `Dari ${pool.length} judul berita ${dayNews.length ? 'hari ini' : 'terbaru'}, ${pos} bernada positif dan ${neg} negatif.` + (Object.keys(actG).length ? ` Aksi korporasi yang paling sering muncul: ${Object.entries(actG).sort((a, b) => b[1].length - a[1].length).slice(0, 3).map(([k, v]) => `${k} (${v.length})`).join(', ')}.` : '') });
  if (setups.length) S.push({ h: 'Setup teknikal terkuat', p: setups.map((x) => `${x.id} ${x.score}/100 (${x.zone})`).join(', ') + '. Analisis lengkap tiap emiten ada di tautan di bawah.' });

  return {
    kind: 'catatan', date, title, desc: lead.slice(0, 155), lead, sections: S,
    gain: gain.map((x) => ({ id: x.id, name: x.name, price: x.price, c1d: x.c1d })),
    lose: lose.map((x) => ({ id: x.id, name: x.name, price: x.price, c1d: x.c1d })),
    sectors, setups, breadth: { up, dn, n: items.length },
    macro: [ih, idr, spx, vix, gold, btc].filter(Boolean).map((x) => ({ id: x.id, name: x.name, price: x.price, c1d: x.c1d, unit: x.unit })),
    regime: reg ? { score: reg.score, regime: reg.regime, risk: reg.riskLevel, exposure: reg.exposure } : null,
    actions: Object.fromEntries(Object.entries(actG).map(([k, v]) => [k, v.slice(0, 5)])),
    sentiment: { pos, neg, n: pool.length },
  };
}


/* ---------- topik (dari aksi korporasi di judul berita) ---------- */
export const TOPICS = [
  ['dividen', 'Dividen', 'Pengumuman dan jadwal dividen emiten.'],
  ['buyback', 'Buyback', 'Rencana dan pelaksanaan pembelian kembali saham.'],
  ['right-issue', 'Right Issue', 'Penambahan modal lewat HMETD, private placement, dan sejenisnya.'],
  ['stock-split', 'Stock Split', 'Pemecahan dan penggabungan nilai nominal saham.'],
  ['akuisisi', 'Akuisisi', 'Akuisisi, merger, dan pengambilalihan perusahaan.'],
  ['backdoor-listing', 'Backdoor Listing', 'Pergantian pengendali, tender offer, dan reverse takeover.'],
  ['akumulasi', 'Akumulasi', 'Berita aksi borong, net buy asing, dan arus dana masuk.'],
  ['laba-kinerja', 'Laba & Kinerja', 'Laporan keuangan, laba, dan pendapatan emiten.'],
  ['ipo', 'IPO', 'Penawaran umum perdana dan calon emiten baru.'],
  ['suspensi-arb', 'Suspensi & ARB', 'Suspensi, auto reject, UMA, dan papan pemantauan khusus.'],
  ['delisting', 'Delisting', 'Penghapusan pencatatan dan go private.'],
  ['rups', 'RUPS', 'Rapat umum pemegang saham dan keputusannya.'],
  ['ekspansi-proyek', 'Ekspansi & Proyek', 'Ekspansi, belanja modal, proyek, dan kontrak baru.'],
  ['obligasi-sukuk', 'Obligasi & Sukuk', 'Penerbitan obligasi, sukuk, dan surat berharga negara.'],
  ['regulasi', 'Regulasi', 'Aturan OJK, BEI, dan kebijakan yang memengaruhi pasar.'],
  ['makro-bi', 'Makro & BI', 'Suku bunga, inflasi, rupiah, dan kebijakan Bank Indonesia.'],
  ['etf-institusi', 'ETF & Institusi', 'ETF, investor institusi, dan regulator global.'],
];
export const topicBySlug = (slug) => TOPICS.find((t) => t[0] === slug);
export const slugOfTag = (tag) => { const t = TOPICS.find((x) => x[1] === tag); return t ? t[0] : null; };

/* ---------- blok fakta untuk penulis AI (angka ditulis persis seperti di halaman) ---------- */
export function fmtFund(f) {
  if (!f) return [];
  const c = f.currency === 'IDR' ? 'Rp' : f.currency === 'USD' ? 'US$' : (f.currency ? f.currency + ' ' : '');
  const big = (v) => { const a = Math.abs(v); return a >= 1e12 ? nf(v / 1e12, 1) + ' triliun' : a >= 1e9 ? nf(v / 1e9, 1) + ' miliar' : a >= 1e6 ? nf(v / 1e6, 1) + ' juta' : nf(v, 0); };
  const L = [];
  if (f.marketCap != null) L.push(['Kapitalisasi pasar', c + big(f.marketCap)]);
  if (f.pe != null) L.push(['PER (trailing)', nf(f.pe, 1) + 'x']);
  if (f.pbv != null) L.push(['PBV', nf(f.pbv, 2) + 'x']);
  if (f.roe != null) L.push(['ROE', nf(f.roe * 100, 1) + '%']);
  if (f.npm != null) L.push(['Margin laba bersih', nf(f.npm * 100, 1) + '%']);
  if (f.divYield != null) L.push(['Dividend yield', nf(f.divYield * 100, 2) + '%']);
  if (f.payout != null) L.push(['Rasio pembayaran dividen', nf(f.payout * 100, 1) + '%']);
  if (f.der != null) L.push(['Utang terhadap ekuitas (DER)', nf(f.der, 1) + '%']);
  if (f.revGrowth != null) L.push(['Pertumbuhan pendapatan (yoy)', nf(f.revGrowth * 100, 1) + '%']);
  if (f.epsGrowth != null) L.push(['Pertumbuhan laba (yoy)', nf(f.epsGrowth * 100, 1) + '%']);
  if (f.eps != null) L.push(['Laba per saham (EPS)', (f.currency === 'IDR' ? 'Rp' + nf(f.eps, 2) : nf(f.eps, 2))]);
  if (f.hi52 != null && f.lo52 != null) L.push(['Rentang 52 minggu', (f.currency === 'IDR' ? rp(f.lo52) + ' – ' + rp(f.hi52) : nf(f.lo52, 2) + ' – ' + nf(f.hi52, 2))]);
  if (f.beta != null) L.push(['Beta', nf(f.beta, 2)]);
  return L;
}
export function factsEmiten(a, fund) {
  const L = [
    `Kode: ${a.id}; nama: ${a.name}; sektor: ${a.sector}; tanggal: ${tglID(a.date)}`,
    `Harga penutupan: ${rp(a.price)}; perubahan 1 hari: ${pc(a.c1d, 2)}; 7 hari: ${pc(a.c7d, 1)}; 30 hari: ${pc(a.c30d, 1)}`,
    `MA20: ${rp(a.ma20)}; MA50: ${rp(a.ma50)}; RSI 14: ${nf(a.rsi, 0)}; rata-rata rentang harian (ATR): ${nf(a.atrPct, 1)}%; volume ${nf(a.volRatio, 1)} kali rata-rata 20 hari`,
    `Swing high: ${rp(a.swingHi)}; swing low: ${rp(a.swingLo)}; zona Fibonacci: ${a.zone}`,
    `Support terdekat: ${rp(a.sup.v)}; resisten terdekat: ${rp(a.res.v)}${a.res2 ? '; resisten berikutnya: ' + rp(a.res2.v) : ''}; batas rugi teknikal: ${rp(a.stop)}; rasio untung:rugi 1:${nf(a.rr, 1)}`,
    `Skor setup Ledgerline: ${a.score}/100 (${a.label}); rincian: ${(a.scoreParts || []).map((p) => `${p.k} ${p.v >= 0 ? '+' : ''}${p.v}`).join('; ')}`,
    `Skenario naik: ${a.scenario.up}`,
    `Skenario turun: ${a.scenario.down}`,
  ];
  a.sections.forEach((s) => { if (/makro|sebelumnya|candle/i.test(s.h)) L.push(`${s.h}: ${s.p}`); });
  const fl = fmtFund(fund);
  if (fl.length) L.push('Fundamental (Yahoo Finance): ' + fl.map(([k, v]) => `${k} ${v}`).join('; '));
  if (a.news && a.news.length) {
    L.push(`Sentimen berita: ${a.news.length} judul, skor rata-rata ${a.newsScore}%` + (a.acts && a.acts.length ? `; aksi korporasi terdeteksi: ${a.acts.join(', ')}` : ''));
    a.news.slice(0, 6).forEach((x) => L.push(`Judul berita (${x.s}, ${x.st}): "${x.t}"`));
  } else L.push('Tidak ada judul berita yang menyebut kode ini hari ini.');
  return L.join('\n');
}
export function factsCatatan(c) {
  const L = [`Tanggal: ${hariID(c.date)}`, `Ringkasan data: ${c.lead}`];
  c.sections.forEach((s) => L.push(`${s.h}: ${s.p}`));
  L.push('Penguat: ' + c.gain.map((x) => `${x.id} (${x.name}) ${rp(x.price)} ${pc(x.c1d, 2)}`).join('; '));
  L.push('Pelemah: ' + c.lose.map((x) => `${x.id} (${x.name}) ${rp(x.price)} ${pc(x.c1d, 2)}`).join('; '));
  L.push('Sektor: ' + c.sectors.map((x) => `${x.k} ${pc(x.v, 2)}`).join('; '));
  Object.entries(c.actions || {}).forEach(([k, l]) => l.slice(0, 3).forEach((x) => L.push(`Berita ${k} (${x.s}): "${x.t}"`)));
  return L.join('\n');
}

/* ---------- publikasi ---------- */
export async function readIndex() {
  const st = await archive();
  return (await st.get('meta/index')) || { dates: [], latest: null, genAt: 0, final: false };
}

export async function publish({ force = false } = {}) {
  const st = await archive();
  const data = await fetchAll();
  const items = data.idx.filter((x) => x && x.bars && x.bars.length);
  const lastTs = Math.max(...items.map((x) => x.bars[x.bars.length - 1][0]));
  const date = wibDate(lastTs);
  const now = Date.now();
  const final = wibDate(now) > date || wibMinutes(now) >= 16 * 60 + 15;
  const ix = await readIndex();
  const existing = await st.get('catatan/' + date);
  if (existing && existing.final && !force) return { date, skipped: true };

  const arts = [];
  for (const s of items) {
    // artikel sebelumnya (tanggal lebih awal) untuk perbandingan
    const prevDate = ix.dates.filter((d) => d < date).slice(-1)[0];
    const prevArt = prevDate ? await st.get(`emiten/${s.id}/${prevDate}`) : null;
    const art = analyzeArticle(s, { date, news: data.news, macro: data.macro, prev: prevArt && { date: prevArt.date, price: prevArt.price, score: prevArt.score, zone: prevArt.zone } });
    art.final = final; art.genAt = now;
    // simpan tulisan AI yang sudah ada bila datanya belum berubah (hemat kuota)
    const old = await st.get(`emiten/${s.id}/${date}`);
    if (old && old.ai && old.price === art.price && old.score === art.score) art.ai = old.ai;
    arts.push(art);
    await st.set(`emiten/${s.id}/${date}`, art);
    // riwayat skor ringkas per emiten
    const h = (await st.get(`hist/${s.id}`)) || [];
    const row = { d: date, s: art.score, p: art.price, z: art.zone, c: art.c1d };
    const i = h.findIndex((x) => x.d === date);
    if (i >= 0) h[i] = row; else h.push(row);
    h.sort((a, b) => (a.d < b.d ? -1 : 1));
    await st.set(`hist/${s.id}`, h.slice(-400));
  }
  const cat = buildCatatan(items, { date, news: data.news, macro: data.macro, arts });
  cat.final = final; cat.genAt = now;
  { const old = await st.get('catatan/' + date); if (old && old.ai && old.final === final && old.lead === cat.lead) cat.ai = old.ai; }
  cat.list = arts.map((a) => ({ id: a.id, name: a.name, sector: a.sector, title: a.title, score: a.score, zone: a.zone, c1d: a.c1d, price: a.price }));
  await st.set('catatan/' + date, cat);

  // Arsip berita harian + indeks topik (dari aksi korporasi yang terdeteksi di judul)
  const keepNews = data.news.slice(0, 250).map((x) => ({ t: x.t, u: x.u, s: x.s, d: x.d, m: x.m, g: x.g || [], act: x.act || [], st: x.st, sc: x.sc }));
  await st.set('berita/' + date, keepNews);
  const byTopic = {};
  keepNews.forEach((x) => (x.act || []).forEach((tag) => { const sl = slugOfTag(tag); if (sl) (byTopic[sl] = byTopic[sl] || []).push(x); }));
  const topicCounts = {};
  for (const [sl, items] of Object.entries(byTopic)) {
    const old = (await st.get('topik/' + sl)) || [];
    const seen = new Set();
    const merged = [...items, ...old].filter((x) => (seen.has(x.u) ? false : (seen.add(x.u), true))).sort((a, b) => b.d - a.d).slice(0, 400);
    await st.set('topik/' + sl, merged);
    topicCounts[sl] = merged.length;
  }
  const dates = [...new Set([...ix.dates, date])].sort();
  const emiten = [...new Set([...(ix.emiten || []), ...arts.map((a) => a.id)])].sort();
  await st.set('meta/index', { dates, latest: dates[dates.length - 1], genAt: now, final, emiten, topics: { ...(ix.topics || {}), ...topicCounts } });
  return { date, count: arts.length, final };
}
