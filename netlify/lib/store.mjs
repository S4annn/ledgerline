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

let cached = null;
export async function archive() {
  if (cached) return cached;
  if (process.env.LL_DEV_STORE) cached = fileStore(process.env.LL_DEV_STORE);
  else {
    const { getStore } = await import('@netlify/blobs');
    cached = blobStore(getStore({ name: 'ledgerline-arsip', consistency: 'strong' }));
  }
  return cached;
}
