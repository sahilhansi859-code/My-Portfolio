
const BASE_URL = 'https://sahil-khan-six.vercel.app';

function getSupabase() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_ANON_KEY;
  if (!url) throw new Error('Missing SUPABASE_URL environment variable');
  if (!key) throw new Error('Missing SUPABASE_ANON_KEY environment variable');
  return createClient(url, key);
}

function getAdminEmail() {
  return process.env.ADMIN_EMAIL || 'sahilhansi859@gmail.com';
}

function getBotEmail() {
  return process.env.BOT_EMAIL;
}

function getLlmProvider() {
  return process.env.LLM_PROVIDER || 'gemini';
}

function getLlmModel() {
  return process.env.LLM_MODEL;
}

function getLlmApiKey() {
  return process.env.LLM_API_KEY;
}

const SYSTEM_PROMPT = `You are an expert SEO content writer for a personal portfolio blog. Follow these rules STRICTLY:

1. Never make up facts: no fake numbers, studies, quotes, prices or dates.
2. Put every number and fact in the "Facts to Check" list.
3. Stay on topic. Don't mix things from other subjects (like tennis terms in a cricket blog).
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

async function verifyAuth(req) {
  const headers = req.headers || {};
  const auth = typeof headers.get === 'function' ? headers.get('authorization') : headers.authorization || headers.Authorization;
  if (!auth || !String(auth).startsWith('Bearer ')) return { error: 'Missing token', status: 401 };
  const token = String(auth).slice(7);
  const urlEnv = process.env.SUPABASE_URL;
  const keyEnv = process.env.SUPABASE_ANON_KEY;
  if (!urlEnv || !keyEnv) return { error: 'Server configuration error', status: 500 };
  const r = await fetch(`${urlEnv}/auth/v1/user`, { headers: { 'apikey': keyEnv, 'Authorization': `Bearer ${token}` } });
  if (!r.ok) return { error: 'Invalid token', status: 401 };
  const data = await r.json();
  if (!data) return { error: 'Invalid token', status: 401 };
  const email = data.email;
  const adminEmail = getAdminEmail();
  const botEmail = getBotEmail();
  if (email !== adminEmail && email !== botEmail) return { error: 'Forbidden: admin or bot only', status: 401 };
  return { user: data };
}

async function getPublishedPosts() {
  const urlEnv = process.env.SUPABASE_URL;
  const keyEnv = process.env.SUPABASE_ANON_KEY;
  if (!urlEnv || !keyEnv) throw new Error('Missing SUPABASE_URL or SUPABASE_ANON_KEY environment variable');
  const r = await fetch(`${urlEnv}/rest/v1/blog_posts?select=slug,title&status=eq.published&order=published_at.desc`, { headers: { 'apikey': keyEnv, 'Authorization': `Bearer ${keyEnv}` } });
  if (!r.ok) throw new Error('Supabase error: ' + r.status);
  const data = await r.json();
  return Array.isArray(data) ? data : [];
}

async function callLLM({ system, user, json = true }) {
  const messages = [
    { role: 'system', content: system },
    { role: 'user', content: user }
  ];

  const provider = getLlmProvider();
  if (provider === 'gemini') {
    return callGemini(messages, json);
  } else if (provider === 'anthropic') {
    return callAnthropic(messages, json);
  } else if (provider === 'openai') {
    return callOpenAI(messages, json);
  }
  throw new Error(`Unknown provider: ${provider}`);
}

async function callGemini(messages, json) {
  const model = getLlmModel();
  const apiKey = getLlmApiKey();
  if (!model) throw new Error('Missing LLM_MODEL environment variable');
  if (!apiKey) throw new Error('Missing LLM_API_KEY environment variable');
  
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;
  const contents = messages.map(m => ({ role: m.role === 'system' ? 'user' : m.role, parts: [{ text: m.content }] }));
  if (contents[0].role === 'user' && messages[0].role === 'system') {
    contents[0].parts[0].text = messages[0].content + '\n\n' + contents[0].parts[0].text;
    contents.shift();
  }
  const body = { contents, generationConfig: { temperature: 0.7, maxOutputTokens: 4000, responseMimeType: json ? 'application/json' : 'text/plain' } };
  const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  if (!res.ok) throw new Error(`Gemini API error: ${res.status}`);
  const data = await res.json();
  const text = data.candidates?.[0]?.content?.parts?.[0]?.text || '';
  return json ? JSON.parse(text) : text;
}

async function callAnthropic(messages, json) {
  const model = getLlmModel();
  const apiKey = getLlmApiKey();
  if (!model) throw new Error('Missing LLM_MODEL environment variable');
  if (!apiKey) throw new Error('Missing LLM_API_KEY environment variable');
  
  const url = 'https://api.anthropic.com/v1/messages';
  const system = messages.find(m => m.role === 'system')?.content || '';
  const userMessages = messages.filter(m => m.role !== 'system');
  const body = {
    model,
    max_tokens: 4000,
    temperature: 0.7,
    system,
    messages: userMessages
  };
  if (json) body.tools = [{ name: 'json_output', input_schema: { type: 'object' } }];
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-api-key': apiKey, 'anthropic-version': '2023-06-01' },
    body: JSON.stringify(body)
  });
  if (!res.ok) throw new Error(`Anthropic API error: ${res.status}`);
  const data = await res.json();
  const text = data.content?.[0]?.text || '';
  return json ? JSON.parse(text) : text;
}

async function callOpenAI(messages, json) {
  const model = getLlmModel();
  const apiKey = getLlmApiKey();
  if (!model) throw new Error('Missing LLM_MODEL environment variable');
  if (!apiKey) throw new Error('Missing LLM_API_KEY environment variable');
  
  const url = 'https://api.openai.com/v1/chat/completions';
  const body = {
    model,
    messages,
    temperature: 0.7,
    max_tokens: 4000,
    response_format: json ? { type: 'json_object' } : undefined
  };
  const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${apiKey}` }, body: JSON.stringify(body) });
  if (!res.ok) throw new Error(`OpenAI API error: ${res.status}`);
  const data = await res.json();
  const text = data.choices?.[0]?.message?.content || '';
  return json ? JSON.parse(text) : text;
}

async function callWithRetry(action, system, user, validator, maxRetries = 1) {
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const result = await callLLM({ system, user, json: true });
      if (validator(result)) return result;
      if (attempt === maxRetries) throw new Error('Validation failed after retry');
    } catch (e) {
      if (attempt === maxRetries) throw e;
    }
  }
}

function validateOutline(data) {
  return data && Array.isArray(data.titles) && data.titles.length >= 2 && data.titles.length <= 4 && typeof data.outline === 'object';
}

function validateWrite(data) {
  return data && typeof data.content_md === 'string' && data.content_md.length >= 500;
}

function validateSEO(data) {
  return data && typeof data.title === 'string' && typeof data.slug === 'string' && typeof data.meta_title === 'string' && typeof data.meta_description === 'string';
}

function validateField(data) {
  return data && typeof data.value === 'string';
}

function validateCheck(data) {
  return data && Array.isArray(data.facts);
}

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const auth = await verifyAuth(req);
  if (auth.error) return res.status(auth.status).json({ error: auth.error });

  const { action, ...params } = req.body;

  try {
    const publishedPosts = await getPublishedPosts();
    const postsList = publishedPosts.map(p => `- ${p.title} (/${p.slug})`).join('\n');

    if (action === 'outline') {
      const { focus_keyword, experience_notes, target_reader, language, category } = params;
      if (!focus_keyword || !experience_notes) return res.status(400).json({ error: 'Missing required fields' });

      const userPrompt = `Generate a blog outline for: "${focus_keyword}"

Experience Notes (MUST use these, do not invent):
${experience_notes}

Target Reader: ${target_reader}
Language: ${language}
Category: ${category}

Published posts available for internal links:
${postsList || 'None yet'}

Return JSON:
{
  "titles": ["Title option 1 (40-65 chars, includes keyword)", "Title option 2", "Title option 3"],
  "outline": {
    "h2_plan": ["H2 heading 1", "H2 heading 2", ...],
    "h3_details": { "H2 heading 1": ["H3 sub 1", "H3 sub 2"], ... },
    "faq_ideas": ["Question 1", "Question 2", ...],
    "internal_link_suggestions": ["/slug1", "/slug2", ...]
  }
}`;

      const result = await callWithRetry('outline', SYSTEM_PROMPT, userPrompt, validateOutline);
      return res.json(result);
    }

    if (action === 'write') {
      const { focus_keyword, experience_notes, target_reader, language, category, outline, title, content_md } = params;
      if (!focus_keyword || !experience_notes || !outline || !title) return res.status(400).json({ error: 'Missing required fields' });

      const userPrompt = `Write the FULL blog content in Markdown for: "${title}"

Focus Keyword: ${focus_keyword}
Experience Notes (use in at least 2 places, do not invent):
${experience_notes}
Target Reader: ${target_reader}
Language: ${language}
Category: ${category}

Approved Outline:
${JSON.stringify(outline, null, 2)}

Published posts for internal links (choose 2-3):
${postsList || 'None yet'}

Requirements:
- 800-1500 words
- Start with intro (2-3 lines) containing focus keyword
- Short paragraphs (2-4 lines)
- Use bullet points where helpful
- Include Experience Notes in at least 2 places
- End with conclusion
- Only H2 and H3 headings (Title is the only H1)
- Put focus keyword in at least one H2
- 5-8 H2 headings
- 3-5 FAQs at the end
- 2-3 internal links from the provided list only
- Extract ALL numbers, names, dates, measurements into facts array

Return JSON:
{
  "content_md": "Full markdown content...",
  "faqs": [{"q": "Question", "a": "Answer"}, ...],
  "internal_links": [{"slug": "/slug1"}, {"slug": "/slug2"}],
  "facts": [{"text": "Fact with number/name/date", "checked": false}, ...]
}`;

      const result = await callWithRetry('write', SYSTEM_PROMPT, userPrompt, validateWrite);
      return res.json(result);
    }

    if (action === 'seo') {
      const { focus_keyword, experience_notes, target_reader, language, category, content_md } = params;
      if (!focus_keyword || !content_md) return res.status(400).json({ error: 'Missing required fields' });

      const userPrompt = `Generate SEO fields for this blog content:

Focus Keyword: ${focus_keyword}
Category: ${category}
Language: ${language}

Content (first 2000 chars):
${content_md.slice(0, 2000)}

Published posts for tags reference:
${postsList.slice(0, 500) || 'None yet'}

Return JSON:
{
  "title": "40-65 chars, includes keyword",
  "slug": "3-6 words, lowercase, hyphens, includes keyword",
  "meta_title": "Max 60 chars, keyword near start, format: Title | Sahil Khan",
  "meta_description": "140-160 chars, includes keyword once, tells reader what they get",
  "excerpt": "Max 200 chars, 1-2 lines for blog card",
  "category": "${category}",
  "tags": ["tag1", "tag2", "tag3", "tag4", "tag5"],
  "cover_image_alt": "5-15 words describing cover image",
  "faqs": [{"q": "Question", "a": "Answer"}, ...],
  "internal_links": [{"slug": "/slug1"}, {"slug": "/slug2"}]
}`;

      const result = await callWithRetry('seo', SYSTEM_PROMPT, userPrompt, validateSEO);
      return res.json(result);
    }

    if (action === 'field') {
      const { field, focus_keyword, experience_notes, target_reader, language, category, current_value, content_md } = params;
      if (!field || !focus_keyword) return res.status(400).json({ error: 'Missing required fields' });

      const fieldPrompts = {
        title: `Generate ONLY the title (40-65 chars, includes "${focus_keyword}"). Return {"value": "title"}`,
        slug: `Generate ONLY the slug (3-6 words, lowercase, hyphens, includes "${focus_keyword}"). Return {"value": "slug"}`,
        meta_title: `Generate ONLY the meta title (≤60 chars, keyword near start, format: Title | Sahil Khan). Return {"value": "meta title"}`,
        meta_description: `Generate ONLY the meta description (140-160 chars, includes "${focus_keyword}" once). Return {"value": "description"}`,
        excerpt: `Generate ONLY the excerpt (≤200 chars). Return {"value": "excerpt"}`,
        category: `Generate ONLY the category (one of: Web Development, AI, Video Editing, Digital Marketing, Career, Other). Return {"value": "category"}`,
        tags: `Generate 3-6 tags (1-3 words each, lowercase). Return {"value": ["tag1","tag2",...]}`,
        cover_image_alt: `Generate ONLY alt text for cover image (5-15 words). Return {"value": "alt text"}`,
        content_md: `Not supported for field regeneration`
      };

      const userPrompt = `${fieldPrompts[field] || 'Regenerate this field'}

Context:
- Focus Keyword: ${focus_keyword}
- Experience Notes: ${experience_notes}
- Target Reader: ${target_reader}
- Language: ${language}
- Category: ${category}
- Current Content: ${content_md?.slice(0, 1000) || 'Not written yet'}
- Current Value: ${current_value || 'empty'}`;

      const result = await callWithRetry('field', SYSTEM_PROMPT, userPrompt, validateField);
      return res.json(result);
    }

    if (action === 'check') {
      const { content_md, focus_keyword } = params;
      if (!content_md) return res.status(400).json({ error: 'Missing content' });

      const userPrompt = `Analyze this blog content and extract ALL facts that need verification (numbers, names, dates, measurements, specific claims).

Focus Keyword: ${focus_keyword}

Content:
${content_md}

Return JSON:
{
  "facts": [
    {"text": "Specific fact with number/name/date", "checked": false},
    ...
  ],
  "issues": ["Any issues found: missing keyword, word count low, heading structure, etc."]
}`;

      const result = await callWithRetry('check', SYSTEM_PROMPT, userPrompt, validateCheck);
      return res.json(result);
    }

    return res.status(400).json({ error: 'Unknown action' });
  } catch (e) {
    console.error('AI Error:', e);
    if (e.message.includes('SUPABASE_URL') || e.message.includes('SUPABASE_ANON_KEY') || e.message.includes('LLM_MODEL') || e.message.includes('LLM_API_KEY')) {
      return res.status(500).json({ error: 'Server configuration error: Required environment variables not configured' });
    }
    return res.status(500).json({ error: e.message || 'AI request failed' });
  }
}