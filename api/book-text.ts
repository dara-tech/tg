export default async function handler(req: any, res: any) {
  const url = typeof req.query?.url === 'string' ? req.query.url : '';
  if (!url || (!url.startsWith('https://www.gutenberg.org/') && !url.startsWith('http://www.gutenberg.org/'))) {
    res.status(400).json({ error: 'Invalid book URL' });
    return;
  }

  try {
    const upstream = await fetch(url, {
      headers: { 'User-Agent': 'BookHub/1.0' },
    });
    if (!upstream.ok) {
      res.status(upstream.status).json({ error: `Upstream ${upstream.status}` });
      return;
    }
    const text = await upstream.text();
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 's-maxage=86400, stale-while-revalidate');
    res.status(200).send(text);
  } catch (err: any) {
    res.status(502).json({ error: err?.message || 'Failed to fetch book' });
  }
}
