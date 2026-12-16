import { getCards } from '@/lib/anilist';
import { admin } from '@/lib/supabase';

// Daily (vercel.json): refresh the 50 saved shows that have gone longest without
// an update, so diaries and lists pick up new covers, banners and titles.
// Vercel sends CRON_SECRET as a bearer token; anything else is turned away.
export async function GET(request: Request) {
  if (!process.env.CRON_SECRET || request.headers.get('authorization') !== `Bearer ${process.env.CRON_SECRET}`) {
    return new Response('Unauthorized', { status: 401 });
  }
  const db = admin();
  const weekAgo = new Date(Date.now() - 7 * 864e5).toISOString();
  const { data: stale, error } = await db.from('anime').select('id').lt('updated_at', weekAgo).order('updated_at').limit(50);
  if (error) throw error;
  if (!stale.length) return Response.json({ refreshed: 0 });

  const ids = stale.map((a) => a.id);
  const now = new Date().toISOString();
  const found = await getCards(ids);
  // Shows AniList no longer returns keep their card but are stamped, so they don't block the queue.
  const missing = ids.filter((id) => !found.some((a) => a.id === id));
  const { error: upsertError } = await db.from('anime').upsert(found.map(({ id, title, poster, banner, color, year, episodes, format }) => ({ id, title, poster, banner, color, year, episodes, format, updated_at: now })));
  if (upsertError) throw upsertError;
  if (missing.length) await db.from('anime').update({ updated_at: now }).in('id', missing);
  return Response.json({ refreshed: found.length, missing });
}
