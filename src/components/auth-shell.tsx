import Link from "next/link";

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
    <div className="auth-wrap">
      <div className="auth-grid" aria-hidden="true">
        <i className="h" style={{ top: "20%", animationDelay: ".10s" }} />
        <i className="h" style={{ top: "50%", animationDelay: ".22s" }} />
        <i className="h" style={{ top: "80%", animationDelay: ".34s" }} />
        <i className="v" style={{ left: "22%", animationDelay: ".46s" }} />
        <i className="v" style={{ left: "50%", animationDelay: ".58s" }} />
        <i className="v" style={{ left: "78%", animationDelay: ".70s" }} />
      </div>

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
