const BASE_URL = 'https://sahil-khan-six.vercel.app';

module.exports = async function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const urlEnv = process.env.SUPABASE_URL;
    const keyEnv = process.env.SUPABASE_ANON_KEY;
    let slugs = [];
    if (urlEnv && keyEnv) {
      const r = await fetch(`${urlEnv}/rest/v1/blog_posts?select=slug&status=eq.published`, { headers: { 'apikey': keyEnv, 'Authorization': `Bearer ${keyEnv}` } });
      if (r.ok) {
        const data = await r.json();
        if (Array.isArray(data)) slugs = data.map(p => p.slug).filter(Boolean);
      }
    }

    const urls = [`${BASE_URL}/blog`].concat(slugs.map(s => `${BASE_URL}/blog/${s}`));
    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(u => `  <url><loc>${u}</loc></url>`).join('\n')}\n</urlset>`;

    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    if (req.method === 'HEAD') return res.status(200).end();
    return res.status(200).send(xml);
  } catch (e) {
    console.error('Blog sitemap error:', e);
    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url><loc>${BASE_URL}/blog</loc></url>\n</urlset>`;
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    return res.status(200).send(xml);
  }
};
