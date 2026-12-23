"use client";

import { useEffect, useRef, useState } from "react";

export type Picture = { file: File; preview: string; alt: string };

/** Photos choisies dans le téléphone, avec leur aperçu, avant l'envoi. */
export function usePictures(max: number, onError: (message: string) => void) {
  const [pictures, setPictures] = useState<Picture[]>([]);
  // Libère la mémoire des aperçus en quittant la page.
  const previews = useRef<string[]>([]);
  useEffect(() => () => previews.current.forEach((url) => URL.revokeObjectURL(url)), []);

  function pick(input: HTMLInputElement) {
    const images = [...(input.files ?? [])].filter((f) => f.type.startsWith("image/"));
    const room = max - pictures.length;
    onError(images.length > room ? `${max} photos maximum : les suivantes n'ont pas été ajoutées.` : "");
    const added = images.slice(0, room).map((file) => ({ file, preview: URL.createObjectURL(file), alt: "" }));
    previews.current.push(...added.map((p) => p.preview));
    setPictures([...pictures, ...added]);
    input.value = "";
  }
  return { pictures, setPictures, pick };
}
