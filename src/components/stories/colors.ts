import type { Gem } from "@/components/ui/gems";

/** Fonds des stories écrites : pierres profondes, sur lesquelles le texte ivoire reste lisible. */
export const STORY_COLORS: Record<Gem, { label: string; background: string }> = {
  gold: { label: "Or", background: "linear-gradient(160deg, #7a5a1c, #2a1d08)" },
  emerald: { label: "Émeraude", background: "linear-gradient(160deg, #0e6b45, #04261a)" },
  sapphire: { label: "Saphir", background: "linear-gradient(160deg, #1f4fa3, #0a1838)" },
  ruby: { label: "Rubis", background: "linear-gradient(160deg, #a3243f, #350a15)" },
  amethyst: { label: "Améthyste", background: "linear-gradient(160deg, #67389f, #200f35)" },
  amber: { label: "Ambre", background: "linear-gradient(160deg, #8f4d06, #331a02)" },
  turquoise: { label: "Turquoise", background: "linear-gradient(160deg, #0c6370, #042329)" },
};
export const STORY_SECONDS = 6;
