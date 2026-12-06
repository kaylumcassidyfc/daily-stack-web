-- Daily Stack: live league tables (optional).
--
-- Without this, leagues still work: scores travel inside the invite links
-- players share. With it, tables update by themselves.
--
-- 1. Create a free project at https://supabase.com
-- 2. Open SQL Editor, paste this whole file, press Run.
-- 3. Project Settings → API: copy the Project URL and the publishable
--    (anon) key into js/config.js → live.
--
-- There are no accounts, so this is an honour system: a determined player
-- could post a fake score. The limits below keep the data tidy and stop
-- scores for other days being written.

create table if not exists public.ds_scores (
  league      text        not null check (char_length(league) between 1 and 40),
  league_name text                 check (char_length(league_name) <= 40),
  player      text        not null check (char_length(player) between 4 and 40),
  name        text        not null check (char_length(name) between 1 and 24),
  avatar      text                 check (char_length(avatar) <= 16),
  day         date        not null,
  score       integer     not null check (score between 0 and 900),
  ms          integer     not null default 0 check (ms between 0 and 3600000),
  marks       text                 check (char_length(marks) <= 16),
  updated_at  timestamptz not null default now(),
  primary key (league, player, day)
);

create index if not exists ds_scores_league_day on public.ds_scores (league, day desc);

alter table public.ds_scores enable row level security;

-- Anyone can read a table if they know the league ID (it's in the invite link).
drop policy if exists "read scores" on public.ds_scores;
create policy "read scores" on public.ds_scores
  for select to anon, authenticated using (true);

-- Scores can only be written for today (with a day either side for time zones).
drop policy if exists "add today's score" on public.ds_scores;
create policy "add today's score" on public.ds_scores
  for insert to anon, authenticated
  with check (day between current_date - 1 and current_date + 1);

drop policy if exists "update today's score" on public.ds_scores;
create policy "update today's score" on public.ds_scores
  for update to anon, authenticated
  using (day between current_date - 1 and current_date + 1)
  with check (day between current_date - 1 and current_date + 1);

grant select, insert, update on public.ds_scores to anon, authenticated;

-- Optional tidy-up: run now and then to drop scores older than 60 days.
-- delete from public.ds_scores where day < current_date - 60;
