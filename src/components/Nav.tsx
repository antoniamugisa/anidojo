import Image from 'next/image';
import { Suspense } from 'react';
import Link from 'next/link';
import { getViewer } from '@/lib/supabase';
import { signOut } from '@/lib/actions';
import Avatar from './Avatar';

export default function Nav() {
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-ink/90 backdrop-blur">
      <nav className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 text-xs uppercase tracking-[0.1em] sm:gap-x-6 sm:tracking-[0.14em] text-muted sm:px-6">
        <Link href="/" aria-label="AniDojo home">
          <Image src="/logo.webp" alt="AniDojo" unoptimized width={68} height={38} priority className="w-14 sm:w-[68px]" />
        </Link>
        <Link href="/browse" className="hover:text-cream">Browse</Link>
        <Link href="/lists" className="hover:text-cream">Lists</Link>
        <form action="/browse" className="order-last w-full sm:order-none sm:ml-auto sm:w-56">
          <input name="q" type="search" placeholder="Search anime…" aria-label="Search anime" className="py-1.5 normal-case tracking-normal" />
        </form>
        <Suspense fallback={<div className="ml-auto h-7 w-24 sm:ml-0 sm:w-28" />}>
          <Account />
        </Suspense>
      </nav>
    </header>
  );
}

async function Account() {
  const viewer = await getViewer();
    return viewer ? (
          <div className="ml-auto flex items-center gap-4 sm:ml-0">
            <Link href={`/u/${viewer.username}`} className="flex items-center gap-2 hover:text-cream">
              <Avatar person={viewer} size={26} />
              <span className="hidden sm:inline">{viewer.display_name ?? viewer.username}</span>
            </Link>
            <form action={signOut}>
              <button className="uppercase tracking-[0.14em] hover:text-cream">Sign out</button>
            </form>
          </div>
        ) : (
          <div className="ml-auto flex items-center gap-3 sm:ml-0 sm:gap-4">
            <Link href="/signin" className="hover:text-cream">Sign in</Link>
            <Link href="/signin?mode=signup" className="btn px-3 py-1.5 sm:px-4">Join</Link>
          </div>
        );
}
