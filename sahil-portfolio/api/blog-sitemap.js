import { createClient } from '@supabase/supabase-js';

const BASE_URL = 'https://sahil-khan-six.vercel.app';

function getSupabase() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_ANON_KEY;
  if (!url) throw new Error('Missing SUPABASE_URL environment variable');
  if (!key) throw new Error('Missing SUPABASE_ANON_KEY environment variable');
  return createClient(url, key);
}

export default async function handler(req, res) {
  try {
    const sb = getSupabase();
    const { data: posts, error } = await sb
      .from('blog_posts')
      .select('slug, updated_at, published_at')
      .eq('status', 'published')
      .lte('published_at', new Date().toISOString())
      .order('published_at', { ascending: false });

    if (error) throw error;

    const urls = [
      {
        loc: `${BASE_URL}/blog`,
        lastmod: new Date().toISOString().split('T')[0],
        changefreq: 'weekly',
        priority: '1.0'
      },
      ...(posts || []).map(post => ({
        loc: `${BASE_URL}/blog/${post.slug}`,
        lastmod: (post.updated_at || post.published_at).split('T')[0],
        changefreq: 'monthly',
        priority: '0.8'
      }))
    ];

    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
        xmlns:xhtml="http://www.w3.org/1999/xhtml">
${urls.map(url => `  <url>
    <loc>${url.loc}</loc>
    <lastmod>${url.lastmod}</lastmod>
    <changefreq>${url.changefreq}</changefreq>
    <priority>${url.priority}</priority>
  </url>`).join('\n')}
</urlset>`;

    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400');
    res.status(200).send(xml);
  } catch (e) {
    console.error('Blog sitemap error:', e);
    if (e.message.includes('SUPABASE_URL') || e.message.includes('SUPABASE_ANON_KEY')) {
      return res.status(500).send('Server configuration error: Database connection not configured');
    }
    res.status(500).send('Internal Server Error');
  }
}