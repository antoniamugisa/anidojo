import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getList, likedList } from '@/lib/data';
import { getViewer } from '@/lib/supabase';
import { deleteList, likeList } from '@/lib/actions';
import Avatar from '@/components/Avatar';
import LikeButton from '@/components/LikeButton';
import ListEditor from '@/components/ListEditor';
import ListForm from '@/components/ListForm';
import Poster from '@/components/Poster';

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const l = await getList((await params).id);
  return l ? { title: l.title } : {};
}

export default async function ListPage({ params }: Props) {
  const { id } = await params;
  const [list, viewer] = await Promise.all([getList(id), getViewer()]);
  if (!list) notFound();
  const mine = viewer?.id === list.user_id;
  const liked = viewer ? await likedList(viewer.id, id) : false;

  return (
    <div className="mx-auto max-w-5xl px-4 pt-10 sm:px-6">
      <Link href={`/u/${list.profiles.username}?tab=lists`} className="flex items-center gap-2 text-sm text-muted hover:text-cream">
        <Avatar person={list.profiles} size={24} /> List by <b className="text-cream">{list.profiles.display_name ?? list.profiles.username}</b>
      </Link>
      <h1 className="display mt-3 text-5xl sm:text-6xl">{list.title}</h1>
      {list.description && <p className="mt-3 max-w-2xl whitespace-pre-line text-soft">{list.description}</p>}
      <div className="mt-4 flex items-center gap-6 border-y border-line py-3 text-sm text-muted">
        <span>{list.items.length} anime</span>
        <LikeButton liked={liked} count={list.likes} disabled={!viewer || mine} onToggle={likeList.bind(null, id)} />
      </div>

      {mine ? (
        <div className="mt-8 grid gap-10 lg:grid-cols-[1fr_280px]">
          <div>
            {list.items.length ? <ListEditor listId={id} ranked={list.ranked} initial={list.items} /> : (
              <p className="text-muted">Empty for now. Add anime from their pages with “Add to list”, or <Link href="/browse" className="text-flame">browse</Link>.</p>
            )}
          </div>
          <aside className="space-y-6">
            <details className="rounded border border-line p-4">
              <summary className="cursor-pointer text-xs uppercase tracking-[0.12em] text-muted">Edit details</summary>
              <ListForm list={list} />
            </details>
            <form action={deleteList.bind(null, id)}>
              <button className="text-xs uppercase tracking-[0.12em] text-muted hover:text-flame">Delete list</button>
            </form>
          </aside>
        </div>
      ) : (
        <ol className="mt-8 grid grid-cols-3 gap-4 sm:grid-cols-5">
          {list.items.map((it, i) => (
            <li key={it.anime_id}>
              <Poster anime={it.anime} sizes="(min-width: 640px) 180px, 30vw" priority={i < 5}>
                {list.ranked && <p className="display mt-1 text-xl text-flame">{i + 1}</p>}
              </Poster>
              {it.note && <p className="mt-1 text-xs text-muted">{it.note}</p>}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
