// Blogger Auto Blog Agent
// Kaam: blogger_topics table se due keyword uthata hai, Groq se original blog likhwata hai,
// aur Blogger par Draft (ya Publish) karta hai. Ek run mein sirf ek topic.
const {
  getSupabaseWriteConfig,
  callGroq,
  asString,
  toText,
  pickField
} = require('./groq-blog.js');

const PORTFOLIO_URL = 'https://sahil-khan-six.vercel.app';
const AUTHOR_NAME = 'Sahil Khan';

const BLOGGER_SYSTEM_PROMPT = `You are a careful blog writer for a personal Blogger blog by a Digital Marketing with AI student from India. Rules:
1. Write an ORIGINAL, genuinely helpful post. No copied text.
2. Never invent facts, numbers, studies, quotes, prices or dates. If unsure, stay general.
3. Write for the reader. Simple, clear English. Short paragraphs.
4. Use only these HTML tags: h2, h3, p, ul, ol, li, strong, em, a. Do NOT use h1. No scripts, no styles.
5. Put the focus keyword in the title, in the first paragraph, and in one h2. Do not stuff it.
6. Include exactly ONE natural link to the author's portfolio (given in the prompt), using helpful anchor text, never a generic "click here".
7. No clickbait, no false promises.
8. Write the complete article in one response. Do not output an outline.
Output ONLY valid JSON, no markdown fences, no explanations.`;

function authHeader(req) {
  return req.headers.authorization || req.headers.Authorization || '';
}

async function isAuthorized(req) {
  const header = authHeader(req);
  const cron = process.env.CRON_SECRET;
  if (cron && header === `Bearer ${cron}`) return true;

  // Admin session token (browser se "Run Blogger agent now" button ke liye)
  const m = /^Bearer\s+(.+)$/i.exec(header);
  const adminEmail = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  if (!m || !adminEmail) return false;
  const url = process.env.SUPABASE_URL;
  const anon = process.env.SUPABASE_ANON_KEY;
  if (!url || !anon) return false;
  try {
    const r = await fetch(`${url}/auth/v1/user`, {
      headers: { apikey: anon, Authorization: `Bearer ${m[1]}` }
    });
    if (!r.ok) return false;
    const user = await r.json();
    return String(user.email || '').trim().toLowerCase() === adminEmail;
  } catch (_) {
    return false;
  }
}

async function getDueTopic() {
  const { url, key } = getSupabaseWriteConfig();
  const now = new Date().toISOString();
  const r = await fetch(
    `${url}/rest/v1/blogger_topics?select=*&status=eq.queued&scheduled_for=lte.${encodeURIComponent(now)}&order=scheduled_for.asc&limit=1`,
    { headers: { apikey: key, Authorization: `Bearer ${key}` } }
  );
  if (!r.ok) throw new Error(`Supabase error (getDueTopic): ${r.status} - ${await r.text()}`);
  const rows = await r.json();
  return Array.isArray(rows) && rows.length ? rows[0] : null;
}

async function updateTopic(id, fields) {
  const { url, key } = getSupabaseWriteConfig();
  const r = await fetch(`${url}/rest/v1/blogger_topics?id=eq.${id}`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      apikey: key,
      Authorization: `Bearer ${key}`
    },
    body: JSON.stringify(fields)
  });
  if (!r.ok) console.error('Failed to update blogger topic:', await r.text());
}

async function getBloggerAccessToken() {
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID || '',
      client_secret: process.env.GOOGLE_CLIENT_SECRET || '',
      refresh_token: process.env.GOOGLE_REFRESH_TOKEN || '',
      grant_type: 'refresh_token'
    })
  });
  const data = await r.json();
  if (!r.ok || !data.access_token) {
    throw new Error('Google token error ' + r.status + ': ' + JSON.stringify(data).slice(0, 200));
  }
  return data.access_token;
}

function cleanHtml(html) {
  return String(html || '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<h1[^>]*>([\s\S]*?)<\/h1>/gi, '<h2>$1</h2>')
    .trim();
}

async function generatePost(topic) {
  const language = topic.language || 'English';
  const user = `Write a blog post for the focus keyword: "${topic.focus_keyword}"
Language: ${language}
Length: 600-900 words.
Author: ${AUTHOR_NAME}, a Digital Marketing with AI student from Haryana, India.
Portfolio link to include once, naturally: ${PORTFOLIO_URL}
${asString(topic.notes) ? 'Extra notes from the author (use them, do not invent more): ' + topic.notes : ''}

Return JSON exactly like:
{
  "title": "...",
  "content_html": "<p>...</p><h2>...</h2>...",
  "labels": ["label1", "label2", "label3"]
}`;
  const raw = await callGroq({ system: BLOGGER_SYSTEM_PROMPT, user, json: true, maxTokens: 5000 });
  const title = asString(pickField(raw, ['title', 'headline', 'post_title']));
  const content = cleanHtml(toText(pickField(raw, ['content_html', 'content', 'html', 'body', 'article'])));
  const labelsRaw = pickField(raw, ['labels', 'tags']);
  const labels = Array.isArray(labelsRaw) ? labelsRaw.map(asString).filter(Boolean).slice(0, 5) : [];
  const missing = [];
  if (!title) missing.push('title');
  if (!content) missing.push('content_html');
  if (missing.length) {
    throw new Error(`AI blog incomplete. Missing: ${missing.join(', ')}. AI returned keys: [${Object.keys(raw || {}).join(', ')}]`);
  }
  return { title, content, labels };
}

async function postToBlogger({ title, content, labels }, publish) {
  const blogId = process.env.BLOGGER_BLOG_ID;
  if (!blogId) throw new Error('Missing BLOGGER_BLOG_ID environment variable');
  const token = await getBloggerAccessToken();
  const r = await fetch(
    `https://www.googleapis.com/blogger/v3/blogs/${blogId}/posts?isDraft=${publish ? 'false' : 'true'}`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind: 'blogger#post', title, content, labels })
    }
  );
  if (!r.ok) throw new Error('Blogger API error ' + r.status + ': ' + (await r.text()).slice(0, 300));
  return r.json();
}

async function processOneTopic() {
  const topic = await getDueTopic();
  if (!topic) return { success: true, processed: 0, message: 'No due Blogger topics' };

  const publish = String(process.env.BLOGGER_PUBLISH || '').toLowerCase() === 'true';
  try {
    const post = await generatePost(topic);
    const saved = await postToBlogger(post, publish);
    await updateTopic(topic.id, { status: 'used', post_url: saved.url || '', error_message: null });
    return {
      success: true,
      processed: 1,
      mode: publish ? 'published' : 'draft',
      title: post.title,
      url: saved.url || ''
    };
  } catch (e) {
    const msg = String(e && e.message ? e.message : e);
    const extra = e && e.rawResponse ? ` | Raw: ${String(e.rawResponse).slice(0, 200)}` : '';
    await updateTopic(topic.id, { status: 'failed', error_message: (msg + extra).slice(0, 1500) });
    return { success: false, processed: 1, error: msg };
  }
}

module.exports = async function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }
  if (!(await isAuthorized(req))) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  try {
    const result = await processOneTopic();
    return res.status(result.success ? 200 : 500).json(result);
  } catch (e) {
    console.error('Blogger agent error:', e);
    return res.status(500).json({ error: e.message || 'Blogger agent failed' });
  }
};
module.exports.processOneTopic = processOneTopic;
