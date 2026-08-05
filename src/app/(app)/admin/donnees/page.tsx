import Link from "next/link";
import { requireParent } from "@/lib/session";
import { DeleteFamilyForm } from "./form";

export const dynamic = "force-dynamic";
export const metadata = { title: "Mes données" };

export default async function DonneesPage() {
  const { profile, family, settings } = await requireParent();

  // Le propriétaire est celui qui a créé le foyer et donné le consentement
  // enregistré dans families.consent_given_by. Les deux droits lui reviennent :
  // un second parent ne doit pas pouvoir effacer le foyer d'un autre.
  if (!profile.is_owner) {
    return (
      <>
        <Link href="/admin" style={{ fontSize: 13, color: "var(--ink-3)" }}>
          ← Espace parent
        </Link>
        <h1 className="serif" style={{ fontSize: 30, margin: "14px 0 4px" }}>
          Mes données
        </h1>
        <div className="empty">
          L&apos;export et la suppression sont réservés au parent qui a créé le foyer.
        </div>
      </>
    );
  }

  return (
    <>
      <Link href="/admin" style={{ fontSize: 13, color: "var(--ink-3)" }}>
        ← Espace parent
      </Link>

      <h1 className="serif" style={{ fontSize: 30, margin: "14px 0 4px" }}>
        Mes données
      </h1>
      <p style={{ fontSize: 14, color: "var(--ink-2)", margin: "0 0 6px", lineHeight: 1.55 }}>
        Le règlement européen vous donne le droit de récupérer vos données et de les faire
        effacer. Les deux se font ici, tout de suite, sans avoir à écrire à qui que ce soit.
      </p>

      <div className="group-label">Récupérer mes données</div>
      <div className="card">
        <p style={{ fontSize: 13.5, color: "var(--ink-2)", margin: "0 0 14px", lineHeight: 1.55 }}>
          Un fichier JSON contenant tout ce que Kynn sait de votre foyer : membres, tâches,
          historique des points, récompenses, cagnottes, calendrier et journal des actions. Les
          photos de preuve n&apos;y figurent pas : elles sont supprimées au bout de{" "}
          {settings.photo_retention_days} jours et ne sont conservées nulle part ailleurs.
        </p>
        <a href="/admin/donnees/export" className="btn block" download>
          Télécharger l&apos;export JSON
        </a>
      </div>

      <div className="group-label">Supprimer le foyer</div>
      <div className="card" style={{ marginBottom: 14 }}>
        <p style={{ fontSize: 13.5, color: "var(--ink-2)", margin: 0, lineHeight: 1.6 }}>
          Cette action efface <strong>tout</strong> : les comptes de connexion de chaque enfant,
          les tâches, l&apos;historique des points, le registre d&apos;équité, les cagnottes. Les
          photos de preuve encore stockées sont mises en file et supprimées dans les
          vingt-quatre heures.
        </p>
        <p style={{ fontSize: 13.5, color: "var(--ink-2)", margin: "12px 0 0", lineHeight: 1.6 }}>
          Rien n&apos;est conservé, pas même une trace de la suppression : c&apos;est ce qui
          rend l&apos;effacement réel. Il n&apos;y a donc aucun moyen de revenir en arrière, et
          personne chez nous ne pourra restaurer quoi que ce soit.{" "}
          <strong>Téléchargez votre export avant.</strong>
        </p>
      </div>

      <DeleteFamilyForm familyName={family.name} />
    </>
  );
}
