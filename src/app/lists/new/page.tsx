import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getViewer } from '@/lib/supabase';
import ListForm from '@/components/ListForm';

export const metadata: Metadata = { title: 'New list' };

export default async function NewList({ searchParams }: { searchParams: Promise<{ anime?: string }> }) {
  if (!(await getViewer())) redirect('/signin?next=/lists/new');
  const { anime } = await searchParams;
  return (
    <div className="mx-auto max-w-xl px-4 pt-10 sm:px-6">
      <h1 className="display text-5xl">New list</h1>
      <ListForm animeId={Number(anime) || undefined} />
    </div>
  );
}
