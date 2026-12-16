export default function Loading() {
  return (
    <div aria-busy className="animate-pulse">
      <div className="h-56 bg-panel sm:h-80" />
      <div className="mx-auto -mt-32 grid max-w-6xl gap-8 px-4 sm:-mt-44 sm:px-6 md:grid-cols-[200px_1fr] lg:grid-cols-[230px_1fr_260px]">
        <div className="aspect-[2/3] w-36 rounded bg-raised sm:w-48 md:w-full" />
        <div className="space-y-4 md:pt-28">
          <div className="h-14 w-3/4 rounded bg-raised" />
          <div className="h-4 w-1/2 rounded bg-raised" />
          <div className="h-24 rounded bg-raised" />
        </div>
      </div>
    </div>
  );
}
