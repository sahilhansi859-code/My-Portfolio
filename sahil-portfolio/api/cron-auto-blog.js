const {
  getSupabaseWriteConfig,
  asString,
  buildSlug,
  ensureUniqueSlug,
  generateBlogContent,
  buildTopicErrorMessage
} = require('./groq-blog.js');

const CRON_SECRET = process.env.CRON_SECRET;

async function getDueTopics(config) {
  const { url, key } = config;
  const now = new Date().toISOString();
  const r = await fetch(`${url}/rest/v1/blog_topics?select=*&status=eq.queued&scheduled_for=lte.${encodeURIComponent(now)}&order=scheduled_for.asc`, {
    headers: { 'apikey': key, 'Authorization': `Bearer ${key}` }
  });
  if (!r.ok) throw new Error(`Supabase error (getDueTopics): ${r.status} - ${await r.text()}`);
  const data = await r.json();
  return Array.isArray(data) ? data : [];
}

async function updateTopicStatus(topicId, status, postId = null, errorMessage = null) {
  const { url, key } = getSupabaseWriteConfig();
  const updateData = { status };
  if (postId) updateData.post_id = postId;
  if (errorMessage) updateData.error_message = errorMessage;

  const res = await fetch(`${url}/rest/v1/blog_topics?id=eq.${topicId}`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      'apikey': key,
      'Authorization': `Bearer ${key}`,
      'Prefer': 'return=representation'
    },
    body: JSON.stringify(updateData)
  });

  if (!res.ok) {
    const err = await res.text();
    console.error('Failed to update topic status:', err);
  }
}

async function saveBlogPost(postData) {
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

async function processDueTopics(config) {
  const dueTopics = await getDueTopics(config);

  if (!dueTopics.length) {
    return { success: true, message: 'No due topics', processed: 0 };
  }

  const results = [];

  for (const topic of dueTopics) {
    try {
      console.log(`Processing topic: ${topic.focus_keyword} (${topic.id})`);

      const blogData = await generateBlogContent({
        focusKeyword: topic.focus_keyword,
        coverImageUrl: topic.cover_image_url || '',
        language: topic.language,
        category: topic.category || '',
        experienceNotes: topic.experience_notes || null,
        targetReader: topic.target_reader || null,
        config
      });

      const postData = {
        ...blogData,
        focus_keyword: topic.focus_keyword,
        cover_image_url: topic.cover_image_url || '',
        language: topic.language,
        target_reader: topic.target_reader || `Readers interested in ${topic.focus_keyword}`
      };

      const savedPost = await saveBlogPost(postData);

      await updateTopicStatus(topic.id, 'used', savedPost.id);

      results.push({ topicId: topic.id, success: true, slug: savedPost.slug });
      console.log(`Successfully published: ${savedPost.slug}`);
    } catch (e) {
      console.error(`Failed to process topic ${topic.id}:`, e);
      const message = buildTopicErrorMessage(e);
      await updateTopicStatus(topic.id, 'failed', null, message);
      results.push({ topicId: topic.id, success: false, error: message });
    }
  }

  return { success: true, processed: results.length, results };
}

module.exports = async function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const authHeader = req.headers.authorization || req.headers.Authorization;
  if (!CRON_SECRET || authHeader !== `Bearer ${CRON_SECRET}`) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  try {
    return res.json(await processDueTopics(getSupabaseWriteConfig()));
  } catch (e) {
    console.error('Cron Auto Blog Error:', e);
    if (e.message.includes('SUPABASE_URL') || e.message.includes('SUPABASE_ANON_KEY') || e.message.includes('SUPABASE_SERVICE_ROLE_KEY') || e.message.includes('GROQ_API_KEY') || e.message.includes('GROQ_MODEL')) {
      return res.status(500).json({ error: 'Server configuration error: Required environment variables not configured' });
    }
    return res.status(500).json({ error: e.message || 'Cron auto blog request failed' });
  }
};
module.exports.processDueTopics = processDueTopics;
