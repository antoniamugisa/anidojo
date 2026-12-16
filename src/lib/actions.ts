'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { headers } from 'next/headers';
import { admin, db, getViewer } from './supabase';
import { getAnime } from './anilist';

type Result = { error?: string } | undefined;

async function me() {
  const viewer = await getViewer();
  if (!viewer) redirect('/signin');
  return { viewer, supabase: await db() };
}

const str = (f: FormData, k: string) => (f.get(k) as string | null)?.trim() || null;
const num = (f: FormData, k: string) => {
  const v = Number(f.get(k));
  return Number.isFinite(v) && v > 0 ? v : null;
};

// Users can't write the shared anime table, so the server copies the show's
// card from AniList before the first library row, log or list item points at it.
async function cacheAnime(id: number) {
  const a = await getAnime(id);
  if (!a) throw new Error('Unknown anime');
  const { error } = await admin().from('anime').upsert({
    id, title: a.title, poster: a.poster, banner: a.banner, color: a.color, year: a.year, episodes: a.episodes, format: a.format, updated_at: new Date().toISOString(),
  });
  if (error) throw error;
}

// ---- Auth ------------------------------------------------------------------

export async function signIn(_: Result, form: FormData): Promise<Result> {
  const { error } = await (await db()).auth.signInWithPassword({ email: str(form, 'email') ?? '', password: (form.get('password') as string) ?? '' });
  if (error) return { error: error.message };
  const next = str(form, 'next');
  redirect(next?.startsWith('/') && !next.startsWith('//') ? next : '/');
}

export async function signUp(_: Result, form: FormData): Promise<Result> {
  const username = str(form, 'username')?.toLowerCase() ?? '';
  if (!/^[a-z0-9_]{3,20}$/.test(username)) return { error: 'Usernames are 3–20 letters, numbers or underscores.' };
  const supabase = await db();
  const { count } = await supabase.from('profiles').select('*', { count: 'exact', head: true }).eq('username', username);
  if (count) return { error: 'That username is taken.' };
  const origin = (await headers()).get('origin') ?? '';
  const { data, error } = await supabase.auth.signUp({
    email: str(form, 'email') ?? '',
    password: (form.get('password') as string) ?? '',
    options: { data: { username }, emailRedirectTo: `${origin}/auth/callback` },
  });
  if (error) return { error: error.message };
  if (!data.session) return { error: 'Check your email to confirm your account, then sign in.' };
  redirect(`/u/${username}`);
}

export async function signOut() {
  await (await db()).auth.signOut();
  redirect('/');
}

// ---- Logging, rating, reviewing ---------------------------------------------

export async function saveLog(_: Result, form: FormData): Promise<Result> {
  const { viewer, supabase } = await me();
  const animeId = num(form, 'anime_id')!;
  const rating = num(form, 'rating');
  const review = str(form, 'review');
  const status = (str(form, 'status') ?? 'completed') as string;
  const episodes = num(form, 'episodes') ?? 0;
  await cacheAnime(animeId);

  const writes: PromiseLike<{ error: { message: string } | null }>[] = [
    supabase.from('library').upsert({ user_id: viewer.id, anime_id: animeId, status, episodes_watched: episodes, ...(rating ? { rating } : {}) }),
  ];
  // A diary entry is written when you finish something, rate it, or review it.
  if (status === 'completed' || rating || review) {
    const log = {
      user_id: viewer.id, anime_id: animeId, rating, review,
      watched_on: str(form, 'watched_on') ?? new Date().toISOString().slice(0, 10),
      rewatch: form.get('rewatch') === 'on', spoilers: form.get('spoilers') === 'on',
    };
    const id = str(form, 'log_id');
    writes.push(id ? supabase.from('logs').update(log).eq('id', id) : supabase.from('logs').insert(log));
  }
  const failed = (await Promise.all(writes)).find((r) => r.error);
  if (failed?.error) return { error: failed.error.message };
  revalidatePath(`/anime/${animeId}`);
  revalidatePath(`/u/${viewer.username}`);
  return {};
}

export async function quickSet(animeId: number, patch: { status?: string; rating?: number | null; liked?: boolean }) {
  const { viewer, supabase } = await me();
  await cacheAnime(animeId);
  const { data: existing } = await supabase.from('library').select('status').eq('user_id', viewer.id).eq('anime_id', animeId).maybeSingle();
  const { error } = await supabase.from('library').upsert({ user_id: viewer.id, anime_id: animeId, status: existing?.status ?? 'completed', ...patch });
  if (error) throw error;
  revalidatePath(`/anime/${animeId}`);
}

export async function removeFromLibrary(animeId: number) {
  const { viewer, supabase } = await me();
  await supabase.from('library').delete().eq('user_id', viewer.id).eq('anime_id', animeId);
  revalidatePath(`/anime/${animeId}`);
}

export async function deleteLog(id: string) {
  const { viewer, supabase } = await me();
  await supabase.from('logs').delete().eq('id', id);
  redirect(`/u/${viewer.username}?tab=diary`);
}

export async function toggleFavorite(animeId: number) {
  const { viewer, supabase } = await me();
  await cacheAnime(animeId);
  const { data } = await supabase.from('profiles').select('favorites').eq('id', viewer.id).single();
  const favs: number[] = data?.favorites ?? [];
  const next = favs.includes(animeId) ? favs.filter((f) => f !== animeId) : [...favs, animeId].slice(-4);
  await supabase.from('profiles').update({ favorites: next }).eq('id', viewer.id);
  revalidatePath(`/u/${viewer.username}`);
  revalidatePath(`/anime/${animeId}`);
}

// ---- Social ------------------------------------------------------------------

async function toggle(table: 'review_likes' | 'list_likes' | 'follows', row: Record<string, string>, on: boolean) {
  const { supabase } = await me();
  if (on) await supabase.from(table).upsert(row);
  else {
    let q = supabase.from(table).delete();
    for (const [k, v] of Object.entries(row)) q = q.eq(k, v);
    await q;
  }
}

export async function likeReview(logId: string, on: boolean) {
  const { viewer } = await me();
  await toggle('review_likes', { user_id: viewer.id, log_id: logId }, on);
  revalidatePath(`/review/${logId}`);
}

export async function likeList(listId: string, on: boolean) {
  const { viewer } = await me();
  await toggle('list_likes', { user_id: viewer.id, list_id: listId }, on);
  revalidatePath(`/lists/${listId}`);
}

export async function follow(userId: string, username: string, on: boolean) {
  const { viewer } = await me();
  await toggle('follows', { follower_id: viewer.id, followee_id: userId }, on);
  revalidatePath(`/u/${username}`);
}

export async function addComment(logId: string, form: FormData) {
  const { viewer, supabase } = await me();
  const body = str(form, 'body');
  if (body) await supabase.from('review_comments').insert({ log_id: logId, user_id: viewer.id, body: body.slice(0, 2000) });
  revalidatePath(`/review/${logId}`);
}

export async function deleteComment(id: string, logId: string) {
  const { supabase } = await me();
  await supabase.from('review_comments').delete().eq('id', id);
  revalidatePath(`/review/${logId}`);
}

// ---- Lists -------------------------------------------------------------------

export async function saveList(_: Result, form: FormData): Promise<Result> {
  const { viewer, supabase } = await me();
  const id = str(form, 'id');
  const list = { user_id: viewer.id, title: str(form, 'title') ?? '', description: str(form, 'description'), ranked: form.get('ranked') === 'on' };
  if (!list.title) return { error: 'Give your list a title.' };
  const { data, error } = id
    ? await supabase.from('lists').update(list).eq('id', id).select('id').single()
    : await supabase.from('lists').insert(list).select('id').single();
  if (error) return { error: error.message };
  const first = num(form, 'anime_id');
  if (first && !id) await addToList(data.id, first);
  redirect(`/lists/${data.id}`);
}

export async function deleteList(id: string) {
  const { viewer, supabase } = await me();
  await supabase.from('lists').delete().eq('id', id);
  redirect(`/u/${viewer.username}?tab=lists`);
}

export async function addToList(listId: string, animeId: number) {
  const { supabase } = await me();
  await cacheAnime(animeId);
  const { data: last } = await supabase.from('list_items').select('position').eq('list_id', listId).order('position', { ascending: false }).limit(1).maybeSingle();
  const { error } = await supabase.from('list_items').upsert({ list_id: listId, anime_id: animeId, position: (last?.position ?? 0) + 1 }, { ignoreDuplicates: true });
  if (error) throw error;
  await supabase.from('lists').update({ updated_at: new Date().toISOString() }).eq('id', listId);
  revalidatePath(`/lists/${listId}`);
}

export async function removeFromList(listId: string, animeId: number) {
  const { supabase } = await me();
  await supabase.from('list_items').delete().eq('list_id', listId).eq('anime_id', animeId);
  revalidatePath(`/lists/${listId}`);
}

// One row per move: the item takes the midpoint of its new neighbours.
export async function moveListItem(listId: string, animeId: number, position: number) {
  const { supabase } = await me();
  const { error } = await supabase.from('list_items').update({ position }).eq('list_id', listId).eq('anime_id', animeId);
  if (error) throw error;
  revalidatePath(`/lists/${listId}`);
}

export async function setListNote(listId: string, animeId: number, note: string) {
  const { supabase } = await me();
  await supabase.from('list_items').update({ note: note.trim().slice(0, 500) || null }).eq('list_id', listId).eq('anime_id', animeId);
  revalidatePath(`/lists/${listId}`);
}

// ---- Profile -----------------------------------------------------------------

export async function saveProfile(_: Result, form: FormData): Promise<Result> {
  const { viewer, supabase } = await me();
  const username = str(form, 'username')?.toLowerCase() ?? viewer.username;
  if (!/^[a-z0-9_]{3,20}$/.test(username)) return { error: 'Usernames are 3–20 letters, numbers or underscores.' };
  const { error } = await supabase.from('profiles').update({
    username, display_name: str(form, 'display_name'), bio: str(form, 'bio')?.slice(0, 500) ?? null, avatar_url: str(form, 'avatar_url'),
  }).eq('id', viewer.id);
  if (error) return { error: error.code === '23505' ? 'That username is taken.' : error.message };
  redirect(`/u/${username}`);
}

// One-click demo for portfolio visitors. The password stays on the server.
export async function signInDemo() {
  const { error } = await (await db()).auth.signInWithPassword({ email: 'demo@example.com', password: process.env.DEMO_PASSWORD ?? '' });
  if (error) redirect('/signin?demo=unavailable');
  redirect('/anime/52991');
}
