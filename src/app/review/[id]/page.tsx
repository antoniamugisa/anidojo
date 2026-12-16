import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getLog, likedReview } from '@/lib/data';
import { getViewer } from '@/lib/supabase';
import { addComment, deleteComment, deleteLog, likeReview } from '@/lib/actions';
import { day, stars } from '@/lib/format';
import Avatar from '@/components/Avatar';
import LikeButton from '@/components/LikeButton';
import Poster from '@/components/Poster';

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const r = await getLog((await params).id);
  return r ? { title: `${r.log.profiles.username} on ${r.log.anime.title}` } : {};
}

export default async function Review({ params }: Props) {
  const { id } = await params;
  const [found, viewer] = await Promise.all([getLog(id), getViewer()]);
  if (!found) notFound();
  const { log, comments } = found;
  const liked = viewer ? await likedReview(viewer.id, id) : false;
  const mine = viewer?.id === log.user_id;
  const name = log.profiles.display_name ?? log.profiles.username;

  return (
    <article className="mx-auto grid max-w-4xl gap-8 px-4 pt-10 sm:grid-cols-[160px_1fr] sm:px-6">
      <div className="w-32 sm:w-full"><Poster anime={log.anime} sizes="160px" priority /></div>
      <div>
        <Link href={`/u/${log.profiles.username}`} className="flex items-center gap-2 text-sm text-muted hover:text-cream">
          <Avatar person={log.profiles} size={24} /> {log.rewatch ? 'Rewatched' : 'Review'} by <b className="text-cream">{name}</b>
        </Link>
        <h1 className="display mt-3 text-5xl">
          <Link href={`/anime/${log.anime.id}`} className="hover:text-flame">{log.anime.title}</Link>{' '}
          <span className="font-sans text-lg tracking-normal text-muted">{log.anime.year}</span>
        </h1>
        <p className="mt-2 text-sm text-muted">
          <span className="text-lg tracking-widest text-flame">{stars(log.rating)}</span> Watched {day(log.watched_on)}
        </p>
        {log.review ? (
          log.spoilers ? (
            <details className="mt-6">
              <summary className="cursor-pointer text-sm italic text-muted">This review contains spoilers. Show it</summary>
              <p className="mt-4 whitespace-pre-line text-lg leading-relaxed text-soft">{log.review}</p>
            </details>
          ) : (
            <p className="mt-6 whitespace-pre-line text-lg leading-relaxed text-soft">{log.review}</p>
          )
        ) : (
          <p className="mt-6 text-muted">Logged without a review.</p>
        )}

        <div className="mt-6 flex items-center gap-6 border-y border-line py-3">
          <LikeButton liked={liked} count={log.likes} disabled={!viewer || mine} onToggle={likeReview.bind(null, id)} />
          {mine && (
            <form action={deleteLog.bind(null, id)} className="ml-auto">
              <button className="text-xs uppercase tracking-[0.12em] text-muted hover:text-flame">Delete entry</button>
            </form>
          )}
        </div>

        <section className="mt-8">
          <h2 className="eyebrow mb-3">{comments.length} {comments.length === 1 ? 'comment' : 'comments'}</h2>
          <ul>
            {comments.map((c) => (
              <li key={c.id} className="flex gap-3 border-t border-line py-4">
                <Avatar person={c.profiles} size={28} />
                <div className="flex-1">
                  <p className="text-xs text-muted">
                    <Link href={`/u/${c.profiles.username}`} className="font-semibold text-cream">{c.profiles.display_name ?? c.profiles.username}</Link> · {day(c.created_at)}
                  </p>
                  <p className="mt-1 whitespace-pre-line text-sm text-soft">{c.body}</p>
                </div>
                {viewer && (viewer.id === c.user_id || mine) && (
                  <form action={deleteComment.bind(null, c.id, id)}>
                    <button aria-label="Delete comment" className="text-muted hover:text-flame">×</button>
                  </form>
                )}
              </li>
            ))}
          </ul>
          {viewer ? (
            <form action={addComment.bind(null, id)} className="mt-4 space-y-2">
              <label htmlFor="body" className="sr-only">Add a comment</label>
              <textarea id="body" name="body" rows={3} required maxLength={2000} placeholder="Reply…" />
              <button className="btn">Post</button>
            </form>
          ) : (
            <p className="mt-4 text-sm text-muted"><Link href={`/signin?next=/review/${id}`} className="text-flame">Sign in</Link> to like or comment.</p>
          )}
        </section>
      </div>
    </article>
  );
}
