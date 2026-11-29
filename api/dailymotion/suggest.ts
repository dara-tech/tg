export default async function handler(req: any, res: any) {
  const urlObj = new URL(req.url, 'http://localhost');
  const q = req.query?.q || urlObj.searchParams.get('q') || '';

  if (!q.trim() || q.trim().length < 2) {
    res.setHeader('Content-Type', 'application/json');
    return res.status(200).json({ suggestions: [] });
  }

  const clean = q.trim();

  try {
    const [dmRes, gRes] = await Promise.allSettled([
      fetch(
        `https://api.dailymotion.com/videos?search=${encodeURIComponent(clean)}&fields=title,tags,owner.screenname&limit=8`,
        { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; DailymotionClient/1.0)' } }
      ).then((r) => r.json()),
      fetch(
        `https://suggestqueries.google.com/complete/search?client=firefox&q=${encodeURIComponent(clean)}`,
        { headers: { 'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)' } }
      ).then((r) => r.json()),
    ]);

    const suggestionsSet = new Set<string>();

    // 1. Extract from Dailymotion video titles, tags and creators
    if (dmRes.status === 'fulfilled' && Array.isArray(dmRes.value?.list)) {
      for (const item of dmRes.value.list) {
        if (item.title) {
          const cleanTitle = item.title
            .replace(/[#|•\-_\[\]\(\)]/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();
          if (cleanTitle.toLowerCase().includes(clean.toLowerCase())) {
            suggestionsSet.add(cleanTitle.slice(0, 48));
          }
        }
        if (Array.isArray(item.tags)) {
          for (const t of item.tags) {
            if (typeof t === 'string' && t.toLowerCase().includes(clean.toLowerCase()) && t.length > 2) {
              suggestionsSet.add(t.toLowerCase());
            }
          }
        }
        const owner = item['owner.screenname'];
        if (owner && typeof owner === 'string' && owner.toLowerCase().includes(clean.toLowerCase())) {
          suggestionsSet.add(owner);
        }
      }
    }

    // 2. Extract from search suggestions
    if (gRes.status === 'fulfilled' && Array.isArray(gRes.value?.[1])) {
      for (const s of gRes.value[1]) {
        if (typeof s === 'string' && s.trim()) {
          suggestionsSet.add(s.trim());
        }
      }
    }

    const suggestions = Array.from(suggestionsSet).slice(0, 8);

    res.setHeader('Content-Type', 'application/json');
    return res.status(200).json({ suggestions });
  } catch (err) {
    res.setHeader('Content-Type', 'application/json');
    return res.status(200).json({ suggestions: [] });
  }
}
