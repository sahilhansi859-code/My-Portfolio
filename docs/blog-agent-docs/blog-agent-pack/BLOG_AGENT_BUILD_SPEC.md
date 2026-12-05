# BLOG AGENT: BUILD SPEC (read this first, then Blog_Agent_Fields_Guide.md)

Owner: Sahil Khan (Hansi, Haryana). Language of chat with owner: Hinglish. Code and comments: English.

## 0. Hard rule: NO IMPACT on the existing portfolio
The portfolio is live (Vercel, root directory = `sahil-portfolio`, Supabase backend). The blog agent must be a **separate add-on**.

PROTECTED, do NOT edit, rename, delete or reformat:
- `sahil-portfolio/index.html`, `sahil-portfolio/admin.html`, `sahil-portfolio/supabase-config.js`
- `sahil-portfolio/schema.sql`, `sahil-portfolio/seed.sql`, `sahil-portfolio/sitemap.xml`, `sahil-portfolio/robots.txt`
- everything inside `sahil-portfolio/images/`
- existing Supabase tables and their policies: skills, projects, certifications, profiles, blogs, messages
- existing `.github/workflows/backup.yml`

Only ADD new files and NEW tables. Read protected files if you need to copy styles, but never write to them.
After each phase run `git diff --name-only` and confirm no protected file appears. If one does, revert it.
Work on git branch `blog-agent`. Never push to `main`.

## 1. Stack facts
- Static site on Vercel (Hobby), `sahil-portfolio` is the root directory. Serverless functions go in `sahil-portfolio/api/`.
- Supabase project URL: `https://ztynzxijqtstnvyhnjxv.supabase.co`. Browser uses the publishable key from `supabase-config.js` (window.SUPABASE_CONFIG).
- Admin login email: `sahilhansi859@gmail.com`. Sign-ups are disabled in Supabase.
- Live site: `https://sahil-khan-six.vercel.app/`. Theme: pure black background, blue accents (#3b82f6, #38bdf8), font Space Grotesk and Inter. Copy the look of index.html (navbar, cards) for public blog pages.
- Secrets live ONLY in Vercel Environment Variables, never in code, never in the browser, never committed. Add `.env*` to `.gitignore` (create it if missing, append if present).

## 2. Environment variables (owner adds them in Vercel, for Production AND Preview)
- `LLM_PROVIDER` (gemini | anthropic | openai), `LLM_MODEL`, `LLM_API_KEY`  (owner adds the key; code must read from env only)
- `SUPABASE_URL`, `SUPABASE_ANON_KEY`
- `ADMIN_EMAIL` = sahilhansi859@gmail.com
- `BOT_EMAIL`, `BOT_PASSWORD`: a dedicated Supabase Auth user used ONLY by the cron endpoint (sign in with password through `/auth/v1/token?grant_type=password`, then insert drafts under normal RLS). Do NOT use or ask for the Supabase service_role / secret key.
- `CRON_SECRET`: random string for the cron endpoint.
Write provider adapters for Gemini, Anthropic and OpenAI behind one `callLLM({system, user, json})` helper. Look up the current model names and request formats in the providers' official docs before coding; do not guess model names.

## 3. Phases (finish and report after each; wait for owner to say next)

### Phase 1: Database (new tables only) -> `sahil-portfolio/blog/blog-agent.sql`
Create (if not exists):
- `blog_posts`: id uuid pk default gen_random_uuid(); slug text unique not null; title; meta_title; meta_description; excerpt; category; tags text[]; cover_image_url; cover_image_alt; content_md text; faqs jsonb (array of {q,a}); internal_links jsonb; facts jsonb (array of {text, checked}); focus_keyword; experience_notes text; target_reader text; language text check in ('English','Hindi','Hinglish'); status text check in ('draft','scheduled','published') default 'draft'; facts_checked boolean default false; noindex boolean default false; scheduled_for timestamptz; published_at timestamptz; author_name text default 'Sahil Khan'; reading_minutes int; ai_generated boolean default false; created_at timestamptz default now(); updated_at timestamptz default now() (trigger updates it on every update).
- DB-level lock: `check (status = 'draft' or facts_checked = true)`.
- `blog_topics` (the queue for automation): id, focus_keyword, experience_notes, target_reader, language, category, status check in ('queued','used','skipped') default 'queued', post_id uuid null, created_at.
- RLS ON for both. anon may SELECT only posts where status='published' or (status='scheduled' and scheduled_for <= now()). authenticated may do everything. anon gets NO access to blog_topics.
- Grants matching the policies (anon select on blog_posts; authenticated all on both).
- Storage bucket `blog-images`: public read; only authenticated may insert/update/delete; allow jpg, png, webp only; 300 KB file limit.
Do not touch the old `blogs` table. Output the SQL as one file the owner can paste into the Supabase SQL Editor and run once. Make it idempotent.

### Phase 2: Admin page + AI API -> NEW file `sahil-portfolio/blog-admin.html` and `sahil-portfolio/api/blog-ai.js`
- `blog-admin.html` is standalone (not linked from admin.html). `<meta name="robots" content="noindex, nofollow">`. Own Supabase login with email+password; after login verify user email equals the admin email. Same black-blue look as admin.html.
- Three tabs: Posts (list with status, edit, delete), Editor, Topic Queue (add/edit/skip topics: focus keyword, experience notes, target reader, language, category).
- Editor implements ALL 25 fields from the guide with the exact limits and live character counters (title 40-65, meta title <=60, meta description 140-160, excerpt <=200, slug rules, tags 3-6, etc.). Fields 1-4 are filled by owner; 5-18 are AI-filled but editable with a Regenerate button on each; Experience Notes (3-5 points) is REQUIRED before any AI call.
- Buttons: Generate Outline (also 3 title options and the heading plan), Write Full Blog (only after the owner approves the outline), Fill SEO Fields, Regenerate (per field), Check My Blog (checks an owner-written post against the checklist).
- Facts to Check: AI returns every number, name, date and measurement it used; show as a list with a tick box beside the editor. Facts Checked master tick box; Publish and Schedule are DISABLED until it is ticked (also enforced by the DB check).
- SEO Score panel = Part 6 checklist. Automated items (keyword placement, lengths, slug, one H1, H2->H3 order, images have alt, 3-5 FAQs, 2-3 internal links, word count >= 800) turn green automatically; subjective items (I read the full blog, experience is true, image is mine/free) are manual tick boxes. Publish needs all green.
- Status: Draft (default) / Scheduled (date+time) / Published. Anything the AI creates is saved as draft. Hide from Google toggle = noindex (default off).
- Images: two options for cover and in-body images: (a) upload from computer: accept jpg/png/webp, resize in the browser (canvas, max 1200 px wide) until under 300 KB, upload to Supabase Storage bucket `blog-images`, save ONLY the public URL; (b) paste an https image link: validate it loads as an image (content-type image/*), show a preview, store only the link, never download it. Never store image bytes in the database. Show a default placeholder (`sahil-portfolio/blog/placeholder.svg`, create it) when a linked image fails. Alt text required for every image.
- Internal links: the AI may only choose from the list of the owner's already published posts (slug + title) that the server fetches and passes in. Never invent links. Validate that every internal link slug exists.
- `api/blog-ai.js`: POST `{action, ...}` with actions outline | write | seo | field | check. Verify `Authorization: Bearer <access_token>` by calling `${SUPABASE_URL}/auth/v1/user` with the anon key, and allow only ADMIN_EMAIL or BOT_EMAIL; otherwise 401. Each action is its own short LLM call (keeps within function time limits); set maxDuration per Vercel docs. System prompt must embed Part 5 of the guide verbatim (12 rules). Force JSON output, validate it, retry once on invalid or out-of-range lengths, never return API keys or stack traces.

### Phase 3: Public blog pages (server-rendered) -> `sahil-portfolio/api/blog-list.js`, `api/blog-page.js`, `api/blog-sitemap.js`, `sahil-portfolio/vercel.json`
- Google must see the full blog text in View Page Source, so render HTML on the server (not "Loading...").
- `vercel.json` (create; if one already exists, only append, never remove): rewrites `/blog` -> `/api/blog-list`, `/blog/:slug` -> `/api/blog-page?slug=:slug`, `/blog-sitemap.xml` -> `/api/blog-sitemap`. Cache blog responses with `s-maxage` and `stale-while-revalidate`. Do not rewrite or alter any other route.
- Add `sahil-portfolio/package.json` only if needed for dependencies (markdown renderer and an HTML sanitizer). It must have NO build script and must not change how the static site is served.
- Blog post page: H1 = Title (only one H1), author name, published date and updated date, reading time (words/200), cover image with alt, rendered content (sanitized), FAQs section, internal-link related posts, category and tags, author box at the end. `<title>` = Meta Title, meta description, canonical = the post's OWN URL (`https://sahil-khan-six.vercel.app/blog/<slug>`), Open Graph and Twitter tags (cover image absolute URL), robots noindex only if the post has Hide from Google on. JSON-LD: Article (+ author, dates, image) and FAQPage.
- Blog list page `/blog`: cards with cover, title, excerpt, category, date, reading time; category and tag filter; simple pagination; its own title/description/canonical. Unknown slug or unpublished post -> proper 404 page.
- Same black-blue theme and a navbar that matches the portfolio (links back to the portfolio home sections). Mobile responsive.
- `blog-sitemap.xml` lists `/blog` and every published post with lastmod. Do NOT edit the existing sitemap.xml or robots.txt (owner submits blog-sitemap.xml in Google Search Console and Bing separately).

### Phase 4: Automation (drafts only) -> `sahil-portfolio/api/blog-auto.js` and `.github/workflows/blog-cron.yml`
- `POST /api/blog-auto` requires header `x-cron-secret` equal to env CRON_SECRET, else 401.
- Logic: if there are already 3 or more unreviewed drafts, stop (return 200 with a message). Otherwise take the oldest `queued` topic from blog_topics; if none, return 200 "no topics". Run outline -> write -> seo (using the topic's own experience notes; the AI must not invent any experience) and save as a DRAFT (ai_generated=true, facts list filled, facts_checked=false). Mark the topic `used` and link post_id. Create at most 1 draft per run. NEVER publish.
- Sign in as the bot user (BOT_EMAIL/BOT_PASSWORD) and write through normal RLS.
- `blog-cron.yml`: runs weekly (and has workflow_dispatch) and does `curl -fsS -X POST https://sahil-khan-six.vercel.app/api/blog-auto -H "x-cron-secret: ${{ secrets.CRON_SECRET }}"`. The owner adds the CRON_SECRET repository secret.
- Owner then reviews the draft in blog-admin.html, ticks Facts Checked and publishes (or sets Scheduled).

### Phase 5 (later, only if the owner asks): add a "Blog" link in the portfolio navbar. This is the ONLY change to index.html and needs the owner's explicit OK.

## 4. Acceptance checks (run and report results)
1. `git diff --name-only main` shows only new files (plus .gitignore) and none of the PROTECTED list.
2. Portfolio home, admin.html, Skills/Projects/Profiles/Contact work exactly as before on the preview URL.
3. A draft created by AI cannot be published until Facts Checked is ticked (try it in the UI and directly in the DB).
4. View Page Source on a published post shows the full text, correct meta title, canonical = own URL, OG tags and JSON-LD.
5. `/blog-sitemap.xml` lists the new post; unpublished posts are not listed and return 404.
6. No secret appears anywhere in the repo, the browser bundle or API responses.
