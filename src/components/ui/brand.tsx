/** Emblème : un V dont les branches rejoignent l'horizon d'un globe. */
export function Emblem({ className = "size-8" }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" fill="none" stroke="currentColor" className={className} aria-hidden>
      <path d="M12 16 32 52 52 16" strokeWidth="5" strokeLinejoin="round" strokeLinecap="round" />
      <path d="M12 16c10 9 30 9 40 0" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export function Wordmark({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2.5 text-gold ${className}`}>
      <Emblem className="size-[1.3em]" />
      <span className="font-display font-normal tracking-[0.28em]">VELORA</span>
    </span>
  );
}
