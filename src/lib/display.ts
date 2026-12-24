/** Affichage choisi par le membre. Enregistré dans la base, et recopié dans un cookie pour que la page s'affiche juste dès le départ. */
export type Display = { theme: "clair" | "sombre"; text_size: "normal" | "grand" | "tres-grand"; high_contrast: boolean; reduce_motion: boolean };

export const DISPLAY_COOKIE = "velora-affichage";
export const TEXT_SIZES = [
  { value: "normal", label: "Normale" },
  { value: "grand", label: "Grande" },
  { value: "tres-grand", label: "Très grande" },
] as const;

export const encodeDisplay = (d: Display) => [d.theme, d.text_size, d.high_contrast ? 1 : 0, d.reduce_motion ? 1 : 0].join(".");

/** Le cookie vient du navigateur : toute valeur inconnue redevient la valeur normale. */
export function decodeDisplay(value: string | undefined): Display {
  const [theme, size, contrast, motion] = (value ?? "").split(".");
  return {
    theme: theme === "sombre" ? "sombre" : "clair",
    text_size: TEXT_SIZES.find((s) => s.value === size)?.value ?? "normal",
    high_contrast: contrast === "1",
    reduce_motion: motion === "1",
  };
}
