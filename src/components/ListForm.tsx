import { saveList } from '@/lib/actions';
import Form, { Submit } from './Form';

type L = { id: string; title: string; description: string | null; ranked: boolean };

export default function ListForm({ list, animeId }: { list?: L; animeId?: number }) {
  return (
    <Form action={saveList} className="mt-6 space-y-4">
      {list && <input type="hidden" name="id" value={list.id} />}
      {animeId && <input type="hidden" name="anime_id" value={animeId} />}
      <div className="space-y-1">
        <label htmlFor="title">Title</label>
        <input id="title" name="title" required maxLength={120} defaultValue={list?.title} />
      </div>
      <div className="space-y-1">
        <label htmlFor="description">Description</label>
        <textarea id="description" name="description" rows={3} maxLength={2000} defaultValue={list?.description ?? ''} />
      </div>
      <label className="flex items-center gap-2 normal-case tracking-normal">
        <input type="checkbox" name="ranked" defaultChecked={list?.ranked} /> Ranked list (show numbers)
      </label>
      <Submit>{list ? 'Save list' : 'Create list'}</Submit>
    </Form>
  );
}
