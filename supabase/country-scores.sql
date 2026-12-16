-- country_scores: each member's latest full-scale score and country, so the
-- My brain globe can say how you compare with Cogni users in your country
-- (owner, 2026-12-16). Only Cogni's own results on Cogni's own test: no
-- published national-IQ tables, no ethnicity.
--
-- Privacy: the country comes from the browser's time zone (or the member's own
-- pick), never from an IP lookup. Nobody can read another member's row; the
-- public function returns counts per country and an average only once a
-- country has at least 20 people, so no single score can be read back.
--
-- Apply with:  supabase db query --remote -f supabase/country-scores.sql --yes
-- (additive: a new table and two functions; nothing existing changes)
-- ---------------------------------------------------------------------------
create table if not exists public.country_scores (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  country    text not null check (country ~ '^[A-Z]{2}$'),
  score      integer not null check (score between 40 and 200),
  taken_at   timestamptz not null,
  updated_at timestamptz not null default now()
);
create index if not exists country_scores_country_idx on public.country_scores (country);

alter table public.country_scores enable row level security;

drop policy if exists "country_scores select own" on public.country_scores;
create policy "country_scores select own"
  on public.country_scores for select to authenticated using (auth.uid() = user_id);

drop policy if exists "country_scores insert own" on public.country_scores;
create policy "country_scores insert own"
  on public.country_scores for insert to authenticated with check (auth.uid() = user_id);

drop policy if exists "country_scores update own" on public.country_scores;
create policy "country_scores update own"
  on public.country_scores for update to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "country_scores delete own" on public.country_scores;
create policy "country_scores delete own"
  on public.country_scores for delete to authenticated using (auth.uid() = user_id);

-- Per country: how many people, and their average once there are 20 or more.
-- The row with country 'ALL' is everyone on Cogni.
create or replace function public.country_score_stats()
returns table (country text, people integer, average numeric)
language sql stable security definer set search_path = public
as $$
  select c.country, count(*)::int,
         case when count(*) >= 20 then round(avg(c.score)::numeric, 1) end
    from public.country_scores c
   group by c.country
  union all
  select 'ALL', count(*)::int,
         case when count(*) >= 20 then round(avg(c.score)::numeric, 1) end
    from public.country_scores c;
$$;
revoke all on function public.country_score_stats() from public;
grant execute on function public.country_score_stats() to anon, authenticated;

-- Where a score sits among a country's members (or everyone, 'ALL'): the share
-- scoring lower, in percent. Null below 20 people.
create or replace function public.country_score_rank(p_country text, p_score integer)
returns numeric
language sql stable security definer set search_path = public
as $$
  select case when count(*) >= 20
              then round(100.0 * count(*) filter (where c.score < p_score) / count(*), 0) end
    from public.country_scores c
   where p_country = 'ALL' or c.country = p_country;
$$;
-- Supabase grants new functions to anon by default; revoke that explicitly.
revoke all on function public.country_score_rank(text, integer) from public, anon;
grant execute on function public.country_score_rank(text, integer) to authenticated;
