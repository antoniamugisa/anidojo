'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useOptimistic, useState, useTransition } from 'react';
import { moveListItem, removeFromList, setListNote } from '@/lib/actions';
import type { List } from '@/lib/data';

type Item = List['items'][number];

// New position is the midpoint of the neighbours at the drop point,
// so a move writes one row (docs/experiments.md, experiment 3).
export function positionFor(items: Item[], from: number, to: number) {
  const rest = items.filter((_, i) => i !== from);
  const before = rest[to - 1]?.position;
  const after = rest[to]?.position;
  if (before === undefined) return (after ?? 1) - 1;
  if (after === undefined) return before + 1;
  return (before + after) / 2;
}

export default function ListEditor({ listId, ranked, initial }: { listId: string; ranked: boolean; initial: Item[] }) {
  const [items, setItems] = useOptimistic(initial);
  const [, start] = useTransition();
  const [drag, setDrag] = useState<number | null>(null);

  const move = (from: number, to: number) => {
    if (from === to || to < 0 || to >= items.length) return;
    const position = positionFor(items, from, to);
    const moved = { ...items[from], position };
    start(async () => {
      const next = items.filter((_, i) => i !== from);
      next.splice(to, 0, moved);
      setItems(next);
      await moveListItem(listId, moved.anime_id, position);
    });
  };

  return (
    <ol className="space-y-2">
      {items.map((it, i) => (
        <li
          key={it.anime_id}
          draggable
          onDragStart={() => setDrag(i)}
          onDragOver={(e) => e.preventDefault()}
          onDrop={() => { if (drag !== null) move(drag, i); setDrag(null); }}
          className={`flex items-center gap-3 rounded border border-line bg-panel p-2 ${drag === i ? 'opacity-40' : ''}`}
        >
          <span aria-hidden className="cursor-grab px-1 text-muted">⋮⋮</span>
          {ranked && <span className="display w-8 text-center text-2xl text-flame">{i + 1}</span>}
          <div className="relative aspect-[2/3] w-10 shrink-0 overflow-hidden rounded bg-raised">
            {it.anime.poster && <Image src={it.anime.poster} alt="" fill sizes="40px" className="object-cover" />}
          </div>
          <div className="min-w-0 flex-1">
            <Link href={`/anime/${it.anime_id}`} className="font-semibold hover:text-flame">{it.anime.title}</Link>
            <input
              aria-label={`Note for ${it.anime.title}`}
              defaultValue={it.note ?? ''}
              placeholder="Add a note…"
              maxLength={500}
              onBlur={(e) => e.target.value !== (it.note ?? '') && start(() => setListNote(listId, it.anime_id, e.target.value))}
              className="mt-1 border-transparent bg-transparent px-0 py-0.5 text-xs focus:border-line focus:px-2"
            />
          </div>
          <div className="flex flex-col text-muted">
            <button aria-label="Move up" disabled={i === 0} onClick={() => move(i, i - 1)} className="px-2 hover:text-cream disabled:opacity-20">▲</button>
            <button aria-label="Move down" disabled={i === items.length - 1} onClick={() => move(i, i + 1)} className="px-2 hover:text-cream disabled:opacity-20">▼</button>
          </div>
          <button aria-label={`Remove ${it.anime.title}`} onClick={() => start(async () => { setItems(items.filter((_, j) => j !== i)); await removeFromList(listId, it.anime_id); })} className="px-2 text-xl text-muted hover:text-flame">×</button>
        </li>
      ))}
    </ol>
  );
}
