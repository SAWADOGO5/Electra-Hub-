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
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
