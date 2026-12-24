"use client";

import { createClient } from "@/lib/supabase/client";

/**
 * Réduit une photo dans le téléphone AVANT l'envoi : moins de données mobiles,
 * et les informations cachées (dont la position GPS) sont effacées au passage.
 */
export async function compressImage(file: File, maxSide: number): Promise<{ blob: Blob; width: number; height: number }> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("canvas");
  context.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  const encode = (type: string) => new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, 0.8));
  let blob = await encode("image/webp");
  // Certains navigateurs (Safari) ne savent pas produire du WebP et renvoient du PNG.
  if (blob?.type !== "image/webp") {
    context.globalCompositeOperation = "destination-over";
    context.fillStyle = "#fff";
    context.fillRect(0, 0, width, height);
    blob = await encode("image/jpeg");
  }
  if (!blob) throw new Error("encodage");
  return { blob, width, height };
}

/** Compresse puis envoie dans le dossier personnel du membre. Renvoie le chemin du fichier. */
export async function uploadImage(bucket: "profile-images" | "post-media" | "message-media" | "payment-proofs", userId: string, file: File, maxSide: number) {
  const { blob, width, height } = await compressImage(file, maxSide);
  const path = `${userId}/${crypto.randomUUID()}.${blob.type === "image/webp" ? "webp" : "jpg"}`;
  const { error } = await createClient()
    .storage.from(bucket)
    .upload(path, blob, { contentType: blob.type, cacheControl: "31536000" });
  if (error) throw error;
  return { path, width, height };
}
