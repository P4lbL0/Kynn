"use client";

import Link from "next/link";
import { use, useActionState } from "react";
import { AuthShell } from "@/components/auth-shell";
import { FormMessage, SubmitButton } from "@/components/form";
import { ServiceWorkerForget } from "@/components/service-worker";
import { signIn, type ActionState } from "../actions";

const ERREURS: Record<string, string> = {
  configuration:
    "L'application n'est pas configurée sur ce déploiement. Les variables d'environnement Supabase sont absentes ou n'ont pas été prises en compte : elles sont figées à la compilation, un redéploiement est nécessaire après les avoir ajoutées.",
  session: "Impossible de vérifier votre session. Réessayez dans un instant.",
};

export default function ConnexionPage({
  searchParams,
}: {
  searchParams: Promise<{ suite?: string; erreur?: string }>;
}) {
  const { suite, erreur } = use(searchParams);
  const [state, action] = useActionState<ActionState, FormData>(signIn, {});

  return (
    <AuthShell
      title="Se connecter"
      subtitle="Espace parent."
      footer={
        <>
          Pas encore de foyer ? <Link href="/inscription">En créer un</Link>
          <br />
          <Link href="/rejoindre">Connexion d&apos;un enfant</Link>
        </>
      }
    >
      <ServiceWorkerForget />

      <form action={action}>
        <FormMessage error={state.error ?? (erreur ? ERREURS[erreur] : undefined)} />
        <input type="hidden" name="suite" value={suite ?? ""} />

        <div className="field">
          <label htmlFor="email">Adresse e-mail</label>
          <input
            id="email"
            name="email"
            type="email"
            className="input"
            autoComplete="email"
            placeholder="vous@exemple.fr"
            required
          />
        </div>

        <div className="field">
          <label htmlFor="password">Mot de passe</label>
          <input
            id="password"
            name="password"
            type="password"
            className="input"
            autoComplete="current-password"
            required
          />
        </div>

        <SubmitButton pendingLabel="Connexion…">Continuer</SubmitButton>
      </form>
    </AuthShell>
  );
}
