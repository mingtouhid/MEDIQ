import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "MEDIQ: Clinical intelligence for psychiatry",
    short_name: "MEDIQ",
    description: "Clinical reasoning, ICD-11, knowledge and learning for psychiatry residents and specialists.",
    start_url: "/app",
    scope: "/",
    display: "standalone",
    display_override: ["window-controls-overlay", "standalone"],
    orientation: "any",
    background_color: "#f7f8fa",
    theme_color: "#0d7c7a",
    categories: ["medical", "education", "productivity"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Clinical", url: "/app/clinical", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "ICD-11", url: "/app/icd", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "My notes", url: "/app/workspace/notes", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
    ],
  };
}
