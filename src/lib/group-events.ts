import type { GroupEvent } from "@/lib/types";

const TEXT: Record<GroupEvent, [you: string, other: string]> = {
  created: ["Vous avez créé le groupe", "a créé le groupe"],
  joined: ["Vous avez rejoint le groupe", "a rejoint le groupe"],
  left: ["Vous avez quitté le groupe", "a quitté le groupe"],
  removed: ["Vous avez été retiré du groupe", "a été retiré du groupe"],
};

/** « name » vide : c'est le membre connecté. */
export const eventText = (event: GroupEvent, name: string | null) => (name === null ? TEXT[event][0] : `${name} ${TEXT[event][1]}`);
