import Link from "next/link";
import { LegalDoc } from "../legal-doc";

export const metadata = {
  title: "Données des mineurs",
  description:
    "Ce qu'un compte enfant contient chez Kynn, ce qu'il ne contiendra jamais, et ce qu'un parent peut en faire.",
};

export default function DonneesMineursPage() {
  return (
    <LegalDoc
      kicker="Vos données"
      title="Données des mineurs"
      lede="Une application utilisée par des enfants doit se juger autant sur ce qu'elle refuse de stocker que sur ce qu'elle propose. Voici la règle appliquée."
    >
      <h2>1. L&apos;âge du consentement en France</h2>
      <p>
        L&apos;article 8 du RGPD fixe le seuil du consentement numérique entre treize et seize ans
        selon les États. La France l&apos;a fixé à <b>quinze ans</b>. En dessous, le traitement des
        données d&apos;un enfant suppose le consentement du titulaire de l&apos;autorité parentale.
      </p>
      <p>
        Chez Kynn, un enfant ne crée jamais son compte lui-même. C&apos;est le parent qui crée le
        foyer, qui ajoute chaque membre, et qui consent au traitement à ce moment-là. Voir{" "}
        <Link href="/consentement-parental">Consentement parental</Link>.
      </p>

      <h2>2. Ce que contient un compte enfant</h2>
      <p>La totalité, sans omission :</p>
      <ul>
        <li>Un prénom.</li>
        <li>Une date de naissance, facultative. Elle sert aux limites d&apos;âge sur certaines récompenses et aux rappels d&apos;anniversaire.</li>
        <li>Une couleur, qui tient lieu d&apos;identité visuelle.</li>
        <li>Un code à six chiffres, haché avec un secret serveur.</li>
        <li>Ce que l&apos;enfant fait dans l&apos;application : ses tâches, ses points, ses achats, ses séries, ses événements de calendrier.</li>
      </ul>

      <h2>3. Ce qu&apos;il ne contiendra pas</h2>
      <ul>
        <li>
          <b>Pas d&apos;adresse e-mail.</b> Un enfant se connecte avec son prénom et son code, sur
          un appareil que le parent a appairé une fois avec le code du foyer. L&apos;identifiant
          technique interne ne reçoit aucun courrier.
        </li>
        <li>
          <b>Pas de photo de visage.</b> L&apos;identité visuelle d&apos;un membre est une couleur.
          Les seules photos de l&apos;application sont les preuves de tâche, et elles cessent
          d&apos;être accessibles au bout de trente jours.
        </li>
        <li>
          <b>Pas de connexion par compte tiers.</b> Ni Google, ni Apple, ni réseau social. Aucun
          d&apos;eux n&apos;apprend qu&apos;un enfant utilise Kynn.
        </li>
        <li>
          <b>Pas de publicité, pas de traceur, pas de profilage.</b> Rien n&apos;est mesuré pour
          être revendu, et aucun contenu n&apos;est personnalisé par un algorithme publicitaire.
        </li>
        <li>
          <b>Pas de messagerie ouverte.</b> Un enfant ne peut échanger qu&apos;avec les membres de
          son foyer, et uniquement à travers les mécanismes de l&apos;application : proposer un
          échange de tâche, remplacer quelqu&apos;un. Aucun contact extérieur n&apos;est possible.
        </li>
      </ul>

      <h2>4. Ce qu&apos;un enfant voit</h2>
      <p>
        Un enfant voit ses tâches, son solde de points, la boutique du foyer et le calendrier
        partagé. Il ne voit ni les réglages du foyer, ni le journal d&apos;audit, ni les données de
        facturation. Les rendez-vous marqués comme médicaux sont, par défaut, restreints aux
        participants et aux parents.
      </p>

      <h2>5. Ce qu&apos;un parent peut faire</h2>
      <ul>
        <li>Consulter et corriger les données de chaque membre depuis l&apos;espace parent.</li>
        <li>Désactiver un membre : il ne peut plus se connecter et disparaît des rotations.</li>
        <li>Demander l&apos;effacement complet d&apos;un enfant, y compris son historique.</li>
        <li>Demander l&apos;export des données du foyer, ou la suppression du foyer entier.</li>
      </ul>
      <p>
        Les trois dernières demandes se font par e-mail à{" "}
        <a href="mailto:lemire.angelos@the-circle.pro">lemire.angelos@the-circle.pro</a>, depuis
        l&apos;adresse du compte parent, et sont traitées sous un mois.
      </p>

      <h2>6. Et à partir de quinze ans</h2>
      <p>
        À quinze ans, l&apos;adolescent peut consentir lui-même au traitement de ses données. Il
        peut écrire directement à l&apos;adresse ci-dessus pour demander l&apos;accès à ses données
        ou leur effacement ; nous informons alors le titulaire de l&apos;autorité parentale, sauf
        lorsque la demande ne concerne que ses propres données.
      </p>
    </LegalDoc>
  );
}
