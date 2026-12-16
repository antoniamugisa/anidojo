import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { db, getViewer } from '@/lib/supabase';
import { saveProfile } from '@/lib/actions';
import Form, { Submit } from '@/components/Form';

export const metadata: Metadata = { title: 'Settings' };

export default async function Settings() {
  const viewer = await getViewer();
  if (!viewer) redirect('/signin?next=/settings');
  const { data: p } = await (await db()).from('profiles').select('username, display_name, bio, avatar_url').eq('id', viewer.id).single();
  return (
    <div className="mx-auto max-w-xl px-4 pt-10 sm:px-6">
      <h1 className="display text-5xl">Profile</h1>
      <Form action={saveProfile} className="mt-6 space-y-4">
        {([['username', 'Username'], ['display_name', 'Display name'], ['avatar_url', 'Avatar image URL']] as const).map(([k, label]) => (
          <div key={k} className="space-y-1">
            <label htmlFor={k}>{label}</label>
            <input id={k} name={k} defaultValue={p?.[k] ?? ''} required={k === 'username'} type={k === 'avatar_url' ? 'url' : 'text'} />
          </div>
        ))}
        <div className="space-y-1">
          <label htmlFor="bio">Bio</label>
          <textarea id="bio" name="bio" rows={4} maxLength={500} defaultValue={p?.bio ?? ''} />
        </div>
        <Submit>Save</Submit>
      </Form>
      <p className="mt-6 text-xs text-muted">Pin up to four favourites from any anime page. They show at the top of your profile.</p>
    </div>
  );
}
