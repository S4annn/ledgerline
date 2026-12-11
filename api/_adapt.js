// Menjalankan handler gaya Netlify ({queryStringParameters} → {statusCode, headers, body}) di Vercel.
module.exports = (handler) => async (req, res) => {
  try {
    const q = {};
    Object.entries(req.query || {}).forEach(([k, v]) => { q[k] = Array.isArray(v) ? v[0] : v; });
    const r = await handler({ queryStringParameters: q, httpMethod: req.method });
    res.status(r.statusCode || 200);
    Object.entries(r.headers || {}).forEach(([k, v]) => res.setHeader(k, v));
    res.send(r.body);
  } catch (e) {
    res.status(502).json({ error: String((e && e.message) || e) });
  }
};
