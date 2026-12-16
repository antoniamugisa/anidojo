import type { SupabaseClient } from '@supabase/supabase-js';

// Anyone can sign in as the demo account, so every night it goes back to how a
// visitor first finds it: no diary, reviews, lists, likes or comments of its own,
// two shows on the watchlist, following the other seeded members. Shared by the
// nightly cron and scripts/seed.mjs. (Plain imports only: the seed runs it in Node.)
export const DEMO = {
  email: 'demo@example.com',
  profile: { username: 'demo', display_name: 'Demo Viewer', bio: 'Try AniDojo with this account. Log something, rate it, make a list.', avatar_url: null, favorites: [] },
  watchlist: [52991, 1535], // Frieren, Steins;Gate
  follows: ['mika', 'ren', 'sora'],
};

type Result = { error: unknown };
const check = (results: Result[]) => results.forEach(({ error }) => { if (error) throw error; });

export async function resetDemo(sb: SupabaseClient, demoId: string) {
  // Deleting its logs and lists also removes the likes and comments on them.
  check(await Promise.all([
    sb.from('logs').delete().eq('user_id', demoId),
    sb.from('lists').delete().eq('user_id', demoId),
    sb.from('library').delete().eq('user_id', demoId),
    sb.from('review_likes').delete().eq('user_id', demoId),
    sb.from('list_likes').delete().eq('user_id', demoId),
    sb.from('review_comments').delete().eq('user_id', demoId),
    sb.from('follows').delete().eq('follower_id', demoId),
  ]));
  const { data: followees, error } = await sb.from('profiles').select('id').in('username', DEMO.follows);
  if (error) throw error;
  check(await Promise.all([
    sb.from('profiles').update(DEMO.profile).eq('id', demoId),
    sb.from('library').insert(DEMO.watchlist.map((anime_id) => ({ user_id: demoId, anime_id, status: 'plan' }))),
    sb.from('follows').insert(followees.map((f) => ({ follower_id: demoId, followee_id: f.id }))),
  ]));
}
