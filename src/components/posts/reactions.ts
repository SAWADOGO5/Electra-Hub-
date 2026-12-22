import { Frown, Heart, Laugh, PartyPopper, Zap } from "lucide-react";
import type { ReactionType } from "@/lib/types";

export const REACTIONS: { type: ReactionType; label: string; Icon: typeof Heart }[] = [
  { type: "love", label: "J'adore", Icon: Heart },
  { type: "bravo", label: "Bravo", Icon: PartyPopper },
  { type: "laugh", label: "Drôle", Icon: Laugh },
  { type: "wow", label: "Waouh", Icon: Zap },
  { type: "sad", label: "Triste", Icon: Frown },
];
