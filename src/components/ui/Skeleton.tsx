/** Grey bars in the shape of what is loading. */
export function Skeleton({ className }: { className: string }) {
  return <div className={`shimmer rounded bg-white/10 ${className}`} />;
}

/** Rows of a list that is on its way. Says so once to screen readers. */
export function SkeletonRows({
  rows = 3,
  label,
}: {
  rows?: number;
  label: string;
}) {
  return (
    <div role="status">
      <span className="sr-only">{label}</span>
      <div
        aria-hidden="true"
        className="divide-y divide-white/10 border-y border-white/10"
      >
        {Array.from({ length: rows }, (_, index) => (
          <div key={index} className="py-4">
            <Skeleton
              className={`h-4 ${['w-3/5', 'w-2/5', 'w-1/2'][index % 3]}`}
            />
            <Skeleton className="mt-2.5 h-3 w-40" />
          </div>
        ))}
      </div>
    </div>
  );
}
