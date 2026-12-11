// Halaman arsip (/catatan, /analisis, /topik, sitemap, robots) di Vercel.
// vercel.json menulis ulang alamat aslinya ke /api/pages?p=<alamat asli>.
import { waitUntil } from '@vercel/functions';
import pages from '../netlify/functions/pages.mjs';

export async function GET(request) {
  const u = new URL(request.url);
  const p = u.searchParams.get('p') || '/catatan';
  const host = request.headers.get('x-forwarded-host') || request.headers.get('host') || u.host;
  const proto = request.headers.get('x-forwarded-proto') || 'https';
  const orig = new Request(`${proto}://${host}${p.startsWith('/') ? p : '/' + p}`, { headers: request.headers });
  return pages(orig, { waitUntil });
}
