import { Plans } from "./plans";

export const metadata = {
  title: "Tarifs",
  description: "Un prix par foyer, pas par enfant. Kynn ne facture pas au membre.",
};

export default function TarifsPage() {
  return (
    <div className="site-wrap">
      <section className="site-section" style={{ paddingTop: 72 }}>
        <div className="sec-head">
          <span className="num">01</span>
          <h2>Un prix par foyer, pas par enfant</h2>
        </div>
        <p className="sec-intro">
          La plupart des applications familiales facturent au membre. C&apos;est exactement le
          mauvais modèle pour une famille de six. Ici le tarif ne bouge pas, que vous soyez trois
          ou dix.
        </p>

        <Plans />

        <p className="side-note">
          <b>Ces montants sont une hypothèse de travail, pas une décision arrêtée.</b> Le point
          encore ouvert : le module budget doit-il rester réservé à l&apos;offre payante, ou
          entrer dans la gratuite pour servir d&apos;argument d&apos;entrée ?
        </p>
      </section>
    </div>
  );
}
