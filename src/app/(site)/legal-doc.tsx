import Link from "next/link";

/**
 * Coquille commune aux documents juridiques. Un seul endroit pour la date de
 * mise à jour et la navigation entre les quatre textes : quand l'un change,
 * les autres restent atteignables.
 */

export const LEGAL_PAGES = [
  { href: "/confidentialite", label: "Confidentialité" },
  { href: "/donnees-des-mineurs", label: "Données des mineurs" },
  { href: "/consentement-parental", label: "Consentement parental" },
  { href: "/conditions", label: "Conditions d'utilisation" },
  { href: "/mentions-legales", label: "Mentions légales" },
] as const;

/** Date de dernière révision, commune aux quatre textes. */
export const LEGAL_UPDATED = "4 août 2026";

export function LegalDoc({
  kicker,
  title,
  lede,
  children,
}: {
  kicker: string;
  title: string;
  lede: string;
  children: React.ReactNode;
}) {
  return (
    <div className="site-wrap">
      <article className="legal-doc">
        <div className="eyebrow">{kicker}</div>
        <h1>{title}</h1>
        <p className="lede">{lede}</p>
        <p className="updated">Dernière mise à jour : {LEGAL_UPDATED}</p>

        {children}

        <nav className="legal-nav" aria-label="Autres documents">
          {LEGAL_PAGES.map((p) => (
            <Link key={p.href} href={p.href}>
              {p.label}
            </Link>
          ))}
        </nav>
      </article>
    </div>
  );
}

/** Tableau à deux ou trois colonnes : registre, durées de conservation. */
export function LegalTable({
  head,
  rows,
}: {
  head: string[];
  rows: React.ReactNode[][];
}) {
  return (
    <div className="legal-table-scroll">
      <table className="legal-table">
        <thead>
          <tr>
            {head.map((h) => (
              <th key={h}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              {r.map((cell, j) => (
                <td key={j}>{cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
