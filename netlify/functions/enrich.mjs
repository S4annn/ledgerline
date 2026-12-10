// Berjalan tiap 10 menit pukul 16:00–19:50 WIB hari bursa, setelah publikasi 16:20.
import { enrich } from '../lib/enrich.mjs';

export default async () => {
  try { console.log('enrich', JSON.stringify(await enrich())); }
  catch (e) { console.error('enrich gagal', e && e.message); }
};

export const config = { schedule: '*/10 9-12 * * 1-5' };
