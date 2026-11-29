export default function PostFeedSkeleton({ count = 3 }) {
  return (
    <div className="space-y-4">
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="rounded-3xl border border-stone-200/90 bg-white p-6 space-y-4 animate-pulse"
          aria-hidden="true"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-full bg-stone-200/80" />
              <div className="space-y-1.5">
                <div className="h-3.5 w-32 rounded-md bg-stone-200/80" />
                <div className="h-3 w-48 rounded-md bg-stone-200/80" />
              </div>
            </div>
            <div className="h-6 w-20 rounded-full bg-stone-200/80" />
          </div>

          <div className="space-y-2">
            <div className="h-4 w-3/4 rounded-lg bg-stone-200/80" />
            <div className="h-3.5 w-full rounded-md bg-stone-200/80" />
            <div className="h-3.5 w-5/6 rounded-md bg-stone-200/80" />
          </div>

          <div className="flex items-center justify-between pt-3 border-t border-stone-100">
            <div className="flex gap-2">
              <div className="h-6 w-14 rounded-lg bg-stone-200/80" />
              <div className="h-6 w-16 rounded-lg bg-stone-200/80" />
            </div>
            <div className="h-8 w-24 rounded-xl bg-stone-200/80" />
          </div>
        </div>
      ))}
    </div>
  );
}