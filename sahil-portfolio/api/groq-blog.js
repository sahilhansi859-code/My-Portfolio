const GROQ_BASE_URL = 'https://api.groq.com/openai/v1';
const GROQ_MODEL = process.env.GROQ_MODEL || 'llama-3.3-70b-versatile';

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

function toText(v) {
  if (typeof v === 'string') return v.trim();
  if (Array.isArray(v)) return v.map(toText).filter(Boolean).join('\n\n');
  if (v && typeof v === 'object') return Object.values(v).map(toText).filter(Boolean).join('\n\n');
  return '';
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
  let parsed;
  try {
    parsed = JSON.parse(cleaned);
  } catch (e) {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start >= 0 && end > start) {
      try {
        parsed = JSON.parse(cleaned.slice(start, end + 1));
      } catch (_) {
        throw new Error(`AI response JSON parse failed: ${e.message}`);
      }
    } else {
      throw new Error(`AI response JSON parse failed: ${e.message}`);
    }
  }
  const obj = unwrapAiObject(parsed);
  if (!obj || typeof obj !== 'object') {
    throw new Error('AI response was not a JSON object');
  }
  return obj;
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
    content_md: toText(pickField(src, ['content_md', 'contentmd', 'content', 'markdown', 'body', 'article', 'full_content', 'text'])),
    faqs,
    internal_links: Array.isArray(linksRaw) ? linksRaw : [],
    facts: Array.isArray(factsRaw) ? factsRaw : [],
    _aiKeys: Object.keys(src)
  };
}

function withGroqErrorInfo(error, status, raw) {
  const err = new Error(error && error.message ? error.message : String(error));
  err.httpStatus = status;
  err.rawResponse = raw;
  return err;
}

async function callGroq({ system, user, json = true, maxTokens = 7000 }) {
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
    max_tokens: maxTokens,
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
    const errText = await res.text();
    throw withGroqErrorInfo(new Error(`Groq API error: ${res.status} - ${errText}`), res.status, errText);
  }

  const data = await res.json();
  const text = data.choices?.[0]?.message?.content || '';
  if (!json) return text;
  try {
    return parseAiJson(text);
  } catch (e) {
    throw withGroqErrorInfo(e, res.status, text);
  }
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
11. Do NOT output an outline and do not wait for approval. Write the complete finished article in a single response.
12. Put the full article text in the "content_md" field as a Markdown string. Never leave content_md empty.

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

function hasText(v) {
  return typeof v === 'string' && v.trim() !== '';
}

async function generateBlogContent({ focusKeyword, coverImageUrl, language, category, experienceNotes, targetReader, config }) {
  const publishedPosts = await getPublishedPosts(config);
  const postsList = publishedPosts.map(p => `- ${p.title} (/${p.slug})`).join('\n');

  let userPrompt = `Generate a COMPLETE blog post for: "${focusKeyword}"

Language: ${language}
Cover Image: ${coverImageUrl}
Category: ${category || 'General'}`;

  if (hasText(experienceNotes)) {
    userPrompt += `

Experience Notes (MUST use these, do not invent):
${experienceNotes}`;
  }

  if (hasText(targetReader)) {
    userPrompt += `

Target Reader (write for these readers):
${targetReader}`;
  }

  const requirementLines = [
    '- Title: 40-65 chars, includes focus keyword',
    '- Slug: 3-6 words, lowercase, hyphens only, includes keyword',
    '- Meta Title: ≤60 chars, keyword near start, format: "Title | Sahil Khan"',
    '- Meta Description: 140-160 chars, includes keyword once, tells reader what they get',
    '- Excerpt: ≤200 chars, 1-2 lines for blog card',
    '- Category: one of Web Development, AI, Video Editing, Digital Marketing, Career, Other',
    '- Tags: 3-6 tags (1-3 words each, lowercase)',
    '- Cover Image Alt: 5-15 words describing cover image',
    '- Content: 800-1100 words, Markdown format',
    '  - Start with intro (2-3 lines) containing focus keyword',
    '  - Short paragraphs (2-4 lines)',
    '  - Use bullet points where helpful'
  ];
  if (hasText(experienceNotes)) requirementLines.push('  - Include Experience Notes in at least 2 places');
  requirementLines.push(
    '  - End with conclusion',
    '  - Only H2 and H3 headings (Title is the only H1)',
    '  - Put focus keyword in at least one H2',
    '  - 5-8 H2 headings',
    '- FAQs: 3-5 questions at the end',
    '- Internal Links: 2-3 from the provided list only',
    '- Facts: Extract ALL numbers, names, dates, measurements into facts array'
  );

  userPrompt += `

Published posts available for internal links (choose 2-3):
${postsList || 'None yet'}

Requirements:
${requirementLines.join('\n')}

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

  let raw;
  try {
    raw = await callGroq({ system: SYSTEM_PROMPT, user: userPrompt, json: true });
  } catch (err) {
    // Groq kabhi "Failed to generate JSON" (400) deta hai jab jawab lamba hokar beech mein kat jata hai.
    // Ek baar chhota article maangkar dobara koshish karo.
    if (err && err.httpStatus === 400) {
      const shorterPrompt = userPrompt + `

IMPORTANT: Keep the whole JSON short enough to finish. Write the article in 600-800 words, at most 5 H2 headings, 3 FAQs, and keep "facts" to at most 6 short items. Output only valid JSON.`;
      raw = await callGroq({ system: SYSTEM_PROMPT, user: shorterPrompt, json: true, maxTokens: 7000 });
    } else {
      throw err;
    }
  }
  let blog = normalizeBlogData(raw, focusKeyword);

  // Agar AI ne content_md khali chhoda (jaise sirf outline bheja), ek baar aur try karo.
  if (!blog.content_md) {
    const retryPrompt = userPrompt + `

IMPORTANT: Your previous answer left "content_md" empty. Return the same JSON again, but this time put the COMPLETE finished article (800-1100 words of Markdown) in "content_md". Do not return an outline.`;
    const raw2 = await callGroq({ system: SYSTEM_PROMPT, user: retryPrompt, json: true });
    const blog2 = normalizeBlogData(raw2, focusKeyword);
    if (blog2.content_md) blog = blog2;
  }

  return blog;
}

function buildTopicErrorMessage(e) {
  if (!e) return 'Unknown error';
  let message = e.message ? e.message : String(e);
  if (e.httpStatus !== undefined || e.rawResponse !== undefined) {
    message += ` | HTTP status: ${e.httpStatus}. Raw response (first 300 chars): ${String(e.rawResponse || '').slice(0, 300)}`;
  }
  return message;
}

module.exports = {
  getGroqApiKey,
  getSupabaseConfig,
  getSupabaseWriteConfig,
  asString,
  toText,
  pickField,
  unwrapAiObject,
  parseAiJson,
  normalizeBlogData,
  callGroq,
  SYSTEM_PROMPT,
  getPublishedPosts,
  slugify,
  buildSlug,
  ensureUniqueSlug,
  generateBlogContent,
  buildTopicErrorMessage
};
