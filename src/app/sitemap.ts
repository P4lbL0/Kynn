import type { MetadataRoute } from "next";
import { PAGES_PUBLIQUES, SITE_URL } from "@/lib/site";

/**
 * Vitrine, tarifs et documents juridiques. Les cinq documents y figurent
 * volontairement : ils font partie de ce qu'une famille a le droit de lire
 * avant de créer un compte, pas d'un cimetière de pages à cacher.
 */
export default function sitemap(): MetadataRoute.Sitemap {
  const modifie = new Date();

  return PAGES_PUBLIQUES.map((chemin) => ({
    url: new URL(chemin, SITE_URL).toString(),
    lastModified: modifie,
    changeFrequency: chemin === "/" ? "monthly" : "yearly",
    priority: chemin === "/" ? 1 : chemin === "/tarifs" ? 0.8 : 0.3,
  }));
}
