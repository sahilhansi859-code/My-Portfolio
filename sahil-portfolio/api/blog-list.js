import { createClient } from '@supabase/supabase-js';
import { marked } from 'marked';
import sanitizeHtml from 'sanitize-html';

const BASE_URL = 'https://sahil-khan-six.vercel.app';

function getSupabase() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_ANON_KEY;
  if (!url) throw new Error('Missing SUPABASE_URL environment variable');
  if (!key) throw new Error('Missing SUPABASE_ANON_KEY environment variable');
  return createClient(url, key);
}

const NAVBAR_LINKS = [
  { href: '/#home', label: 'Home' },
  { href: '/#about', label: 'About' },
  { href: '/#skills', label: 'Skills' },
  { href: '/#projects', label: 'Projects' },
  { href: '/#profiles', label: 'Profiles' },
  { href: '/#blog', label: 'Blog' },
  { href: '/#contact', label: 'Contact' }
];

const CATEGORIES = ['Web Development', 'AI', 'Video Editing', 'Digital Marketing', 'Career', 'Other'];

function renderNavbar(activePath = '/blog') {
  return `
    <nav style="position:fixed;top:0;left:0;right:0;z-index:10;display:flex;justify-content:space-between;align-items:center;padding:14px 5%;backdrop-filter:blur(14px);background:rgba(0,0,0,.8);border-bottom:1px solid rgba(80,160,255,.28)">
      <a class="logo" href="/" style="text-decoration:none;color:inherit;font-family:'Space Grotesk',system-ui,sans-serif;font-weight:700;font-size:20px">
        SAHIL&nbsp;<span style="background:linear-gradient(90deg,#3b82f6,#38bdf8,#2563eb);-webkit-background-clip:text;background-clip:text;color:transparent">KHAN</span>
      </a>
      <div style="display:flex;gap:6px;font-size:15px;font-weight:500">
        ${NAVBAR_LINKS.map(l => `
          <a href="${l.href}" style="color:#f5f5f5;text-decoration:none;padding:8px 14px;border-radius:99px;transition:.3s;${l.href === activePath ? 'background:linear-gradient(135deg,#3b82f6,#38bdf8);color:#fff' : ''}">${l.label}</a>
        `).join('')}
      </div>
    </nav>
  `;
}

function renderBlogCard(post) {
  const date = new Date(post.published_at).toLocaleDateString('en-IN', { year: 'numeric', month: 'short', day: 'numeric' });
  const cover = post.cover_image_url || 'https://via.placeholder.com/400x200/0a0a0f/3b82f6?text=Blog';
  const excerpt = post.excerpt || (post.content_md ? post.content_md.replace(/[#*`]/g, '').slice(0, 160) + '...' : 'Read more...');
  
  return `
    <article class="card" style="background:#0a0a0f;border:1px solid rgba(80,160,255,.28);border-radius:18px;padding:24px;transition:transform .15s,border-color .3s;box-shadow:0 8px 30px rgba(0,0,0,.4);display:flex;flex-direction:column">
      ${post.cover_image_url ? `
        <div style="margin:-24px -24px 16px -24px;border-radius:18px 18px 0 0;overflow:hidden;aspect-ratio:16/9">
          <img src="${post.cover_image_url}" alt="${post.cover_image_alt || post.title}" style="width:100%;height:100%;object-fit:cover" loading="lazy">
        </div>
      ` : ''}
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:8px">
        <span style="display:inline-block;padding:4px 12px;border-radius:99px;font-size:12px;background:rgba(59,130,246,.15);border:1px solid rgba(59,130,246,.3);color:#38bdf8;font-weight:600">${post.category || 'General'}</span>
        ${(post.tags || []).slice(0, 3).map(tag => `
          <span style="display:inline-block;padding:4px 10px;border-radius:99px;font-size:11px;background:rgba(59,130,246,.06);border:1px solid rgba(59,130,246,.3);color:#a3a3ad">${tag}</span>
        `).join('')}
      </div>
      <h3 style="font-family:'Space Grotesk',system-ui,sans-serif;font-size:19px;margin-bottom:8px;color:#f5f5f5">${post.title}</h3>
      <p style="color:#a3a3ad;font-size:14.5px;line-height:1.6;flex:1">${excerpt}</p>
      <div style="display:flex;justify-content:space-between;align-items:center;margin-top:16px;padding-top:16px;border-top:1px solid rgba(80,160,255,.15)">
        <div style="display:flex;gap:16px;color:#a3a3ad;font-size:13px">
          <span>${date}</span>
          <span>${post.reading_minutes || Math.max(1, Math.round((post.content_md?.split(/\s+/).filter(Boolean).length || 800) / 200))} min read</span>
        </div>
        <a href="/blog/${post.slug}" style="color:#3b82f6;text-decoration:none;font-size:14px;font-weight:600;padding:8px 16px;border-radius:99px;border:1px solid rgba(59,130,246,.5);transition:.3s" onmouseover="this.style.background='linear-gradient(135deg,#3b82f6,#38bdf8)';this.style.color='#fff';this.style.borderColor='transparent'" onmouseout="this.style.background='';this.style.color='#3b82f6';this.style.borderColor='rgba(59,130,246,.5)'">Read</a>
      </div>
    </article>
  `;
}

function renderBlogListPage(posts, categories, selectedCategory, selectedTag, page, totalPages, baseUrl) {
  const allCategories = [...new Set(posts.map(p => p.category).filter(Boolean))].sort();
  const allTags = [...new Set(posts.flatMap(p => p.tags || []))].sort();

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>Blog · Sahil Khan</title>
<meta name="description" content="Thoughts on AI, digital marketing, web development and growth by Sahil Khan from Hansi, Haryana.">
<meta name="author" content="Sahil Khan">
<link rel="canonical" href="${BASE_URL}/blog">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Sahil Khan">
<meta property="og:title" content="Blog · Sahil Khan">
<meta property="og:description" content="Thoughts on AI, digital marketing, web development and growth.">
<meta property="og:url" content="${BASE_URL}/blog">
<meta property="og:image" content="https://sahil-khan-six.vercel.app/images/sahil.jpg">
<meta property="og:locale" content="en_IN">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="Blog · Sahil Khan">
<meta name="twitter:description" content="Thoughts on AI, digital marketing, web development and growth.">
<meta name="twitter:image" content="https://sahil-khan-six.vercel.app/images/sahil.jpg">
<link href="https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@400;600;700&family=Inter:wght@400;500&display=swap" rel="stylesheet">
<style>
:root{--bg:#000;--card:#0a0a0f;--bd:rgba(80,160,255,.28);--tx:#f5f5f5;--mu:#a3a3ad;--a:#3b82f6;--b:#38bdf8;--c:#2563eb;color-scheme:dark}
*{box-sizing:border-box;margin:0}
html,body{background:var(--bg);color:var(--tx);font:16px/1.6 Inter,system-ui,sans-serif;overflow-x:hidden}
h1,h2,h3,.logo{font-family:'Space Grotesk',system-ui,sans-serif}
section{max-width:1080px;margin:auto;padding:90px 5%}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:24px}
.card{background:var(--card);border:1px solid var(--bd);border-radius:18px;padding:24px;display:flex;flex-direction:column;box-shadow:0 8px 30px rgba(0,0,0,.4);transition:transform .15s,border-color .3s}
.card:hover{border-color:var(--a);box-shadow:0 14px 40px rgba(59,130,246,.2);transform:translateY(-4px)}
.card img{width:100%;height:auto;display:block}
.filters{display:flex;gap:12px;flex-wrap:wrap;margin-bottom:32px;align-items:center}
.filter-btn{padding:8px 16px;border-radius:99px;border:1px solid var(--bd);background:none;color:var(--tx);font:500 14px Inter;cursor:pointer;transition:.2s}
.filter-btn:hover,.filter-btn.active{background:linear-gradient(135deg,var(--a),var(--b));color:#fff;border-color:transparent}
.pagination{display:flex;gap:8px;justify-content:center;margin-top:40px}
.page-btn{padding:10px 16px;border-radius:10px;border:1px solid var(--bd);background:none;color:var(--tx);font:600 14px Inter;cursor:pointer;transition:.2s}
.page-btn:hover,.page-btn.active{background:linear-gradient(135deg,var(--a),var(--b));color:#fff;border-color:transparent}
.page-btn:disabled{opacity:.4;cursor:not-allowed}
.empty{text-align:center;padding:60px 20px;color:var(--mu)}
@media(max-width:700px){section{padding:80px 4%}.grid{grid-template-columns:1fr}}
</style>
</head>
<body>
<canvas id="bg" style="position:fixed;inset:0;width:100%;height:100%;z-index:-1"></canvas>
${renderNavbar('/blog')}

<section style="padding-top:140px">
  <div style="margin-bottom:32px">
    <span style="display:inline-block;padding:10px 22px;border:1px solid var(--bd);border-radius:99px;font-size:17px;font-weight:600;color:var(--a);background:#000;border-color:rgba(59,130,246,.5)">✦ Blog</span>
    <h1 style="font-size:clamp(32px,6vw,52px);line-height:1.1;margin:16px 0 8px">Articles &amp; Insights</h1>
    <p style="color:var(--mu);max-width:600px">Thoughts on AI, digital marketing, web development and building a career in tech from Hansi, Haryana.</p>
  </div>

  <div class="filters">
    <span style="color:var(--mu);font-size:14px;margin-right:8px">Category:</span>
    <button class="filter-btn ${!selectedCategory ? 'active' : ''}" onclick="window.location.href='${baseUrl}?page=1'">All</button>
    ${allCategories.map(cat => `
      <button class="filter-btn ${selectedCategory === cat ? 'active' : ''}" onclick="window.location.href='${baseUrl}?category=${encodeURIComponent(cat)}&page=1'">${cat}</button>
    `).join('')}
  </div>

  ${selectedTag ? `
    <div class="filters" style="margin-top:-16px">
      <span style="color:var(--mu);font-size:14px;margin-right:8px">Tag:</span>
      <button class="filter-btn active">${selectedTag}</button>
      <button class="filter-btn" onclick="window.location.href='${baseUrl}?category=${encodeURIComponent(selectedCategory||'')}&page=1'">Clear tag</button>
    </div>
  ` : ''}

  ${posts.length ? `
    <div class="grid">
      ${posts.map(renderBlogCard).join('')}
    </div>

    ${totalPages > 1 ? `
      <div class="pagination">
        ${page > 1 ? `<button class="page-btn" onclick="window.location.href='${baseUrl}?${new URLSearchParams({...(selectedCategory?{category:selectedCategory}:{}),...(selectedTag?{tag:selectedTag}:{}),page:page-1})}'">← Prev</button>` : ''}
        ${Array.from({length: Math.min(5, totalPages)}, (_, i) => {
          let p;
          if (totalPages <= 5) p = i + 1;
          else if (page <= 3) p = i + 1;
          else if (page >= totalPages - 2) p = totalPages - 4 + i;
          else p = page - 2 + i;
          return `<button class="page-btn ${p === page ? 'active' : ''}" onclick="window.location.href='${baseUrl}?${new URLSearchParams({...(selectedCategory?{category:selectedCategory}:{}),...(selectedTag?{tag:selectedTag}:{}),page:p})}'">${p}</button>`;
        }).join('')}
        ${page < totalPages ? `<button class="page-btn" onclick="window.location.href='${baseUrl}?${new URLSearchParams({...(selectedCategory?{category:selectedCategory}:{}),...(selectedTag?{tag:selectedTag}:{}),page:page+1})}'">Next →</button>` : ''}
      </div>
    ` : ''}
  ` : `
    <div class="empty">
      <h2 style="font-family:'Space Grotesk';font-size:24px;margin-bottom:12px">No posts found</h2>
      <p style="color:var(--mu)">Try a different category or check back later.</p>
    </div>
  `}
</section>

<footer style="text-align:center;padding:30px;color:var(--mu);font-size:13px;border-top:1px solid var(--bd);margin-top:60px">
  @ Sahil Khan · Digital Marketing with AI · Hansi, Haryana, India
</footer>

<script>
const cv=document.getElementById('bg'),x=cv.getContext('2d');let P=[],W,H;
const M={x:-999,y:-999,tx:-999,ty:-999},T0=performance.now(),TOUCH=matchMedia('(hover:none)').matches;let SY=0,RP=[];
addEventListener('pointermove',e=>{if(TOUCH)return;if(M.tx<-900){M.x=e.clientX;M.y=e.clientY}M.tx=e.clientX;M.ty=e.clientY});
document.addEventListener('pointerleave',()=>{M.tx=M.ty=-999});
addEventListener('pointerdown',e=>RP.push({x:e.clientX,y:e.clientY,t:performance.now()}));
function sz(){const d=Math.min(2,devicePixelRatio||1);W=innerWidth;H=innerHeight;cv.width=W*d;cv.height=H*d;x.setTransform(d,0,0,d,0,0)}
function rs(){sz();const n=W<700?30:Math.min(60,Math.round(W*H/19000));P=Array.from({length:n},()=>({x:Math.random()*W,y:Math.random()*H,X:0,Y:0,vx:(Math.random()-.5)*.6,vy:(Math.random()-.5)*.6,z:.45+Math.random()*.55,ph:Math.random()*6.28,c:Math.random()<.35?'110,225,255':'125,190,255'}))}
rs();let LW=innerWidth;addEventListener('resize',()=>{if(innerWidth!==LW){LW=innerWidth;rs()}else sz()});
function an(t){x.clearRect(0,0,W,H);if(TOUCH){M.tx=W*(.5+.38*Math.sin(t*.0004));M.ty=H*(.5+.32*Math.sin(t*.00055+1));if(M.x<-900){M.x=M.tx;M.y=M.ty}}const L=W<700?150:175,on=M.tx>-900,WR=H+80,n=P.length;x.globalAlpha=Math.min(1,Math.max(0,(t-T0)/1500));
SY+=((window.scrollY||document.documentElement.scrollTop||0)-SY)*.12;
if(on){M.x+=(M.tx-M.x)*.15;M.y+=(M.ty-M.y)*.15}
RP=RP.filter(r=>t-r.t<900);
P.forEach(p=>{p.x+=p.vx*p.z+Math.cos(t*.0005+p.ph)*.18;p.y+=p.vy*p.z+Math.sin(t*.0006+p.ph)*.18;if(p.x<-40)p.x=W+40;if(p.x>W+40)p.x=-40;
p.Y=(((p.y-SY*.55*p.z)%WR)+WR)%WR-40;p.X=p.x;
if(on){const dx=p.X-M.x,dy=p.Y-M.y,d=Math.hypot(dx,dy);if(d<130&&d>1){const f=(1-d/130)*1.6;p.x+=dx/d*f;p.y+=dy/d*f}}
RP.forEach(r=>{const ag=(t-r.t)/900,rad=ag*280,dx=p.X-r.x,dy=p.Y-r.y,d=Math.hypot(dx,dy);if(d>1&&Math.abs(d-rad)<45){const f=(1-ag)*2.2;p.x+=dx/d*f;p.y+=dy/d*f}})});
if(on){const g=x.createRadialGradient(M.x,M.y,0,M.x,M.y,110);g.addColorStop(0,'rgba(80,160,255,.2)');g.addColorStop(1,'rgba(80,160,255,0)');x.fillStyle=g;x.fillRect(M.x-110,M.y-110,220,220)}
const A=new Uint8Array(n*n),Ed=[];
for(let a=0;a<n;a++)for(let b=a+1;b<n;b++){const d=Math.hypot(P[a].X-P[b].X,P[a].Y-P[b].Y);if(d<L){A[a*n+b]=A[b*n+a]=1;Ed.push([a,b,d])}}
Ed.forEach(([a,b,d])=>{for(let c=b+1;c<n;c++)if(A[a*n+c]&&A[b*n+c]){const p=P[a],q=P[b],r=P[c];x.fillStyle='rgba(70,140,255,'+.08*(1-d/L)+')';x.beginPath();x.moveTo(p.X,p.Y);x.lineTo(q.X,q.Y);x.lineTo(r.X,r.Y);x.fill()});
x.lineWidth=1;
Ed.forEach(([a,b,d])=>{const p=P[a],q=P[b],al=.5*(1-d/L);x.strokeStyle='rgba(100,170,255,'+al+')';x.beginPath();x.moveTo(p.X,p.Y);x.lineTo(q.X,q.Y);x.stroke();
if((a+b)%3==0){const ph=(((t*.0004+a*.37+b*.61)%1)+1)%1;x.fillStyle='rgba(200,230,255,'+Math.min(1,al*2.2)+')';x.beginPath();x.arc(p.X+(q.X-p.X)*ph,p.Y+(q.Y-p.Y)*ph,1.7,0,7);x.fill()}});
if(on)P.forEach(p=>{const d=Math.hypot(p.X-M.x,p.Y-M.y);if(d<L+50){x.strokeStyle='rgba(170,215,255,'+.75*(1-d/(L+50))+')';x.beginPath();x.moveTo(p.X,p.Y);x.lineTo(M.x,M.y);x.stroke()}});
RP.forEach(r=>{const ag=(t-r.t)/900;x.strokeStyle='rgba(150,205,255,'+(1-ag)*.6+')';x.lineWidth=2;x.beginPath();x.arc(r.x,r.y,ag*280,0,7);x.stroke()});
x.shadowColor='rgba(80,160,255,.9)';x.shadowBlur=14;
P.forEach(p=>{x.fillStyle='rgba('+p.c+','+((.5+.5*p.z)*(.7+.3*Math.sin(t*.002+p.ph)))+')';x.beginPath();x.arc(p.X,p.Y,1.2+p.z*2.4,0,7);x.fill()});
x.shadowBlur=0;requestAnimationFrame(an)}
requestAnimationFrame(an);
</script>
</body>
</html>`;
}

export default async function handler(req, res) {
  const url = new URL(req.url, BASE_URL);
  const page = Math.max(1, parseInt(url.searchParams.get('page') || '1'));
  const category = url.searchParams.get('category');
  const tag = url.searchParams.get('tag');
  const PER_PAGE = 9;

  try {
    const sb = getSupabase();
    let query = sb.from('blog_posts')
      .select('*', { count: 'exact' })
      .eq('status', 'published')
      .lte('published_at', new Date().toISOString())
      .order('published_at', { ascending: false });

    if (category) query = query.eq('category', category);
    if (tag) query = query.contains('tags', [tag]);

    const from = (page - 1) * PER_PAGE;
    const to = from + PER_PAGE - 1;
    query = query.range(from, to);

    const { data: posts, error, count } = await query;
    if (error) throw error;

    const totalPages = Math.ceil((count || 0) / PER_PAGE);
    const baseUrl = `${BASE_URL}/blog`;

    const html = renderBlogListPage(posts || [], CATEGORIES, category, tag, page, totalPages, baseUrl);

    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=300');
    res.status(200).send(html);
  } catch (e) {
    console.error('Blog list error:', e);
    if (e.message.includes('SUPABASE_URL') || e.message.includes('SUPABASE_ANON_KEY')) {
      return res.status(500).send('Server configuration error: Database connection not configured');
    }
    res.status(500).send('Internal Server Error');
  }
}