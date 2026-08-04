"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { AuthShell } from "@/components/auth-shell";
import { FormMessage } from "@/components/form";
import { signInMember, type ActionState } from "../actions";

type Member = {
  profile_id: string;
  first_name: string;
  role: "parent" | "child";
  color_index: number;
};

export function ProfilePicker({
  familyName,
  members,
}: {
  familyName: string;
  members: Member[];
}) {
  const [chosen, setChosen] = useState<Member | null>(null);
  const [pin, setPin] = useState("");
  const [state, action, pending] = useActionState<ActionState, FormData>(signInMember, {});
  const formRef = useRef<HTMLFormElement>(null);

  // Six chiffres saisis : on soumet sans demander de valider, comme un écran de
  // verrouillage. Un enfant de sept ans ne doit pas avoir à chercher un bouton.
  useEffect(() => {
    if (pin.length === 6 && !pending) formRef.current?.requestSubmit();
  }, [pin, pending]);

  useEffect(() => {
    if (state.error) setPin("");
  }, [state.error]);

  if (!chosen) {
    return (
      <AuthShell title={familyName} subtitle="Qui utilise cet appareil ?">
        <div className="member-grid">
          {members.map((m) => (
            <button key={m.profile_id} className="member" onClick={() => setChosen(m)}>
              <span className="av">{m.first_name.slice(0, 1).toUpperCase()}</span>
              <span className="nm">{m.first_name}</span>
              <span className="rl">{m.role === "parent" ? "Parent" : "Enfant"}</span>
            </button>
          ))}
        </div>
      </AuthShell>
    );
  }

  const press = (d: string) => setPin((p) => (p.length < 6 ? p + d : p));

  return (
    <AuthShell title={chosen.first_name} subtitle="Votre code à six chiffres">
      <FormMessage error={state.error} />

      <div className="pin-dots" aria-label={`${pin.length} chiffres saisis sur 6`}>
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <i key={i} className={i < pin.length ? "on" : ""} />
        ))}
      </div>

      <form ref={formRef} action={action}>
        <input type="hidden" name="profileId" value={chosen.profile_id} />
        <input type="hidden" name="pin" value={pin} />

        <div className="pinpad">
          {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
            <button key={d} type="button" onClick={() => press(d)} disabled={pending}>
              {d}
            </button>
          ))}
          <button
            type="button"
            className="wide"
            onClick={() => setChosen(null)}
            disabled={pending}
          >
            Retour
          </button>
          <button type="button" onClick={() => press("0")} disabled={pending}>
            0
          </button>
          <button
            type="button"
            className="wide"
            onClick={() => setPin((p) => p.slice(0, -1))}
            disabled={pending}
          >
            Effacer
          </button>
        </div>
      </form>

      {pending ? (
        <p className="auth-alt" aria-live="polite">
          Connexion…
        </p>
      ) : null}
    </AuthShell>
  );
}
