import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

/**
 * Rien de ce qui est derrière une session n'a à être exploré. L'interdiction
 * n'est pas une protection — la RLS l'est — mais elle évite qu'un robot fasse
 * indexer une page d'erreur d'authentification sous le nom du foyer.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [
        "/aujourdhui",
        "/calendrier",
        "/boutique",
        "/moi",
        "/admin",
        "/profils",
        "/rejoindre",
        "/bienvenue",
        "/api",
      ],
    },
    sitemap: new URL("/sitemap.xml", SITE_URL).toString(),
  };
}
