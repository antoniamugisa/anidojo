// Row level security tests. Runs every migration in an in-process Postgres
// (PGlite) with a minimal stand-in for Supabase's auth schema, then acts as
// two signed-in users and an anonymous visitor.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { uuid_ossp } from '@electric-sql/pglite/contrib/uuid_ossp';

const A = '00000000-0000-4000-8000-00000000000a';
const B = '00000000-0000-4000-8000-00000000000b';
const db = new PGlite({ extensions: { uuid_ossp } });

const AUTH_SHIM = `
  create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
  create schema auth;
  create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb default '{}');
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth to anon, authenticated;
`;

async function as(user, sql, params) {
  await db.exec('reset role');
  await db.exec(`set request.jwt.claim.sub = '${user ?? ''}'`);
  await db.exec(`set role ${user ? 'authenticated' : 'anon'}`);
  try {
    return await db.query(sql, params);
  } finally {
    await db.exec('reset role');
  }
}

// Writes the policy should block must either error or touch zero rows.
async function blocked(user, sql, params) {
  try {
    const r = await as(user, sql, params);
    return r.affectedRows === 0;
  } catch {
    return true;
  }
}

before(async () => {
  await db.exec(AUTH_SHIM);
  for (const f of readdirSync('supabase/migrations').sort()) {
    await db.exec(readFileSync(`supabase/migrations/${f}`, 'utf8'));
  }
  await db.exec(`
    grant usage on schema public to anon, authenticated;
    grant select on all tables in schema public to anon, authenticated;
    grant insert, update, delete on all tables in schema public to authenticated;
    insert into auth.users (id, email) values ('${A}', 'a@test.dev'), ('${B}', 'b@test.dev');
    insert into public.anime (id, title) values (5114, 'Fullmetal Alchemist: Brotherhood'), (1535, 'Death Note');
  `);
});

test('signup trigger creates a profile', async () => {
  const { rows } = await as(null, 'select id from public.profiles order by id');
  assert.deepEqual(rows.map((r) => r.id), [A, B]);
});

test('anonymous visitors can read but not write', async () => {
  await as(A, `insert into public.logs (user_id, anime_id, rating, review) values ($1, 5114, 10, 'Perfect.')`, [A]);
  const { rows } = await as(null, 'select review from public.logs');
  assert.equal(rows[0].review, 'Perfect.');
  assert.ok(await blocked(null, `insert into public.logs (user_id, anime_id) values ($1, 5114)`, [A]));
  assert.ok(await blocked(null, `insert into public.anime (id, title) values (1, 'x')`));
});

test('users cannot write the shared anime cache', async () => {
  assert.ok(await blocked(A, `insert into public.anime (id, title) values (2, 'x')`));
  assert.ok(await blocked(A, `update public.anime set title = 'vandalised' where id = 5114`));
});

test('library: own rows only', async () => {
  await as(A, `insert into public.library (user_id, anime_id, status, rating) values ($1, 5114, 'completed', 9)`, [A]);
  assert.ok(await blocked(B, `insert into public.library (user_id, anime_id) values ($1, 1535)`, [A]));
  assert.ok(await blocked(B, `update public.library set rating = 1 where user_id = $1`, [A]));
  assert.ok(await blocked(B, `delete from public.library where user_id = $1`, [A]));
  const { rows } = await as(B, 'select rating from public.library where user_id = $1', [A]);
  assert.equal(rows[0].rating, 9, 'B can read A\'s library, unchanged');
});

test('reviews: B cannot edit, delete or forge A\'s review', async () => {
  assert.ok(await blocked(B, `update public.logs set review = 'hacked' where user_id = $1`, [A]));
  assert.ok(await blocked(B, `update public.logs set user_id = $2 where user_id = $1`, [A, B]));
  assert.ok(await blocked(B, `delete from public.logs where user_id = $1`, [A]));
  assert.ok(await blocked(B, `insert into public.logs (user_id, anime_id, review) values ($1, 5114, 'forged')`, [A]));
  const { rows } = await as(A, 'select count(*)::int n from public.logs where user_id = $1 and review = $2', [A, 'Perfect.']);
  assert.equal(rows[0].n, 1);
});

test('ratings are 1-10 (half stars)', async () => {
  assert.ok(await blocked(A, `insert into public.logs (user_id, anime_id, rating) values ($1, 5114, 11)`, [A]));
  assert.ok(await blocked(A, `insert into public.logs (user_id, anime_id, rating) values ($1, 5114, 0)`, [A]));
});

test('likes and follows: own rows only, no self-follow', async () => {
  const { rows: [log] } = await as(null, 'select id from public.logs where user_id = $1', [A]);
  await as(B, 'insert into public.review_likes (user_id, log_id) values ($1, $2)', [B, log.id]);
  assert.ok(await blocked(A, 'delete from public.review_likes where user_id = $1', [B]));
  assert.ok(await blocked(A, 'insert into public.review_likes (user_id, log_id) values ($1, $2)', [B, log.id]));
  await as(B, 'insert into public.follows (follower_id, followee_id) values ($1, $2)', [B, A]);
  assert.ok(await blocked(A, 'insert into public.follows (follower_id, followee_id) values ($1, $2)', [B, B]));
  assert.ok(await blocked(A, 'delete from public.follows where follower_id = $1', [B]));
  assert.ok(await blocked(A, 'insert into public.follows (follower_id, followee_id) values ($1, $1)', [A]));
});

test('comments: author or review owner can delete, nobody else', async () => {
  const C = '00000000-0000-4000-8000-00000000000c';
  await db.exec(`insert into auth.users (id, email) values ('${C}', 'c@test.dev')`);
  const { rows: [log] } = await as(null, 'select id from public.logs where user_id = $1', [A]);
  const ins = (u, body) => as(u, 'insert into public.review_comments (log_id, user_id, body) values ($1, $2, $3) returning id', [log.id, u, body]);
  const { rows: [c1] } = await ins(B, 'agreed');
  const { rows: [c2] } = await ins(B, 'second');
  assert.ok(await blocked(C, 'insert into public.review_comments (log_id, user_id, body) values ($1, $2, $3)', [log.id, B, 'impersonated']));
  assert.ok(await blocked(C, 'delete from public.review_comments where id = $1', [c1.id]), 'stranger cannot delete');
  assert.ok(await blocked(B, 'update public.review_comments set body = $2 where id = $1', [c1.id, 'edited']), 'no edits');
  assert.equal((await as(B, 'delete from public.review_comments where id = $1', [c1.id])).affectedRows, 1, 'author can delete');
  assert.equal((await as(A, 'delete from public.review_comments where id = $1', [c2.id])).affectedRows, 1, 'review owner can delete');
});

test('lists and list items: only the list owner can change them', async () => {
  const { rows: [list] } = await as(A, `insert into public.lists (user_id, title, ranked) values ($1, 'Top 2', true) returning id`, [A]);
  await as(A, 'insert into public.list_items (list_id, anime_id, position) values ($1, 5114, 1), ($1, 1535, 2)', [list.id]);
  // Reorder is a single-row write.
  assert.equal((await as(A, 'update public.list_items set position = 0.5 where list_id = $1 and anime_id = 1535', [list.id])).affectedRows, 1);
  const { rows } = await as(null, 'select anime_id from public.list_items where list_id = $1 order by position', [list.id]);
  assert.deepEqual(rows.map((r) => r.anime_id), [1535, 5114]);

  assert.ok(await blocked(B, 'insert into public.list_items (list_id, anime_id, position) values ($1, 5114, 3)', [list.id]));
  assert.ok(await blocked(B, 'update public.list_items set position = 9 where list_id = $1', [list.id]));
  assert.ok(await blocked(B, 'delete from public.list_items where list_id = $1', [list.id]));
  assert.ok(await blocked(B, `update public.lists set title = 'mine now' where id = $1`, [list.id]));
  assert.ok(await blocked(B, 'delete from public.lists where id = $1', [list.id]));
  assert.ok(await blocked(B, `insert into public.lists (user_id, title) values ($1, 'fake')`, [A]));
});

test('profiles: own profile only, at most 4 favourites', async () => {
  assert.ok(await blocked(B, `update public.profiles set bio = 'hacked' where id = $1`, [A]));
  assert.equal((await as(A, `update public.profiles set bio = 'hi', favorites = '{5114,1535}' where id = $1`, [A])).affectedRows, 1);
  assert.ok(await blocked(A, `update public.profiles set favorites = '{1,2,3,4,5}' where id = $1`, [A]));
});

test('advisor checks report nothing (tests/db/advisors.sql)', async () => {
  const sql = readFileSync('tests/db/advisors.sql', 'utf8').replace(/^set default_transaction_read_only.*$/m, '');
  const { rows } = await db.query(sql);
  assert.deepEqual(rows, []);
});
