import 'server-only';

// AniList GraphQL, looked up by MyAnimeList id. Responses go through Next's
// data cache, so a show is fetched at most once a day per server, well under
// AniList's 90 requests/minute. See docs/experiments.md for why AniList.

export type Anime = {
  id: number; // MyAnimeList id
  title: string;
  poster: string | null;
  banner: string | null;
  color: string | null;
  year: number | null;
  episodes: number | null;
  format: string | null;
};

export type AnimeDetail = Anime & {
  season: string | null;
  status: string | null;
  studio: string | null;
  genres: string[];
  synopsis: string;
  score: number | null; // AniList average, 0-100
  trailer: string | null; // YouTube id
  recommendations: Anime[];
};

const CARD = `idMal title { english romaji } coverImage { extraLarge color } bannerImage seasonYear episodes format`;

type RawCard = {
  idMal: number | null;
  title: { english: string | null; romaji: string };
  coverImage: { extraLarge: string | null; color: string | null };
  bannerImage: string | null;
  seasonYear: number | null;
  episodes: number | null;
  format: string | null;
};

const FORMATS: Record<string, string> = { TV: 'TV', TV_SHORT: 'TV short', MOVIE: 'Movie', SPECIAL: 'Special', OVA: 'OVA', ONA: 'ONA', MUSIC: 'Music' };

function card(m: RawCard): Anime {
  return {
    id: m.idMal!,
    title: m.title.english || m.title.romaji,
    poster: m.coverImage.extraLarge,
    banner: m.bannerImage,
    color: m.coverImage.color,
    year: m.seasonYear,
    episodes: m.episodes,
    format: m.format ? FORMATS[m.format] ?? m.format : null,
  };
}

const cards = (list: RawCard[]) => list.filter((m) => m.idMal).map(card);

async function gql<T>(query: string, variables: Record<string, unknown>, revalidate: number, attempt = 0): Promise<T> {
  const res = await fetch('https://graphql.anilist.co', {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({ query, variables }),
    next: { revalidate },
    signal: AbortSignal.timeout(8000),
  });
  if (res.status === 429 && attempt < 2) {
    const wait = Math.min(Number(res.headers.get('retry-after')) || 2, 10);
    await new Promise((r) => setTimeout(r, wait * 1000));
    return gql(query, variables, revalidate, attempt + 1);
  }
  const json = await res.json();
  if (json.errors?.length) {
    if (json.errors[0].status === 404) return { Media: null } as T;
    throw new Error(`AniList: ${json.errors[0].message}`);
  }
  return json.data;
}

const DAY = 86400;

export async function getAnime(id: number): Promise<AnimeDetail | null> {
  const { Media: m } = await gql<{ Media: (RawCard & {
    season: string | null; status: string | null; genres: string[]; description: string | null; averageScore: number | null;
    studios: { nodes: { name: string }[] }; trailer: { id: string; site: string } | null;
    recommendations: { nodes: { mediaRecommendation: RawCard | null }[] };
  }) | null }>(
    `query($id:Int){Media(idMal:$id,type:ANIME){${CARD} season status genres description(asHtml:false) averageScore
      studios(isMain:true){nodes{name}} trailer{id site}
      recommendations(sort:RATING_DESC,perPage:12){nodes{mediaRecommendation{${CARD}}}}}}`,
    { id },
    DAY,
  );
  if (!m?.idMal) return null;
  return {
    ...card(m),
    season: m.season ? m.season[0] + m.season.slice(1).toLowerCase() : null,
    status: m.status?.replaceAll('_', ' ').toLowerCase() ?? null,
    studio: m.studios.nodes[0]?.name ?? null,
    genres: m.genres,
    synopsis: (m.description ?? '').replace(/<br\s*\/?>/g, '\n').replace(/<[^>]+>/g, '').replace(/\n{3,}/g, '\n\n').trim(),
    score: m.averageScore,
    trailer: m.trailer?.site === 'youtube' ? m.trailer.id : null,
    recommendations: cards(m.recommendations.nodes.map((n) => n.mediaRecommendation).filter((r): r is RawCard => !!r)),
  };
}

export const SORTS = {
  trending: { label: 'Trending', args: 'sort:TRENDING_DESC' },
  season: { label: 'This season', args: 'sort:POPULARITY_DESC,status:RELEASING' },
  top: { label: 'Top rated', args: 'sort:SCORE_DESC' },
  upcoming: { label: 'Upcoming', args: 'sort:POPULARITY_DESC,status:NOT_YET_RELEASED' },
} as const;
export type Sort = keyof typeof SORTS;

export async function browse(sort: Sort, page = 1, perPage = 30) {
  const { Page } = await gql<{ Page: { pageInfo: { hasNextPage: boolean }; media: RawCard[] } }>(
    `query($page:Int,$per:Int){Page(page:$page,perPage:$per){pageInfo{hasNextPage}media(type:ANIME,isAdult:false,${SORTS[sort].args}){${CARD}}}}`,
    { page, per: perPage },
    sort === 'top' ? DAY : 3600,
  );
  return { items: cards(Page.media), hasNext: Page.pageInfo.hasNextPage };
}

export async function search(q: string, page = 1) {
  const { Page } = await gql<{ Page: { pageInfo: { hasNextPage: boolean }; media: RawCard[] } }>(
    `query($q:String,$page:Int){Page(page:$page,perPage:30){pageInfo{hasNextPage}media(search:$q,type:ANIME,isAdult:false,sort:SEARCH_MATCH){${CARD}}}}`,
    { q, page },
    3600,
  );
  return { items: cards(Page.media), hasNext: Page.pageInfo.hasNextPage };
}

// Up to 50 shows in one request, uncached. Used by the daily cover refresh.
export async function getCards(ids: number[]) {
  const { Page } = await gql<{ Page: { media: RawCard[] } }>(
    `query($ids:[Int]){Page(perPage:50){media(idMal_in:$ids,type:ANIME){${CARD}}}}`,
    { ids: ids.slice(0, 50) },
    0,
  );
  return cards(Page.media);
}
