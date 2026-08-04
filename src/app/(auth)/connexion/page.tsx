"use client";

import Link from "next/link";
import { use, useActionState } from "react";
import { AuthShell } from "@/components/auth-shell";
import { FormMessage, SubmitButton } from "@/components/form";
import { signIn, type ActionState } from "../actions";

export default function ConnexionPage({
  searchParams,
}: {
  searchParams: Promise<{ suite?: string }>;
}) {
  const { suite } = use(searchParams);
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
      <form action={action}>
        <FormMessage error={state.error} />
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
