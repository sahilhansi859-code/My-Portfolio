-- Migration for blog_topics table
-- Run this in Supabase SQL Editor
-- Safe to run multiple times, does not affect existing data

-- Add new columns to blog_topics
alter table blog_topics
  add column if not exists cover_image_url text,
  add column if not exists scheduled_for timestamptz,
  add column if not exists error_message text;

-- Update status check constraint to include 'failed'
alter table blog_topics
  drop constraint if exists blog_topics_status_check;

alter table blog_topics
  add constraint blog_topics_status_check
  check (status in ('queued','used','skipped','failed'));

-- Create index on scheduled_for for cron queries
create index if not exists idx_blog_topics_scheduled_for
  on blog_topics(scheduled_for);