import { fromCron } from '@/lib/cron';
import { DEMO, resetDemo } from '@/lib/demo';
import { admin } from '@/lib/supabase';

// Nightly (vercel.json): put the shared demo account back to its starting state.
// Found by email, since a visitor can change its username.
export async function GET(request: Request) {
  if (!fromCron(request)) return new Response('Unauthorized', { status: 401 });
  const db = admin();
  const { data, error } = await db.auth.admin.listUsers({ perPage: 1000 });
  if (error) throw error;
  const demo = data.users.find((u) => u.email === DEMO.email);
  if (!demo) return new Response('No demo account', { status: 404 });
  await resetDemo(db, demo.id);
  return Response.json({ reset: true });
}
