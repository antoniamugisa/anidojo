import Image from 'next/image';
import Link from 'next/link';
import type { List } from '@/lib/data';

// A list as a fanned stack of its first five posters, like a shelf.
export default function ListCard({ list }: { list: List }) {
  return (
    <Link href={`/lists/${list.id}`} className="group flex flex-col gap-4 rounded border border-line p-4 transition hover:border-flame sm:flex-row sm:items-center">
      <div className="flex shrink-0">
        {Array.from({ length: 5 }, (_, i) => {
          const a = list.items[i]?.anime;
          return (
            <div key={i} className="relative -mr-6 aspect-[2/3] w-16 overflow-hidden rounded border border-ink bg-raised shadow-lg last:mr-0" style={{ zIndex: 5 - i }}>
              {a?.poster && <Image src={a.poster} alt="" fill sizes="64px" className="object-cover" />}
            </div>
          );
        })}
      </div>
      <div className="min-w-0 sm:pl-6">
        <p className="display text-2xl group-hover:text-flame">{list.title}</p>
        <p className="text-xs text-muted">by {list.profiles.display_name ?? list.profiles.username} · {list.items.length} anime · ♥ {list.likes}</p>
        {list.description && <p className="mt-1 line-clamp-2 text-sm text-soft">{list.description}</p>}
      </div>
    </Link>
  );
}
