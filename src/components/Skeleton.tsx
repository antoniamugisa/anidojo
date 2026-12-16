export function GridSkeleton({ n = 12 }: { n?: number }) {
  return (
    <ul aria-busy className="grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-6">
      {Array.from({ length: n }, (_, i) => <li key={i} className="aspect-[2/3] animate-pulse rounded bg-panel" />)}
    </ul>
  );
}

export function PageSkeleton() {
  return (
    <div aria-busy className="mx-auto max-w-6xl animate-pulse space-y-6 px-4 pt-10 sm:px-6">
      <div className="h-12 w-1/3 rounded bg-panel" />
      <GridSkeleton />
    </div>
  );
}
