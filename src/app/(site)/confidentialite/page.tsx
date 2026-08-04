import Link from "next/link";
import { LegalDoc, LegalTable } from "../legal-doc";

export const metadata = {
  title: "Politique de confidentialité",
  description:
    "Ce que Kynn collecte, pourquoi, combien de temps, et comment exercer vos droits. Aucun traceur, aucune revente, hébergement européen.",
};

/**
 * Ce texte décrit le produit tel qu'il est réellement écrit : chaque donnée
 * citée existe dans le schéma, chaque durée correspond à un mécanisme en place.
 * Toute évolution du schéma doit repasser ici.
 */
export default function ConfidentialitePage() {
  return (
    <LegalDoc
      kicker="Vos données"
      title="Politique de confidentialité"
      lede="Kynn est utilisé par des enfants. Ce document dit exactement quelles données existent, pourquoi elles existent, et ce qui les fait disparaître."
    >
      <h2>1. Qui est responsable de vos données</h2>
      <p>
        Le responsable du traitement est <b>Angelos Lemire</b>, éditeur de Kynn, Place du Marché,
        94320 Thiais, France. Coordonnées complètes sur la page{" "}
        <Link href="/mentions-legales">Mentions légales</Link>. Pour toute question ou pour exercer
        vos droits : <a href="mailto:lemire.angelos@the-circle.pro">lemire.angelos@the-circle.pro</a>.
      </p>
      <p>
        Aucun délégué à la protection des données n&apos;a été désigné : Kynn ne procède ni à un
        suivi à grande échelle, ni à un traitement de données sensibles au sens de
        l&apos;article 9 du RGPD.
      </p>

      <h2>2. Ce que Kynn collecte</h2>

      <h3>Compte parent</h3>
      <ul>
        <li>Une adresse e-mail et un mot de passe, gérés par notre hébergeur de base de données. Le mot de passe est haché, jamais lisible.</li>
        <li>Un prénom, celui qui s&apos;affiche dans le foyer.</li>
      </ul>

      <h3>Profil enfant</h3>
      <ul>
        <li>Un prénom.</li>
        <li>Une date de naissance, facultative, utilisée pour les limites d&apos;âge sur certaines récompenses et pour les rappels d&apos;anniversaire. Rien d&apos;autre.</li>
        <li>Une couleur, qui sert d&apos;identité visuelle à la place d&apos;une photo.</li>
        <li>Un code à six chiffres. Il est additionné d&apos;un secret propre au serveur avant d&apos;être haché : même en cas de fuite de la base d&apos;authentification, il ne serait pas réutilisable ailleurs.</li>
        <li>
          Un identifiant technique de la forme <code>m-…@members.kynn.app</code>. Ce n&apos;est pas
          une boîte aux lettres : aucun message n&apos;y est jamais envoyé, et elle n&apos;appartient
          pas à l&apos;enfant.
        </li>
      </ul>

      <h3>Foyer</h3>
      <ul>
        <li>Le nom du foyer, son fuseau horaire, sa devise, son code d&apos;appairage d&apos;appareil.</li>
        <li>La date et l&apos;auteur du consentement parental (voir <Link href="/consentement-parental">Consentement parental</Link>).</li>
      </ul>

      <h3>Usage de l&apos;application</h3>
      <ul>
        <li>Les tâches, leurs occurrences, qui les a faites, qui a remplacé qui.</li>
        <li>Les points, les transactions de points, les séries, les achats en boutique.</li>
        <li>Les événements du calendrier partagé et leurs participants.</li>
        <li>Les notifications produites par le foyer.</li>
        <li>Un journal d&apos;audit des actions des parents : ajout d&apos;un membre, retrait de points, validation. Il sert à ce qu&apos;une décision reste explicable dans le foyer.</li>
        <li>Les photos de preuve, quand un parent en demande une pour valider une tâche.</li>
      </ul>

      <h3>Données techniques</h3>
      <ul>
        <li>Des cookies de session, strictement nécessaires (voir §7).</li>
        <li>Le compte des tentatives de connexion échouées sur un profil, pour verrouiller temporairement après plusieurs erreurs de code.</li>
        <li>Si vous activez les notifications push : l&apos;adresse technique de l&apos;abonnement et le nom du navigateur utilisé.</li>
      </ul>

      <h2>3. Ce que Kynn ne collecte pas</h2>
      <ul>
        <li>Aucune adresse e-mail d&apos;enfant.</li>
        <li>Aucune photo de visage, aucun avatar photographique.</li>
        <li>Aucune connexion par compte Google, Apple ou réseau social. Rien de ce qui concerne votre foyer ne transite par eux.</li>
        <li>Aucun traceur publicitaire, aucun outil de mesure d&apos;audience tiers, aucun pixel. L&apos;application ne charge aucun script d&apos;un autre domaine.</li>
        <li>Aucune donnée n&apos;est vendue, louée, ni transmise à des fins commerciales. Il n&apos;existe pas de destinataire tiers en dehors des hébergeurs cités au §6.</li>
        <li>Aucun profilage, aucune décision automatisée produisant des effets juridiques.</li>
      </ul>

      <h2>4. Pourquoi, et sur quelle base légale</h2>
      <LegalTable
        head={["Finalité", "Base légale"]}
        rows={[
          [
            "Faire fonctionner le service : compte, foyer, tâches, rotation, points, calendrier",
            "Exécution du contrat — article 6.1.b du RGPD",
          ],
          [
            "Traiter les données des enfants de moins de quinze ans",
            "Consentement du titulaire de l'autorité parentale — articles 6.1.a et 8 du RGPD",
          ],
          [
            "Protéger les comptes : verrouillage après échecs de code, journal d'audit",
            "Intérêt légitime — article 6.1.f du RGPD",
          ],
          [
            "Envoyer des notifications push",
            "Consentement, révocable à tout moment dans le navigateur ou l'application",
          ],
        ]}
      />

      <h2>5. Combien de temps</h2>
      <LegalTable
        head={["Donnée", "Durée"]}
        rows={[
          ["Compte parent, foyer, profils", "Jusqu'à la suppression du foyer ou du compte"],
          [
            "Profil enfant désactivé",
            "Conservé tant que le foyer existe, pour que l'historique du foyer reste cohérent. Effacé sur demande",
          ],
          [
            "Tâches, occurrences, points, transactions, séries",
            "Tant que le foyer existe",
          ],
          [
            "Photos de preuve",
            "Trente jours par défaut, paramétrable par le foyer. Au terme, la référence est retirée de l'application et le fichier lui-même est supprimé du stockage dans les vingt-quatre heures",
          ],
          ["Journal d'audit", "Tant que le foyer existe"],
          [
            "Tentatives de connexion échouées",
            "Remises à zéro dès la première connexion réussie",
          ],
          ["Cookies de session", "Durée de la session, voir §7"],
        ]}
      />
      <p>
        La suppression d&apos;un foyer efface en cascade tout ce qui s&apos;y rattache : profils,
        tâches, points, calendrier, journal.
      </p>

      <h2>6. Où sont les données, et qui les héberge</h2>
      <p>
        Kynn fait appel à deux sous-traitants, tous deux avec des serveurs situés dans
        l&apos;Union européenne :
      </p>
      <LegalTable
        head={["Sous-traitant", "Rôle", "Localisation"]}
        rows={[
          ["Supabase", "Base de données, authentification, stockage des photos", "Union européenne — Irlande"],
          ["Vercel", "Hébergement et exécution de l'application", "Union européenne — région de Paris"],
        ]}
      />
      <p>
        Aucun transfert de données personnelles en dehors de l&apos;Union européenne n&apos;est
        organisé par Kynn. Le siège social de ces deux prestataires est situé hors de
        l&apos;Union — États-Unis pour Vercel, Singapour pour Supabase — mais les serveurs qui
        traitent et conservent les données sont européens, et le contrat de sous-traitance est
        encadré par les clauses contractuelles types de la Commission européenne.
      </p>
      <p>
        À l&apos;intérieur de l&apos;application, chaque foyer est cloisonné au niveau de la base de
        données elle-même : une requête qui n&apos;appartient pas à votre foyer ne renvoie rien, et
        cela ne dépend pas du code de l&apos;interface.
      </p>

      <h2>7. Cookies</h2>
      <p>
        Kynn ne dépose que des cookies strictement nécessaires à son fonctionnement : ceux qui
        maintiennent votre session ouverte et permettent de vous reconnaître d&apos;une page à
        l&apos;autre. Ils sont déposés par notre hébergeur d&apos;authentification et expirent avec
        la session.
      </p>
      <p>
        Aucun cookie de mesure d&apos;audience, de publicité ou de réseau social n&apos;est utilisé.
        C&apos;est pour cette raison qu&apos;il n&apos;y a pas de bandeau de consentement :
        l&apos;article 82 de la loi Informatique et Libertés n&apos;en exige pas pour les cookies
        strictement nécessaires.
      </p>

      <h2>8. Sécurité</h2>
      <ul>
        <li>Cloisonnement par foyer appliqué dans la base de données, sur chaque table.</li>
        <li>Photos de preuve dans un espace privé, accessibles uniquement par un lien signé valable soixante secondes, jamais servies par un cache public.</li>
        <li>Codes enfants additionnés d&apos;un secret serveur avant hachage, et verrouillage temporaire du profil après plusieurs erreurs.</li>
        <li>Chiffrement en transit sur toutes les connexions.</li>
      </ul>

      <h2>9. Vos droits</h2>
      <p>
        Vous disposez d&apos;un droit d&apos;accès, de rectification, d&apos;effacement, de
        limitation, d&apos;opposition et de portabilité, ainsi que du droit de retirer votre
        consentement à tout moment. Pour un enfant de moins de quinze ans, ces droits
        s&apos;exercent par le titulaire de l&apos;autorité parentale.
      </p>
      <p>
        Écrivez à <a href="mailto:lemire.angelos@the-circle.pro">lemire.angelos@the-circle.pro</a>{" "}
        depuis l&apos;adresse du compte parent. La réponse intervient dans un délai d&apos;un mois,
        prolongeable de deux mois si la demande est complexe, auquel cas vous en êtes informé.
      </p>
      <p>
        Si la réponse ne vous satisfait pas, vous pouvez saisir la Commission nationale de
        l&apos;informatique et des libertés :{" "}
        <a href="https://www.cnil.fr/fr/plaintes" target="_blank" rel="noopener noreferrer">
          cnil.fr/fr/plaintes
        </a>
        .
      </p>

      <h2>10. Modifications</h2>
      <p>
        Ce document peut évoluer avec l&apos;application. La date de dernière mise à jour figure en
        haut de page. Une modification qui élargirait l&apos;usage des données des enfants ferait
        l&apos;objet d&apos;une information explicite au parent, et non d&apos;une mise à jour
        silencieuse.
      </p>
    </LegalDoc>
  );
}
