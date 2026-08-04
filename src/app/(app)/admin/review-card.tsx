"use client";

import { useState, useTransition } from "react";
import { decidePurchase, rejectOccurrence, validateOccurrence } from "../actions";

export function ReviewCard({
  occurrenceId,
  title,
  who,
  when,
  points,
  substitutedFor,
  bonus,
}: {
  occurrenceId: string;
  title: string;
  who: string;
  when: string;
  points: number;
  substitutedFor: string | null;
  bonus: number;
}) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  const [gone, setGone] = useState(false);

  if (gone) return null;

  const total = points + bonus;

  return (
    <div className="card">
      <div style={{ fontSize: 14.5, fontWeight: 600, letterSpacing: "-.008em" }}>{title}</div>
      <div style={{ fontSize: 12, color: "var(--ink-3)", marginTop: 2 }}>
        {who} · {when}
      </div>

      {substitutedFor ? (
        <div style={{ marginTop: 9 }}>
          <span className="chip acc">
            remplace {substitutedFor} · prime {bonus} pts
          </span>
        </div>
      ) : null}

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginTop: 13 }}>
        <button
          className="btn"
          disabled={pending}
          onClick={() =>
            start(async () => {
              const res = await rejectOccurrence(occurrenceId, "À refaire");
              if (res.error) setMsg(res.error);
              else setGone(true);
            })
          }
        >
          Refaire
        </button>
        <button
          className="btn pri"
          disabled={pending}
          onClick={() =>
            start(async () => {
              const res = await validateOccurrence(occurrenceId, "good");
              if (res.error) setMsg(res.error);
              else setGone(true);
            })
          }
        >
          Valider · {total} pts
        </button>
      </div>

      {msg ? (
        <div style={{ fontSize: 12, color: "var(--danger)", marginTop: 9 }}>{msg}</div>
      ) : null}
    </div>
  );
}

export function PurchaseCard({
  purchaseId,
  title,
  who,
  cost,
}: {
  purchaseId: string;
  title: string;
  who: string;
  cost: number;
}) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  const [gone, setGone] = useState(false);

  if (gone) return null;

  const decide = (approve: boolean) =>
    start(async () => {
      const res = await decidePurchase(purchaseId, approve, approve ? undefined : "Pas cette fois");
      if (res.error) setMsg(res.error);
      else setGone(true);
    });

  return (
    <div className="card">
      <div style={{ fontSize: 14.5, fontWeight: 600 }}>{title}</div>
      <div style={{ fontSize: 12, color: "var(--ink-3)", marginTop: 2 }}>
        Demandé par {who} · {cost} points déjà débités
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginTop: 13 }}>
        <button className="btn" disabled={pending} onClick={() => decide(false)}>
          Refuser et rembourser
        </button>
        <button className="btn pri" disabled={pending} onClick={() => decide(true)}>
          Accorder
        </button>
      </div>
      {msg ? (
        <div style={{ fontSize: 12, color: "var(--danger)", marginTop: 9 }}>{msg}</div>
      ) : null}
    </div>
  );
}
