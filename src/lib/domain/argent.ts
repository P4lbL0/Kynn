/**
 * Argent : centimes entiers d'un bout à l'autre.
 *
 * Aucun montant ne devient un flottant, même le temps d'un affichage. Une somme
 * de centimes qui passe par un `number` à virgule finit par afficher 12,34 € au
 * lieu de 12,35 € un jour sur mille, et ce jour-là personne ne saura pourquoi.
 */

/** « 12,34 € ». Le signe négatif est conservé : une sortie doit se voir. */
export function formaterCentimes(centimes: number): string {
  const negatif = centimes < 0;
  const absolu = Math.abs(centimes);
  const euros = Math.trunc(absolu / 100);
  const reste = absolu % 100;

  const entier = euros.toLocaleString("fr-FR");
  return `${negatif ? "−" : ""}${entier},${reste.toString().padStart(2, "0")} €`;
}

/**
 * Lecture d'un montant saisi à la main : « 12,34 », « 12.34 », « 12 » ou
 * « 1 234,56 ». Rend null si la saisie n'est pas un montant.
 *
 * Le calcul reste entier : on découpe la chaîne au séparateur décimal au lieu
 * de multiplier un flottant par cent.
 */
export function lireMontantEnCentimes(saisie: string): number | null {
  const nettoye = saisie.trim().replace(/\s| /g, "").replace(",", ".");
  if (!/^-?\d+(\.\d{1,2})?$/.test(nettoye)) return null;

  const negatif = nettoye.startsWith("-");
  const [entier, decimales = ""] = nettoye.replace("-", "").split(".");
  const centimes = Number(entier) * 100 + Number(decimales.padEnd(2, "0"));

  return negatif ? -centimes : centimes;
}

export const LIBELLES_TYPE_COMPTE: Record<string, string> = {
  checking: "Compte courant",
  savings: "Épargne",
  cash: "Espèces",
  child_envelope: "Tirelire",
};

export const LIBELLES_NATURE_CATEGORIE: Record<string, string> = {
  income: "Revenu",
  fixed_expense: "Charge fixe",
  variable_expense: "Dépense variable",
  saving: "Épargne",
};
