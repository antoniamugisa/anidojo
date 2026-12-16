'use client';

export default function Error({ reset }: { reset: () => void }) {
  return (
    <div className="mx-auto max-w-md px-4 pt-24 text-center">
      <h1 className="display text-5xl">Something broke</h1>
      <p className="mt-2 text-soft">The anime database may be slow right now.</p>
      <button onClick={reset} className="btn mt-6">Try again</button>
    </div>
  );
}
