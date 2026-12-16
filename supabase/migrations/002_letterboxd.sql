-- AniDojo v2: Letterboxd-style model.
-- Library (status per show), diary logs (a review is a log with text),
-- likes, comments, follows, ordered lists, and a shared anime cache.
-- Copies data from the v1 tables, then drops them.
-- Ratings are 1..10 (half stars x2). Anime ids are MyAnimeList ids.

-- Anime metadata cache, so profiles, diaries and lists render without API calls.
-- Written only by the server (service role), read by everyone.
create table public.anime (
  id integer primary key,
  title text not null,
  poster text,
  banner text,
  color text,
  year smallint,
  episodes smallint,
  format text,
  updated_at timestamptz not null default now()
);

alter table public.profiles
  add column if not exists display_name text,
  add column if not exists favorites integer[] not null default '{}'
    check (cardinality(favorites) <= 4);

-- One row per user per show: where it sits in their library.
create table public.library (
  user_id uuid not null references public.profiles(id) on delete cascade,
  anime_id integer not null references public.anime(id),
  status text not null default 'watching'
    check (status in ('watching', 'completed', 'plan', 'on_hold', 'dropped')),
  episodes_watched smallint not null default 0 check (episodes_watched >= 0),
  rating smallint check (rating between 1 and 10),
  liked boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (user_id, anime_id)
);
create index library_anime_idx on public.library (anime_id);
create index library_user_updated_idx on public.library (user_id, updated_at desc);

-- Diary: each time you watched something. A log with a body is a review.
create table public.logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  anime_id integer not null references public.anime(id),
  watched_on date not null default current_date,
  rating smallint check (rating between 1 and 10),
  rewatch boolean not null default false,
  review text check (char_length(review) <= 20000),
  spoilers boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index logs_user_watched_idx on public.logs (user_id, watched_on desc, created_at desc);
create index logs_anime_reviews_idx on public.logs (anime_id, created_at desc) where review is not null;
create index logs_created_idx on public.logs (created_at desc);

create table public.review_likes (
  user_id uuid not null references public.profiles(id) on delete cascade,
  log_id uuid not null references public.logs(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, log_id)
);
create index review_likes_log_idx on public.review_likes (log_id);

create table public.review_comments (
  id uuid primary key default gen_random_uuid(),
  log_id uuid not null references public.logs(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index review_comments_log_idx on public.review_comments (log_id, created_at);
create index review_comments_user_idx on public.review_comments (user_id);

create table public.follows (
  follower_id uuid not null references public.profiles(id) on delete cascade,
  followee_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, followee_id),
  check (follower_id <> followee_id)
);
create index follows_followee_idx on public.follows (followee_id);

create table public.lists (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  description text check (char_length(description) <= 2000),
  ranked boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index lists_user_idx on public.lists (user_id, updated_at desc);

-- Order is a fractional position: a move rewrites one row (see docs/experiments.md).
create table public.list_items (
  list_id uuid not null references public.lists(id) on delete cascade,
  anime_id integer not null references public.anime(id),
  position double precision not null,
  note text check (char_length(note) <= 500),
  primary key (list_id, anime_id)
);
create index list_items_order_idx on public.list_items (list_id, position);
create index list_items_anime_idx on public.list_items (anime_id);

create table public.list_likes (
  user_id uuid not null references public.profiles(id) on delete cascade,
  list_id uuid not null references public.lists(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, list_id)
);
create index list_likes_list_idx on public.list_likes (list_id);

-- Carry v1 data across.
insert into public.anime (id, title, poster, year, episodes, format)
select distinct on (anime_id) anime_id, coalesce(title_english, title), image, year, episodes, type
from public.anime_entries
order by anime_id, updated_at desc
on conflict do nothing;

insert into public.anime (id, title)
select distinct anime_id, 'Anime #' || anime_id
from (select anime_id from public.reviews union select anime_id from public.custom_list_entries) ids
on conflict do nothing;

insert into public.library (user_id, anime_id, status, episodes_watched, rating, liked, updated_at)
select user_id, anime_id,
  case status when 'plan-to-watch' then 'plan' when 'on-hold' then 'on_hold' else status end,
  least(episodes_watched, 32767), score, favorite, updated_at
from public.anime_entries;

insert into public.logs (user_id, anime_id, watched_on, rating, review, spoilers, created_at, updated_at)
select user_id, anime_id, created_at::date, rating,
  case when title is null or title = '' then body else title || E'\n\n' || body end,
  spoilers, created_at, updated_at
from public.reviews
where status = 'published';

insert into public.lists (id, user_id, title, description, created_at, updated_at)
select id, user_id, name, description, created_at, updated_at from public.custom_lists;

insert into public.list_items (list_id, anime_id, position)
select list_id, anime_id, row_number() over (partition by list_id order by created_at)
from public.custom_list_entries;

drop table public.comment_votes, public.comments, public.review_votes,
  public.custom_list_entries, public.custom_lists, public.reviews, public.anime_entries;
drop function if exists public.update_review_helpful_votes();

-- Functions: pinned search_path (advisor: function_search_path_mutable).
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, username)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'username', split_part(new.email, '@', 1) || '_' || substr(new.id::text, 1, 4))
  );
  return new;
end;
$$;

create or replace function public.handle_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger library_updated_at before update on public.library
  for each row execute function public.handle_updated_at();
create trigger logs_updated_at before update on public.logs
  for each row execute function public.handle_updated_at();
create trigger lists_updated_at before update on public.lists
  for each row execute function public.handle_updated_at();

-- Row level security. Everything is publicly readable; you write only your own rows.
alter table public.anime enable row level security;
alter table public.library enable row level security;
alter table public.logs enable row level security;
alter table public.review_likes enable row level security;
alter table public.review_comments enable row level security;
alter table public.follows enable row level security;
alter table public.lists enable row level security;
alter table public.list_items enable row level security;
alter table public.list_likes enable row level security;

drop policy if exists "Users can view all profiles" on public.profiles;
drop policy if exists "Users can update their own profile" on public.profiles;
drop policy if exists "Users can insert their own profile" on public.profiles;

create policy "read" on public.profiles for select using (true);
create policy "update own" on public.profiles for update to authenticated
  using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

create policy "read" on public.anime for select using (true);

create policy "read" on public.library for select using (true);
create policy "write own" on public.library for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

create policy "read" on public.logs for select using (true);
create policy "write own" on public.logs for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

create policy "read" on public.review_likes for select using (true);
create policy "write own" on public.review_likes for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

create policy "read" on public.review_comments for select using (true);
create policy "insert own" on public.review_comments for insert to authenticated
  with check ((select auth.uid()) = user_id);
-- Authors delete their comments; review owners can remove comments on their review.
create policy "delete own or on own review" on public.review_comments for delete to authenticated
  using (
    (select auth.uid()) = user_id
    or exists (select 1 from public.logs l where l.id = log_id and l.user_id = (select auth.uid()))
  );

create policy "read" on public.follows for select using (true);
create policy "write own" on public.follows for all to authenticated
  using ((select auth.uid()) = follower_id) with check ((select auth.uid()) = follower_id);

create policy "read" on public.lists for select using (true);
create policy "write own" on public.lists for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

create policy "read" on public.list_items for select using (true);
create policy "write own list" on public.list_items for all to authenticated
  using (exists (select 1 from public.lists l where l.id = list_id and l.user_id = (select auth.uid())))
  with check (exists (select 1 from public.lists l where l.id = list_id and l.user_id = (select auth.uid())));

create policy "read" on public.list_likes for select using (true);
create policy "write own" on public.list_likes for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- Member stats per show. security_invoker so it obeys the caller's policies.
create view public.anime_stats with (security_invoker = on) as
select anime_id,
  count(*) filter (where status = 'completed')::int as watched,
  count(*) filter (where liked)::int as likes,
  round(avg(rating) / 2.0, 1) as avg_stars,
  count(rating)::int as ratings
from public.library
group by anime_id;
