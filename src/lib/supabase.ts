import 'server-only';
import { cache } from 'react';
import { cookies } from 'next/headers';
import { createServerClient } from '@supabase/ssr';
import { createClient } from '@supabase/supabase-js';

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

// Per-request client that acts as the signed-in user (row level security applies).
export const db = cache(async () => {
  const store = await cookies();
  return createServerClient(URL, ANON, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try {
          list.forEach(({ name, value, options }) => store.set(name, value, options));
        } catch {
          // Called from a Server Component: the proxy refreshes the session instead.
        }
      },
    },
  });
});

// Service-role client. Only used to write the shared anime cache, which users can't.
export const admin = () =>
  createClient(URL, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });

export type Viewer = { id: string; username: string; display_name: string | null; avatar_url: string | null };

export const getViewer = cache(async (): Promise<Viewer | null> => {
  const supabase = await db();
  // getClaims verifies the session token locally when the project signs with
  // asymmetric keys, and falls back to asking the auth server otherwise.
  const { data: auth } = await supabase.auth.getClaims();
  const id = auth?.claims.sub;
  if (!id) return null;
  const { data } = await supabase.from('profiles').select('id, username, display_name, avatar_url').eq('id', id).single();
  return data;
});
