"use client";

import { useActionState } from "react";
import { FormMessage, SubmitButton } from "@/components/form";
import { resendConfirmation, type ActionState } from "../actions";

export function ResendForm({ adresse }: { adresse: string }) {
  const [state, action] = useActionState<ActionState, FormData>(resendConfirmation, {});

  return (
    <form action={action}>
      <FormMessage error={state.error} ok={state.ok} />

      <div className="field">
        <label htmlFor="adresse">Votre adresse</label>
        <input
          id="adresse"
          name="adresse"
          type="email"
          className="input"
          autoComplete="email"
          defaultValue={adresse}
          placeholder="vous@exemple.fr"
          required
        />
      </div>

      <SubmitButton className="btn block" pendingLabel="Envoi…">
        Renvoyer le lien
      </SubmitButton>
    </form>
  );
}
