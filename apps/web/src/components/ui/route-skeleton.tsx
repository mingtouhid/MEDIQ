/**
 * Lightweight instant skeleton rendered by Next.js loading.tsx boundaries
 * while dynamic server routes stream in.
 */
export function RouteSkeleton({ compact = false }: { compact?: boolean }) {
  return (
    <div role="status" aria-label="Loading page" className="space-y-6">
      <span className="sr-only">Loading content…</span>
      {!compact && (
        <div className="space-y-2.5" aria-hidden="true">
          <div className="h-3.5 w-32 rounded-full bg-surface-2" />
          <div className="h-8 w-64 max-w-full rounded-lg bg-surface-2" />
          <div className="h-4 w-96 max-w-full rounded-lg bg-surface-2" />
        </div>
      )}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-hidden="true">
        <div className="h-36 rounded-2xl border border-border bg-surface p-5">
          <div className="h-4 w-28 rounded bg-surface-2" />
          <div className="mt-4 h-3 w-full rounded bg-surface-2" />
          <div className="mt-2 h-3 w-3/4 rounded bg-surface-2" />
        </div>
        <div className="h-36 rounded-2xl border border-border bg-surface p-5">
          <div className="h-4 w-32 rounded bg-surface-2" />
          <div className="mt-4 h-3 w-full rounded bg-surface-2" />
          <div className="mt-2 h-3 w-2/3 rounded bg-surface-2" />
        </div>
        <div className="hidden h-36 rounded-2xl border border-border bg-surface p-5 lg:block">
          <div className="h-4 w-24 rounded bg-surface-2" />
          <div className="mt-4 h-3 w-full rounded bg-surface-2" />
          <div className="mt-2 h-3 w-4/5 rounded bg-surface-2" />
        </div>
      </div>
    </div>
  );
}
