import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { diary, library, lists, profile, userReviews } from '@/lib/data';
import { getViewer } from '@/lib/supabase';
import { follow } from '@/lib/actions';
import { day, stars } from '@/lib/format';
import Avatar from '@/components/Avatar';
import Poster, { PosterGrid } from '@/components/Poster';
import ReviewCard from '@/components/ReviewCard';
import ListCard from '@/components/ListCard';
import { GridSkeleton } from '@/components/Skeleton';

const TABS = { profile: 'Profile', diary: 'Diary', reviews: 'Reviews', watchlist: 'Watchlist', lists: 'Lists' } as const;
type Tab = keyof typeof TABS;
type Props = { params: Promise<{ username: string }>; searchParams: Promise<{ tab?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: (await params).username };
}

export default async function Profile({ params, searchParams }: Props) {
  const [{ username }, { tab: t }, viewer] = await Promise.all([params, searchParams, getViewer()]);
  const p = await profile(username, viewer?.id);
  if (!p) notFound();
  const tab: Tab = t && t in TABS ? (t as Tab) : 'profile';
  const mine = viewer?.id === p.id;

  return (
    <div className="mx-auto max-w-6xl px-4 pt-10 sm:px-6">
      <header className="flex flex-wrap items-center gap-5">
        <Avatar person={p} size={84} />
        <div className="flex-1">
          <h1 className="display text-5xl">{p.display_name ?? p.username}</h1>
          <p className="text-sm text-muted">@{p.username}</p>
          {p.bio && <p className="mt-2 max-w-xl text-sm text-soft">{p.bio}</p>}
        </div>
        <dl className="grid w-full grid-cols-4 text-center sm:flex sm:w-auto sm:gap-6">
          {([['Watched', p.stats.completed], ['This year', p.stats.thisYear], ['Following', p.stats.following], ['Followers', p.stats.followers]] as const).map(([k, v]) => (
            <div key={k}><dd className="display text-3xl">{v}</dd><dt className="eyebrow whitespace-nowrap max-sm:text-[10px] max-sm:tracking-[0.06em]">{k}</dt></div>
          ))}
        </dl>
        {mine ? (
          <Link href="/settings" className="btn-ghost">Edit profile</Link>
        ) : viewer ? (
          <form action={follow.bind(null, p.id, p.username, !p.isFollowing)}>
            <button className={p.isFollowing ? 'btn-ghost' : 'btn'}>{p.isFollowing ? 'Following' : 'Follow'}</button>
          </form>
        ) : null}
      </header>

      <nav className="mt-8 flex gap-5 overflow-x-auto border-b border-line text-xs uppercase tracking-[0.1em] [scrollbar-width:none] sm:gap-6 sm:tracking-[0.14em]">
        {(Object.keys(TABS) as Tab[]).map((k) => (
          <Link key={k} href={`/u/${p.username}${k === 'profile' ? '' : `?tab=${k}`}`} aria-current={k === tab ? 'page' : undefined}
            className={`-mb-px shrink-0 border-b-2 py-3 ${k === tab ? 'border-flame text-cream' : 'border-transparent text-muted hover:text-cream'}`}>
            {TABS[k]}
          </Link>
        ))}
      </nav>

      <div className="mt-8">
        <Suspense key={tab} fallback={<GridSkeleton n={6} />}>
          {tab === 'profile' && <Overview id={p.id} favorites={p.favoriteAnime} username={p.username} />}
          {tab === 'diary' && <Diary id={p.id} />}
          {tab === 'reviews' && <Reviews id={p.id} />}
          {tab === 'watchlist' && <Watchlist id={p.id} />}
          {tab === 'lists' && <Lists id={p.id} mine={mine} />}
        </Suspense>
      </div>
    </div>
  );
}

async function Overview({ id, favorites, username }: { id: string; favorites: { id: number; title: string; poster: string | null }[]; username: string }) {
  const [recent, reviews] = await Promise.all([diary(id, 6), userReviews(id)]);
  return (
    <div className="space-y-12">
      <section>
        <div className="section-title"><h2>Favourites</h2></div>
        {favorites.length ? <PosterGrid items={favorites} cols="grid-cols-4 max-w-2xl" /> : <p className="text-sm text-muted">Nothing pinned yet. Pin shows from their page.</p>}
      </section>
      <section>
        <div className="section-title"><h2>Recent activity</h2><Link href={`/u/${username}?tab=diary`} className="eyebrow hover:text-cream">All</Link></div>
        {recent.length ? (
          <PosterGrid items={recent.map((l) => l.anime).filter((a, i, all) => all.findIndex((b) => b.id === a.id) === i)}
            label={(a) => <p className="text-xs tracking-widest text-flame">{stars(recent.find((l) => l.anime.id === a.id)?.rating)}</p>} />
        ) : <p className="text-sm text-muted">Nothing logged yet.</p>}
      </section>
      <section>
        <div className="section-title"><h2>Recent reviews</h2></div>
        {reviews.length ? reviews.slice(0, 3).map((r) => <ReviewCard key={r.id} log={r} showAnime />) : <p className="text-sm text-muted">No reviews yet.</p>}
      </section>
    </div>
  );
}

async function Diary({ id }: { id: string }) {
  const entries = await diary(id);
  if (!entries.length) return <p className="text-sm text-muted">The diary is empty.</p>;
  const months = Map.groupBy(entries, (e) => e.watched_on.slice(0, 7));
  return (
    <div className="space-y-8">
      {[...months].map(([month, rows]) => (
        <section key={month}>
          <h2 className="display mb-2 text-2xl text-flame">{day(month + '-01', { month: 'long', year: 'numeric' })}</h2>
          <table className="w-full table-fixed text-sm">
            <tbody>
              {rows.map((e) => (
                <tr key={e.id} className="border-t border-line">
                  <td className="display w-9 py-2 text-2xl text-muted sm:w-12">{Number(e.watched_on.slice(8))}</td>
                  <td className="w-10 py-2 sm:w-12"><div className="w-8"><Poster anime={e.anime} sizes="32px" /></div></td>
                  <td className="py-2 pl-3">
                    <p className="truncate"><Link href={`/anime/${e.anime.id}`} className="font-semibold hover:text-flame">{e.anime.title}</Link> <span className="text-muted">{e.anime.year}</span></p>
                    <p className="text-xs tracking-widest text-flame sm:hidden">{stars(e.rating)}</p>
                  </td>
                  <td className="hidden w-28 py-2 tracking-widest text-flame sm:table-cell">{stars(e.rating)}</td>
                  <td className="w-16 py-2 text-right text-xs text-muted sm:w-20">
                    {e.rewatch && <span title="Rewatch">↻ </span>}
                    {e.review && <Link href={`/review/${e.id}`} className="hover:text-cream">Review</Link>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ))}
    </div>
  );
}

async function Reviews({ id }: { id: string }) {
  const reviews = await userReviews(id);
  return reviews.length ? <div>{reviews.map((r) => <ReviewCard key={r.id} log={r} showAnime />)}</div> : <p className="text-sm text-muted">No reviews yet.</p>;
}

async function Watchlist({ id }: { id: string }) {
  const items = await library(id, 'plan');
  return items.length ? <PosterGrid items={items.map((i) => i.anime)} /> : <p className="text-sm text-muted">The watchlist is empty.</p>;
}

async function Lists({ id, mine }: { id: string; mine: boolean }) {
  const found = await lists({ userId: id });
  return (
    <div className="space-y-4">
      {mine && <Link href="/lists/new" className="btn">New list</Link>}
      {found.length ? found.map((l) => <ListCard key={l.id} list={l} />) : <p className="text-sm text-muted">No lists yet.</p>}
    </div>
  );
}
