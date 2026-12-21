import Image from 'next/image';
import Link from 'next/link';
import { Suspense } from 'react';
import { browse } from '@/lib/anilist';
import { feed, recentReviews } from '@/lib/data';
import { getViewer } from '@/lib/supabase';
import { signInDemo } from '@/lib/actions';
import { PosterGrid } from '@/components/Poster';
import ReviewCard from '@/components/ReviewCard';
import { GridSkeleton } from '@/components/Skeleton';
import HeroMontage from '@/components/HeroMontage';

export default async function Home() {
  const viewer = await getViewer();
  return (
    <>
      {!viewer && (
        <header className="relative isolate overflow-hidden px-4 pt-24 pb-28 text-center">
          <Suspense fallback={null}>
          <HeroMontage />
        </Suspense>
          <Image src="/logo.webp" alt="AniDojo" unoptimized width={300} height={168} priority className="mx-auto" />
          <h1 className="display mt-4 text-4xl sm:text-5xl">What anime do you want to watch?</h1>
          <p className="mx-auto mt-3 max-w-md text-soft">Keep a diary of everything you watch. Rate it, review it, make lists, and follow friends to see what they think.</p>
          <div className="mt-6 flex justify-center gap-3">
            <Link href="/signin?mode=signup" className="btn">Create account</Link>
            <form action={signInDemo}><button className="btn-ghost">Try the demo</button></form>
          </div>
          <Link href="/browse" className="mt-4 inline-block text-xs uppercase tracking-[0.14em] text-muted hover:text-cream">or just browse →</Link>
        </header>
      )}
      <div className="mx-auto max-w-6xl space-y-14 px-4 pt-10 sm:px-6">
        {viewer && (
          <header>
            <p className="eyebrow">Welcome back</p>
            <h1 className="display text-5xl">{viewer.display_name ?? viewer.username}</h1>
          </header>
        )}

        {viewer && (
          <Suspense fallback={null}>
            <Feed id={viewer.id} />
          </Suspense>
        )}

        <section>
          <div className="section-title"><h2>Trending this week</h2><Link href="/browse" className="eyebrow hover:text-cream">More</Link></div>
          <Suspense fallback={<GridSkeleton />}>
            <Trending />
          </Suspense>
        </section>

        <section>
          <div className="section-title"><h2>New reviews</h2></div>
          <Suspense fallback={<p className="text-sm text-muted">Loading…</p>}>
            <Recent />
          </Suspense>
        </section>
      </div>
    </>
  );
}

async function Feed({ id }: { id: string }) {
  const seen = new Set<number>();
  const items = (await feed(id)).filter((l) => !seen.has(l.anime.id) && seen.add(l.anime.id));
  return (
    <section>
      <div className="section-title"><h2>From people you follow</h2></div>
      {items.length ? (
        <PosterGrid
          items={items.slice(0, 12).map((l) => l.anime)}
          label={(a) => {
            const l = items.find((x) => x.anime.id === a.id)!;
            return <p className="truncate text-xs text-muted">{l.profiles.display_name ?? l.profiles.username}</p>;
          }}
        />
      ) : (
        <p className="text-sm text-muted">Follow people from their profiles or reviews and their latest logs show up here.</p>
      )}
    </section>
  );
}

async function Trending() {
  const { items } = await browse('trending', 1, 12);
  return <PosterGrid items={items} />;
}

async function Recent() {
  const reviews = await recentReviews(6);
  if (!reviews.length) return <p className="text-sm text-muted">No reviews yet.</p>;
  return <div>{reviews.map((r) => <ReviewCard key={r.id} log={r} showAnime />)}</div>;
}
