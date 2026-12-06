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

function renderMarkdown(md) {
  const html = marked.parse(md || '', { async: false });
  return sanitizeHtml(html, {
    allowedTags: sanitizeHtml.defaults.allowedTags.concat(['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'blockquote', 'pre', 'code', 'hr', 'table', 'thead', 'tbody', 'tr', 'th', 'td', 'img', 'figure', 'figcaption']),
    allowedAttributes: {
      ...sanitizeHtml.defaults.allowedAttributes,
      '*': ['class', 'id', 'style'],
      a: ['href', 'name', 'target', 'rel', 'title'],
      img: ['src', 'alt', 'title', 'width', 'height', 'loading'],
      code: ['class'],
      pre: ['class'],
      th: ['scope'],
      td: ['colspan', 'rowspan']
    },
    allowedSchemes: ['http', 'https', 'mailto'],
    allowedSchemesByTag: { img: ['http', 'https', 'data'] },
    transformTags: {
      'pre': (tagName, attribs) => ({ tagName: 'pre', attribs: { ...attribs, style: 'background:#000;border:1px solid rgba(80,160,255,.28);border-radius:12px;padding:16px;overflow-x:auto;margin:16px 0' } }),
      'code': (tagName, attribs) => {
        if (attribs.class?.startsWith('language-')) return { tagName: 'code', attribs: { ...attribs, style: 'font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:13px;line-height:1.6' } };
        return { tagName: 'code', attribs: { ...attribs, style: 'font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:13px;background:rgba(59,130,246,.1);padding:2px 6px;border-radius:4px' } };
      },
      'blockquote': (tagName, attribs) => ({ tagName: 'blockquote', attribs: { ...attribs, style: 'border-left:3px solid #3b82f6;padding-left:16px;margin:16px 0;color:#a3a3ad;font-style:italic' } }),
      'hr': (tagName, attribs) => ({ tagName: 'hr', attribs: { ...attribs, style: 'border:none;border-top:1px solid rgba(80,160,255,.28);margin:24px 0' } }),
      'table': (tagName, attribs) => ({ tagName: 'table', attribs: { ...attribs, style: 'width:100%;border-collapse:collapse;margin:16px 0;font-size:14px' } }),
      'th': (tagName, attribs) => ({ tagName: 'th', attribs: { ...attribs, style: 'border:1px solid rgba(80,160,255,.28);padding:10px 12px;background:rgba(59,130,246,.1);font-weight:600;text-align:left' } }),
      'td': (tagName, attribs) => ({ tagName: 'td', attribs: { ...attribs, style: 'border:1px solid rgba(80,160,255,.28);padding:10px 12px' } }),
      'img': (tagName, attribs) => ({ tagName: 'img', attribs: { ...attribs, loading: 'lazy', style: 'max-width:100%;height:auto;border-radius:12px;margin:16px 0' } }),
      'h2': (tagName, attribs) => ({ tagName: 'h2', attribs: { ...attribs, style: 'font-family:\'Space Grotesk\',system-ui,sans-serif;font-size:clamp(24px,4vw,32px);margin:32px 0 16px;color:#f5f5f5' } }),
      'h3': (tagName, attribs) => ({ tagName: 'h3', attribs: { ...attribs, style: 'font-family:\'Space Grotesk\',system-ui,sans-serif;font-size:clamp(20px,3vw,26px);margin:24px 0 12px;color:#f5f5f5' } }),
      'p': (tagName, attribs) => ({ tagName: 'p', attribs: { ...attribs, style: 'margin:12px 0;line-height:1.7;color:#f5f5f5' } }),
      'ul': (tagName, attribs) => ({ tagName: 'ul', attribs: { ...attribs, style: 'margin:12px 0;padding-left:24px;line-height:1.7' } }),
      'ol': (tagName, attribs) => ({ tagName: 'ol', attribs: { ...attribs, style: 'margin:12px 0;padding-left:24px;line-height:1.7' } }),
      'li': (tagName, attribs) => ({ tagName: 'li', attribs: { ...attribs, style: 'margin:6px 0;color:#f5f5f5' } }),
      'a': (tagName, attribs) => ({ tagName: 'a', attribs: { ...attribs, target: attribs.href?.startsWith('http') ? '_blank' : '_self', rel: attribs.href?.startsWith('http') ? 'noopener noreferrer' : undefined, style: 'color:#3b82f6;text-decoration:underline' } })
    }
  });
}

function renderBlogPage(post) {
  const publishedDate = new Date(post.published_at).toLocaleDateString('en-IN', { year: 'numeric', month: 'long', day: 'numeric' });
  const updatedDate = post.updated_at && post.updated_at !== post.published_at
    ? new Date(post.updated_at).toLocaleDateString('en-IN', { year: 'numeric', month: 'long', day: 'numeric' })
    : null;
  const readingTime = post.reading_minutes || Math.max(1, Math.round((post.content_md?.split(/\s+/).filter(Boolean).length || 800) / 200));
  const canonicalUrl = `${BASE_URL}/blog/${post.slug}`;
  const ogImage = post.cover_image_url || 'https://sahil-khan-six.vercel.app/images/sahil.jpg';
  const noindex = post.noindex;

  // Render FAQs for JSON-LD
  const faqsHtml = (post.faqs || []).map(faq => `
    <div style="margin-bottom:24px;padding:16px;background:rgba(59,130,246,.06);border:1px solid rgba(59,130,246,.2);border-radius:12px">
      <h4 style="font-family:'Space Grotesk',system-ui,sans-serif;font-size:16px;margin-bottom:8px;color:#f5f5f5">${faq.q}</h4>
      <p style="color:#a3a3ad;line-height:1.6;margin:0">${faq.a}</p>
    </div>
  `).join('');

  // Render internal links
  const internalLinksHtml = (post.internal_links || []).map(link => {
    if (link.title && link.slug) {
      return `<li><a href="/blog/${link.slug}">${link.title}</a></li>`;
    }
    return `<li><a href="/blog/${link.slug}">${link.slug}</a></li>`;
  }).join('');

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    "headline": post.title,
    "description": post.meta_description || post.excerpt,
    "image": ogImage,
    "datePublished": post.published_at,
    "dateModified": post.updated_at || post.published_at,
    "author": {
      "@type": "Person",
      "name": post.author_name || "Sahil Khan",
      "url": BASE_URL
    },
    "publisher": {
      "@type": "Person",
      "name": "Sahil Khan",
      "logo": {
        "@type": "ImageObject",
        "url": "https://sahil-khan-six.vercel.app/images/sahil.jpg"
      }
    },
    "mainEntityOfPage": {
      "@type": "WebPage",
      "@id": canonicalUrl
    }
  };

  const faqJsonLd = (post.faqs || []).length > 0 ? {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    "mainEntity": (post.faqs || []).map(faq => ({
      "@type": "Question",
      "name": faq.q,
      "acceptedAnswer": {
        "@type": "Answer",
        "text": faq.a
      }
    }))
  } : null;

  const contentHtml = renderMarkdown(post.content_md);

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${post.meta_title || post.title}</title>
<meta name="description" content="${post.meta_description || post.excerpt}">
<meta name="author" content="${post.author_name || 'Sahil Khan'}">
<meta name="robots" content="${noindex ? 'noindex, nofollow' : 'index, follow, max-image-preview:large'}">
<link rel="canonical" href="${canonicalUrl}">
<meta property="og:type" content="article">
<meta property="og:site_name" content="Sahil Khan">
<meta property="og:title" content="${post.meta_title || post.title}">
<meta property="og:description" content="${post.meta_description || post.excerpt}">
<meta property="og:url" content="${canonicalUrl}">
<meta property="og:image" content="${ogImage}">
<meta property="og:image:alt" content="${post.cover_image_alt || post.title}">
<meta property="og:locale" content="en_IN">
<meta property="article:published_time" content="${post.published_at}">
<meta property="article:modified_time" content="${post.updated_at || post.published_at}">
<meta property="article:author" content="${post.author_name || 'Sahil Khan'}">
${post.category ? `<meta property="article:section" content="${post.category}">` : ''}
${(post.tags || []).map(tag => `<meta property="article:tag" content="${tag}">`).join('\n')}
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${post.meta_title || post.title}">
<meta name="twitter:description" content="${post.meta_description || post.excerpt}">
<meta name="twitter:image" content="${ogImage}">
<meta name="twitter:image:alt" content="${post.cover_image_alt || post.title}">
<script type="application/ld+json">
${JSON.stringify(jsonLd, null, 2)}
</script>
${faqJsonLd ? `<script type="application/ld+json">
${JSON.stringify(faqJsonLd, null, 2)}
</script>` : ''}
<link href="https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@400;600;700&family=Inter:wght@400;500&display=swap" rel="stylesheet">
<style>
:root{--bg:#000;--card:#0a0a0f;--bd:rgba(80,160,255,.28);--tx:#f5f5f5;--mu:#a3a3ad;--a:#3b82f6;--b:#38bdf8;--c:#2563eb;color-scheme:dark}
*{box-sizing:border-box;margin:0}
html,body{background:var(--bg);color:var(--tx);font:16px/1.6 Inter,system-ui,sans-serif;overflow-x:hidden}
h1,h2,h3,.logo{font-family:'Space Grotesk',system-ui,sans-serif}
section{max-width:800px;margin:auto;padding:90px 5%}
article{background:var(--card);border:1px solid var(--bd);border-radius:18px;padding:40px;box-shadow:0 8px 30px rgba(0,0,0,.4)}
.article-header{margin-bottom:32px;padding-bottom:24px;border-bottom:1px solid var(--bd)}
.article-meta{display:flex;gap:16px;flex-wrap:wrap;margin-bottom:16px;font-size:14px;color:var(--mu)}
.article-category{display:inline-block;padding:4px 12px;border-radius:99px;font-size:12px;background:rgba(59,130,246,.15);border:1px solid rgba(59,130,246,.3);color:#38bdf8;font-weight:600}
.article-tags{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}
.article-tag{padding:4px 10px;border-radius:99px;font-size:11px;background:rgba(59,130,246,.06);border:1px solid rgba(59,130,246,.3);color:#a3a3ad}
h1{font-size:clamp(32px,5vw,48px);line-height:1.2;margin-bottom:16px;color:#f5f5f5}
.cover-image{width:100%;height:auto;border-radius:12px;margin:24px 0}
.article-content{font-size:17px;line-height:1.8}
.article-content h2{font-family:'Space Grotesk',system-ui,sans-serif;font-size:clamp(24px,4vw,32px);margin:40px 0 20px;color:#f5f5f5;padding-bottom:8px;border-bottom:1px solid rgba(80,160,255,.15)}
.article-content h3{font-family:'Space Grotesk',system-ui,sans-serif;font-size:clamp(20px,3vw,26px);margin:32px 0 16px;color:#f5f5f5}
.article-content p{margin:16px 0;color:#f5f5f5}
.article-content ul,.article-content ol{margin:16px 0;padding-left:24px}
.article-content li{margin:8px 0;color:#f5f5f5}
.article-content blockquote{border-left:3px solid #3b82f6;padding-left:20px;margin:24px 0;color:#a3a3ad;font-style:italic}
.article-content code{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:14px;background:rgba(59,130,246,.1);padding:2px 6px;border-radius:4px}
.article-content pre{background:#000;border:1px solid rgba(80,160,255,.28);border-radius:12px;padding:20px;overflow-x:auto;margin:24px 0}
.article-content pre code{background:none;padding:0;font-size:13px;line-height:1.6}
.article-content a{color:#3b82f6;text-decoration:underline}
.article-content img{max-width:100%;height:auto;border-radius:12px;margin:20px 0}
.faqs-section{margin-top:48px;padding-top:32px;border-top:1px solid var(--bd)}
.faqs-section h2{font-family:'Space Grotesk',system-ui,sans-serif;font-size:clamp(24px,4vw,32px);margin-bottom:24px;color:#f5f5f5}
.related-posts{margin-top:48px;padding-top:32px;border-top:1px solid var(--bd)}
.related-posts h2{font-family:'Space Grotesk',system-ui,sans-serif;font-size:clamp(24px,4vw,32px);margin-bottom:24px;color:#f5f5f5}
.related-posts ul{list-style:none;padding:0;display:grid;gap:12px}
.related-posts li{padding:16px;background:rgba(59,130,246,.06);border:1px solid rgba(59,130,246,.2);border-radius:12px}
.related-posts a{font-weight:600;color:#38bdf8;text-decoration:none}
.related-posts a:hover{text-decoration:underline}
.author-box{margin-top:48px;padding:24px;background:rgba(59,130,246,.06);border:1px solid rgba(59,130,246,.2);border-radius:12px;display:flex;gap:16px;align-items:flex-start}
.author-avatar{width:56px;height:56px;border-radius:50%;background:linear-gradient(135deg,#3b82f6,#38bdf8);display:flex;align-items:center;justify-content:center;font-family:'Space Grotesk';font-weight:700;font-size:20px;color:#fff;flex-shrink:0}
.author-info h3{font-family:'Space Grotesk';font-size:18px;margin-bottom:4px;color:#f5f5f5}
.author-info p{color:#a3a3ad;font-size:14px;margin:0}
@media(max-width:700px){section{padding:80px 4%}article{padding:24px}.article-meta{gap:12px}}
</style>
</head>
<body>
<canvas id="bg" style="position:fixed;inset:0;width:100%;height:100%;z-index:-1"></canvas>
${renderNavbar('/blog')}

<section style="padding-top:140px">
  <article>
    <header class="article-header">
      <div class="article-meta">
        <span class="article-category">${post.category || 'General'}</span>
        <time datetime="${post.published_at}">${publishedDate}</time>
        ${updatedDate ? `<time datetime="${post.updated_at}">Updated ${updatedDate}</time>` : ''}
        <span>${readingTime} min read</span>
      </div>
      <h1>${post.title}</h1>
      <div class="article-tags">
        ${(post.tags || []).map(tag => `<span class="article-tag">${tag}</span>`).join('')}
      </div>
    </header>

    ${post.cover_image_url ? `<img class="cover-image" src="${post.cover_image_url}" alt="${post.cover_image_alt || post.title}" loading="eager">` : ''}

    <div class="article-content">
      ${contentHtml}
    </div>

    ${faqsHtml ? `
      <section class="faqs-section">
        <h2>Frequently Asked Questions</h2>
        ${faqsHtml}
      </section>
    ` : ''}

    ${internalLinksHtml ? `
      <section class="related-posts">
        <h2>Related Posts</h2>
        <ul>
          ${internalLinksHtml}
        </ul>
      </section>
    ` : ''}

    <div class="author-box">
      <div class="author-avatar">${(post.author_name || 'Sahil Khan').charAt(0)}</div>
      <div class="author-info">
        <h3>${post.author_name || 'Sahil Khan'}</h3>
        <p>Digital Marketing with AI student from Hansi, Haryana. Building AI websites, chatbots, videos and marketing content.</p>
      </div>
    </div>
  </article>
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
  const slug = url.pathname.replace('/api/blog-page', '').replace('/blog/', '').split('?')[0];

  if (!slug) {
    return res.status(400).send('Bad Request: Missing slug');
  }

  try {
    const sb = getSupabase();
    const { data: post, error } = await sb
      .from('blog_posts')
      .select('*')
      .eq('slug', slug)
      .eq('status', 'published')
      .lte('published_at', new Date().toISOString())
      .single();

    if (error || !post) {
      return res.status(404).send(render404());
    }

    const html = renderBlogPage(post);

    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=300');
    res.setHeader('X-Robots-Tag', post.noindex ? 'noindex, nofollow' : 'index, follow');
    res.status(200).send(html);
  } catch (e) {
    console.error('Blog page error:', e);
    if (e.message.includes('SUPABASE_URL') || e.message.includes('SUPABASE_ANON_KEY')) {
      return res.status(500).send('Server configuration error: Database connection not configured');
    }
    res.status(500).send('Internal Server Error');
  }
}

function render404() {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>404 - Post Not Found · Sahil Khan</title>
<link href="https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@400;600;700&family=Inter:wght@400;500&display=swap" rel="stylesheet">
<style>
:root{--bg:#000;--tx:#f5f5f5;--mu:#a3a3ad;--a:#3b82f6;color-scheme:dark}
*{box-sizing:border-box;margin:0}
html,body{background:var(--bg);color:var(--tx);font:16px/1.6 Inter,system-ui,sans-serif;min-height:100vh;display:flex;align-items:center;justify-content:center}
h1{font-family:'Space Grotesk',system-ui,sans-serif;font-size:clamp(48px,10vw,120px);font-weight:700;background:linear-gradient(90deg,#3b82f6,#38bdf8);-webkit-background-clip:text;background-clip:text;color:transparent;line-height:1}
.container{text-align:center;padding:40px 20px}
p{color:var(--mu);margin:24px 0;font-size:18px}
a{display:inline-block;margin-top:16px;padding:14px 28px;background:linear-gradient(135deg,#3b82f6,#38bdf8);color:#fff;font-weight:600;border-radius:12px;text-decoration:none;transition:.2s}
a:hover{transform:translateY(-2px);box-shadow:0 8px 24px rgba(59,130,246,.4)}
</style>
</head>
<body>
<div class="container">
  <h1>404</h1>
  <p>Post not found or not published yet.</p>
  <a href="/blog">← Back to Blog</a>
</div>
</body>
</html>`;
}