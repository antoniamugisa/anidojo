'use client';

import Link from 'next/link';
import { useOptimistic, useRef, useState, useTransition } from 'react';
import { addToList, quickSet, removeFromLibrary, saveLog, toggleFavorite } from '@/lib/actions';
import type { LibraryEntry } from '@/lib/data';
import Form, { Submit } from './Form';
import StarInput from './StarInput';

type Props = {
  anime: { id: number; title: string; episodes: number | null };
  entry: LibraryEntry | null;
  signedIn: boolean;
  favorite: boolean;
  lists: { id: string; title: string }[];
  stats: { watched: number; likes: number; avg_stars: number | null; ratings: number };
};

export default function ActionPanel({ anime, entry, signedIn, favorite, lists, stats }: Props) {
  const [state, set] = useOptimistic(entry);
  const [, start] = useTransition();
  const log = useRef<HTMLDialogElement>(null);
  const [listOpen, setListOpen] = useState(false);
  const [added, setAdded] = useState<string | null>(null);
  const saveRating = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [rating, setRating] = useState(entry?.rating ?? 0);

  if (!signedIn) {
    return (
      <aside className="space-y-3 rounded border border-line bg-panel p-5 text-center">
        <Link href={`/signin?next=/anime/${anime.id}`} className="btn w-full">Sign in to log, rate or review</Link>
        <Stats stats={stats} />
      </aside>
    );
  }

  const update = (patch: Partial<LibraryEntry>) =>
    start(async () => {
      set({ status: 'completed', episodes_watched: 0, rating: null, liked: false, ...state, ...patch });
      await quickSet(anime.id, patch);
    });

  const watched = state?.status === 'completed';
  const toggleCls = (on: boolean) => `flex flex-col items-center gap-1 rounded py-2 text-[11px] uppercase tracking-[0.12em] transition ${on ? 'text-flame' : 'text-muted hover:text-cream'}`;

  return (
    <aside className="space-y-4 rounded border border-line bg-panel p-5">
      <div className="grid grid-cols-3 gap-1">
        <button className={toggleCls(watched)} aria-pressed={watched} onClick={() => (watched ? start(async () => { set(null); await removeFromLibrary(anime.id); }) : update({ status: 'completed' }))}>
          <span className="text-2xl" aria-hidden>◉</span>Watched
        </button>
        <button className={toggleCls(!!state?.liked)} aria-pressed={!!state?.liked} onClick={() => update({ liked: !state?.liked })}>
          <span className="text-2xl" aria-hidden>{state?.liked ? '♥' : '♡'}</span>Like
        </button>
        <button className={toggleCls(state?.status === 'plan')} aria-pressed={state?.status === 'plan'} onClick={() => (state?.status === 'plan' ? start(async () => { set(null); await removeFromLibrary(anime.id); }) : update({ status: 'plan' }))}>
          <span className="text-2xl" aria-hidden>＋</span>Watchlist
        </button>
      </div>

      <div className="flex flex-col items-center gap-1 border-y border-line py-3">
        <span className="eyebrow">{rating ? 'Rated' : 'Rate'}</span>
        <StarInput
          value={entry?.rating ?? 0}
          onChange={(r) => {
            setRating(r);
            // Save once the rating settles, not on every arrow key or click.
            clearTimeout(saveRating.current);
            saveRating.current = setTimeout(() => update({ rating: r || null }), 500);
          }}
        />
      </div>

      <button className="btn w-full" onClick={() => log.current?.showModal()}>Log or review</button>

      <div className="relative">
        <button className="btn-ghost w-full" aria-expanded={listOpen} onClick={() => setListOpen(!listOpen)}>
          {added ? `Added to ${added}` : 'Add to list'}
        </button>
        {listOpen && (
          <ul className="absolute inset-x-0 z-20 mt-1 max-h-64 overflow-auto rounded border border-line bg-raised py-1 text-sm shadow-2xl">
            {lists.map((l) => (
              <li key={l.id}>
                <button
                  className="w-full px-3 py-2 text-left hover:bg-panel"
                  onClick={() => start(async () => { setListOpen(false); setAdded(l.title); await addToList(l.id, anime.id); })}
                >
                  {l.title}
                </button>
              </li>
            ))}
            <li><Link href={`/lists/new?anime=${anime.id}`} className="block px-3 py-2 text-flame hover:bg-panel">New list…</Link></li>
          </ul>
        )}
      </div>

      <button className="w-full text-xs uppercase tracking-[0.12em] text-muted hover:text-cream" onClick={() => start(() => toggleFavorite(anime.id))}>
        {favorite ? '★ Pinned to your profile' : '☆ Pin to your profile'}
      </button>

      <Stats stats={stats} />

      <dialog ref={log} className="m-auto w-[min(92vw,34rem)] rounded border border-line bg-panel p-0 text-cream backdrop:bg-black/70">
        <Form action={saveLog} onDone={() => log.current?.close()} className="space-y-4 p-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="eyebrow">I watched…</p>
              <h2 className="display text-3xl">{anime.title}</h2>
            </div>
            <button type="button" aria-label="Close" className="text-2xl text-muted hover:text-cream" onClick={() => log.current?.close()}>×</button>
          </div>
          <input type="hidden" name="anime_id" value={anime.id} />
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label htmlFor="status">Status</label>
              <select id="status" name="status" defaultValue={state?.status === 'plan' || !state ? 'completed' : state.status}>
                <option value="completed">Watched</option>
                <option value="watching">Watching</option>
                <option value="on_hold">On hold</option>
                <option value="dropped">Dropped</option>
              </select>
            </div>
            <div className="space-y-1">
              <label htmlFor="watched_on">Date</label>
              <input id="watched_on" name="watched_on" type="date" defaultValue={new Date().toISOString().slice(0, 10)} />
            </div>
            <div className="space-y-1">
              <label htmlFor="episodes">Episodes{anime.episodes ? ` / ${anime.episodes}` : ''}</label>
              <input id="episodes" name="episodes" type="number" min={0} max={anime.episodes ?? 9999} defaultValue={state?.episodes_watched || anime.episodes || ''} />
            </div>
            <div className="space-y-1">
              <span className="block text-xs uppercase tracking-[0.12em] text-muted">Rating</span>
              <StarInput key={rating} name="rating" value={rating} size={24} />
            </div>
          </div>
          <div className="space-y-1">
            <label htmlFor="review">Review</label>
            <textarea id="review" name="review" rows={6} maxLength={20000} placeholder="Add a review…" />
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <label className="flex items-center gap-2 normal-case tracking-normal"><input type="checkbox" name="rewatch" /> Rewatch</label>
            <label className="flex items-center gap-2 normal-case tracking-normal"><input type="checkbox" name="spoilers" /> Contains spoilers</label>
            <Submit className="btn ml-auto">Save</Submit>
          </div>
        </Form>
      </dialog>
    </aside>
  );
}

function Stats({ stats }: { stats: Props['stats'] }) {
  return (
    <p className="text-center text-xs text-muted">
      {stats.avg_stars ? <>Avg <b className="text-cream">{stats.avg_stars}★</b> from {stats.ratings} · </> : null}
      {stats.watched} watched · {stats.likes} {stats.likes === 1 ? 'like' : 'likes'}
    </p>
  );
}
