# Baseline: before the rebuild

Measured on 2026-12-16 at commit `6794e32` (main). Machine: local macOS, Node from the repo's lockfile, Next.js 16.0.0 (Turbopack).

## Size

| Measure | Value |
|---|---|
| Lines of code (`cloc src`, code only) | **12,003** (11,577 TypeScript, 426 CSS) across 39 files |
| Largest files | `anime/[id]/page.tsx` 1,711 · `my-lists/page.tsx` 1,240 · `search/page.tsx` 1,009 · `profile/page.tsx` 953 · `anime/[id]/review/page.tsx` 882 · `discover/page.tsx` 864 |
| Dependencies | 14 runtime, 12 dev |
| Unused (knip) | 9 files, 7 runtime deps (axios, class-variance-authority, clsx, react-hook-form, tailwind-merge, zod, zustand), 1 dev dep, 18 exports, 6 types |
| Client JS on disk (`.next/static/chunks`) | 1.7 MB raw, 453 KB gzipped |

knip's unused exports include every list, comment and vote query (`createCustomList`, `addAnimeToList`, `voteReview`, `createComment`, …). So the lists and votes UI never wrote to Supabase; it used localStorage.

## Correctness

| Check | Value |
|---|---|
| `tsc --noEmit` | **22 errors** |
| `eslint .` | **42 errors, 96 warnings** |
| `next build` | **Fails.** First on a type error (`helpful_votes` in `anime/[id]/review/page.tsx:221`). With type checks skipped, it then fails to prerender `/search` and `/signin` (`useSearchParams` without a Suspense boundary). |
| Middleware | Two copies: `middleware.ts` (root) and `src/proxy.ts`. Next 16 uses `proxy`. |
| localStorage | 29 uses in 6 files (search, discover, settings, GlobalSearch, ThemeContext, migration) |

## Route table

These numbers come from a build with the three failures above patched temporarily and not committed. Next 16 no longer prints per-route sizes.

| Route | Render | Notes |
|---|---|---|
| `/` | Static | Only redirects to `/auth` |
| `/anime/[id]` | Dynamic shell, **client component** | Fetches Jikan in the browser after hydration |
| `/anime/[id]/review` | Dynamic shell, client component | |
| `/auth`, `/browse`, `/dashboard`, `/discover`, `/my-lists`, `/my-reviews`, `/profile`, `/search`, `/settings`, `/signin`, `/signup`, `/upcoming` | Static shell, **client component** | All data is fetched in the browser |

13 of 14 pages start with `'use client'`, and no page fetches data on the server.

## Lighthouse

Mobile preset, Lighthouse 12, performance category only. Run against `next start` on localhost with a placeholder Supabase URL, so signed-in data is empty.

| Page | Score | LCP | CLS | TBT | Script transfer | What LCP measured |
|---|---|---|---|---|---|---|
| `/` → `/auth` | 92 | 3.1 s | 0 | 160 ms | 200 KB | Logo image |
| `/anime/5114` | 97 | 2.7 s | 0 | 30 ms | 204 KB | The "Loading anime details…" text. The real content was still not shown 4 s later. |
| `/profile` | 74 | **10.4 s** | 0 | 90 ms | 300 KB | Bio paragraph |

The anime page's high score is misleading: it measures a loading spinner, not the page.

## Supabase

**No live AniDojo project is reachable.** Both Supabase connections and the Supabase CLI see only the Compass Visas organisation, and there is no AniDojo project on Vercel. The only schema source is `supabase/migrations/001_initial_schema.sql`, so advisors could not be run.

Problems in that file:

- `anime_entries` can only be read by its owner, so another user's profile, diary or ratings can never be shown.
- `custom_list_entries` has no position column and no update policy, so list order can't be stored or changed.
- `helpful_votes` and comment counts are stored as counters that the app writes itself, so they can drift out of sync with the votes.
- The `handle_new_user` trigger function is `SECURITY DEFINER` and doesn't set `search_path`. The advisor would flag this.
- No unique constraint on (user, anime) for reviews. Indexes on `status` columns are rarely selective.

## Current look (what to keep)

Near-black background (`bg-ink`) with cream text, a flame wordmark logo, a red primary accent, Bebas Neue uppercase display type and DM Sans body. Left sidebar navigation on desktop. The dashboard advertises an "AI Recommender" and "AI powered" recommendations; no AI code exists.
