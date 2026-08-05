/**
 * URL publique du site, partagée par les métadonnées, le sitemap et robots.txt.
 *
 * Le repli sur le domaine de production est délibéré : sans metadataBase, Next
 * émet des URL relatives dans les balises Open Graph, que ni les messageries ni
 * les réseaux ne savent résoudre. Une prévisualisation approximative en local
 * vaut mieux qu'un build qui échoue faute de variable d'environnement.
 */
export const SITE_URL = new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "https://kynn.app");

export const SITE_DESCRIPTION =
  "L'organisation des familles nombreuses : tâches, rotation équitable, calendrier partagé et budget du foyer.";

/** Pages publiques, seules indexables. Tout le reste est derrière une session. */
export const PAGES_PUBLIQUES = [
  "/",
  "/tarifs",
  "/mentions-legales",
  "/confidentialite",
  "/conditions",
  "/donnees-des-mineurs",
  "/consentement-parental",
] as const;
