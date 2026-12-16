'use client';

import { useOptimistic, useTransition } from 'react';

export default function LikeButton({ liked, count, onToggle, disabled }: { liked: boolean; count: number; onToggle: (on: boolean) => Promise<void>; disabled?: boolean }) {
  const [state, setState] = useOptimistic({ liked, count });
  const [, start] = useTransition();
  return (
    <button
      disabled={disabled}
      aria-pressed={state.liked}
      onClick={() => start(async () => {
        setState({ liked: !state.liked, count: state.count + (state.liked ? -1 : 1) });
        await onToggle(!state.liked);
      })}
      className={`inline-flex items-center gap-1.5 text-sm transition ${state.liked ? 'text-flame' : 'text-muted hover:text-cream'} disabled:cursor-default disabled:hover:text-muted`}
    >
      <span aria-hidden>{state.liked ? '♥' : '♡'}</span> {state.count} {state.count === 1 ? 'like' : 'likes'}
    </button>
  );
}
