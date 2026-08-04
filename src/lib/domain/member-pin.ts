import "server-only";

/**
 * Le PIN n'est jamais transmis tel quel à Supabase Auth : il est préfixé d'un
 * sel applicatif. Une fuite de la base d'authentification n'exposerait donc pas
 * des codes à six chiffres directement réutilisables ailleurs.
 *
 * MEMBER_PIN_PEPPER est immuable une fois des comptes créés : le changer
 * invaliderait tous les PIN existants.
 */
export function memberPassword(pin: string): string {
  const pepper = process.env.MEMBER_PIN_PEPPER;
  if (!pepper) throw new Error("MEMBER_PIN_PEPPER manquant");
  return `${pepper}.${pin}`;
}

/** Identifiant technique d'un compte enfant. Aucun e-mail n'y est jamais envoyé. */
export function memberEmail(profileId: string): string {
  const domain = process.env.MEMBER_EMAIL_DOMAIN || "members.kynn.app";
  return `m-${profileId}@${domain}`;
}

export function isValidPin(pin: string): boolean {
  return /^\d{6}$/.test(pin);
}
