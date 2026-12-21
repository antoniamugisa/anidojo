import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { getAnime } from '@/lib/anilist';
import { animeReviews, animeStats, libraryEntry, lists } from '@/lib/data';
import { db, getViewer } from '@/lib/supabase';
import ActionPanel from '@/components/ActionPanel';
import Poster, { PosterGrid } from '@/components/Poster';
import ReviewCard from '@/components/ReviewCard';

type Props = { params: Promise<{ id: string }> };

const load = async (params: Props['params']) => {
  const id = Number((await params).id);
  return Number.isInteger(id) && id > 0 ? getAnime(id) : null;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const a = await load(params);
  return a ? { title: a.title, description: a.synopsis.slice(0, 160), openGraph: { images: a.poster ? [a.poster] : [] } } : {};
}

export default async function AnimePage({ params }: Props) {
  const a = await load(params);
  if (!a) notFound();
  const meta = [a.format, a.season && a.year ? `${a.season} ${a.year}` : a.year, a.episodes && `${a.episodes} episodes`, a.studio].filter(Boolean);

  return (
    <>
      <div className="relative h-56 overflow-hidden sm:h-80" style={{ background: a.color ?? undefined }}>
        {a.banner && <Image src={a.banner} alt="" fill unoptimized priority sizes="100vw" className="object-cover opacity-45 saturate-[.8]" />}
        <div className="absolute inset-0 bg-gradient-to-b from-transparent via-ink/40 to-ink" />
      </div>

      {/* Phones: poster, title, your panel, then the synopsis. Wider: poster | title + synopsis | panel. */}
      <div className="relative mx-auto -mt-32 grid max-w-6xl gap-x-8 gap-y-6 px-4 [grid-template-areas:'poster''head''panel''body'] sm:-mt-44 sm:px-6 md:grid-cols-[200px_1fr] md:grid-rows-[auto_1fr] md:[grid-template-areas:'poster_head''poster_body''panel_panel'] lg:grid-cols-[230px_1fr_260px] lg:[grid-template-areas:'poster_head_panel''poster_body_panel']">
        <div className="w-36 [grid-area:poster] sm:w-48 md:w-full">
          <Poster anime={a} priority sizes="(min-width: 768px) 230px, 192px" />
        </div>

        <div className="[grid-area:head] md:pt-28">
          <h1 className="display text-5xl sm:text-7xl">{a.title}</h1>
          <p className="mt-3 text-sm text-muted">{meta.join(' · ')}</p>
          <ul className="mt-3 flex flex-wrap gap-2">
            {a.genres.map((g) => <li key={g} className="rounded-full border border-line px-2.5 py-0.5 text-[11px] uppercase tracking-[0.1em] text-muted">{g}</li>)}
          </ul>
        </div>

        <div className="[grid-area:body]">
          <p className="max-w-2xl whitespace-pre-line leading-relaxed text-soft">{a.synopsis}</p>
          {a.trailer && (
            <a href={`https://www.youtube.com/watch?v=${a.trailer}`} className="mt-4 inline-block text-xs uppercase tracking-[0.14em] text-flame hover:underline">▶ Watch trailer</a>
          )}
        </div>

        <div className="[grid-area:panel] lg:pt-28">
          <Suspense fallback={<div className="h-80 animate-pulse rounded border border-line bg-panel" />}>
            <Panel anime={a} />
          </Suspense>
        </div>
      </div>

      <div className="mx-auto mt-14 max-w-6xl space-y-14 px-4 sm:px-6 lg:pl-[calc(230px+3.5rem)]">
        <section>
          <div className="section-title"><h2>Popular reviews</h2></div>
          <Suspense fallback={<p className="text-sm text-muted">Loading reviews…</p>}>
            <Reviews id={a.id} />
          </Suspense>
        </section>
        <Suspense>
          <ListsWith id={a.id} />
        </Suspense>
        {a.recommendations.length > 0 && (
          <section>
            <div className="section-title"><h2>If you liked this</h2></div>
            <PosterGrid items={a.recommendations.slice(0, 6)} cols="grid-cols-3 sm:grid-cols-6" />
          </section>
        )}
      </div>
    </>
  );
}

async function Panel({ anime }: { anime: NonNullable<Awaited<ReturnType<typeof getAnime>>> }) {
  const viewer = await getViewer();
  const [entry, stats, mine, me] = await Promise.all([
    viewer ? libraryEntry(viewer.id, anime.id) : null,
    animeStats(anime.id),
    viewer ? (await db()).from('lists').select('id, title').eq('user_id', viewer.id).order('updated_at', { ascending: false }) : null,
    viewer ? (await db()).from('profiles').select('favorites').eq('id', viewer.id).single() : null,
  ]);
  return (
    <ActionPanel
      anime={{ id: anime.id, title: anime.title, episodes: anime.episodes }}
      entry={entry}
      signedIn={!!viewer}
      favorite={!!me?.data?.favorites?.includes(anime.id)}
      lists={mine?.data ?? []}
      stats={stats}
    />
  );
}

async function Reviews({ id }: { id: number }) {
  const reviews = await animeReviews(id);
  if (!reviews.length) return <p className="text-sm text-muted">No reviews yet. Be the first.</p>;
  return <div>{reviews.map((r) => <ReviewCard key={r.id} log={r} />)}</div>;
}

async function ListsWith({ id }: { id: number }) {
  const found = await lists({ animeId: id, limit: 4 });
  if (!found.length) return null;
  return (
    <section>
      <div className="section-title"><h2>On these lists</h2></div>
      <ul className="grid gap-4 sm:grid-cols-2">
        {found.map((l) => (
          <li key={l.id}>
            <Link href={`/lists/${l.id}`} className="block rounded border border-line p-4 hover:border-flame">
              <p className="display text-xl">{l.title}</p>
              <p className="text-xs text-muted">by {l.profiles.display_name ?? l.profiles.username} · {l.items.length} anime · ♥ {l.likes}</p>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
