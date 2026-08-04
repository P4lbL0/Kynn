import Link from "next/link";
import { LegalDoc } from "../legal-doc";

export const metadata = {
  title: "Consentement parental",
  description:
    "Ce que vous autorisez exactement en créant un foyer Kynn, comment c'est enregistré, et comment le retirer.",
};

export default function ConsentementPage() {
  return (
    <LegalDoc
      kicker="Vos données"
      title="Consentement parental"
      lede="La case cochée à la création du foyer n'est pas décorative. Voici ce qu'elle autorise, ce qu'elle n'autorise pas, et comment revenir dessus."
    >
      <h2>1. Pourquoi il est demandé</h2>
      <p>
        En France, le consentement au traitement des données personnelles d&apos;un mineur de moins
        de quinze ans est donné par le titulaire de l&apos;autorité parentale, ou conjointement avec
        l&apos;enfant selon son âge (article 8 du RGPD, article 45 de la loi Informatique et
        Libertés). Kynn étant conçu pour être utilisé par des enfants, ce consentement est demandé
        avant toute création de profil.
      </p>

      <h2>2. Ce que vous déclarez</h2>
      <p>En cochant la case au moment de créer le foyer, vous déclarez deux choses :</p>
      <ul>
        <li>que vous êtes titulaire de l&apos;autorité parentale sur les enfants que vous ajouterez au foyer ;</li>
        <li>
          que vous autorisez le traitement de leurs données dans les limites décrites par la{" "}
          <Link href="/confidentialite">politique de confidentialité</Link> et la page{" "}
          <Link href="/donnees-des-mineurs">Données des mineurs</Link>.
        </li>
      </ul>
      <p>
        Si l&apos;autorité parentale est exercée en commun, vous êtes réputé agir avec
        l&apos;accord de l&apos;autre parent.
      </p>

      <h2>3. Ce que vous n&apos;autorisez pas</h2>
      <p>
        Ce consentement ne couvre que le fonctionnement de Kynn. Il n&apos;autorise ni publicité, ni
        profilage, ni transmission des données à un tiers, ni utilisation à des fins de recherche ou
        de statistiques commerciales. Aucun de ces usages n&apos;existe dans l&apos;application, et
        les mettre en place exigerait un nouveau consentement, explicite.
      </p>

      <h2>4. Comment il est conservé</h2>
      <p>
        Le consentement est horodaté au moment de la création du foyer, avec l&apos;identifiant du
        parent qui l&apos;a donné. Cet enregistrement est conservé aussi longtemps que le foyer
        existe : c&apos;est la preuve exigée par l&apos;article 7.1 du RGPD.
      </p>

      <h2>5. Comment le retirer</h2>
      <p>
        Vous pouvez le retirer à tout moment, sans avoir à vous justifier, en écrivant à{" "}
        <a href="mailto:lemire.angelos@the-circle.pro">lemire.angelos@the-circle.pro</a> depuis
        l&apos;adresse du compte parent.
      </p>
      <p>
        Le retrait entraîne l&apos;effacement des données des enfants concernés. Comme
        l&apos;application n&apos;a plus de raison de fonctionner sans eux, il vaut demande de
        suppression du foyer si aucun autre membre ne subsiste. Le retrait ne remet pas en cause la
        licéité de ce qui a été traité auparavant.
      </p>

      <h2>6. Ce qu&apos;un enfant peut faire de son côté</h2>
      <p>
        Un enfant ne peut ni créer un foyer, ni s&apos;ajouter lui-même, ni inviter quelqu&apos;un.
        Il ne peut se connecter que sur un appareil qu&apos;un parent a appairé avec le code du
        foyer, et uniquement avec son code à six chiffres. À partir de quinze ans, il peut exercer
        lui-même ses droits.
      </p>
    </LegalDoc>
  );
}
