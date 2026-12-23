/** Emblème : deux personnes forment le V de VELORA, réunies par un anneau. */
export function Emblem({ className = "size-8" }: { className?: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src="/icons/velora-emblem.png" alt="" width={160} height={160} className={className} />;
}

export function Wordmark({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2.5 text-gold ${className}`}>
      <Emblem className="size-[1.9em]" />
      <span className="font-display font-normal tracking-[0.28em]">VELORA</span>
    </span>
  );
}
