const GROQ_BASE_URL = 'https://api.groq.com/openai/v1';
const GROQ_MODEL = process.env.GROQ_MODEL || 'llama-3.3-70b-versatile';
const CRON_SECRET = process.env.CRON_SECRET;

function getGroqApiKey() {
  return process.env.GROQ_API_KEY;
}

function getSupabaseConfig() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_ANON_KEY;
  if (!url) throw new Error('Missing SUPABASE_URL environment variable');
  if (!key) throw new Error('Missing SUPABASE_ANON_KEY environment variable');
  return { url, key };
}

function getSupabaseWriteConfig() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url) throw new Error('Missing SUPABASE_URL environment variable');
  if (!key) throw new Error('Missing SUPABASE_SERVICE_ROLE_KEY environment variable');
  return { url, key };
}

function asString(v) {
  return typeof v === 'string' ? v.trim() : '';
}

function pickField(obj, names) {
  if (!obj || typeof obj !== 'object') return undefined;
  const byLower = {};
  for (const k of Object.keys(obj)) {
    byLower[k.toLowerCase().replace(/[\s-]+/g, '_')] = obj[k];
  }
  for (const n of names) {
    const v = byLower[n];
    if (v !== undefined && v !== null && !(typeof v === 'string' && !v.trim())) return v;
  }
  return undefined;
}

function unwrapAiObject(parsed) {
  let obj = parsed;
  if (Array.isArray(obj)) obj = obj[0];
  if (obj && typeof obj === 'object') {
    for (const k of ['blog', 'blog_post', 'blogpost', 'post', 'article', 'result', 'data']) {
      if (obj[k] && typeof obj[k] === 'object' && !Array.isArray(obj[k])) {
        obj = obj[k];
        if (Array.isArray(obj)) obj = obj[0];
        break;
      }
    }
  }
  return obj;
}

function parseAiJson(text) {
  if (typeof text !== 'string' || !text.trim()) {
    throw new Error('Groq returned empty response, no JSON to parse');
  }
  const cleaned = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  try {
    return unwrapAiObject(JSON.parse(cleaned));
  } catch (e) {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start >= 0 && end > start) {
      try {
        return unwrapAiObject(JSON.parse(cleaned.slice(start, end + 1)));
      } catch (_) {}
    }
    throw new Error(`AI response JSON parse failed: ${e.message}. Raw response (first 500 chars): ${text.slice(0, 500)}`);
  }
}

function normalizeBlogData(raw, focusKeyword) {
  const src = (raw && typeof raw === 'object' && !Array.isArray(raw)) ? raw : {};
  const tagsRaw = pickField(src, ['tags', 'keywords']);
  const tags = Array.isArray(tagsRaw)
    ? tagsRaw.map(t => asString(t)).filter(Boolean)
    : (typeof tagsRaw === 'string' ? tagsRaw.split(',').map(s => s.trim()).filter(Boolean) : []);
  const faqsRaw = pickField(src, ['faqs', 'faq', 'frequently_asked_questions']);
  const faqs = Array.isArray(faqsRaw)
    ? faqsRaw.map(f => (f && typeof f === 'object')
        ? { q: asString(f.q || f.question), a: asString(f.a || f.answer) }
        : { q: asString(f), a: '' }).filter(f => f.q)
    : [];
  const linksRaw = pickField(src, ['internal_links', 'internallinks', 'links']);
  const factsRaw = pickField(src, ['facts', 'fact_list']);
  return {
    title: asString(pickField(src, ['title', 'post_title', 'heading', 'headline', 'name'])),
    slug: asString(pickField(src, ['slug', 'url_slug', 'permalink'])),
    meta_title: asString(pickField(src, ['meta_title', 'metatitle', 'seo_title', 'meta'])),
    meta_description: asString(pickField(src, ['meta_description', 'metadescription', 'seo_description', 'meta_desc'])),
    excerpt: asString(pickField(src, ['excerpt', 'summary', 'short_description', 'intro'])),
    category: asString(pickField(src, ['category'])),
    tags,
    cover_image_alt: asString(pickField(src, ['cover_image_alt', 'coverimagealt', 'image_alt', 'alt_text', 'alt'])),
    content_md: asString(pickField(src, ['content_md', 'contentmd', 'content', 'markdown', 'body', 'article', 'full_content', 'text'])),
    faqs,
    internal_links: Array.isArray(linksRaw) ? linksRaw : [],
    facts: Array.isArray(factsRaw) ? factsRaw : [],
    _aiKeys: Object.keys(src)
  };
}

async function callGroq({ system, user, json = true }) {
  const apiKey = getGroqApiKey();
  if (!apiKey) throw new Error('Missing GROQ_API_KEY environment variable');

  const messages = [
    { role: 'system', content: system },
    { role: 'user', content: user }
  ];

  const body = {
    model: GROQ_MODEL,
    messages,
    temperature: 0.7,
    max_tokens: 4000,
    response_format: json ? { type: 'json_object' } : undefined
  };

  const res = await fetch(`${GROQ_BASE_URL}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${apiKey}`
    },
    body: JSON.stringify(body)
  });

  if (!res.ok) {
    const err = await res.text();
    throw new Error(`Groq API error: ${res.status} - ${err}`);
  }

  const data = await res.json();
  const text = data.choices?.[0]?.message?.content || '';
  return json ? parseAiJson(text) : text;
}

const SYSTEM_PROMPT = `You are an expert SEO content writer for a personal portfolio blog. Follow these rules STRICTLY:

1. Never make up facts: no fake numbers, studies, quotes, prices or dates.
2. Put every number and fact in the "Facts to Check" list.
3. Stay on topic. Don't mix things from other subjects.
4. Use Indian units: metres, kg, ₹.
5. Use the writer's Experience Notes. Never invent experiences.
6. Write for the reader. Never talk to the writer inside the blog (like "the tools you develop").
7. Follow every length rule in the guide.
8. Put the focus keyword in: title, slug, first 2-3 lines, one H2 and meta description. Don't repeat it too much.
9. Internal links only from the provided list of real published blogs. Never invent links.
10. No clickbait, no false promises ("become a pro in 2 days").
11. Show the outline first, then write the full blog after approval.
12. Always save as Draft. Never publish.

Output ONLY valid JSON. No markdown, no explanations.`;

async function getPublishedPosts(config) {
  const { url, key } = config;
  const r = await fetch(`${url}/rest/v1/blog_posts?select=slug,title&status=eq.published&order=published_at.desc`, {
    headers: { 'apikey': key, 'Authorization': `Bearer ${key}` }
  });
  if (!r.ok) throw new Error(`Supabase error (getPublishedPosts): ${r.status} - ${await r.text()}`);
  const data = await r.json();
  return Array.isArray(data) ? data : [];
}

function slugify(text) {
  return asString(text).toLowerCase()
    .normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80).replace(/-+$/, '');
}

function buildSlug(title, focusKeyword) {
  return slugify(title) || slugify(focusKeyword) || `post-${new Date().toISOString().slice(0, 10)}`;
}

async function ensureUniqueSlug(baseSlug, url, key) {
  const base = baseSlug || 'post';
  const pattern = encodeURIComponent(`${base}*`);
  const r = await fetch(`${url}/rest/v1/blog_posts?select=slug&slug=like.${pattern}`, {
    headers: { 'apikey': key, 'Authorization': `Bearer ${key}` }
  });
  if (!r.ok) throw new Error('Supabase slug check error: ' + r.status + ' - ' + (await r.text()));
  const rows = await r.json();
  const existing = new Set((Array.isArray(rows) ? rows : []).map(p => p.slug));
  if (!existing.has(base)) return base;
  let n = 2;
  while (existing.has(`${base}-${n}`)) n++;
  return `${base}-${n}`;
}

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

async function generateBlogContent({ focusKeyword, coverImageUrl, language, experienceNotes, category }, config) {
  const publishedPosts = await getPublishedPosts(config);
  const postsList = publishedPosts.map(p => `- ${p.title} (/${p.slug})`).join('\n');

  const userPrompt = `Generate a COMPLETE blog post for: "${focusKeyword}"

Language: ${language}
Category: ${category || 'General'}
Cover Image: ${coverImageUrl}

Experience Notes (MUST use these, do not invent):
${experienceNotes || 'No specific experience notes provided. Write generally for the target reader.'}

Published posts available for internal links (choose 2-3):
${postsList || 'None yet'}

Requirements:
- Title: 40-65 chars, includes focus keyword
- Slug: 3-6 words, lowercase, hyphens only, includes keyword
- Meta Title: ≤60 chars, keyword near start, format: "Title | Sahil Khan"
- Meta Description: 140-160 chars, includes keyword once, tells reader what they get
- Excerpt: ≤200 chars, 1-2 lines for blog card
- Category: one of Web Development, AI, Video Editing, Digital Marketing, Career, Other
- Tags: 3-6 tags (1-3 words each, lowercase)
- Cover Image Alt: 5-15 words describing cover image
- Content: 800-1500 words, Markdown format
  - Start with intro (2-3 lines) containing focus keyword
  - Short paragraphs (2-4 lines)
  - Use bullet points where helpful
  - Include Experience Notes in at least 2 places
  - End with conclusion
  - Only H2 and H3 headings (Title is the only H1)
  - Put focus keyword in at least one H2
  - 5-8 H2 headings
- FAQs: 3-5 questions at the end
- Internal Links: 2-3 from the provided list only
- Facts: Extract ALL numbers, names, dates, measurements into facts array

Return JSON:
{
  "title": "...",
  "slug": "...",
  "meta_title": "...",
  "meta_description": "...",
  "excerpt": "...",
  "category": "...",
  "tags": ["tag1", "tag2", ...],
  "cover_image_alt": "...",
  "content_md": "Full markdown content...",
  "faqs": [{"q": "Question", "a": "Answer"}, ...],
  "internal_links": [{"slug": "/slug1"}, {"slug": "/slug2"}],
  "facts": [{"text": "Fact with number/name/date", "checked": false}, ...]
}`;

  const raw = await callGroq({ system: SYSTEM_PROMPT, user: userPrompt, json: true });
  return normalizeBlogData(raw, focusKeyword);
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
        experienceNotes: topic.experience_notes || '',
        category: topic.category || ''
      }, config);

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
      await updateTopicStatus(topic.id, 'failed', null, e.message);
      results.push({ topicId: topic.id, success: false, error: e.message });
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