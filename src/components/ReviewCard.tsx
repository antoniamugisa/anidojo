import Link from 'next/link';
import type { Log } from '@/lib/data';
import { day, stars } from '@/lib/format';
import Avatar from './Avatar';
import Poster from './Poster';

export default function ReviewCard({ log, showAnime }: { log: Log; showAnime?: boolean }) {
  const name = log.profiles.display_name ?? log.profiles.username;
  return (
    <article className="flex gap-4 border-t border-line py-5">
      {showAnime ? (
        <div className="w-16 shrink-0"><Poster anime={log.anime} sizes="64px" /></div>
      ) : (
        <Link href={`/u/${log.profiles.username}`}><Avatar person={log.profiles} size={36} /></Link>
      )}
      <div className="min-w-0 flex-1">
        {showAnime && (
          <Link href={`/anime/${log.anime.id}`} className="display text-2xl hover:text-flame">
            {log.anime.title} <span className="font-sans text-sm tracking-normal text-muted">{log.anime.year}</span>
          </Link>
        )}
        <p className="text-sm text-muted">
          {log.rewatch ? 'Rewatched' : 'Review'} by <Link href={`/u/${log.profiles.username}`} className="font-semibold text-cream hover:text-flame">{name}</Link>{' '}
          <span className="tracking-widest text-flame">{stars(log.rating)}</span> <span className="text-xs">· {day(log.watched_on)}</span>
        </p>
        <Link href={`/review/${log.id}`} className="block">
          {log.spoilers ? (
            <p className="mt-2 text-sm italic text-muted">This review contains spoilers. Read it →</p>
          ) : (
            <p className="mt-2 line-clamp-4 whitespace-pre-line leading-relaxed text-soft hover:text-cream">{log.review}</p>
          )}
        </Link>
        <p className="mt-2 text-xs text-muted">♥ {log.likes} {log.likes === 1 ? 'like' : 'likes'} · {log.comments} {log.comments === 1 ? 'comment' : 'comments'}</p>
      </div>
    </article>
  );
}
