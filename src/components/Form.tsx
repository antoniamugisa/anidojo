'use client';

import { useActionState } from 'react';
import { useFormStatus } from 'react-dom';

type Result = { error?: string } | undefined;

// A server-action form that shows the action's error and keeps working without JavaScript.
export default function Form({ action, children, className, onDone }: {
  action: (prev: Result, form: FormData) => Promise<Result>;
  children: React.ReactNode;
  className?: string;
  onDone?: () => void;
}) {
  const [state, run] = useActionState(async (prev: Result, form: FormData) => {
    const res = await action(prev, form);
    if (!res?.error) onDone?.();
    return res;
  }, undefined);
  return (
    <form action={run} className={className}>
      {children}
      {state?.error && <p role="alert" className="text-sm text-flame">{state.error}</p>}
    </form>
  );
}

export function Submit({ children, className = 'btn' }: { children: React.ReactNode; className?: string }) {
  const { pending } = useFormStatus();
  return <button className={className} disabled={pending}>{pending ? 'Saving…' : children}</button>;
}
