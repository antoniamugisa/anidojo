# Experiments

Every technical choice that a measurement could settle, with the numbers behind it. Scripts are in `tests/experiments/`.

## 1. Where anime data comes from: Jikan vs AniList

`node tests/experiments/source.mjs` requests 10 well-known shows by MyAnimeList id (2026-12-16, from a home connection in Canada). Jikan calls are spaced 400 ms apart to respect its 3 requests/second limit. The AniList query asks for everything the detail page needs, recommendations included.

| Source | Succeeded | Median | Max | Payload | Calls per detail page |
|---|---|---|---|---|---|
| Jikan `/anime/{id}/full` | **0 / 10** (connect timeout) | – | – | – | 2 (`/full` + `/recommendations`) |
| Jikan `/anime/{id}/recommendations` | **0 / 10** (connect timeout) | – | – | – | |
| AniList GraphQL (`idMal`) | **10 / 10** | **344 ms** | 738 ms | 4.2 KB | 1 |

A rerun from the same network gave the same result: the jikan.moe website loads, but `api.jikan.moe` never accepts a connection. It may be an outage or a block on this network. Either way it is the failure the old app showed: an anime page stuck on "Loading anime details…".

**Recommendation: AniList.** It answered every request, needs one request per page instead of two, and returns a banner, cover colour and trailer that Jikan does not. It accepts MyAnimeList ids (`idMal`), so URLs and stored data keep using MAL ids and v1 data carries over. Its limit is 90 requests/minute, which the server-side cache (experiment 2) keeps us far below.

## 2. Where the anime cache lives

Every page needs show metadata. The options were calling AniList on every request, caching it in a Supabase table, or using Next's data cache (`fetch(..., { next: { revalidate } })` in `src/lib/anilist.ts`). Measured through a temporary route that only calls `getAnime`, for 10 shows never requested before and then requested again (production build, localhost):

| Path | Median |
|---|---|
| AniList on every request (cold) | **294 ms** |
| Next data cache hit (warm) | **~4 ms** |
| Supabase cache table, one query | 350 ms from this machine (Supabase us-west-2); a few ms from Vercel `pdx1` |

**Recommendation: Next's data cache.** A hit costs about 4 ms and nothing else. A Supabase table would add a database round trip to every page view, and code to decide when rows go stale. Supabase does keep a small `anime` table, but only as a join target, so profiles, diaries and lists render posters without calling AniList (written by the server when someone logs a show).

## 3. How list order is stored

`node tests/experiments/order.mjs`: a 200-item list, 500 random drag-and-drop moves, in Postgres (PGlite). All three strategies end in an identical order.

| Strategy | Time | Rows written | Rows per move |
|---|---|---|---|
| Integer `position`, shift neighbours | 639 ms | 33,744 | 67.5 |
| **Fractional `position` (midpoint)** | 269 ms | 476 | **1** |
| `int[]` of ids on the list row | 80 ms | 476 | 1 (whole array rewritten) |

**Recommendation: fractional position.** A move is one single-row write, so it's cheap and safe to send on every drop. The array is faster, but it can't hold a note per item, can't be joined to find "lists that include this anime" without a special index, and needs the whole array resent on every move. Repeated moves into the same gap halve the gap each time. A float64 can take about 50 of those before needing to renumber, and renumbering is one `row_number()` update (in the script, never triggered over 500 random moves).

## 4. Server vs client rendering for the anime page

The real page (`src/app/anime/[id]/page.tsx`, a Server Component) against a temporary copy that fetches the same data in the browser after hydration (`tests/experiments/client-anime-page.tsx.txt`), same markup and images. Lighthouse 12, mobile, median of 3 runs each, production build, warm cache:

| Version | Score | LCP | CLS | TBT | Script |
|---|---|---|---|---|---|
| **Server-rendered** | 96 | **2.72 s** | **0** | 23 ms | 148 KB |
| Client-rendered | 95 | 2.88 s | 0.043 | 20 ms | 146 KB |

For both, the LCP element is the banner image. In the client version, most of its time is "load delay": the browser can't know about the image until JavaScript has fetched the data (1.8 s, against 0.5 s for the server page).

**Recommendation: server rendering.** It's at least as fast on every measure, has no layout shift, and puts the title, synopsis and Open Graph tags in the HTML, so shared links preview properly and the page reads without JavaScript. A third variant without the route's `loading.tsx` skeleton made no difference (LCP 2.86 s), so the skeleton stays for instant feedback when navigating.
