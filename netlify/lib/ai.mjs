// Penulis artikel berbasis AI (opsional).
// Urutan: Groq (GROQ_API_KEY) → Gemini (GEMINI_API_KEY) → tidak ada (artikel tetap memakai template).
// AI hanya boleh menulis ulang FAKTA yang diberikan. Setiap angka di hasilnya diperiksa harus
// muncul persis di blok fakta; bila tidak, hasil AI dibuang dan template yang dipakai.

const SYSTEM = `Kamu adalah penulis riset pasar modal berbahasa Indonesia untuk situs Ledgerline.
Tugasmu menulis ulang FAKTA yang diberikan menjadi artikel analisis yang enak dibaca, mengalir, dan tidak kaku.

Aturan wajib:
1. Gunakan HANYA angka yang ada di blok FAKTA, ditulis persis sama (termasuk format "Rp1.234", "12,5%", koma desimal). Jangan menghitung angka baru, jangan membulatkan, jangan mengarang harga, target, tanggal, atau persentase.
2. Jangan menambah informasi yang tidak ada di FAKTA (nama orang, rencana perusahaan, alasan pergerakan yang tidak tertulis). Boleh menghubungkan judul berita yang diberikan dengan pergerakan harga, tetapi tulis sebagai kemungkinan ("bisa jadi", "sejalan dengan"), bukan kepastian.
3. Bukan saran keuangan. Jangan memakai kata "pasti", "dijamin", "wajib beli", "rekomendasi beli/jual". Gunakan bahasa skenario dan risiko.
4. Gaya: jurnalistik, kalimat aktif, paragraf pendek (2–4 kalimat), tanpa bullet, tanpa emoji, tanpa markdown.
5. Panjang total 280–450 kata.

Keluarkan JSON saja dengan bentuk:
{"title": "...", "lead": "...", "sections": [{"h": "...", "p": "..."}], "verdict": "..."}
- title: judul berita 8–16 kata, menyebut kode/indeks dan inti pergerakan.
- lead: 2–3 kalimat ringkasan.
- sections: 3–6 bagian dengan subjudul pendek.
- verdict: 2–3 kalimat kesimpulan berbentuk skenario.`;

const BANNED = /\b(pasti|dijamin|jaminan|wajib beli|wajib jual|rekomendasi (beli|jual)|strong buy|guaranteed)\b/i;

// Normalisasi supaya "Rp 1.234" dan "Rp1.234" dianggap sama
const norm = (t) => String(t).replace(/ /g, ' ').replace(/Rp\s+/g, 'Rp').replace(/\s+%/g, '%').replace(/[−–]/g, '-');

export function checkNumbers(text, facts) {
  const F = norm(facts);
  const bad = [];
  const re = /(Rp\s?)?\d+(?:[.,]\d+)*(\s?%)?/g;
  let m;
  const T = norm(text);
  while ((m = re.exec(T))) {
    const tok = m[0].replace(/[.,]$/, '');
    const plain = /^\d+$/.test(tok);
    const val = plain ? +tok : NaN;
    // angka bulat kecil tanpa % atau Rp (mis. "MA20", "RSI 14", "tiga 30 hari") boleh
    if (plain && val <= 100) continue;
    if (!F.includes(tok)) bad.push(tok);
  }
  return bad;
}

function validate(o, facts) {
  if (!o || typeof o !== 'object') return 'bukan JSON';
  if (typeof o.title !== 'string' || o.title.length < 15 || o.title.length > 160) return 'judul';
  if (typeof o.lead !== 'string' || o.lead.length < 60 || o.lead.length > 900) return 'lead';
  if (!Array.isArray(o.sections) || o.sections.length < 2 || o.sections.length > 8) return 'sections';
  if (typeof o.verdict !== 'string' || o.verdict.length < 30) return 'verdict';
  for (const s of o.sections) if (!s || typeof s.h !== 'string' || typeof s.p !== 'string' || s.p.length < 30) return 'section';
  const all = [o.title, o.lead, o.verdict, ...o.sections.flatMap((s) => [s.h, s.p])].join('\n');
  if (BANNED.test(all)) return 'kata terlarang';
  if (/[#*`]|https?:\/\//.test(all)) return 'format';
  const bad = checkNumbers(all, facts);
  if (bad.length) return 'angka tidak ada di fakta: ' + bad.slice(0, 5).join(', ');
  return null;
}

function parseJSON(t) {
  if (!t) return null;
  const s = t.indexOf('{'), e = t.lastIndexOf('}');
  if (s < 0 || e <= s) return null;
  try { return JSON.parse(t.slice(s, e + 1)); } catch (err) { return null; }
}

async function withTimeout(p, ms) {
  let to;
  return Promise.race([p, new Promise((_, rej) => { to = setTimeout(() => rej(new Error('timeout')), ms); })]).finally(() => clearTimeout(to));
}

async function groq(prompt) {
  const key = process.env.GROQ_API_KEY;
  if (!key) return null;
  const model = process.env.GROQ_MODEL || 'llama-3.3-70b-versatile';
  const r = await withTimeout(fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: { authorization: 'Bearer ' + key, 'content-type': 'application/json' },
    body: JSON.stringify({ model, temperature: 0.55, max_tokens: 1500, response_format: { type: 'json_object' }, messages: [{ role: 'system', content: SYSTEM }, { role: 'user', content: prompt }] }),
  }), 15000);
  if (r.status === 429) throw Object.assign(new Error('Groq: batas kuota'), { quota: true });
  if (!r.ok) throw new Error('Groq HTTP ' + r.status);
  const j = await r.json();
  return { text: j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content, model: 'groq/' + model };
}

async function gemini(prompt) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) return null;
  const model = process.env.GEMINI_MODEL || 'gemini-flash-latest';
  const r = await withTimeout(fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
    method: 'POST',
    headers: { 'x-goog-api-key': key, 'content-type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: SYSTEM }] },
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.55, maxOutputTokens: 1800, responseMimeType: 'application/json' },
    }),
  }), 18000);
  if (r.status === 429) throw Object.assign(new Error('Gemini: batas kuota'), { quota: true });
  if (!r.ok) throw new Error('Gemini HTTP ' + r.status);
  const j = await r.json();
  const parts = j.candidates && j.candidates[0] && j.candidates[0].content && j.candidates[0].content.parts;
  return { text: parts ? parts.map((p) => p.text || '').join('') : '', model: 'gemini/' + model };
}

export const aiEnabled = () => !!(process.env.GROQ_API_KEY || process.env.GEMINI_API_KEY);

// Mengembalikan {title, lead, sections, verdict, model, at} atau {error}
export async function writeWithAI(kind, facts) {
  const prompt = `Jenis artikel: ${kind === 'catatan' ? 'Catatan pasar harian Bursa Efek Indonesia' : 'Analisis harian satu emiten/aset'}.\n\nFAKTA:\n${facts}\n\nTulis artikelnya sekarang dalam JSON.`;
  const errs = [];
  for (const fn of [groq, gemini]) {
    try {
      const out = await fn(prompt);
      if (!out) continue;
      const o = parseJSON(out.text);
      const why = validate(o, facts);
      if (why) { errs.push(out.model + ': ' + why); continue; }
      return {
        title: o.title.trim(), lead: o.lead.trim(), verdict: o.verdict.trim(),
        sections: o.sections.map((s) => ({ h: s.h.trim(), p: s.p.trim() })), model: out.model, at: Date.now(),
      };
    } catch (e) {
      errs.push(e.message);
    }
  }
  return { error: errs.join(' | ') || 'tidak ada API key' };
}
