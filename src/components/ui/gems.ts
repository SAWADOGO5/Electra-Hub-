/** Couleurs de pierres précieuses de VELORA, définies dans globals.css. */
export const GEMS = {
  gold: "border-accent/40 bg-accent/15 text-accent",
  emerald: "border-emerald/40 bg-emerald/15 text-emerald",
  sapphire: "border-sapphire/40 bg-sapphire/15 text-sapphire",
  ruby: "border-ruby/40 bg-ruby/15 text-ruby",
  amethyst: "border-amethyst/40 bg-amethyst/15 text-amethyst",
  amber: "border-amber/40 bg-amber/15 text-amber",
  turquoise: "border-turquoise/40 bg-turquoise/15 text-turquoise",
} as const;
export type Gem = keyof typeof GEMS;

const NAMES = Object.keys(GEMS) as Gem[];
/** Toujours la même couleur pour le même texte. */
export function gemFor(text: string): Gem {
  let sum = 0;
  for (const char of text) sum = (sum * 31 + char.codePointAt(0)!) % 9973;
  return NAMES[sum % NAMES.length]!;
}
