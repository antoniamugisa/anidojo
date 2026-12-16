import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="mx-auto max-w-md px-4 pt-24 text-center">
      <h1 className="display text-7xl text-flame">404</h1>
      <p className="mt-2 text-soft">That page wandered off.</p>
      <Link href="/browse" className="btn mt-6">Browse anime</Link>
    </div>
  );
}
