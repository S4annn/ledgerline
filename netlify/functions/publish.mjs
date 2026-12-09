// Publikasi terjadwal: tiap hari bursa pukul 16:20 WIB (09:20 UTC), setelah IDX tutup.
// Menulis analisis tiap emiten + catatan pasar ke arsip (Netlify Blobs).
import { publish } from '../lib/report.mjs';

export default async () => {
  try {
    const r = await publish({ force: true });
    console.log('publish', JSON.stringify(r));
  } catch (e) {
    console.error('publish gagal', e && e.message);
  }
};

export const config = { schedule: '20 9 * * 1-5' };
