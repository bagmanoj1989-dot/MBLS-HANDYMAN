import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "MBLS — Multi Business Local Services",
    short_name: "MBLS",
    description:
      "Book verified local handymen: plumbing, electrical, cleaning, AC repair and more. Pay securely and track every job.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#f6f7f9",
    theme_color: "#047561",
    lang: "en",
    dir: "ltr",
    categories: ["business", "productivity", "lifestyle"],
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any",
      },
      {
        src: "/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
    ],
    shortcuts: [
      { name: "Browse services", url: "/services" },
      { name: "My bookings", url: "/bookings" },
      { name: "Worker dashboard", url: "/worker" },
    ],
  };
}
