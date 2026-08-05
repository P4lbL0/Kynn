"use client";

import { useState, useTransition } from "react";
import { openEnvelope } from "./actions";
import type { Enfant } from "./forms";

/**
 * Ouverture d'une tirelire. Rien n'oblige à en ouvrir une : un foyer peut tenir
 * son budget sans donner d'argent de poche, et la première conversion de points
 * en ouvre une toute seule si besoin.
 */
export function EnvelopeOpener({ enfants }: { enfants: Enfant[] }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);

  if (enfants.length === 0) {
    return (
      <p style={{ fontSize: 12.5, color: "var(--ink-3)", lineHeight: 1.55 }}>
        Chaque enfant a sa tirelire. Elle lui est visible depuis son espace, et lui seul.
      </p>
    );
  }

  return (
    <div className="card">
      <p style={{ fontSize: 13, color: "var(--ink-2)", margin: "0 0 12px", lineHeight: 1.55 }}>
        Une tirelire est un compte au nom de l&apos;enfant. Il en voit le solde et ses
        mouvements, jamais le reste du budget.
      </p>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        {enfants.map((e) => (
          <button
            key={e.id}
            type="button"
            className="btn compact"
            disabled={pending}
            onClick={() =>
              start(async () => {
                const res = await openEnvelope(e.id);
                setMsg(res.error ?? res.ok ?? null);
              })
            }
          >
            Ouvrir pour {e.firstName}
          </button>
        ))}
      </div>
      {msg ? <p style={{ fontSize: 12.5, color: "var(--ink-3)", margin: "12px 0 0" }}>{msg}</p> : null}
    </div>
  );
}
