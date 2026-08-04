import Link from "next/link";
import { HeroPhones } from "./hero-phones";

export const metadata = {
  title: "Kynn — La corvée tourne, l'équité aussi",
  description:
    "Kynn répartit les tâches entre tous les membres du foyer et garde le compte de qui a couvert pour qui. Conçu pour les familles nombreuses.",
};

/**
 * Séquence réelle produite par tests/db/rotation.sql : neuf jours de vaisselle,
 * trois enfants, Anna utilise un pass de deux occurrences. Rien n'est inventé.
 */
const SEQUENCE = [
  { d: "Lun", who: "Bruno", kind: "sub" },
  { d: "Mar", who: "Bruno", kind: "" },
  { d: "Mer", who: "Chloé", kind: "" },
  { d: "Jeu", who: "Bruno", kind: "sub" },
  { d: "Ven", who: "Anna", kind: "pay" },
  { d: "Sam", who: "Chloé", kind: "" },
  { d: "Dim", who: "Anna", kind: "" },
  { d: "Lun", who: "Anna", kind: "pay" },
  { d: "Mar", who: "Chloé", kind: "" },
];

export default function LandingPage() {
  return (
    <div className="site-wrap">
      <header className="site-hero">
        <div className="hero-copy">
          <div className="eyebrow">Conçu pour les familles nombreuses</div>
          <h1>La corvée tourne. L&apos;équité aussi.</h1>
          <p className="lede">
            Kynn répartit les tâches entre tous les membres du foyer, tient le calendrier commun, et
            surtout : garde le compte de qui a couvert pour qui. Quand un enfant saute son tour,
            quelqu&apos;un le remplace, encaisse une prime, et récupère son tour plus tard.
            Automatiquement.
          </p>
          <div className="row">
            <Link href="/inscription" className="cta">
              Créer un foyer
            </Link>
            <Link href="/#mecanisme" className="cta ghost">
              Voir le mécanisme
            </Link>
          </div>
          <p className="fine">
            Gratuit pour commencer. Aucune carte bancaire. Données hébergées en Europe.
          </p>
        </div>

        <HeroPhones />
      </header>

      <section className="site-section" id="mecanisme">
        <div className="sec-head">
          <span className="num">01</span>
          <h2>Le registre d&apos;équité</h2>
        </div>
        <p className="sec-intro">
          Toutes les applications de corvées savent faire une rotation. Aucune ne sait quoi faire
          quand elle est rompue. Voici neuf jours de vaisselle chez une famille de trois enfants,
          où Anna a utilisé un pass de deux occurrences.
        </p>

        <div className="seq-scroll">
          <div className="seq">
            {SEQUENCE.map((s, i) => (
              <div key={i} className={`day${s.kind ? ` ${s.kind}` : ""}`}>
                <div className="d">{s.d}</div>
                <div className="who">{s.who}</div>
              </div>
            ))}
          </div>
        </div>

        <div className="legend">
          <span>
            <i style={{ background: "var(--accent)" }} />
            Bruno remplace Anna, et touche une prime
          </span>
          <span>
            <i style={{ background: "var(--warn)" }} />
            Anna rembourse son tour
          </span>
        </div>

        <div className="tally">
          <div>
            <div className="n">3</div>
            <div className="l">tours pour Anna</div>
          </div>
          <div>
            <div className="n">3</div>
            <div className="l">tours pour Bruno</div>
          </div>
          <div>
            <div className="n">3</div>
            <div className="l">tours pour Chloé</div>
          </div>
        </div>

        <p className="side-note">
          <b>Anna a sauté deux tours et la charge reste égale.</b> C&apos;est tout
          l&apos;intérêt : la récompense qu&apos;elle a payée fonctionne vraiment, Bruno n&apos;est
          pas puni de l&apos;avoir dépannée, et aucun parent n&apos;a eu à arbitrer. Le
          remboursement attend d&apos;ailleurs la fin du pass — sinon la récompense achetée
          n&apos;aurait servi à rien.
        </p>
      </section>

      <section className="site-section">
        <div className="sec-head">
          <span className="num">02</span>
          <h2>Ce que Kynn ne collecte pas</h2>
        </div>
        <p className="sec-intro">
          Une application utilisée par des enfants doit se juger autant sur ce qu&apos;elle refuse
          de stocker que sur ce qu&apos;elle propose.
        </p>

        <div className="tally" style={{ maxWidth: 760, gridTemplateColumns: "repeat(2, 1fr)" }}>
          <div>
            <div className="l" style={{ marginTop: 0 }}>
              Aucune adresse e-mail d&apos;enfant. Ils se connectent avec leur prénom et un code à
              six chiffres, sur un appareil appairé une fois.
            </div>
          </div>
          <div>
            <div className="l" style={{ marginTop: 0 }}>
              Aucune photo de visage. L&apos;identité visuelle d&apos;un membre est une couleur,
              pas un portrait.
            </div>
          </div>
          <div>
            <div className="l" style={{ marginTop: 0 }}>
              Aucune connexion par compte tiers. Rien de ce qui concerne votre foyer ne transite
              par Google ni par Apple.
            </div>
          </div>
          <div>
            <div className="l" style={{ marginTop: 0 }}>
              Les photos de preuve sont supprimées automatiquement au bout de trente jours.
            </div>
          </div>
        </div>

        <p className="side-note">
          <b>Le consentement parental est horodaté à la création du foyer.</b> En France, sous
          quinze ans, le titulaire de l&apos;autorité parentale doit consentir au traitement des
          données de l&apos;enfant. Ce n&apos;est pas une case décorative.
        </p>
      </section>

      <section className="site-section">
        <div className="sec-head">
          <span className="num">03</span>
          <h2>Un prix par foyer, pas par enfant</h2>
        </div>
        <p className="sec-intro">
          La plupart des applications familiales facturent au membre. C&apos;est exactement le
          mauvais modèle pour une famille de six. Ici le tarif ne bouge pas, que vous soyez trois
          ou dix.
        </p>
        <div className="row" style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
          <Link href="/tarifs" className="cta">
            Voir les tarifs
          </Link>
          <Link href="/inscription" className="cta ghost">
            Commencer gratuitement
          </Link>
        </div>
      </section>
    </div>
  );
}
