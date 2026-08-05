/** Date du jour au format ISO, dans le fuseau du foyer et non celui du serveur. */
export function todayInTimezone(timezone: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export function addDays(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** « jeudi 4 août », sans majuscule initiale forcée. */
export function longDate(isoDate: string, timezone: string): string {
  return new Intl.DateTimeFormat("fr-FR", {
    timeZone: timezone,
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(new Date(`${isoDate}T12:00:00Z`));
}

/** Premier et dernier jour du mois contenant `isoDate`, au format ISO. */
export function monthBounds(isoDate: string): [string, string] {
  const [y, m] = isoDate.split("-").map(Number);
  // Le jour 0 du mois suivant est le dernier jour du mois courant, y compris en février.
  const fin = new Date(Date.UTC(y, m, 0));
  return [`${isoDate.slice(0, 7)}-01`, fin.toISOString().slice(0, 10)];
}

export function shortDate(isoDate: string): string {
  const [, m, d] = isoDate.split("-");
  return `${d}/${m}`;
}

/** « 20:00 » dans le fuseau du foyer. */
export function timeOfDay(iso: string | null, timezone: string): string | null {
  if (!iso) return null;
  return new Intl.DateTimeFormat("fr-FR", {
    timeZone: timezone,
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

/**
 * « 3 jours », « 5 heures ». Calculé côté serveur et transmis en texte : un
 * compte à rebours vivant côté client provoquerait un écart d'hydratation à
 * chaque rendu, pour un gain nul sur une échéance qui se compte en jours.
 */
export function remainingLabel(iso: string): string {
  const ms = new Date(iso).getTime() - Date.now();
  if (ms <= 0) return "terminé";

  const heures = Math.floor(ms / 3_600_000);
  if (heures < 1) return "moins d'une heure";
  if (heures < 24) return `${heures} heure${heures > 1 ? "s" : ""}`;

  const jours = Math.round(heures / 24);
  return `${jours} jour${jours > 1 ? "s" : ""}`;
}

export function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
