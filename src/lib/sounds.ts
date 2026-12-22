/**
 * Sons courts, fabriqués par le téléphone : aucun fichier à télécharger.
 * Timbre inspiré du balafon : une note de bois, son harmonique aiguë, une extinction rapide.
 */
export type Sound = "reaction" | "comment" | "notification" | "publication" | "message";

/** [fréquence en Hz, départ en secondes] */
const NOTES: Record<Sound, [number, number][]> = {
  reaction: [[587, 0], [880, 0.07]],
  comment: [[659, 0], [494, 0.09]],
  notification: [[587, 0], [740, 0.12], [988, 0.24]],
  message: [[784, 0], [1175, 0.08], [784, 0.18]],
  publication: [[392, 0], [523, 0.1], [659, 0.2], [1047, 0.32]],
};
const KEY = "velora-sons";
let context: AudioContext | undefined;

/** Choix gardé sur cet appareil seulement ; activé par défaut. */
export function soundsOn(): boolean {
  try {
    return localStorage.getItem(KEY) !== "non";
  } catch {
    return true;
  }
}

const listeners = new Set<() => void>();
export function watchSounds(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}
export function setSounds(on: boolean) {
  try {
    localStorage.setItem(KEY, on ? "oui" : "non");
  } catch {
    // Stockage refusé par le navigateur : le réglage ne peut pas être retenu.
  }
  listeners.forEach((listener) => listener());
}

/** Les navigateurs n'autorisent le son qu'après un geste : à appeler pendant un appui. */
export async function unlockSounds(): Promise<void> {
  if (!soundsOn() || typeof AudioContext === "undefined") return;
  try {
    context ??= new AudioContext();
    if (context.state !== "running") await context.resume();
  } catch {
    // Un son impossible ne doit jamais gêner une action.
  }
}

export async function playSound(sound: Sound): Promise<void> {
  if (!soundsOn()) return;
  const asked = Date.now();
  await unlockSounds();
  // Débloqué trop tard : un son en retard serait trompeur.
  if (!context || context.state !== "running" || Date.now() - asked > 1000) return;
  for (const [frequency, delay] of NOTES[sound]) {
    const start = context.currentTime + delay;
    for (const [ratio, volume, length] of [[1, 0.22, 0.32], [4, 0.05, 0.09]] as const) {
      const note = context.createOscillator();
      const gain = context.createGain();
      note.frequency.value = frequency * ratio;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(volume, start + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
      note.connect(gain).connect(context.destination);
      note.start(start);
      note.stop(start + length + 0.02);
    }
  }
}
