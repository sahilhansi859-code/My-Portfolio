const { processDueTopics } = require('./cron-auto-blog');

function getSupabaseConfig() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_ANON_KEY;
  if (!url) throw new Error('Missing SUPABASE_URL environment variable');
  if (!key) throw new Error('Missing SUPABASE_ANON_KEY environment variable');
  return { url, key };
}

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const authHeader = req.headers.authorization || req.headers.Authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Unauthorized: login required' });
  }
  const accessToken = authHeader.slice(7);

  try {
    const { url, key } = getSupabaseConfig();
    const userRes = await fetch(`${url}/auth/v1/user`, {
      headers: {
        'apikey': key,
        'Authorization': `Bearer ${accessToken}`
      }
    });
    if (!userRes.ok) {
      return res.status(401).json({ error: 'Unauthorized: invalid session' });
    }

    const result = await processDueTopics();
    return res.json(result);
  } catch (e) {
    console.error('Run scheduled now error:', e);
    return res.status(500).json({ error: e.message || 'Run scheduled now failed' });
  }
};
