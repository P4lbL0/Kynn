"use client";

import Link from "next/link";
import { useActionState } from "react";
import { AuthShell } from "@/components/auth-shell";
import { FormMessage, SubmitButton } from "@/components/form";
import { pairDevice, type ActionState } from "../actions";

export default function RejoindrePage() {
  const [state, action] = useActionState<ActionState, FormData>(pairDevice, {});

  return (
    <AuthShell
      title="Appairer cet appareil"
      subtitle="Le code du foyer se trouve dans l'espace parent, section Membres."
      footer={
        <>
          Vous êtes parent ? <Link href="/connexion">Se connecter par e-mail</Link>
        </>
      }
    >
      <form action={action}>
        <FormMessage error={state.error} />

        <div className="field">
          <label htmlFor="code">Code du foyer</label>
          <input
            id="code"
            name="code"
            className="input"
            style={{
              letterSpacing: ".26em",
              textTransform: "uppercase",
              fontSize: 20,
              textAlign: "center",
            }}
            maxLength={8}
            minLength={8}
            autoComplete="off"
            autoCapitalize="characters"
            placeholder="ABCD2345"
            required
          />
          <span className="hint">
            À faire une seule fois par appareil. Ensuite, chaque enfant se connecte avec son
            prénom et son code à six chiffres.
          </span>
        </div>

        <SubmitButton pendingLabel="Vérification…">Continuer</SubmitButton>
      </form>
    </AuthShell>
  );
}
