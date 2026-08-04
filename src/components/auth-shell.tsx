import Link from "next/link";
import { DecorGrid } from "@/components/decor-grid";

/**
 * Décor commun aux écrans d'authentification.
 * Les lignes qui se tracent évoquent une grille de calendrier : c'est le sujet
 * de l'application, pas un effet décoratif.
 */
export function AuthShell({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  return (
    <div className="auth-wrap night">
      <DecorGrid />

      <div className="auth-card">
        <Link href="/" className="mark" style={{ marginBottom: 26, textDecoration: "none" }}>
          <span className="dot" />
          Kynn
        </Link>
        <h1>{title}</h1>
        {subtitle ? <p className="sub">{subtitle}</p> : null}
        {children}
        {footer ? <p className="auth-alt">{footer}</p> : null}
      </div>
    </div>
  );
}
