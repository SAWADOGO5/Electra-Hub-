export const VARIANTS = {
  gold: "bg-gold text-night hover:opacity-90",
  line: "border border-line text-text hover:border-accent hover:text-accent",
  soft: "bg-raised text-text hover:text-accent",
  quiet: "text-muted hover:text-text",
  danger: "border border-danger text-danger hover:bg-danger hover:text-surface",
} as const;

/** Apparence partagée par les boutons et les liens-boutons. */
export function buttonClass(variant: keyof typeof VARIANTS = "gold", className = "") {
  return `inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-5 text-[0.95rem] font-semibold transition-colors duration-200 disabled:opacity-50 ${VARIANTS[variant]} ${className}`;
}
