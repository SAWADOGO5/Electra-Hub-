import { SUPABASE_URL } from "@/lib/env";

/** Avatars et couvertures : fichiers publics. */
export const profileImageUrl = (path: string) => `${SUPABASE_URL}/storage/v1/object/public/profile-images/${path}`;
/** Photos de publications : passent par notre serveur, qui vérifie l'autorisation. */
export const postImageUrl = (path: string) => `/media/${path}`;
/** Vidéo d'un réel : notre serveur vérifie l'autorisation, puis Supabase envoie le fichier. */
export const videoUrl = (path: string) => `/media/${path}?video`;
/** Capture d'un paiement : visible par le payeur et l'administrateur. */
export const paymentProofUrl = (path: string) => `/media/${path}?paiement`;
/** Photos et messages vocaux des conversations. */
export const messageMediaUrl = (path: string) => `/media/${path}?message`;
