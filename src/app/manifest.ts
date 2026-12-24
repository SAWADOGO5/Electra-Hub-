import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/fil",
    name: "VELORA",
    short_name: "VELORA",
    description: "Connect the world. Elevate the experience.",
    lang: "fr",
    start_url: "/fil",
    display: "standalone",
    categories: ["social", "shopping"],
    // Appui long sur l'icône.
    shortcuts: [
      { name: "Publier", url: "/publier" },
      { name: "Messages", url: "/messages" },
      { name: "Marché", url: "/marche" },
    ],
    background_color: "#ffffff",
    theme_color: "#ffffff",
    icons: [
      { src: "/icons/velora-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/velora-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/velora-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
