"use client";

import { useActionState } from "react";
import { AuthShell } from "@/components/auth-shell";
import { FormMessage, SubmitButton } from "@/components/form";
import { createFamily, type ActionState } from "../actions";

export default function BienvenuePage() {
  const [state, action] = useActionState<ActionState, FormData>(createFamily, {});

  return (
    <AuthShell
      title="Nommer votre foyer"
      subtitle="Vous ajouterez les autres membres juste après."
    >
      <form action={action}>
        <FormMessage error={state.error} />

        <div className="field">
          <label htmlFor="familyName">Nom du foyer</label>
          <input
            id="familyName"
            name="familyName"
            className="input"
            placeholder="Famille Lemire"
            maxLength={60}
            required
          />
          <span className="hint">Ce nom apparaît en haut de l&apos;application.</span>
        </div>

        <div className="field">
          <label htmlFor="firstName">Votre prénom</label>
          <input
            id="firstName"
            name="firstName"
            className="input"
            autoComplete="given-name"
            maxLength={40}
            required
          />
        </div>

        <SubmitButton pendingLabel="Création…">Créer le foyer</SubmitButton>
      </form>
    </AuthShell>
  );
}
