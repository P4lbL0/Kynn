import Link from "next/link";
import { LegalDoc } from "../legal-doc";

export const metadata = {
  title: "Conditions d'utilisation",
  description:
    "Les règles d'usage de Kynn : qui peut ouvrir un foyer, ce que valent les points, ce qui est garanti et ce qui ne l'est pas.",
};

export default function ConditionsPage() {
  return (
    <LegalDoc
      kicker="Conditions"
      title="Conditions générales d'utilisation"
      lede="Le contrat entre vous et Kynn, en français lisible. Il s'applique dès que vous créez un foyer."
    >
      <h2>1. Objet</h2>
      <p>
        Kynn est une application d&apos;organisation domestique : répartition des tâches entre les
        membres d&apos;un foyer, rotation, registre d&apos;équité, calendrier partagé, points et
        récompenses. Les présentes conditions régissent son utilisation.
      </p>

      <h2>2. Qui peut ouvrir un foyer</h2>
      <p>
        Seul un adulte titulaire de l&apos;autorité parentale, ou responsable du foyer, peut créer
        un compte et ouvrir un foyer. Il est responsable des membres qu&apos;il y ajoute et du{" "}
        <Link href="/consentement-parental">consentement</Link> qu&apos;il donne pour les mineurs.
      </p>

      <h2>3. Accès des enfants</h2>
      <p>
        Un enfant n&apos;a ni adresse e-mail ni mot de passe. Il se connecte avec son prénom et un
        code à six chiffres, sur un appareil appairé une fois avec le code du foyer. Le parent est
        responsable de la confidentialité du code du foyer : quiconque le détient peut voir la liste
        des prénoms des membres, sans accéder à leurs données.
      </p>

      <h2>4. Ce que valent les points</h2>
      <p>
        Les points de Kynn sont une unité de compte interne au foyer. <b>Ils n&apos;ont aucune
        valeur monétaire</b>, ne sont pas une monnaie électronique, ne peuvent pas être achetés,
        vendus, ni échangés en dehors du foyer, et ne donnent droit à rien en dehors de ce que les
        parents décident d&apos;inscrire dans la boutique du foyer.
      </p>
      <p>
        Un foyer peut choisir d&apos;associer une contrepartie en euros à ses points. Cette
        conversion est une affaire interne entre parents et enfants : Kynn ne la traite pas, ne la
        garantit pas et n&apos;intervient jamais dans un paiement entre membres.
      </p>

      <h2>5. Usage attendu</h2>
      <ul>
        <li>Ne pas tenter d&apos;accéder aux données d&apos;un autre foyer, ni de contourner les protections de l&apos;application.</li>
        <li>Ne pas déposer, dans les photos de preuve ou les intitulés, de contenu illicite, ni de photo d&apos;une personne qui n&apos;a pas donné son accord.</li>
        <li>Ne pas utiliser Kynn pour surveiller quelqu&apos;un à son insu : chaque membre voit ce qui le concerne, et l&apos;application est conçue pour rester lisible par tous les membres du foyer.</li>
      </ul>
      <p>
        Un manquement grave peut entraîner la suspension du foyer concerné, après information par
        e-mail lorsque cela est possible.
      </p>

      <h2>6. Disponibilité</h2>
      <p>
        Kynn est fourni en l&apos;état, sans garantie de disponibilité permanente. Des interruptions
        peuvent survenir pour maintenance ou du fait d&apos;un hébergeur. Les données du foyer
        restent exportables sur demande, y compris pendant une interruption prolongée.
      </p>

      <h2>7. Offres payantes</h2>
      <p>
        L&apos;offre gratuite est utilisable sans limite de durée. Les offres payantes présentées
        sur la page <Link href="/tarifs">Tarifs</Link> sont, à ce jour, une hypothèse de travail :
        aucun paiement n&apos;est encaissé et aucun moyen de paiement n&apos;est collecté. Les
        conditions de facturation, de résiliation et de remboursement seront ajoutées ici avant
        toute ouverture au paiement, et aucun compte existant ne deviendra payant sans accord
        explicite.
      </p>

      <h2>8. Responsabilité</h2>
      <p>
        Kynn est un outil d&apos;organisation. Il ne se substitue pas à l&apos;autorité parentale et
        ne saurait être tenu responsable des décisions prises dans un foyer, des arbitrages entre
        membres, ni des contreparties convenues entre eux. La responsabilité de l&apos;éditeur est
        limitée aux dommages directs et prévisibles résultant d&apos;un manquement qui lui est
        imputable.
      </p>

      <h2>9. Résiliation</h2>
      <p>
        Vous pouvez cesser d&apos;utiliser Kynn à tout moment et demander la suppression de votre
        foyer par e-mail à{" "}
        <a href="mailto:lemire.angelos@the-circle.pro">lemire.angelos@the-circle.pro</a>. La
        suppression efface en cascade l&apos;ensemble des données du foyer.
      </p>

      <h2>10. Modification des conditions</h2>
      <p>
        Ces conditions peuvent évoluer. La date de dernière mise à jour figure en haut de page. Une
        modification substantielle est signalée aux comptes parents par e-mail.
      </p>

      <h2>11. Droit applicable</h2>
      <p>
        Le droit français s&apos;applique. En cas de litige, une solution amiable sera recherchée
        avant toute action ; le consommateur peut recourir gratuitement à un médiateur de la
        consommation.
      </p>
    </LegalDoc>
  );
}
