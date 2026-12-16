import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { signIn, signInDemo, signUp } from '@/lib/actions';
import { getViewer } from '@/lib/supabase';
import Form, { Submit } from '@/components/Form';

export const metadata: Metadata = { title: 'Sign in' };

export default async function SignIn({ searchParams }: { searchParams: Promise<{ mode?: string; next?: string; demo?: string }> }) {
  const { mode, next, demo } = await searchParams;
  if (await getViewer()) redirect(next?.startsWith('/') && !next.startsWith('//') ? next : '/');
  const join = mode === 'signup';
  return (
    <div className="mx-auto max-w-sm px-4 pt-16">
      <h1 className="display text-5xl">{join ? 'Join AniDojo' : 'Sign in'}</h1>
      <Form action={join ? signUp : signIn} className="mt-6 space-y-4">
        <input type="hidden" name="next" value={next ?? ''} />
        {join && (
          <div className="space-y-1">
            <label htmlFor="username">Username</label>
            <input id="username" name="username" required pattern="[A-Za-z0-9_]{3,20}" autoComplete="username" />
          </div>
        )}
        <div className="space-y-1">
          <label htmlFor="email">Email</label>
          <input id="email" name="email" type="email" required autoComplete="email" />
        </div>
        <div className="space-y-1">
          <label htmlFor="password">Password</label>
          <input id="password" name="password" type="password" required minLength={6} autoComplete={join ? 'new-password' : 'current-password'} />
        </div>
        <Submit className="btn w-full">{join ? 'Create account' : 'Sign in'}</Submit>
      </Form>
      <form action={signInDemo} className="mt-4">
        <button className="btn-ghost w-full">Just looking? Try the demo account</button>
        {demo && <p role="alert" className="mt-2 text-sm text-flame">The demo account isn’t available right now.</p>}
      </form>
      <p className="mt-6 text-center text-sm text-muted">
        {join ? 'Already have an account? ' : 'New here? '}
        <Link href={join ? '/signin' : '/signin?mode=signup'} className="text-flame hover:underline">{join ? 'Sign in' : 'Create an account'}</Link>
      </p>
    </div>
  );
}
