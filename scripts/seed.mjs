// Seeds demo members, logs, reviews, lists and follows so a visitor lands on a
// lived-in site. Safe to rerun: users are matched by email, rows are upserted.
// Usage: node --env-file=.env.local scripts/seed.mjs
import { createClient } from '@supabase/supabase-js';

const sb = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
// The demo password is shown on the sign-in page; the other members' isn't.
const { DEMO_PASSWORD, MEMBER_PASSWORD } = process.env;
if (!DEMO_PASSWORD || !MEMBER_PASSWORD) throw new Error('Set DEMO_PASSWORD and MEMBER_PASSWORD');

const PEOPLE = [
  { email: 'demo@example.com', username: 'demo', display_name: 'Demo Viewer', bio: 'Try AniDojo with this account. Log something, rate it, make a list.' },
  { email: 'mika@example.com', username: 'mika', display_name: 'Mika', bio: 'Shōnen apologist. Will defend long-runners.' },
  { email: 'ren@example.com', username: 'ren', display_name: 'Ren', bio: 'Mostly seinen and anything by Madhouse.' },
  { email: 'sora@example.com', username: 'sora', display_name: 'Sora', bio: 'Slice of life and sports. Cries at every finale.' },
];

// MAL id, rating (1-10), review or null, days ago
const LOGS = {
  mika: [[5114, 10, 'The best ending of any long-running shōnen. Every arc pays off and nothing is filler.', 3], [38000, 8, null, 9], [11061, 9, 'Gon and Killua carry this, but the Chimera Ant arc is where it becomes something else.', 20], [16498, 7, null, 40]],
  ren: [[1535, 9, 'Still the tightest cat-and-mouse story in anime. The second half dips, the first half is perfect.', 2], [5114, 9, 'Rewatched for the third time and the Promised Day still hits.', 12], [30276, 8, null, 30], [9253, 10, 'Slow for eight episodes, then it never lets go. Okabe is a great unreliable narrator.', 45]],
  sora: [[52991, 10, 'Frieren is about grief told through small moments. Quietly the best thing in years.', 1], [21, 6, null, 15], [40748, 7, null, 25], [9253, 9, null, 60]],
};

const LISTS = {
  mika: [{ title: 'Endings that stuck the landing', description: 'Shows that finished as strong as they started.', ranked: true, items: [5114, 9253, 52991, 11061] }],
  ren: [{ title: 'First anime to show a friend', description: null, ranked: false, items: [1535, 16498, 5114, 30276, 38000] }],
};

async function anilist(ids) {
  const q = `query($ids:[Int]){Page(perPage:50){media(idMal_in:$ids,type:ANIME){idMal title{english romaji} coverImage{extraLarge color} bannerImage seasonYear episodes format}}}`;
  const res = await fetch('https://graphql.anilist.co', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query: q, variables: { ids } }) });
  const { data } = await res.json();
  return data.Page.media.map((m) => ({
    id: m.idMal, title: m.title.english || m.title.romaji, poster: m.coverImage.extraLarge, banner: m.bannerImage,
    color: m.coverImage.color, year: m.seasonYear, episodes: m.episodes, format: m.format,
  }));
}

const must = ({ data, error }) => { if (error) throw error; return data; };
const daysAgo = (n) => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);

// Fill in any cached shows that are missing their card (e.g. carried over from v1).
const { data: bare } = await sb.from('anime').select('id').is('poster', null);
const ids = [...new Set([...(bare ?? []).map((a) => a.id), ...Object.values(LOGS).flat().map((l) => l[0]), ...Object.values(LISTS).flat().flatMap((l) => l.items)])];
must(await sb.from('anime').upsert(await anilist(ids)));

const { users } = must(await sb.auth.admin.listUsers({ perPage: 1000 }));
const uid = {};
for (const p of PEOPLE) {
  let user = users.find((u) => u.email === p.email);
  const password = p.username === 'demo' ? DEMO_PASSWORD : MEMBER_PASSWORD;
  if (!user) user = must(await sb.auth.admin.createUser({ email: p.email, password, email_confirm: true, user_metadata: { username: p.username } })).user;
  else must(await sb.auth.admin.updateUserById(user.id, { password }));
  uid[p.username] = user.id;
  must(await sb.from('profiles').update({ username: p.username, display_name: p.display_name, bio: p.bio }).eq('id', user.id));
}

for (const [who, logs] of Object.entries(LOGS)) {
  const user_id = uid[who];
  must(await sb.from('logs').delete().eq('user_id', user_id));
  must(await sb.from('library').upsert(logs.map(([anime_id, rating]) => ({ user_id, anime_id, status: 'completed', rating, liked: rating >= 9 }))));
  must(await sb.from('logs').insert(logs.map(([anime_id, rating, review, ago]) => ({ user_id, anime_id, rating, review, watched_on: daysAgo(ago), created_at: new Date(Date.now() - ago * 864e5).toISOString() }))));
  must(await sb.from('profiles').update({ favorites: logs.filter((l) => l[1] >= 9).map((l) => l[0]).slice(0, 4) }).eq('id', user_id));
}
// Reset the shared demo account (visitors and the end-to-end test write to it).
must(await sb.from('logs').delete().eq('user_id', uid.demo));
must(await sb.from('lists').delete().eq('user_id', uid.demo));
must(await sb.from('library').delete().eq('user_id', uid.demo));
must(await sb.from('library').upsert([52991, 1535].map((anime_id) => ({ user_id: uid.demo, anime_id, status: 'plan' }))));

for (const [who, lists] of Object.entries(LISTS)) {
  must(await sb.from('lists').delete().eq('user_id', uid[who]));
  for (const l of lists) {
    const { id } = must(await sb.from('lists').insert({ user_id: uid[who], title: l.title, description: l.description, ranked: l.ranked }).select('id').single());
    must(await sb.from('list_items').insert(l.items.map((anime_id, i) => ({ list_id: id, anime_id, position: i + 1 }))));
  }
}

const follows = [['demo', 'mika'], ['demo', 'ren'], ['demo', 'sora'], ['mika', 'ren'], ['ren', 'sora'], ['sora', 'mika']];
must(await sb.from('follows').upsert(follows.map(([a, b]) => ({ follower_id: uid[a], followee_id: uid[b] }))));

const reviews = must(await sb.from('logs').select('id, user_id').not('review', 'is', null));
const likers = Object.values(uid);
must(await sb.from('review_likes').upsert(reviews.flatMap((r) => likers.filter((u) => u !== r.user_id).slice(0, 2).map((user_id) => ({ user_id, log_id: r.id })))));
const fmab = reviews.find((r) => r.user_id === uid.mika);
if (fmab) must(await sb.from('review_comments').insert({ log_id: fmab.id, user_id: uid.ren, body: 'Agreed. Greed’s last scene gets me every time.' }));

console.log(`Seeded ${PEOPLE.length} members, ${ids.length} anime, ${reviews.length} reviews.`);
