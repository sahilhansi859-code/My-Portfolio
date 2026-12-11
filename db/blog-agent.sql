-- Blog Agent Database Schema (Phase 1)
-- Run this in Supabase SQL Editor
-- Idempotent: safe to run multiple times

-- ============================================
-- blog_posts table
-- ============================================
create table if not exists blog_posts (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  title text not null,
  meta_title text,
  meta_description text,
  excerpt text,
  category text,
  tags text[] default '{}',
  cover_image_url text,
  cover_image_alt text,
  content_md text,
  faqs jsonb default '[]'::jsonb,
  internal_links jsonb default '[]'::jsonb,
  facts jsonb default '[]'::jsonb,
  focus_keyword text,
  experience_notes text,
  target_reader text,
  language text check (language in ('English','Hindi','Hinglish')),
  status text check (status in ('draft','scheduled','published')) default 'draft',
  facts_checked boolean default false,
  noindex boolean default false,
  scheduled_for timestamptz,
  published_at timestamptz,
  author_name text default 'Sahil Khan',
  reading_minutes int,
  ai_generated boolean default false,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- DB-level lock: cannot publish without facts_checked
alter table blog_posts drop constraint if exists blog_posts_status_facts_checked_check;
alter table blog_posts add constraint blog_posts_status_facts_checked_check
  check (status = 'draft' or facts_checked = true);

-- Trigger to auto-update updated_at
create or replace function update_updated_at_column()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

drop trigger if exists update_blog_posts_updated_at on blog_posts;
create trigger update_blog_posts_updated_at
  before update on blog_posts
  for each row execute function update_updated_at_column();

-- ============================================
-- blog_topics table (automation queue)
-- ============================================
create table if not exists blog_topics (
  id uuid primary key default gen_random_uuid(),
  focus_keyword text not null,
  experience_notes text,
  target_reader text,
  language text check (language in ('English','Hindi','Hinglish')),
  category text,
  cover_image_url text,
  scheduled_for timestamptz,
  status text check (status in ('queued','used','skipped','failed')) default 'queued',
  post_id uuid references blog_posts(id),
  error_message text,
  created_at timestamptz default now()
);

-- ============================================
-- Row Level Security (RLS)
-- ============================================
alter table blog_posts enable row level security;
alter table blog_topics enable row level security;

-- blog_posts policies
-- anon: can only read published or scheduled (and time has passed)
drop policy if exists "anon read blog_posts" on blog_posts;
create policy "anon read blog_posts" on blog_posts
  for select to anon
  using (
    status = 'published'
    or (status = 'scheduled' and scheduled_for <= now())
  );

-- authenticated: full access
drop policy if exists "auth all blog_posts" on blog_posts;
create policy "auth all blog_posts" on blog_posts
  for all to authenticated
  using (true)
  with check (true);

-- blog_topics policies
-- anon: NO access
-- authenticated: full access
drop policy if exists "auth all blog_topics" on blog_topics;
create policy "auth all blog_topics" on blog_topics
  for all to authenticated
  using (true)
  with check (true);

-- ============================================
-- Grants
-- ============================================
grant select on blog_posts to anon;
grant all on blog_posts to authenticated;
grant all on blog_topics to authenticated;

-- ============================================
-- Storage bucket: blog-images
-- ============================================
-- Note: Storage bucket creation via SQL requires Supabase Dashboard or API
-- This is included for reference; run in Supabase Dashboard > Storage:
--
-- insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
-- values (
--   'blog-images',
--   'blog-images',
--   true,
--   307200,  -- 300 KB in bytes
--   array['image/jpeg', 'image/png', 'image/webp']
-- )
-- on conflict (id) do update set
--   public = excluded.public,
--   file_size_limit = excluded.file_size_limit,
--   allowed_mime_types = excluded.allowed_mime_types;
--
-- -- Storage policies for blog-images
-- create policy "public read blog-images" on storage.objects
--   for select using (bucket_id = 'blog-images');
-- create policy "auth insert blog-images" on storage.objects
--   for insert to authenticated with check (bucket_id = 'blog-images');
-- create policy "auth update blog-images" on storage.objects
--   for update to authenticated using (bucket_id = 'blog-images');
-- create policy "auth delete blog-images" on storage.objects
--   for delete to authenticated using (bucket_id = 'blog-images');

-- ============================================
-- Indexes for performance
-- ============================================
create index if not exists idx_blog_posts_status on blog_posts(status);
create index if not exists idx_blog_posts_slug on blog_posts(slug);
create index if not exists idx_blog_posts_category on blog_posts(category);
create index if not exists idx_blog_posts_published_at on blog_posts(published_at);
create index if not exists idx_blog_topics_status on blog_topics(status);
create index if not exists idx_blog_topics_focus_keyword on blog_topics(focus_keyword);
create index if not exists idx_blog_topics_scheduled_for on blog_topics(scheduled_for);