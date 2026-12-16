import Image from 'next/image';
import Link from 'next/link';

type A = { id: number; title: string; poster: string | null };

export default function Poster({ anime, sizes = '(min-width: 1024px) 180px, 30vw', priority, children }: { anime: A; sizes?: string; priority?: boolean; children?: React.ReactNode }) {
  return (
    <Link href={`/anime/${anime.id}`} className="group block" title={anime.title} aria-label={anime.title}>
      <div className="relative aspect-[2/3] overflow-hidden rounded border border-white/10 bg-raised transition group-hover:border-flame">
        {anime.poster ? (
          <Image src={anime.poster} alt="" fill sizes={sizes} priority={priority} className="object-cover" />
        ) : (
          <span className="display absolute inset-0 grid place-items-center p-2 text-center text-lg text-muted">{anime.title}</span>
        )}
      </div>
      {children}
    </Link>
  );
}

// Every grid shows the title under the poster; `label` adds a line below it (a rating, a username).
export function PosterGrid({ items, cols = 'grid-cols-3 sm:grid-cols-4 lg:grid-cols-6', label }: { items: A[]; cols?: string; label?: (a: A) => React.ReactNode }) {
  return (
    <ul className={`grid gap-x-3 gap-y-5 ${cols}`}>
      {items.map((a, i) => (
        <li key={a.id}>
          <Poster anime={a} priority={i < 6}>
            <p className="mt-2 line-clamp-2 text-xs leading-snug text-soft group-hover:text-cream">{a.title}</p>
            {label?.(a)}
          </Poster>
        </li>
      ))}
    </ul>
  );
}
