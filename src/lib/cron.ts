// Vercel cron calls carry CRON_SECRET as a bearer token; anything else is turned away.
export function fromCron(request: Request) {
  return !!process.env.CRON_SECRET && request.headers.get('authorization') === `Bearer ${process.env.CRON_SECRET}`;
}
