import Link from "next/link";
import { DecorGrid } from "@/components/decor-grid";

export const metadata = { title: "Page introuvable" };

/**
 * La page 404 vit hors des groupes de routes : sans coquille explicite, elle
 * s'afficherait avec les jetons clairs de :root au milieu d'un site sombre.
 */
export default function NotFound() {
  return (
    <div className="auth-wrap night">
      <DecorGrid />

      <div className="auth-card" style={{ textAlign: "center" }}>
        <span className="mark" style={{ marginBottom: 26 }}>
          <span className="dot" />
          Kynn
        </span>
        <h1>Page introuvable</h1>
        <p className="sub">
          Cette adresse ne mène nulle part. Elle a peut-être changé, ou n&apos;a jamais existé.
        </p>
        <Link href="/" className="btn pri block" style={{ textDecoration: "none" }}>
          Retour à l&apos;accueil
        </Link>
        <p className="auth-alt">
          <Link href="/connexion">Se connecter</Link>
        </p>
      </div>
    </div>
  );
}
