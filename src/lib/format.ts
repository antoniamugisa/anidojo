// Ratings are stored 1..10; each point is half a star.
export const stars = (r: number | null | undefined) => (r ? '★'.repeat(Math.floor(r / 2)) + (r % 2 ? '½' : '') : '');

export const day = (d: string, opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' }) =>
  new Date(d.length === 10 ? d + 'T00:00:00' : d).toLocaleDateString('en-GB', opts);

export const STATUS = { watching: 'Watching', completed: 'Watched', plan: 'Watchlist', on_hold: 'On hold', dropped: 'Dropped' } as const;
