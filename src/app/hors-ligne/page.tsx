import { AuthShell } from "@/components/auth-shell";

/**
 * Page servie par le service worker quand le réseau manque.
 *
 * Elle ne montre aucune donnée du foyer, et c'est délibéré : mettre en cache
 * les tâches d'un enfant, c'est les laisser lisibles à quiconque prend le
 * téléphone après lui. Kynn préfère dire « pas de réseau » que servir un
 * souvenir du foyer sans session.
 */

export const metadata = { title: "Hors ligne" };

export default function HorsLignePage() {
  return (
    <AuthShell
      title="Pas de réseau"
      subtitle="Kynn a besoin d'une connexion pour afficher les tâches du foyer."
      footer={<>Réessayez dès que le réseau revient : la page se rechargera normalement.</>}
    >
      <p style={{ fontSize: 13.5, color: "var(--ink-2)", lineHeight: 1.6 }}>
        Rien n&apos;est perdu. Ce qui a été déclaré avant la coupure est enregistré ; ce qui ne
        l&apos;a pas été devra être refait une fois en ligne.
      </p>
    </AuthShell>
  );
}
