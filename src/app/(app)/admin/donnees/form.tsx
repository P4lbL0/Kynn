"use client";

import { useActionState, useState } from "react";
import { FormMessage, SubmitButton } from "@/components/form";
import type { ActionState } from "@/app/(auth)/actions";
import { deleteFamily } from "../actions";

/**
 * Suppression du foyer. La confirmation se tape, elle ne se clique pas : une
 * modale finit par se valider par réflexe, un nom recopié à la main non.
 */
export function DeleteFamilyForm({ familyName }: { familyName: string }) {
  const [state, action] = useActionState<ActionState, FormData>(deleteFamily, {});
  const [saisie, setSaisie] = useState("");

  const concorde = saisie.trim().toLowerCase() === familyName.trim().toLowerCase();

  return (
    <div className="card">
      <form action={action}>
        <FormMessage error={state.error} ok={state.ok} />

        <div className="field">
          <label htmlFor="confirmation">
            Recopiez le nom du foyer pour confirmer
          </label>
          <input
            id="confirmation"
            name="confirmation"
            className="input"
            autoComplete="off"
            placeholder={familyName}
            value={saisie}
            onChange={(e) => setSaisie(e.target.value)}
            required
          />
          <span className="hint">
            Le foyer s&apos;appelle « {familyName} ».
          </span>
        </div>

        <SubmitButton
          className="btn block"
          pendingLabel="Suppression…"
          disabled={!concorde}
        >
          Supprimer définitivement le foyer
        </SubmitButton>
      </form>
    </div>
  );
}
