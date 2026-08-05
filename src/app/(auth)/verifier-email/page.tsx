import Link from "next/link";
import { AuthShell } from "@/components/auth-shell";
import { ResendForm } from "./resend";

export const metadata = { title: "Vérifiez votre boîte mail" };

const ETATS: Record<string, string> = {
  "lien-invalide": "Ce lien est incomplet. Demandez-en un nouveau ci-dessous.",
  "lien-expire":
    "Ce lien a expiré ou a déjà servi. Demandez-en un nouveau ci-dessous, il reste valable une heure.",
};

export default async function VerifierEmailPage({
  searchParams,
}: {
  searchParams: Promise<{ adresse?: string; etat?: string }>;
}) {
  const { adresse = "", etat } = await searchParams;
  const avertissement = etat ? ETATS[etat] : undefined;

  return (
    <AuthShell
      title="Vérifiez votre boîte mail"
      subtitle={
        adresse
          ? `Un lien de confirmation vient de partir vers ${adresse}.`
          : "Un lien de confirmation vous a été envoyé."
      }
      footer={
        <>
          Adresse confirmée ? <Link href="/connexion">Se connecter</Link>
        </>
      }
    >
      {avertissement ? <p className="form-error">{avertissement}</p> : null}

      <p style={{ fontSize: 13.5, color: "var(--ink-2)", margin: "0 0 20px", lineHeight: 1.6 }}>
        Ouvrez le lien depuis cet appareil pour terminer la création de votre foyer. Sans cette
        étape, n&apos;importe qui pourrait créer un compte avec une adresse qui ne lui appartient
        pas — et recevoir à votre place les informations de votre famille.
      </p>

      <ResendForm adresse={adresse} />
    </AuthShell>
  );
}
