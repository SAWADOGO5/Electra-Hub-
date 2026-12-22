import type { ReactNode } from "react";

export function EmptyState({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="animate-rise px-6 py-14 text-center">
      <p className="font-display text-xl">{title}</p>
      {children && <p className="mx-auto mt-2 max-w-sm text-muted">{children}</p>}
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}

export function PostSkeleton() {
  return (
    <div className="sheet animate-pulse space-y-4 p-5" aria-hidden>
      <div className="flex items-center gap-3">
        <div className="size-11 rounded-full bg-raised" />
        <div className="h-4 w-36 rounded bg-raised" />
      </div>
      <div className="h-4 rounded bg-raised" />
      <div className="h-4 w-2/3 rounded bg-raised" />
    </div>
  );
}
