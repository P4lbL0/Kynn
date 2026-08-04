import Link from "next/link";
import { LegalDoc } from "../legal-doc";

export const metadata = {
  title: "Mentions légales",
  description: "Éditeur, directeur de publication et hébergeurs du site Kynn.",
};

export default function MentionsLegalesPage() {
  return (
    <LegalDoc
      kicker="Informations légales"
      title="Mentions légales"
      lede="Identité de l'éditeur et des hébergeurs, conformément à l'article 6 de la loi pour la confiance dans l'économie numérique."
    >
      <h2>Éditeur du site</h2>
      <ul>
        <li>Nom : Angelos Lemire</li>
        <li>Statut : particulier</li>
        <li>Adresse : Place du Marché, 94320 Thiais, France</li>
        <li>
          Contact :{" "}
          <a href="mailto:lemire.angelos@the-circle.pro">lemire.angelos@the-circle.pro</a>
        </li>
      </ul>

      <h2>Directeur de la publication</h2>
      <p>Angelos Lemire.</p>

      <h2>Hébergement</h2>
      <h3>Application</h3>
      <ul>
        <li>Vercel Inc.</li>
        <li>340 Pine Street, Suite 701, San Francisco, CA 94104, États-Unis</li>
        <li>
          <a href="https://vercel.com" target="_blank" rel="noopener noreferrer">
            vercel.com
          </a>{" "}
          — exécution en région de Paris (Union européenne)
        </li>
      </ul>

      <h3>Base de données et stockage</h3>
      <ul>
        <li>Supabase Inc.</li>
        <li>970 Toa Payoh North, Singapour</li>
        <li>
          <a href="https://supabase.com" target="_blank" rel="noopener noreferrer">
            supabase.com
          </a>{" "}
          — données stockées en région Irlande (Union européenne)
        </li>
      </ul>
      <p>
        Le siège social de ces deux prestataires est situé hors de l&apos;Union européenne, mais les
        serveurs qui traitent et conservent les données de Kynn sont européens. Le détail figure
        dans la <Link href="/confidentialite">politique de confidentialité</Link>.
      </p>

      <h2>Propriété intellectuelle</h2>
      <p>
        L&apos;ensemble du contenu de ce site — textes, graphismes, logos, icônes, code source — est
        la propriété exclusive d&apos;Angelos Lemire, sauf mention contraire. Toute reproduction,
        distribution ou exploitation sans autorisation écrite préalable est interdite.
      </p>
      <p>
        Les contenus que vous créez dans votre foyer — intitulés de tâches, récompenses, photos de
        preuve — restent les vôtres. Ils ne sont ni publiés, ni visibles en dehors de votre foyer,
        et sont exportables sur demande.
      </p>

      <h2>Signalement d&apos;un contenu illicite</h2>
      <p>
        Kynn n&apos;héberge aucun contenu public : tout ce qu&apos;un membre dépose reste cloisonné
        à son foyer. Si vous estimez malgré tout qu&apos;un contenu porte atteinte à vos droits —
        droit d&apos;auteur, droit à l&apos;image, droit des marques — écrivez à{" "}
        <a href="mailto:lemire.angelos@the-circle.pro">lemire.angelos@the-circle.pro</a> avec pour
        objet <b>[Signalement]</b>.
      </p>
      <p>La demande doit contenir :</p>
      <ul>
        <li>votre identité et vos coordonnées complètes ;</li>
        <li>la description précise du droit dont vous êtes titulaire ;</li>
        <li>la localisation du contenu en cause ;</li>
        <li>l&apos;attestation que son usage n&apos;est autorisé ni par vous, ni par la loi ;</li>
        <li>l&apos;attestation sur l&apos;honneur de l&apos;exactitude des informations fournies.</li>
      </ul>
      <p>
        Toute demande complète est traitée dans un délai raisonnable. Une notification abusive ou de
        mauvaise foi engage la responsabilité civile et pénale de son auteur.
      </p>

      <h2>Limitation de responsabilité</h2>
      <p>
        Kynn ne peut être tenu responsable des dommages directs ou indirects résultant de
        l&apos;utilisation du site ou de l&apos;impossibilité d&apos;y accéder. Les informations
        présentes sur ce site sont fournies à titre indicatif et peuvent être modifiées à tout
        moment. Les règles d&apos;usage détaillées figurent dans les{" "}
        <Link href="/conditions">conditions d&apos;utilisation</Link>.
      </p>

      <h2>Données personnelles</h2>
      <p>
        Le traitement des données est décrit dans la{" "}
        <Link href="/confidentialite">politique de confidentialité</Link>. Les règles propres aux
        enfants figurent sur la page <Link href="/donnees-des-mineurs">Données des mineurs</Link>.
      </p>

      <h2>Contact</h2>
      <p>
        Pour toute question :{" "}
        <a href="mailto:lemire.angelos@the-circle.pro">lemire.angelos@the-circle.pro</a>
      </p>
    </LegalDoc>
  );
}
