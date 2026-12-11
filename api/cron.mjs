// Cron Vercel (paket Hobby hanya boleh sekali sehari): terbitkan artikel lalu lengkapi
// fundamental + tulisan AI sebanyak waktu yang tersedia. Sisanya dilengkapi saat halaman dibuka.
import { publish } from '../netlify/lib/report.mjs';
import { enrich } from '../netlify/lib/enrich.mjs';

export async function GET(request) {
  const secret = process.env.CRON_SECRET;
  if (secret && request.headers.get('authorization') !== `Bearer ${secret}`) return new Response('unauthorized', { status: 401 });
  const out = {};
  try { out.publish = await publish({ force: true }); } catch (e) { out.publishErr = e.message; }
  try { out.enrich = await enrich({ budgetMs: 45000 }); } catch (e) { out.enrichErr = e.message; }
  return Response.json(out);
}
