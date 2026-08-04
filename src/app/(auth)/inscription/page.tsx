"use client";

import Link from "next/link";
import { useActionState } from "react";
import { AuthShell } from "@/components/auth-shell";
import { FormMessage, SubmitButton } from "@/components/form";
import { signUp, type ActionState } from "../actions";

export default function InscriptionPage() {
  const [state, action] = useActionState<ActionState, FormData>(signUp, {});

  return (
    <AuthShell
      title="Créer un foyer"
      subtitle="Vous serez le premier parent administrateur."
      footer={
        <>
          Déjà un foyer ? <Link href="/connexion">Se connecter</Link>
        </>
      }
    >
      <form action={action}>
        <FormMessage error={state.error} />

        <div className="field">
          <label htmlFor="firstName">Votre prénom</label>
          <input
            id="firstName"
            name="firstName"
            className="input"
            autoComplete="given-name"
            placeholder="Angelos"
            required
          />
        </div>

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
            autoComplete="new-password"
            minLength={10}
            placeholder="Au moins 10 caractères"
            required
          />
        </div>

        <label className="consent">
          <input type="checkbox" name="consent" required />
          <span>
            Je suis titulaire de l&apos;autorité parentale et j&apos;autorise le traitement des
            données des enfants que j&apos;ajouterai. Aucun enfant n&apos;aura d&apos;adresse
            e-mail ni de photo de visage dans Kynn.
          </span>
        </label>

        <SubmitButton pendingLabel="Création…">Créer mon foyer</SubmitButton>
      </form>
    </AuthShell>
  );
}
