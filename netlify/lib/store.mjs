// Penyimpanan arsip artikel. Di Netlify memakai Netlify Blobs; untuk uji lokal
// (env LL_DEV_STORE=/path) memakai folder biasa dengan antarmuka yang sama.
import fs from 'node:fs/promises';
import path from 'node:path';

function fileStore(root) {
  const f = (k) => path.join(root, k.replace(/[^A-Za-z0-9/_.-]/g, '_') + '.json');
  return {
    async get(k) {
      try { return JSON.parse(await fs.readFile(f(k), 'utf8')); } catch (e) { return null; }
    },
    async set(k, v) {
      await fs.mkdir(path.dirname(f(k)), { recursive: true });
      const tmp = f(k) + '.' + process.pid + '.tmp';
      await fs.writeFile(tmp, JSON.stringify(v));
      await fs.rename(tmp, f(k));
    },
    async list(prefix) {
      const dir = path.join(root, prefix);
      try {
        return (await fs.readdir(dir)).filter((x) => x.endsWith('.json')).map((x) => prefix + x.slice(0, -5));
      } catch (e) { return []; }
    },
  };
}

function blobStore(store) {
  return {
    async get(k) { try { return await store.get(k, { type: 'json' }); } catch (e) { return null; } },
    async set(k, v) { await store.setJSON(k, v); },
    async list(prefix) {
      const out = [];
      const r = await store.list({ prefix });
      (r.blobs || []).forEach((b) => out.push(b.key));
      return out;
    },
  };
}

// Upstash Redis lewat REST (dipakai di Vercel; juga bisa di Netlify).
// Env: UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN, atau KV_REST_API_URL + KV_REST_API_TOKEN.
function redisStore(url, token) {
  const call = async (cmd) => {
    const r = await fetch(url, { method: 'POST', headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' }, body: JSON.stringify(cmd) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || j.error) throw new Error('Redis: ' + (j.error || r.status));
    return j.result;
  };
  const K = (k) => 'll:' + k;
  return {
    async get(k) { try { const v = await call(['GET', K(k)]); return v ? JSON.parse(v) : null; } catch (e) { return null; } },
    async set(k, v) { await call(['SET', K(k), JSON.stringify(v)]); },
    async list(prefix) {
      const out = []; let cur = '0';
      do { const [next, keys] = await call(['SCAN', cur, 'MATCH', K(prefix) + '*', 'COUNT', '500']); cur = next; keys.forEach((x) => out.push(x.slice(3))); } while (cur !== '0' && out.length < 5000);
      return out;
    },
  };
}

export class NoStoreError extends Error {}
let cached = null;
export async function archive() {
  if (cached) return cached;
  const rUrl = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
  const rTok = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
  if (process.env.LL_DEV_STORE) cached = fileStore(process.env.LL_DEV_STORE);
  else if (rUrl && rTok) cached = redisStore(rUrl.replace(/\/+$/, ''), rTok);
  else if (!process.env.VERCEL) {
    const { getStore } = await import('@netlify/blobs');
    cached = blobStore(getStore({ name: 'ledgerline-arsip', consistency: 'strong' }));
  } else {
    throw new NoStoreError('Penyimpanan arsip belum diatur. Di Vercel, hubungkan Upstash Redis (gratis) lewat Storage → Marketplace, lalu deploy ulang.');
  }
  return cached;
}
