import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Les données du foyer ne doivent jamais être mises en cache au bord.
  headers: async () => [
    {
      source: "/(aujourdhui|calendrier|boutique|moi|admin)(.*)",
      headers: [{ key: "Cache-Control", value: "no-store, must-revalidate" }],
    },
  ],
};

export default nextConfig;
