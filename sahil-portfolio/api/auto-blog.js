const {
  getSupabaseConfig,
  getSupabaseWriteConfig,
  asString,
  buildSlug,
  ensureUniqueSlug,
  generateBlogContent
} = require('./groq-blog.js');

const BASE_URL = 'https://sahil-khan-six.vercel.app';

async function saveBlogPost(sb, postData) {
  const { url, key } = getSupabaseWriteConfig();
  const now = new Date().toISOString();

  const title = asString(postData.title);
  const content = asString(postData.content_md || postData.content);
  const baseSlug = buildSlug(title, postData.focus_keyword);
  const aiKeys = Array.isArray(postData._aiKeys) ? postData._aiKeys.join(', ') : '(unknown)';

  const missing = [];
  if (!title) missing.push('title');
  if (!baseSlug) missing.push('slug');
  if (!content) missing.push('content_md/content');
  if (missing.length) {
    throw new Error(
      `AI-generated blog incomplete, insert aborted. Missing: ${missing.join(', ')}. ` +
      `AI returned keys: [${aiKeys}]. Received title="${title.slice(0, 120)}", ` +
      `content length=${content.length}, slug generated="${baseSlug}".`
    );
  }

  const excerpt = asString(postData.excerpt) ||
    content.replace(/[#>*`_]/g, '').replace(/\s+/g, ' ').trim().slice(0, 200);

  const insertData = {
    slug: baseSlug,
    title,
    meta_title: asString(postData.meta_title) || title,
    meta_description: asString(postData.meta_description) || excerpt,
    excerpt,
    category: asString(postData.category),
    tags: Array.isArray(postData.tags) ? postData.tags : [],
    cover_image_url: postData.cover_image_url || '',
    cover_image_alt: asString(postData.cover_image_alt),
    content_md: content,
    faqs: Array.isArray(postData.faqs) ? postData.faqs : [],
    internal_links: Array.isArray(postData.internal_links) ? postData.internal_links : [],
    facts: Array.isArray(postData.facts) ? postData.facts : [],
    focus_keyword: postData.focus_keyword || '',
    experience_notes: postData.experience_notes || '',
    target_reader: postData.target_reader || '',
    language: postData.language,
    status: 'published',
    facts_checked: true,
    noindex: false,
    published_at: now,
    author_name: 'Sahil Khan',
    reading_minutes: Math.max(1, Math.round(content.split(/\s+/).filter(Boolean).length / 200)),
    ai_generated: true,
    created_at: now,
    updated_at: now
  };

  insertData.slug = await ensureUniqueSlug(baseSlug, url, key);

  let lastErr = '';
  for (let attempt = 0; attempt < 3; attempt++) {
    const res = await fetch(`${url}/rest/v1/blog_posts`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'apikey': key,
        'Authorization': `Bearer ${key}`,
        'Prefer': 'return=representation'
      },
      body: JSON.stringify(insertData)
    });

    if (res.ok) {
      const data = await res.json();
      return data[0];
    }

    lastErr = await res.text();
    if (attempt < 2 && (res.status === 409 || /duplicate|23505|unique/i.test(lastErr))) {
      insertData.slug = `${baseSlug}-${attempt + 2}`;
      continue;
    }
    throw new Error('Supabase insert error: ' + res.status + ' - ' + lastErr);
  }
  throw new Error('Supabase insert error: slug kept colliding after retries, last error: ' + lastErr);
}

async function scheduleTopic({ focusKeyword, coverImageUrl, scheduledFor, language }) {
  const { url, key } = getSupabaseWriteConfig();

  const insertData = {
    focus_keyword: focusKeyword,
    experience_notes: '',
    target_reader: '',
    language: language,
    category: '',
    status: 'queued',
    scheduled_for: scheduledFor,
    cover_image_url: coverImageUrl,
    created_at: new Date().toISOString()
  };

  const res = await fetch(`${url}/rest/v1/blog_topics`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'apikey': key,
      'Authorization': `Bearer ${key}`,
      'Prefer': 'return=representation'
    },
    body: JSON.stringify(insertData)
  });

  if (!res.ok) {
    const err = await res.text();
    throw new Error('Supabase insert error: ' + res.status + ' - ' + err);
  }

  const data = await res.json();
  return data[0];
}

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const { action, ...params } = req.body;

  try {
    if (action === 'generate_now') {
      const { focus_keyword, cover_image_url, scheduled_for, language } = params;

      if (!focus_keyword) return res.status(400).json({ error: 'Focus Keyword is required' });
      if (!cover_image_url) return res.status(400).json({ error: 'Cover Image URL is required' });
      if (!scheduled_for) return res.status(400).json({ error: 'Scheduled date/time is required' });
      if (!language) return res.status(400).json({ error: 'Language is required' });

      const { url, key } = getSupabaseConfig();
      const targetReader = `Readers interested in ${focus_keyword}`;

      const blogData = await generateBlogContent({
        focusKeyword: focus_keyword,
        coverImageUrl: cover_image_url,
        language: language,
        targetReader,
        config: { url, key }
      });

      const postData = {
        ...blogData,
        focus_keyword: focus_keyword,
        cover_image_url: cover_image_url,
        language: language,
        target_reader: targetReader
      };

      const savedPost = await saveBlogPost(null, postData);

      return res.json({ success: true, slug: savedPost.slug, id: savedPost.id });
    }

    if (action === 'schedule') {
      const { focus_keyword, cover_image_url, scheduled_for, language } = params;

      if (!focus_keyword) return res.status(400).json({ error: 'Focus Keyword is required' });
      if (!cover_image_url) return res.status(400).json({ error: 'Cover Image URL is required' });
      if (!scheduled_for) return res.status(400).json({ error: 'Scheduled date/time is required' });
      if (!language) return res.status(400).json({ error: 'Language is required' });

      const topic = await scheduleTopic({
        focusKeyword: focus_keyword,
        coverImageUrl: cover_image_url,
        scheduledFor: scheduled_for,
        language: language
      });

      return res.json({ success: true, topicId: topic.id });
    }

    return res.status(400).json({ error: 'Unknown action' });
  } catch (e) {
    console.error('Auto Blog Error:', e);
    if (e.message.includes('SUPABASE_URL') || e.message.includes('SUPABASE_ANON_KEY') || e.message.includes('SUPABASE_SERVICE_ROLE_KEY') || e.message.includes('GROQ_API_KEY') || e.message.includes('GROQ_MODEL')) {
      return res.status(500).json({ error: 'Server configuration error: Required environment variables not configured' });
    }
    return res.status(500).json({ error: e.message || 'Auto blog request failed' });
  }
};
