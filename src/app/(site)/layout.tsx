import Link from "next/link";
import { DecorGrid } from "@/components/decor-grid";
import "./marketing.css";

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="site-shell night">
      <DecorGrid fixed />

      <div className="site-nav">
        <div className="in">
          <Link href="/" className="mark" style={{ textDecoration: "none" }}>
            <span className="dot" />
            Kynn
          </Link>
          <nav>
            <Link href="/#mecanisme" className="opt">
              Le mécanisme
            </Link>
            <Link href="/tarifs">Tarifs</Link>
            <Link href="/connexion" className="opt">
              Se connecter
            </Link>
            <Link href="/inscription" className="cta">
              Créer un foyer
            </Link>
          </nav>
        </div>
      </div>

      {children}

      <footer className="site-footer">
        <div className="site-wrap">
          <div className="fgrid">
            <div>
              <span className="mark">
                <span className="dot" />
                Kynn
              </span>
              <p className="fdesc">
                L&apos;organisation des familles nombreuses : tâches, calendrier partagé et budget
                du foyer, dans une seule application.
              </p>
            </div>
            <div>
              <h3>Produit</h3>
              <ul>
                <li>
                  <Link href="/#mecanisme">Registre d&apos;équité</Link>
                </li>
                <li>
                  <Link href="/tarifs">Tarifs</Link>
                </li>
                <li>
                  <Link href="/rejoindre">Connexion d&apos;un enfant</Link>
                </li>
              </ul>
            </div>
            <div>
              <h3>Vos données</h3>
              <ul>
                <li>
                  <Link href="/consentement-parental">Consentement parental</Link>
                </li>
                <li>
                  <Link href="/donnees-des-mineurs">Données des mineurs</Link>
                </li>
                <li>
                  <Link href="/confidentialite">Confidentialité</Link>
                </li>
                <li>
                  <Link href="/conditions">Conditions d&apos;utilisation</Link>
                </li>
                <li>
                  <Link href="/mentions-legales">Mentions légales</Link>
                </li>
              </ul>
            </div>
            <div>
              <h3>Contact</h3>
              <ul>
                <li>
                  <a href="mailto:lemire.angelos@the-circle.pro">lemire.angelos@the-circle.pro</a>
                </li>
                <li>
                  <a
                    href="https://portfolio-two-orpin-53.vercel.app/"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Portfolio d&apos;Angelos Lemire
                  </a>
                </li>
              </ul>
            </div>
          </div>

          <div className="legal">
            <span>Kynn · hébergé en Irlande, Union européenne</span>
            <span>Fondateur Angelos · co-fondatrice Nèphèli</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
