import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Les données du foyer ne doivent jamais être mises en cache au bord.
  headers: async () => [
    {
      source: "/(aujourdhui|calendrier|boutique|moi|admin)(.*)",
      headers: [{ key: "Cache-Control", value: "no-store, must-revalidate" }],
    },
    {
      // Un service worker figé au bord ne se met plus jamais à jour : les
      // appareils resteraient sur une version que plus personne ne déploie.
      source: "/sw.js",
      headers: [
        { key: "Cache-Control", value: "no-cache, must-revalidate" },
        { key: "Service-Worker-Allowed", value: "/" },
      ],
    },
  ],
};

export default nextConfig;
