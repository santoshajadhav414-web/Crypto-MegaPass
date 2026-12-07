-- Run this migration in Supabase SQL Editor.
-- Supabase Auth already enforces unique email identities.
create table if not exists public.crypto_activities (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  activity_type text not null check (char_length(activity_type) <= 80),
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists crypto_activities_user_created_idx
  on public.crypto_activities (user_id, created_at desc);

alter table public.crypto_activities enable row level security;

drop policy if exists "Users can read their own activity" on public.crypto_activities;
create policy "Users can read their own activity"
  on public.crypto_activities for select
  to authenticated using (auth.uid() = user_id);

drop policy if exists "Users can create their own activity" on public.crypto_activities;
create policy "Users can create their own activity"
  on public.crypto_activities for insert
  to authenticated with check (auth.uid() = user_id);

-- No client update/delete policies are provided. Add administrative retention
-- controls only after deciding the required audit-retention policy.
