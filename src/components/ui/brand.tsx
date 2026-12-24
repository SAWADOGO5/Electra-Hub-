/** Emblème : deux personnes forment le V de VELORA, réunies par un anneau. */
export function Emblem({ className = "size-8" }: { className?: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src="/icons/velora-emblem.png" alt="" width={160} height={160} className={className} />;
}

export function Wordmark({ className = "", tight = false }: { className?: string; tight?: boolean }) {
  return (
    <span className={`inline-flex items-center ${tight ? "gap-1.5" : "gap-2.5"} text-gold ${className}`}>
      <Emblem className="size-[1.9em]" />
      <span className={`font-display ${tight ? "font-semibold tracking-[0.08em]" : "font-normal tracking-[0.28em]"}`}>VELORA</span>
    </span>
  );
}
