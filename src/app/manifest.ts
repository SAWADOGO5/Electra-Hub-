import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "VELORA",
    short_name: "VELORA",
    description: "Connect the world. Elevate the experience.",
    lang: "fr",
    start_url: "/fil",
    display: "standalone",
    background_color: "#090807",
    theme_color: "#090807",
    icons: [
      { src: "/icons/velora-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/velora-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/velora-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
