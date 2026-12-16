import 'server-only';
import { db } from './supabase';

export type Person = { id: string; username: string; display_name: string | null; avatar_url: string | null };
export type AnimeRef = { id: number; title: string; poster: string | null; year: number | null };
export type Status = 'watching' | 'completed' | 'plan' | 'on_hold' | 'dropped';
export type LibraryEntry = { status: Status; episodes_watched: number; rating: number | null; liked: boolean };
export type Log = {
  id: string;
  user_id: string;
  anime_id: number;
  watched_on: string;
  rating: number | null;
  rewatch: boolean;
  review: string | null;
  spoilers: boolean;
  created_at: string;
  profiles: Person;
  anime: AnimeRef;
  likes: number;
  comments: number;
};
export type List = {
  id: string;
  title: string;
  description: string | null;
  ranked: boolean;
  user_id: string;
  updated_at: string;
  profiles: Person;
  items: { anime_id: number; position: number; note: string | null; anime: AnimeRef }[];
  likes: number;
};

const PERSON = 'profiles(id, username, display_name, avatar_url)';
// logs and lists also reach profiles through their likes tables, so name the owner relationship.
const OWNER = (table: string) => `profiles!${table}_user_id_fkey(id, username, display_name, avatar_url)`;
const ANIME = 'anime(id, title, poster, year)';
const LOG = `id, user_id, anime_id, watched_on, rating, rewatch, review, spoilers, created_at, ${OWNER('logs')}, ${ANIME}, review_likes(count), review_comments(count)`;

type Counted = { review_likes?: { count: number }[]; review_comments?: { count: number }[]; list_likes?: { count: number }[] };
function counts<T extends Counted>(row: T) {
  const { review_likes, review_comments, list_likes, ...rest } = row;
  return { ...rest, likes: (review_likes ?? list_likes)?.[0]?.count ?? 0, comments: review_comments?.[0]?.count ?? 0 };
}
// Queries throw on error so a broken query shows the error page instead of an empty section.
function must<T>(r: { data: T; error: unknown }): T {
  if (r.error) throw r.error;
  return r.data;
}

const logs = (rows: unknown[] | null) => (rows ?? []).map((r) => counts(r as Counted)) as unknown as Log[];

export async function libraryEntry(userId: string, animeId: number) {
  const data = must(await (await db()).from('library').select('status, episodes_watched, rating, liked').eq('user_id', userId).eq('anime_id', animeId).maybeSingle());
  return data as LibraryEntry | null;
}

export async function animeStats(animeId: number) {
  const data = must(await (await db()).from('anime_stats').select('watched, likes, avg_stars, ratings').eq('anime_id', animeId).maybeSingle());
  return (data ?? { watched: 0, likes: 0, avg_stars: null, ratings: 0 }) as { watched: number; likes: number; avg_stars: number | null; ratings: number };
}

export async function animeReviews(animeId: number) {
  const data = must(await (await db()).from('logs').select(LOG).eq('anime_id', animeId).not('review', 'is', null).order('created_at', { ascending: false }).limit(40));
  return logs(data).sort((a, b) => b.likes - a.likes).slice(0, 12);
}

export async function recentReviews(limit = 8) {
  const data = must(await (await db()).from('logs').select(LOG).not('review', 'is', null).order('created_at', { ascending: false }).limit(limit));
  return logs(data);
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function getLog(id: string) {
  if (!UUID.test(id)) return null;
  const supabase = await db();
  const [data, comments] = await Promise.all([
    supabase.from('logs').select(LOG).eq('id', id).maybeSingle().then(must),
    supabase.from('review_comments').select(`id, body, created_at, user_id, ${PERSON}`).eq('log_id', id).order('created_at').then(must),
  ]);
  if (!data) return null;
  return { log: logs([data])[0], comments: (comments ?? []) as unknown as { id: string; body: string; created_at: string; user_id: string; profiles: Person }[] };
}

export async function likedReview(userId: string, logId: string) {
  const { count } = await (await db()).from('review_likes').select('*', { count: 'exact', head: true }).eq('user_id', userId).eq('log_id', logId);
  return !!count;
}

export async function feed(viewerId: string) {
  const supabase = await db();
  const following = must(await supabase.from('follows').select('followee_id').eq('follower_id', viewerId));
  const ids = (following ?? []).map((f) => f.followee_id);
  if (!ids.length) return [];
  const data = must(await supabase.from('logs').select(LOG).in('user_id', ids).order('created_at', { ascending: false }).limit(24));
  return logs(data);
}

export async function profile(username: string, viewerId?: string) {
  const supabase = await db();
  const p = must(await supabase.from('profiles').select('id, username, display_name, avatar_url, bio, favorites, created_at').eq('username', username).maybeSingle());
  if (!p) return null;
  const yearStart = `${new Date().getFullYear()}-01-01`;
  const head = { count: 'exact' as const, head: true };
  const [completed, thisYear, followers, following, isFollowing, favs] = await Promise.all([
    supabase.from('library').select('*', head).eq('user_id', p.id).eq('status', 'completed'),
    supabase.from('logs').select('*', head).eq('user_id', p.id).gte('watched_on', yearStart),
    supabase.from('follows').select('*', head).eq('followee_id', p.id),
    supabase.from('follows').select('*', head).eq('follower_id', p.id),
    viewerId ? supabase.from('follows').select('*', head).eq('follower_id', viewerId).eq('followee_id', p.id) : null,
    p.favorites.length ? supabase.from('anime').select('id, title, poster, year').in('id', p.favorites) : null,
  ]);
  const byId = new Map(((favs?.data ?? []) as AnimeRef[]).map((a) => [a.id, a]));
  return {
    ...(p as Person & { bio: string | null; favorites: number[]; created_at: string }),
    favoriteAnime: p.favorites.map((id: number) => byId.get(id)).filter(Boolean) as AnimeRef[],
    stats: { completed: completed.count ?? 0, thisYear: thisYear.count ?? 0, followers: followers.count ?? 0, following: following.count ?? 0 },
    isFollowing: !!isFollowing?.count,
  };
}

export async function diary(userId: string, limit = 100) {
  const data = must(await (await db()).from('logs').select(LOG).eq('user_id', userId).order('watched_on', { ascending: false }).order('created_at', { ascending: false }).limit(limit));
  return logs(data);
}

export async function userReviews(userId: string) {
  const data = must(await (await db()).from('logs').select(LOG).eq('user_id', userId).not('review', 'is', null).order('created_at', { ascending: false }).limit(50));
  return logs(data);
}

export async function library(userId: string, status?: Status) {
  let q = (await db()).from('library').select(`anime_id, status, rating, liked, episodes_watched, ${ANIME}`).eq('user_id', userId).order('updated_at', { ascending: false }).limit(200);
  if (status) q = q.eq('status', status);
  const data = must(await q);
  return (data ?? []) as unknown as (LibraryEntry & { anime_id: number; anime: AnimeRef })[];
}

const LIST = `id, title, description, ranked, user_id, updated_at, ${OWNER('lists')}, list_likes(count), items:list_items(anime_id, position, note, ${ANIME})`;
const sortItems = (l: List) => ({ ...l, items: [...l.items].sort((a, b) => a.position - b.position) });

export async function lists(opts: { userId?: string; animeId?: number; limit?: number } = {}) {
  const supabase = await db();
  let ids: string[] | undefined;
  if (opts.animeId) {
    const data = must(await supabase.from('list_items').select('list_id').eq('anime_id', opts.animeId).limit(12));
    ids = (data ?? []).map((r) => r.list_id);
    if (!ids.length) return [];
  }
  let q = supabase.from('lists').select(LIST).order('updated_at', { ascending: false }).limit(opts.limit ?? 30);
  if (opts.userId) q = q.eq('user_id', opts.userId);
  if (ids) q = q.in('id', ids);
  const data = must(await q);
  return (data ?? []).map((r) => sortItems(counts(r as Counted) as unknown as List));
}

export async function getList(id: string) {
  if (!UUID.test(id)) return null;
  const data = must(await (await db()).from('lists').select(LIST).eq('id', id).maybeSingle());
  return data ? sortItems(counts(data as Counted) as unknown as List) : null;
}

export async function likedList(userId: string, listId: string) {
  const { count } = await (await db()).from('list_likes').select('*', { count: 'exact', head: true }).eq('user_id', userId).eq('list_id', listId);
  return !!count;
}
