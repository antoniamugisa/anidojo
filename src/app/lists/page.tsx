import type { Metadata } from 'next';
import Link from 'next/link';
import { lists } from '@/lib/data';
import { getViewer } from '@/lib/supabase';
import ListCard from '@/components/ListCard';

export const metadata: Metadata = { title: 'Lists' };

export default async function Lists() {
  const [found, viewer] = await Promise.all([lists({ limit: 30 }), getViewer()]);
  return (
    <div className="mx-auto max-w-4xl space-y-4 px-4 pt-10 sm:px-6">
      <div className="flex items-end justify-between">
        <h1 className="display text-5xl">Lists</h1>
        {viewer && <Link href="/lists/new" className="btn">New list</Link>}
      </div>
      {found.length ? found.map((l) => <ListCard key={l.id} list={l} />) : <p className="text-muted">No lists yet.</p>}
    </div>
  );
}
