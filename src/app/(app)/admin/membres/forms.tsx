"use client";

import { useActionState } from "react";
import { FormMessage, SubmitButton } from "@/components/form";
import type { ActionState } from "@/app/(auth)/actions";
import { createMember, resetMemberPin } from "../actions";

type ChildMember = { id: string; first_name: string };

export function MemberForms({ childMembers }: { childMembers: ChildMember[] }) {
  const [addState, addAction] = useActionState<ActionState, FormData>(createMember, {});
  const [pinState, pinAction] = useActionState<ActionState, FormData>(resetMemberPin, {});

  return (
    <>
      <div className="group-label">Ajouter un membre</div>
      <div className="card">
        <form action={addAction}>
          <FormMessage error={addState.error} ok={addState.ok} />

          <div className="field">
            <label htmlFor="firstName">Prénom</label>
            <input id="firstName" name="firstName" className="input" maxLength={40} required />
          </div>

          <div className="field">
            <label htmlFor="role">Rôle</label>
            <select id="role" name="role" className="input" defaultValue="child">
              <option value="child">Enfant</option>
              <option value="parent">Parent</option>
            </select>
            <span className="hint">
              Un parent ajouté ici se connecte aussi par code. Il pourra passer à une adresse
              e-mail plus tard.
            </span>
          </div>

          <div className="field">
            <label htmlFor="birthDate">Date de naissance</label>
            <input id="birthDate" name="birthDate" type="date" className="input" />
            <span className="hint">
              Facultatif. Sert uniquement aux récompenses limitées par âge et aux anniversaires.
            </span>
          </div>

          <div className="field">
            <label htmlFor="pin">Code à six chiffres</label>
            <input
              id="pin"
              name="pin"
              className="input tnum"
              inputMode="numeric"
              pattern="\d{6}"
              maxLength={6}
              style={{ letterSpacing: ".3em", textAlign: "center", fontSize: 20 }}
              placeholder="000000"
              required
            />
            <span className="hint">
              Évitez une date de naissance. Cinq essais ratés bloquent le profil quinze minutes.
            </span>
          </div>

          <SubmitButton pendingLabel="Création…">Ajouter au foyer</SubmitButton>
        </form>
      </div>

      {childMembers.length > 0 ? (
        <>
          <div className="group-label">Changer un code</div>
          <div className="card">
            <form action={pinAction}>
              <FormMessage error={pinState.error} ok={pinState.ok} />

              <div className="field">
                <label htmlFor="profileId">Membre</label>
                <select id="profileId" name="profileId" className="input" required>
                  {childMembers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.first_name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="field">
                <label htmlFor="newPin">Nouveau code</label>
                <input
                  id="newPin"
                  name="pin"
                  className="input tnum"
                  inputMode="numeric"
                  pattern="\d{6}"
                  maxLength={6}
                  style={{ letterSpacing: ".3em", textAlign: "center", fontSize: 20 }}
                  placeholder="000000"
                  required
                />
              </div>

              <SubmitButton className="btn block" pendingLabel="Enregistrement…">
                Enregistrer le nouveau code
              </SubmitButton>
            </form>
          </div>
        </>
      ) : null}
    </>
  );
}
