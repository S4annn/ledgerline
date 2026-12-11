// Halaman artikel yang dirender di server (bisa dibaca Google):
//   /catatan, /catatan/YYYY-MM-DD, /analisis, /analisis/kode, /analisis/kode/YYYY-MM-DD, /sitemap.xml
import { archive, NoStoreError } from '../lib/store.mjs';
import { publish, readIndex, tglID, hariID, TOPICS, topicBySlug, slugOfTag, fmtFund } from '../lib/report.mjs';
import { getFund } from '../lib/enrich.mjs';
import { writeWithAI, aiEnabled } from '../lib/ai.mjs';
import { factsEmiten } from '../lib/report.mjs';

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nf = (v, d = 0) => Number(v || 0).toLocaleString('id-ID', { minimumFractionDigits: d, maximumFractionDigits: d });
const rp = (v) => 'Rp' + nf(v, v < 100 ? 1 : 0);
const pc = (f, d = 1) => (f >= 0 ? '+' : '−') + nf(Math.abs(f * 100), d) + '%';
const cl = (f) => (f > 0 ? 'up' : f < 0 ? 'down' : '');
const STALE_MS = 3 * 3600e3;

function html(status, body, maxAge = 600) {
  return new Response(body, { status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': `public, max-age=60, s-maxage=${maxAge}` } });
}

function layout({ origin, path, title, desc, body, ld, crumbs = [] }) {
  const url = origin + path;
  const bc = [{ n: 'Ledgerline', u: '/' }, ...crumbs];
  const ldAll = [ld, {
    '@context': 'https://schema.org', '@type': 'BreadcrumbList',
    itemListElement: bc.map((c, i) => ({ '@type': 'ListItem', position: i + 1, name: c.n, item: origin + c.u })),
  }].filter(Boolean);
  return `<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)} · Ledgerline</title><meta name="description" content="${esc(desc)}"><link rel="canonical" href="${esc(url)}">
<meta property="og:type" content="article"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:url" content="${esc(url)}"><meta property="og:site_name" content="Ledgerline"><meta name="twitter:card" content="summary">
<meta name="theme-color" content="#ffb000"><link rel="icon" href="/icon.svg" type="image/svg+xml"><link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link href="https://fonts.googleapis.com/css2?family=Big+Shoulders+Display:wght@700;800&family=Hanken+Grotesk:wght@400;500;600;700&family=Spline+Sans+Mono:wght@400;500;600&display=swap" rel="stylesheet"><link rel="stylesheet" href="/article.css">
${ldAll.map((x) => `<script type="application/ld+json">${JSON.stringify(x).replace(/</g, '\\u003c')}</script>`).join('')}
</head><body>
<header class="top"><a class="brand" href="/">LEDGER<span>LINE</span></a><nav><a href="/catatan">Catatan Harian</a><a href="/analisis">Analisis Emiten</a><a href="/topik">Topik</a><a href="/#pasar">Buka Terminal</a></nav></header>
<nav class="crumbs">${bc.map((c, i) => (i < bc.length - 1 ? `<a href="${esc(c.u)}">${esc(c.n)}</a>` : `<span>${esc(c.n)}</span>`)).join(' / ')}</nav>
<main>${body}</main>
<footer><p>Artikel disusun otomatis oleh Ledgerline dari data publik: harga saham IDX dan indikator makro dari Yahoo Finance, judul berita dari RSS media Indonesia dan kripto. Setiap angka bisa dicek ulang di terminal Ledgerline. Bukan saran keuangan; keputusan investasi sepenuhnya tanggung jawab pembaca.</p><p><a href="/">Ledgerline</a> · <a href="/catatan">Arsip catatan</a> · <a href="/analisis">Semua emiten</a> · <a href="/topik">Topik</a> · <a href="/sitemap.xml">Sitemap</a></p></footer>
</body></html>`;
}

/* ---------- grafik SVG statis ---------- */
function lineSvg(vals, { h = 220, refs = [], ma = true, label = '' } = {}) {
  if (!vals || vals.length < 2) return '';
  const W = 720, pad = 8;
  const all = [...vals, ...refs.map((r) => r.v)];
  const mn = Math.min(...all), mx = Math.max(...all), sp = mx - mn || 1;
  const x = (i) => pad + (i / (vals.length - 1)) * (W - pad * 2 - 70);
  const y = (v) => pad + (1 - (v - mn) / sp) * (h - pad * 2);
  const path = vals.map((v, i) => (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(v).toFixed(1)).join('');
  const m20 = ma ? vals.map((_, i) => (i < 19 ? null : vals.slice(i - 19, i + 1).reduce((a, b) => a + b, 0) / 20)) : [];
  const mpath = m20.map((v, i) => (v == null ? '' : (m20[i - 1] == null ? 'M' : 'L') + x(i).toFixed(1) + ' ' + y(v).toFixed(1))).join('');
  const up = vals[vals.length - 1] >= vals[0];
  return `<figure class="chart"><svg viewBox="0 0 ${W} ${h}" role="img" aria-label="${esc(label)}">
${refs.map((r) => `<line x1="${pad}" x2="${W - 70}" y1="${y(r.v).toFixed(1)}" y2="${y(r.v).toFixed(1)}" class="ref"/><text x="${W - 66}" y="${(y(r.v) + 4).toFixed(1)}" class="rl">${esc(r.k)}</text>`).join('')}
<path d="${path} L${x(vals.length - 1).toFixed(1)} ${h - pad} L${x(0).toFixed(1)} ${h - pad} Z" class="area ${up ? 'u' : 'd'}"/>
<path d="${path}" class="ln ${up ? 'u' : 'd'}"/>${mpath ? `<path d="${mpath}" class="ma"/>` : ''}</svg>
<figcaption>${esc(label)}</figcaption></figure>`;
}
function barsSvg(rows) {
  if (!rows || rows.length < 2) return '';
  const W = 720, h = 120, n = rows.length, bw = Math.max(3, Math.min(26, (W - 20) / n - 2));
  return `<figure class="chart"><svg viewBox="0 0 ${W} ${h + 18}" role="img" aria-label="Riwayat skor setup">
${rows.map((r, i) => { const x = 10 + i * ((W - 20) / n), bh = (r.s / 100) * h; return `<rect x="${x.toFixed(1)}" y="${(h - bh).toFixed(1)}" width="${bw.toFixed(1)}" height="${bh.toFixed(1)}" class="${r.s >= 70 ? 'b-up' : r.s >= 40 ? 'b-mid' : 'b-dn'}"><title>${esc(r.d)}: ${r.s}/100</title></rect>`; }).join('')}
<line x1="0" x2="${W}" y1="${h - 0.7 * h}" y2="${h - 0.7 * h}" class="ref"/><line x1="0" x2="${W}" y1="${h - 0.4 * h}" y2="${h - 0.4 * h}" class="ref"/>
<text x="10" y="${h + 14}" class="rl">${esc(rows[0].d)}</text><text x="${W - 10}" y="${h + 14}" class="rl" text-anchor="end">${esc(rows[n - 1].d)}</text></svg>
<figcaption>Skor setup harian dari arsip (garis bantu di 70 = kuat dan 40 = lemah)</figcaption></figure>`;
}

/* ---------- konten ---------- */
const badge = (a) => `<span class="badge ${a.final ? '' : 'warn'}">${a.final ? 'Data penutupan' : 'Sementara · sesi masih berjalan'}</span>`;

const aiNote = (x) => (x.ai ? `<p class="ainote">Narasi ditulis oleh AI (${esc(x.ai.model)}) dari data Ledgerline. Setiap angka di dalamnya dicocokkan otomatis dengan data; tabel, grafik, level, dan skor dihitung langsung dari data pasar.</p>` : '');
function fundBlock(f) {
  if (!f || !f.at) return '';
  const rows = fmtFund(f);
  if (!rows.length) return '';
  return `<h2>Fundamental</h2>
<div class="stats">${rows.map(([k, v]) => `<div><span>${esc(k)}</span><b>${esc(v)}</b></div>`).join('')}</div>
${f.sector || f.industry ? `<p class="small">${esc([f.sector, f.industry].filter(Boolean).join(' · '))}${f.employees ? ` · ${new Intl.NumberFormat('id-ID').format(f.employees)} karyawan` : ''}</p>` : ''}
${f.summary ? `<details><summary>Profil usaha (bahasa Inggris, dari Yahoo Finance)</summary><p class="small">${esc(f.summary)}</p></details>` : ''}
<p class="small">Sumber: Yahoo Finance, diperbarui ${esc(new Date(f.at).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' }))}. Rasio dihitung dari laporan keuangan terakhir (trailing 12 bulan) dan bisa berbeda dengan sumber lain.</p>`;
}
function emitenBody(a, hist, dates, fund) {
  const W = a.ai || a;
  const lv = (a.levels || []).map((x) => { const d = x.v / a.price - 1; return `<tr class="${Math.abs(d) < 0.015 ? 'sel' : ''}"><td>Fibo ${esc(x.k)}</td><td class="r">${rp(x.v)}</td><td class="r ${cl(d)}">${pc(d)}</td><td>${x.v > a.price ? 'resisten' : 'support'}</td></tr>`; }).join('');
  const parts = (a.scoreParts || []).map((p) => `<tr><td>${esc(p.k)}</td><td class="r ${cl(p.v)}">${p.v > 0 ? '+' : p.v < 0 ? '−' : ''}${Math.abs(p.v)}</td></tr>`).join('');
  const hrows = (hist || []).slice(-60);
  return `<article>
<p class="kicker">${esc(a.sector)} · ${esc(hariID(a.date))} ${badge(a)}</p>
<h1>${esc(W.title)}</h1>
<p class="lead">${esc(W.lead)}</p>
<div class="stats"><div><span>Harga</span><b>${rp(a.price)}</b></div><div><span>1 hari</span><b class="${cl(a.c1d)}">${pc(a.c1d, 2)}</b></div><div><span>30 hari</span><b class="${cl(a.c30d)}">${pc(a.c30d)}</b></div><div><span>Skor setup</span><b>${a.score}/100 · ${esc(a.label)}</b></div><div><span>RSI 14</span><b>${nf(a.rsi, 0)}</b></div><div><span>Zona</span><b>${esc(a.zone)}</b></div></div>
${lineSvg(a.closes, { refs: (a.levels || []).filter((x) => ['38.2%', '50%', '61.8%'].includes(x.k)), label: `Harga penutupan ${a.id} 60 hari terakhir, MA20 (garis putus-putus) dan Fibonacci 38,2/50/61,8%` })}
${W.sections.map((s) => `<h2>${esc(s.h)}</h2><p>${esc(s.p)}</p>`).join('')}
${aiNote(a)}
<div class="verdict"><h2>Kesimpulan</h2><p>${esc(W.verdict)}</p>
<ul><li><b class="up">Skenario naik:</b> ${esc(a.scenario.up)}</li><li><b class="down">Skenario turun:</b> ${esc(a.scenario.down)}</li></ul>
<p class="small">Batas rugi teknikal: ${rp(a.stop)} (support dikurangi satu rata-rata rentang harian) · Rasio untung:rugi ke resisten pertama 1:${nf(a.rr, 1)}</p></div>
<div class="two"><section><h2>Level kunci</h2><table><thead><tr><th>Level</th><th class="r">Harga</th><th class="r">Jarak</th><th>Peran</th></tr></thead><tbody>${lv}</tbody></table></section>
<section><h2>Rincian skor ${a.score}</h2><table><tbody><tr><td>Nilai awal</td><td class="r">50</td></tr>${parts}</tbody></table><p class="small">Skor dibatasi 12–98. Aturannya sama untuk semua emiten.</p></section></div>
${fundBlock(fund)}
${hrows.length > 1 ? `<h2>Riwayat skor ${esc(a.id)}</h2>${barsSvg(hrows)}` : ''}
${a.acts && a.acts.length ? `<p class="tags">Topik: ${a.acts.map((t) => { const sl = slugOfTag(t); return sl ? `<a href="/topik/${sl}">#${esc(t)}</a>` : ''; }).join(' ')}</p>` : ''}
${a.news && a.news.length ? `<h2>Berita yang menyebut ${esc(a.id)}</h2><ul class="news">${a.news.map((x) => `<li><a href="${esc(x.u)}" rel="nofollow noopener" target="_blank">${esc(x.t)}</a><span>${esc(x.s)} · ${esc(x.st || '')}${(x.act || []).filter((c) => c !== 'Makro & BI').map((c) => ' · ' + esc(c)).join('')}</span></li>`).join('')}</ul>` : ''}
<p class="cta"><a class="btn" href="/#emiten?id=${encodeURIComponent(a.id)}">Buka analisis interaktif ${esc(a.id)}</a> <a class="btn ghost" href="/#pasar?id=${encodeURIComponent(a.id)}">Grafik &amp; simulator</a></p>
${dates.length ? `<h2>Arsip artikel ${esc(a.id)}</h2><ul class="arc">${dates.slice().reverse().map((d) => { const r = (hist || []).find((x) => x.d === d); return `<li><a href="/analisis/${a.id.toLowerCase()}/${d}">${esc(hariID(d))}</a>${r ? ` <span>skor ${r.s} · ${esc(r.z)} · <b class="${cl(r.c)}">${pc(r.c || 0)}</b></span>` : ''}</li>`; }).join('')}</ul>` : ''}
</article>`;
}

function catatanBody(c, dates) {
  const W = c.ai || c;
  const mv = (l) => l.map((x) => `<tr><td><a href="/analisis/${x.id.toLowerCase()}/${c.date}"><b>${esc(x.id)}</b></a> <span class="small">${esc(x.name)}</span></td><td class="r">${rp(x.price)}</td><td class="r ${cl(x.c1d)}">${pc(x.c1d, 2)}</td></tr>`).join('');
  const mxs = Math.max(0.001, ...c.sectors.map((s) => Math.abs(s.v)));
  return `<article>
<p class="kicker">Catatan Pasar · ${esc(hariID(c.date))} ${badge(c)}</p>
<h1>${esc(W.title)}</h1><p class="lead">${esc(W.lead)}</p>
${c.macro.length ? `<div class="stats">${c.macro.map((m) => `<div><span>${esc(m.name || m.id)}</span><b>${m.unit === 'Rp' ? 'Rp' + nf(m.price, 0) : nf(m.price, 2)}</b><small class="${cl(m.id === 'USDIDR' || m.id === 'VIX' ? -m.c1d : m.c1d)}">${pc(m.c1d, 2)}</small></div>`).join('')}</div>` : ''}
${W.sections.map((s) => `<h2>${esc(s.h)}</h2><p>${esc(s.p)}</p>`).join('')}
${c.ai ? `<div class="verdict"><h2>Kesimpulan</h2><p>${esc(c.ai.verdict)}</p></div>${aiNote(c)}` : ''}
<div class="two"><section><h2>Penguat</h2><table><tbody>${mv(c.gain)}</tbody></table></section><section><h2>Pelemah</h2><table><tbody>${mv(c.lose)}</tbody></table></section></div>
<h2>Kinerja sektor</h2><div class="secs">${c.sectors.map((s) => `<div><span>${esc(s.k)} <small>(${s.n})</small></span><i><em class="${s.v >= 0 ? 'p' : 'n'}" style="width:${(Math.abs(s.v) / mxs * 50).toFixed(1)}%"></em></i><b class="${cl(s.v)}">${pc(s.v, 2)}</b></div>`).join('')}</div>
${Object.keys(c.actions || {}).length ? `<h2>Aksi korporasi di berita</h2>${Object.entries(c.actions).map(([k, l]) => `<h3>${slugOfTag(k) ? `<a href="/topik/${slugOfTag(k)}">${esc(k)}</a>` : esc(k)}</h3><ul class="news">${l.map((x) => `<li><a href="${esc(x.u)}" rel="nofollow noopener" target="_blank">${esc(x.t)}</a><span>${esc(x.s)}</span></li>`).join('')}</ul>`).join('')}` : ''}
<h2>Analisis semua emiten hari ini</h2>
<table class="list"><thead><tr><th>Kode</th><th>Judul</th><th class="r">Skor</th><th class="r">1H</th></tr></thead><tbody>
${(c.list || []).slice().sort((a, b) => b.score - a.score).map((x) => `<tr><td><a href="/analisis/${x.id.toLowerCase()}/${c.date}"><b>${esc(x.id)}</b></a></td><td><a href="/analisis/${x.id.toLowerCase()}/${c.date}">${esc(x.title)}</a></td><td class="r">${x.score}</td><td class="r ${cl(x.c1d)}">${pc(x.c1d)}</td></tr>`).join('')}
</tbody></table>
<p class="cta"><a class="btn" href="/#laporan">Buka laporan interaktif</a></p>
${dates.length > 1 ? `<h2>Arsip catatan</h2><ul class="arc">${dates.slice().reverse().slice(0, 60).map((d) => `<li><a href="/catatan/${d}">${esc(hariID(d))}</a></li>`).join('')}</ul>` : ''}
</article>`;
}

/* ---------- router ---------- */
const wibDate = (ts) => new Date(ts + 7 * 3600e3).toISOString().slice(0, 10);
const wibMin = (ts) => { const d = new Date(ts + 7 * 3600e3); return d.getUTCHours() * 60 + d.getUTCMinutes(); };
// Regenerasi hanya bila: arsip kosong, sudah lewat 3 jam, atau artikel hari ini masih
// 'sementara' padahal bursa sudah tutup. Dikunci 3 menit supaya tidak berjalan dobel.
async function ensureFresh(context) {
  const ix = await readIndex();
  const now = Date.now();
  const closedSince = !ix.final && ix.latest && (wibDate(now) > ix.latest || wibMin(now) >= 16 * 60 + 15) && now - ix.genAt > 10 * 60e3;
  const stale = !ix.latest || now - ix.genAt > STALE_MS || closedSince;
  if (!stale) return ix;
  const st = await archive();
  const lock = await st.get('meta/lock');
  if (lock && now - lock.t < 3 * 60e3) return ix;
  await st.set('meta/lock', { t: now });
  if (!ix.latest) { try { await publish(); } catch (e) { /* tidak ada data */ } return readIndex(); }
  if (context && context.waitUntil) context.waitUntil(publish().catch(() => {}));
  return ix;
}

export default async (req, context) => {
  try { return await handle(req, context); }
  catch (e) {
    const url = new URL(req.url);
    const msg = e instanceof NoStoreError ? e.message : 'Halaman arsip sedang bermasalah. Coba beberapa saat lagi.';
    return html(503, layout({ origin: url.origin, path: url.pathname, title: 'Arsip belum aktif', desc: msg, body: `<article><h1>Arsip artikel belum aktif</h1><p class="lead">${esc(msg)}</p><p class="cta"><a class="btn" href="/">Buka terminal</a></p></article>` }), 30);
  }
};

async function handle(req, context) {
  const url = new URL(req.url);
  const origin = url.origin;
  const parts = url.pathname.replace(/\/+$/, '').split('/').filter(Boolean);
  const st = await archive();

  if (parts[0] === 'robots.txt') {
    return new Response(`User-agent: *\nAllow: /\nSitemap: ${origin}/sitemap.xml\n`, { headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'public, max-age=86400' } });
  }
  if (parts[0] === 'sitemap.xml') {
    const ix = await ensureFresh(context);
    const u = [`${origin}/`, `${origin}/catatan`, `${origin}/analisis`, `${origin}/topik`];
    TOPICS.forEach(([sl]) => u.push(`${origin}/topik/${sl}`));
    ix.dates.forEach((d) => u.push(`${origin}/catatan/${d}`));
    for (const id of ix.emiten || []) {
      u.push(`${origin}/analisis/${id.toLowerCase()}`);
      const h = (await st.get('hist/' + id)) || [];
      h.forEach((r) => u.push(`${origin}/analisis/${id.toLowerCase()}/${r.d}`));
    }
    return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${u.map((x) => `<url><loc>${esc(x)}</loc></url>`).join('')}</urlset>`, { headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=600, s-maxage=1800' } });
  }

  const ix = await ensureFresh(context);
  const none = (t) => html(503, layout({ origin, path: url.pathname, title: t, desc: t, body: `<article><h1>${esc(t)}</h1><p class="lead">Arsip artikel belum bisa dibuat karena data pasar dari Yahoo Finance sedang tidak bisa dijangkau. Coba lagi beberapa menit lagi.</p><p class="cta"><a class="btn" href="/">Kembali ke terminal</a></p></article>` }), 30);
  const notFound = (t) => html(404, layout({ origin, path: url.pathname, title: t, desc: t, body: `<article><h1>${esc(t)}</h1><p class="lead">Halaman ini tidak ada di arsip.</p><p class="cta"><a class="btn" href="/analisis">Lihat semua emiten</a> <a class="btn ghost" href="/catatan">Arsip catatan</a></p></article>` }), 60);

  if (parts[0] === 'topik') {
    const counts = ix.topics || {};
    if (!parts[1]) {
      const body = `<article><p class="kicker">Topik</p><h1>Topik pasar modal</h1>
<p class="lead">Kumpulan berita per tema aksi korporasi dan makro, diambil dari judul berita media Indonesia dan kripto yang dipantau Ledgerline setiap hari. Setiap kode saham di dalamnya terhubung ke analisis hariannya.</p>
<ul class="topics">${TOPICS.map(([sl, name, desc]) => `<li><a href="/topik/${sl}"><b>${esc(name)}</b><span>${esc(desc)}</span><em>${counts[sl] ? new Intl.NumberFormat('id-ID').format(counts[sl]) + ' berita' : 'belum ada'}</em></a></li>`).join('')}</ul></article>`;
      return html(200, layout({ origin, path: '/topik', title: 'Topik pasar modal: dividen, buyback, right issue, dan lainnya', desc: 'Berita pasar modal Indonesia dikelompokkan per topik: dividen, buyback, right issue, akuisisi, backdoor listing, IPO, suspensi, dan lainnya.', body, crumbs: [{ n: 'Topik', u: '/topik' }] }), 1800);
    }
    const tp = topicBySlug(parts[1]);
    if (!tp) return notFound('Topik tidak dikenal');
    const items = (await st.get('topik/' + tp[0])) || [];
    const tick = {};
    items.forEach((x) => (x.g || []).forEach((g) => { if (/^[A-Z]{4}$/.test(g)) tick[g] = (tick[g] || 0) + 1; }));
    const top = Object.entries(tick).sort((a, b) => b[1] - a[1]).slice(0, 16);
    const emSet = new Set(ix.emiten || []);
    const byDay = {};
    items.forEach((x) => { const d = new Date(x.d + 7 * 3600e3).toISOString().slice(0, 10); (byDay[d] = byDay[d] || []).push(x); });
    const path = '/topik/' + tp[0];
    const body = `<article><p class="kicker">Topik · ${new Intl.NumberFormat('id-ID').format(items.length)} berita</p><h1>${esc(tp[1])}</h1><p class="lead">${esc(tp[2])} Daftar ini dikumpulkan otomatis dari judul berita yang dipantau Ledgerline; isi lengkap ada di situs sumber.</p>
${top.length ? `<h2>Emiten yang paling sering disebut</h2><p class="tags">${top.map(([g, n]) => (emSet.has(g) ? `<a href="/analisis/${g.toLowerCase()}">${g} <small>${n}</small></a>` : `<span>${g} <small>${n}</small></span>`)).join(' ')}</p>` : ''}
${items.length ? Object.entries(byDay).slice(0, 60).map(([d, l]) => `<h2>${esc(hariID(d))}</h2><ul class="news">${l.map((x) => `<li><a href="${esc(x.u)}" rel="nofollow noopener" target="_blank">${esc(x.t)}</a><span>${esc(x.s)} · ${esc(x.st || '')}${(x.g || []).filter((g) => emSet.has(g)).map((g) => ` · <a href="/analisis/${g.toLowerCase()}">${g}</a>`).join('')}</span></li>`).join('')}</ul>`).join('') : '<p>Belum ada berita untuk topik ini di arsip. Arsip bertambah setiap hari bursa.</p>'}
<p class="cta"><a class="btn ghost" href="/topik">Semua topik</a></p></article>`;
    return html(200, layout({ origin, path, title: `Berita ${tp[1]} saham Indonesia`, desc: `${tp[2]} Kumpulan berita terbaru dan emiten terkait.`, body, crumbs: [{ n: 'Topik', u: '/topik' }, { n: tp[1], u: path }] }), 1800);
  }

  if (parts[0] === 'catatan') {
    const date = parts[1] || ix.latest;
    if (!date) return none('Catatan pasar belum tersedia');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return notFound('Tanggal tidak dikenal');
    const c = await st.get('catatan/' + date);
    if (!c) return notFound('Catatan ' + date + ' tidak ditemukan');
    const path = '/catatan/' + date;
    const CW = c.ai || c;
    return html(200, layout({
      origin, path, title: CW.title, desc: CW.lead.slice(0, 155), body: catatanBody(c, ix.dates),
      crumbs: [{ n: 'Catatan Harian', u: '/catatan' }, { n: tglID(date), u: path }],
      ld: { '@context': 'https://schema.org', '@type': 'NewsArticle', headline: CW.title, description: CW.lead.slice(0, 155), datePublished: new Date(c.genAt).toISOString(), dateModified: new Date(c.genAt).toISOString(), inLanguage: 'id', author: { '@type': 'Organization', name: 'Ledgerline' }, publisher: { '@type': 'Organization', name: 'Ledgerline' }, mainEntityOfPage: origin + path },
    }), c.final ? 86400 : 600);
  }

  if (parts[0] === 'analisis') {
    if (!parts[1]) {
      if (!ix.latest) return none('Analisis emiten belum tersedia');
      const c = await st.get('catatan/' + ix.latest);
      const bySec = {};
      (c.list || []).forEach((x) => { (bySec[x.sector] = bySec[x.sector] || []).push(x); });
      const body = `<article><p class="kicker">Analisis Emiten · ${esc(hariID(ix.latest))}</p><h1>Analisis harian ${(c.list || []).length} saham IDX</h1>
<p class="lead">Setiap hari bursa, Ledgerline menulis analisis untuk tiap saham yang dipantau: tren, posisi Fibonacci, momentum, berita, konteks makro, skenario, dan rincian skor yang bisa dicek. Arsip setiap emiten tersimpan sehingga perubahan skornya bisa diikuti dari hari ke hari.</p>
${Object.entries(bySec).sort().map(([k, l]) => `<h2>${esc(k)}</h2><table class="list"><tbody>${l.sort((a, b) => b.score - a.score).map((x) => `<tr><td><a href="/analisis/${x.id.toLowerCase()}"><b>${esc(x.id)}</b></a><br><span class="small">${esc(x.name)}</span></td><td><a href="/analisis/${x.id.toLowerCase()}">${esc(x.title)}</a></td><td class="r">${x.score}</td><td class="r ${cl(x.c1d)}">${pc(x.c1d)}</td></tr>`).join('')}</tbody></table>`).join('')}</article>`;
      return html(200, layout({ origin, path: '/analisis', title: 'Analisis harian saham IDX', desc: `Analisis teknikal dan berita harian untuk ${(c.list || []).length} saham IDX, diperbarui tiap hari bursa.`, body, crumbs: [{ n: 'Analisis Emiten', u: '/analisis' }] }), 1800);
    }
    const id = parts[1].toUpperCase();
    if (!/^[A-Z]{4}$/.test(id)) return notFound('Kode emiten tidak dikenal');
    const hist = (await st.get('hist/' + id)) || [];
    const dates = hist.map((x) => x.d);
    const date = parts[2] || dates[dates.length - 1];
    if (!date) return notFound(`Belum ada analisis untuk ${id}`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return notFound('Tanggal tidak dikenal');
    const a = await st.get(`emiten/${id}/${date}`);
    if (!a) return notFound(`Analisis ${id} tanggal ${date} tidak ditemukan`);
    const path = `/analisis/${id.toLowerCase()}/${date}`;
    const fund = await st.get('fund/' + id);
    // Lengkapi di latar belakang bila fundamental/tulisan AI belum ada (hasil tampil di kunjungan berikutnya)
    if (context && context.waitUntil && date === ix.latest) {
      const needFund = !fund || (!fund.at && !(fund.failAt && Date.now() - fund.failAt < 12 * 3600e3));
      const needAI = aiEnabled() && !a.ai && !(a.aiFailAt && Date.now() - a.aiFailAt < 3600e3);
      if (needFund || needAI) context.waitUntil((async () => {
        const f = needFund ? await getFund(st, id) : fund;
        if (needAI) {
          const r = await writeWithAI('emiten', factsEmiten(a, f && f.at ? f : null));
          const cur = (await st.get(`emiten/${id}/${date}`)) || a;
          if (r.error) { cur.aiFailAt = Date.now(); cur.aiErr = r.error; } else cur.ai = r;
          await st.set(`emiten/${id}/${date}`, cur);
        }
      })().catch(() => {}));
    }
    const W = a.ai || a;
    return html(200, layout({
      origin, path, title: W.title, desc: W.lead.slice(0, 155), body: emitenBody(a, hist.filter((x) => x.d <= date), dates, fund),
      crumbs: [{ n: 'Analisis Emiten', u: '/analisis' }, { n: id, u: `/analisis/${id.toLowerCase()}` }, { n: tglID(date), u: path }],
      ld: { '@context': 'https://schema.org', '@type': 'NewsArticle', headline: W.title, description: W.lead.slice(0, 155), datePublished: new Date(a.genAt).toISOString(), dateModified: new Date(a.genAt).toISOString(), inLanguage: 'id', about: { '@type': 'Corporation', name: a.name, tickerSymbol: 'IDX:' + a.id }, author: { '@type': 'Organization', name: 'Ledgerline' }, publisher: { '@type': 'Organization', name: 'Ledgerline' }, mainEntityOfPage: origin + path },
    }), a.final ? 86400 : 600);
  }
  return notFound('Halaman tidak ditemukan');
}

export const config = { path: ['/catatan', '/catatan/*', '/analisis', '/analisis/*', '/topik', '/topik/*', '/sitemap.xml', '/robots.txt'] };
