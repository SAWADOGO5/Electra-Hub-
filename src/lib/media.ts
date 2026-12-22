import { SUPABASE_URL } from "@/lib/env";

/** Avatars et couvertures : fichiers publics. */
export const profileImageUrl = (path: string) => `${SUPABASE_URL}/storage/v1/object/public/profile-images/${path}`;
/** Photos de publications : passent par notre serveur, qui vérifie l'autorisation. */
export const postImageUrl = (path: string) => `/media/${path}`;
export const messageImageUrl = (path: string) => `/media/${path}?message`;
