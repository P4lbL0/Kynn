"use client";

import { useState, useTransition } from "react";
import { IconRotate } from "@/components/icons";
import { respondSwap } from "../actions";

export type PropositionData = {
  id: string;
  taskTitle: string;
  dayLabel: string;
  fromName: string;
  offerPoints: number;
  message: string | null;
};

/**
 * Propositions d'échange reçues. Accepter transfère la tâche et inscrit la dette
 * au registre d'équité : c'est un engagement, pas un simple accusé de réception,
 * d'où deux boutons explicites plutôt qu'un balayage.
 */
export function SwapInbox({ propositions }: { propositions: PropositionData[] }) {
  return (
    <div className="stack">
      {propositions.map((p) => (
        <Proposition key={p.id} data={p} />
      ))}
    </div>
  );
}

function Proposition({ data }: { data: PropositionData }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [traitee, setTraitee] = useState(false);

  function repondre(accept: boolean) {
    setError(null);
    start(async () => {
      const res = await respondSwap(data.id, accept);
      if (res.error) setError(res.error);
      else setTraitee(true);
    });
  }

  if (traitee) return null;

  return (
    <div className="card">
      <div style={{ display: "flex", alignItems: "center", gap: 7, marginBottom: 6 }}>
        <IconRotate style={{ width: 14, height: 14, color: "var(--accent-ink)" }} />
        <span style={{ fontSize: 13, fontWeight: 650 }}>
          {data.fromName} te propose « {data.taskTitle} »
        </span>
      </div>

      <div style={{ fontSize: 12.5, color: "var(--ink-2)", lineHeight: 1.45 }}>
        Le {data.dayLabel}
        {data.offerPoints > 0 ? ` — ${data.offerPoints} points offerts en plus` : null}
        {data.message ? ` — « ${data.message} »` : null}
      </div>

      <div style={{ display: "flex", gap: 8, marginTop: 11, flexWrap: "wrap" }}>
        <button
          className="btn pri"
          style={{ padding: "8px 15px", minHeight: 40, fontSize: 13 }}
          onClick={() => repondre(true)}
          disabled={pending}
        >
          {pending ? "…" : "Accepter"}
        </button>
        <button
          className="btn"
          style={{ padding: "8px 15px", minHeight: 40, fontSize: 13 }}
          onClick={() => repondre(false)}
          disabled={pending}
        >
          Refuser
        </button>
      </div>

      {error ? (
        <div style={{ fontSize: 12, color: "var(--danger)", marginTop: 8 }}>{error}</div>
      ) : null}
    </div>
  );
}
