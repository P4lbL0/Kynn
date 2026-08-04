import Link from "next/link";
import { LegalDoc } from "../legal-doc";

export const metadata = {
  title: "Mentions légales",
  description: "Éditeur, directeur de publication et hébergeurs du site Kynn.",
};

/**
 * Les champs entre crochets ne sont pas des oublis : ce sont les seules
 * informations qu'aucun fichier du dépôt ne permet d'établir (statut juridique,
 * immatriculation, adresse). Les inventer serait pire que les laisser visibles.
 * À renseigner avant l'ouverture au public.
 */
export default function MentionsLegalesPage() {
  return (
    <LegalDoc
      kicker="Informations légales"
      title="Mentions légales"
      lede="Identité de l'éditeur et des hébergeurs, conformément à l'article 6 de la loi pour la confiance dans l'économie numérique."
    >
      <h2>Éditeur</h2>
      <ul>
        <li>Kynn, édité par Angelos Lemire.</li>
        <li>Statut juridique et immatriculation : [à compléter].</li>
        <li>Adresse du siège : [à compléter].</li>
        <li>
          Contact :{" "}
          <a href="mailto:lemire.angelos@the-circle.pro">lemire.angelos@the-circle.pro</a>
        </li>
      </ul>

      <h2>Directeur de la publication</h2>
      <p>Angelos Lemire.</p>

      <h2>Hébergeurs</h2>
      <ul>
        <li>
          <b>Vercel</b> — hébergement et exécution de l&apos;application, région de Paris (Union
          européenne).
        </li>
        <li>
          <b>Supabase</b> — base de données, authentification et stockage des photos, région
          Irlande (Union européenne).
        </li>
      </ul>

      <h2>Propriété intellectuelle</h2>
      <p>
        Le nom Kynn, l&apos;interface et les textes de ce site sont la propriété de
        l&apos;éditeur. Les contenus que vous créez dans votre foyer — tâches, récompenses, photos
        — restent les vôtres, et sont exportables sur demande.
      </p>

      <h2>Données personnelles</h2>
      <p>
        Le traitement des données est décrit dans la{" "}
        <Link href="/confidentialite">politique de confidentialité</Link>. Les règles propres aux
        enfants figurent sur la page <Link href="/donnees-des-mineurs">Données des mineurs</Link>.
      </p>

      <p className="side-note">
        <b>Ces mentions sont incomplètes tant que le statut de l&apos;éditeur n&apos;est pas
        arrêté.</b>{" "}
        Statut juridique, immatriculation et adresse doivent être renseignés avant toute ouverture
        au public : la loi les exige, et aucun fichier du projet ne permettait de les deviner.
      </p>
    </LegalDoc>
  );
}
