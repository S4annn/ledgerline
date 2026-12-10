// Melengkapi arsip hari terakhir secara bertahap (fungsi Netlify dibatasi ±30 detik):
// 1) data fundamental Yahoo per emiten (disimpan di fund/KODE, disegarkan tiap 7 hari)
// 2) tulisan AI untuk Catatan Pasar dan tiap artikel emiten (bila API key tersedia)
import market from '../functions/market.js';
import { archive } from './store.mjs';
import { readIndex, factsEmiten, factsCatatan } from './report.mjs';
import { writeWithAI, aiEnabled } from './ai.mjs';

const FUND_TTL = 7 * 86400e3;

export async function getFund(st, id, { refresh = false } = {}) {
  const cur = await st.get('fund/' + id);
  if (cur && !refresh && Date.now() - cur.at < FUND_TTL) return cur;
  if (cur && cur.failAt && Date.now() - cur.failAt < 12 * 3600e3) return cur.at ? cur : null;
  try {
    const f = await market.yfFundamentals(id + '.JK');
    await st.set('fund/' + id, f);
    return f;
  } catch (e) {
    await st.set('fund/' + id, { ...(cur || {}), failAt: Date.now(), err: String(e.message || e) });
    return cur && cur.at ? cur : null;
  }
}

export async function enrich({ budgetMs = 22000 } = {}) {
  const t0 = Date.now();
  const left = () => budgetMs - (Date.now() - t0);
  const st = await archive();
  const ix = await readIndex();
  const date = ix.latest;
  if (!date) return { skipped: 'arsip kosong' };
  const log = { date, fund: 0, ai: 0, aiErr: 0, quota: false };
  const useAI = aiEnabled();

  // Catatan pasar dulu (paling banyak dibaca)
  if (useAI && left() > 8000) {
    const c = await st.get('catatan/' + date);
    if (c && !c.ai && !(c.aiFailAt && Date.now() - c.aiFailAt < 3600e3)) {
      const r = await writeWithAI('catatan', factsCatatan(c));
      if (r.error) { c.aiFailAt = Date.now(); c.aiErr = r.error; log.aiErr++; if (/kuota/.test(r.error)) log.quota = true; }
      else { c.ai = r; log.ai++; }
      await st.set('catatan/' + date, c);
    }
  }

  for (const id of ix.emiten || []) {
    if (left() < 4000 || log.quota) break;
    const fund = await getFund(st, id);
    if (fund && fund.at && Date.now() - fund.at < 60e3) log.fund++;
    if (!useAI || left() < 8000) continue;
    const a = await st.get(`emiten/${id}/${date}`);
    if (!a || a.ai || (a.aiFailAt && Date.now() - a.aiFailAt < 3600e3)) continue;
    const r = await writeWithAI('emiten', factsEmiten(a, fund && fund.at ? fund : null));
    if (r.error) { a.aiFailAt = Date.now(); a.aiErr = r.error; log.aiErr++; if (/kuota/.test(r.error)) log.quota = true; }
    else { a.ai = r; log.ai++; }
    await st.set(`emiten/${id}/${date}`, a);
  }
  log.ms = Date.now() - t0;
  return log;
}
