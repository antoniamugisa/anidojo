import { NextResponse, type NextRequest } from 'next/server';
import { db } from '@/lib/supabase';

// Email confirmation links land here with a one-time code.
export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get('code');
  if (code) await (await db()).auth.exchangeCodeForSession(code);
  return NextResponse.redirect(new URL('/', request.url));
}
