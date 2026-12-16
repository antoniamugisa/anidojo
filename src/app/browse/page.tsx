import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { browse, search, SORTS, type Sort } from '@/lib/anilist';
import { PosterGrid } from '@/components/Poster';
import { GridSkeleton } from '@/components/Skeleton';

export const metadata: Metadata = { title: 'Browse' };

type Props = { searchParams: Promise<{ q?: string; sort?: string; page?: string }> };

export default async function Browse({ searchParams }: Props) {
  const { q, sort: s, page: p } = await searchParams;
  const sort: Sort = s && s in SORTS ? (s as Sort) : 'trending';
  const page = Math.max(1, Number(p) || 1);
  return (
    <div className="mx-auto max-w-6xl px-4 pt-10 sm:px-6">
      <h1 className="display text-5xl">{q ? `Results for “${q}”` : 'Browse'}</h1>
      {!q && (
        <nav className="mt-4 flex flex-wrap gap-2">
          {(Object.keys(SORTS) as Sort[]).map((k) => (
            <Link key={k} href={`/browse?sort=${k}`} aria-current={k === sort ? 'page' : undefined}
              className={`rounded-full border px-3 py-1 text-xs uppercase tracking-[0.12em] ${k === sort ? 'border-flame text-flame' : 'border-line text-muted hover:text-cream'}`}>
              {SORTS[k].label}
            </Link>
          ))}
        </nav>
      )}
      <div className="mt-8">
        <Suspense key={`${q}-${sort}-${page}`} fallback={<GridSkeleton n={18} />}>
          <Results q={q} sort={sort} page={page} />
        </Suspense>
      </div>
    </div>
  );
}

async function Results({ q, sort, page }: { q?: string; sort: Sort; page: number }) {
  const { items, hasNext } = q ? await search(q, page) : await browse(sort, page);
  if (!items.length) return <p className="text-muted">Nothing found.</p>;
  const href = (n: number) => `/browse?${new URLSearchParams({ ...(q ? { q } : { sort }), page: String(n) })}`;
  return (
    <>
      <PosterGrid items={items} label={(a) => <p className="mt-1 truncate text-xs text-muted">{a.title}</p>} />
      <nav className="mt-8 flex justify-between text-xs uppercase tracking-[0.14em]">
        {page > 1 ? <Link href={href(page - 1)} className="hover:text-flame">← Previous</Link> : <span />}
        {hasNext && <Link href={href(page + 1)} className="hover:text-flame">Next →</Link>}
      </nav>
    </>
  );
}
