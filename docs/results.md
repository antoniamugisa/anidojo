# Results: before and after the rebuild

Before is `docs/baseline.md` (commit `6794e32`). After is the `rebuild` branch. Lighthouse figures are mobile, performance only, median of 3 runs, on a local production build (`next start`) so both sides are measured the same way. The deployed site is in the last table.

| Measure | Before | After |
|---|---|---|
| Lines of code (`cloc src`) | 12,003 in 39 files | **1,748 in 35 files** (−85%) |
| Runtime dependencies | 14 | **6** (next, react, react-dom, two Supabase packages, server-only) |
| Unused code (knip) | 9 files, 7 deps, 18 exports | **none** |
| `tsc --noEmit` | 22 errors | **0** |
| `eslint .` | 42 errors, 96 warnings | **0, 0** |
| `next build` | fails | **passes** |
| Pages rendered on the server | 0 of 14 | **all 11 pages** |
| Client JS on a page | 200–300 KB | **144–150 KB** |
| Lighthouse, home | 92 · LCP 3.1 s | **96 · LCP 2.7 s** |
| Lighthouse, anime page | 97 · LCP 2.7 s (measured a loading spinner; the show never loaded) | **96 · LCP 2.7 s** (the real page) |
| Lighthouse, profile | 74 · LCP 10.4 s | **95 · LCP 3.0 s** |
| Layout shift (CLS) | 0 | 0 |
| Supabase advisor checks (`tests/db/advisors.sql`) | 3 security, 27 performance | **0, 0** |
| Row level security tests | none | **11 passing** (`npm run test:db`) |
| End-to-end core loop | none | **2 passing** against the live site (`npm run test:e2e`) |
| Lists and votes stored in | localStorage (lost per device) | Supabase |
| Anime data source | Jikan, 0 of 20 requests succeeded on 2026-12-16 | AniList, 10/10, cached (`docs/experiments.md`) |

## Deployed (https://anidojo.vercel.app, Vercel `pdx1` next to Supabase `us-west-2`)

| Page | Score | LCP | CLS | TBT |
|---|---|---|---|---|
| Home | 99 | 2.1 s | 0 | 12 ms |
| Anime (`/anime/5114`) | 99 | 2.1 s | 0 | 18 ms |
| Profile (`/u/mika`) | 97 | 2.4 s | 0 | 19 ms |
