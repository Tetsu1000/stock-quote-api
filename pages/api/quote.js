import fetch from 'node-fetch';

/**
 * GET /api/quote?ticker=7203.T
 * Returns: { ticker, price, source, asOf }
 */
export default async function handler(req, res) {
  const ticker = String(req.query.ticker || '').trim();

  // CORS 許可（Canvas 等のフロントから直接叩けるように）
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(200).end();

  if (!ticker) return res.status(400).json({ error: 'ticker required' });

  const tryYahoo = async () => {
    try {
      const url = `https://query1.finance.yahoo.com/v7/finance/quote?symbols=${encodeURIComponent(ticker)}`;
      const r = await fetch(url);
      if (!r.ok) throw new Error(`yahoo ${r.status}`);
      const j = await r.json();
      const q = j?.quoteResponse?.result?.[0];
      const px = Number(q?.regularMarketPrice ?? q?.postMarketPrice ?? q?.preMarketPrice ?? q?.regularMarketPreviousClose);
      return Number.isFinite(px) ? px : null;
    } catch (_) { return null; }
  };

  const tryStooq = async () => {
    try {
      let s = ticker.toLowerCase();
      if (s.endsWith('.t')) s = s.replace(/\.t$/, '.jp'); // 東証は .jp
      const url = `https://stooq.com/q/l/?s=${encodeURIComponent(s)}&f=sd2t2ohlcv&h&e=csv`;
      const r = await fetch(url);
      if (!r.ok) throw new Error(`stooq ${r.status}`);
      const text = await r.text();
      const lines = text.trim().split(/\r?\n/);
      if (lines.length < 2) return null;
      const head = lines[0].split(',');
      const row  = lines[1].split(',');
      const idxClose = head.findIndex(h => h.toLowerCase() === 'close');
      const close = idxClose >= 0 ? Number(row[idxClose]) : Number(row[row.length - 2]);
      return Number.isFinite(close) ? close : null;
    } catch (_) { return null; }
  };

  for (const [fn, name] of [[tryYahoo, 'yahoo'], [tryStooq, 'stooq']]) {
    const px = await fn();
    if (px !== null) {
      return res.status(200).json({ ticker, price: px, source: name, asOf: new Date().toISOString() });
    }
  }
  return res.status(502).json({ ticker, error: 'price not available' });
}
