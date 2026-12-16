# AniDojo

A diary for anime. Log what you watch, rate it in half stars, write reviews, make ranked lists, follow people and see what they're watching. Letterboxd, for anime.

**Live:** https://anidojo.vercel.app (press “Try the demo” to look around without an account)

## How it works

- **Next.js 16 App Router, server-first.** Every page is a Server Component. The only client components are the interactive bits: star rating, the log/review dialog, likes and the list reorderer (`src/components`).
- **Every write is a server action** (`src/lib/actions.ts`). No Supabase code ships to the browser, and forms work before JavaScript loads.
- **Anime data from AniList** (`src/lib/anilist.ts`), looked up by MyAnimeList id and kept in Next's data cache for a day: a cached lookup takes ~4 ms against ~300 ms uncached. Why AniList and not Jikan is in `docs/experiments.md`.
- **Supabase for people and their data** (`supabase/migrations`). Library, diary logs (a log with text is a review), likes, comments, follows and lists. Row level security: everyone can read, you can only write your own rows. List order is a fractional position, so a drag-and-drop move writes one row.

## Run it

```bash
npm install
cp .env.example .env.local   # fill in your Supabase project
npm run dev
```

Apply `supabase/migrations/*.sql` to your project in order, then `npm run seed` for demo members.

## Checks

| Command | What it proves |
|---|---|
| `npm run lint`, `npm run typecheck` | zero errors |
| `npm run test:db` | row level security, run against the real migrations in PGlite with two users, plus the Supabase advisor checks |
| `npm run test:e2e` | the whole loop in a browser: search, rate, log, review, list, diary, then a second member likes and comments |

CI runs lint, types, DB tests and a build on every pull request, and the end-to-end test against each Vercel deployment.

`docs/baseline.md` and `docs/results.md` have the before and after numbers for the rebuild.
