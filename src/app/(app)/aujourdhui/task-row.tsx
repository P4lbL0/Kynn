"use client";

import { useState, useTransition } from "react";
import { IconCheck, IconClock, IconFlame, IconRotate } from "@/components/icons";
import { claimOccurrence, completeOccurrence, createSwap, deferOccurrence } from "../actions";

export type TaskRowData = {
  id: string;
  title: string;
  points: number;
  status: string;
  dueLabel: string | null;
  substitutedFor: string | null;
  isHabit: boolean;
  awarded: number | null;
  open: boolean;
  deferred: boolean;
  canDefer: boolean;
  canSwap: boolean;
};

export type Membre = { id: string; firstName: string };

// Les deux actions secondaires reprennent le gabarit du bouton d'achat de la
// boutique : même hauteur réduite, même pilule. Elles doivent rester visiblement
// moins importantes que la coche, qui est le geste attendu.
const secondaire = {
  padding: "8px 13px",
  minHeight: 38,
  fontSize: 12.5,
  borderRadius: 999,
} as const;

export function TaskRow({
  data,
  members = [],
  balance = 0,
}: {
  data: TaskRowData;
  members?: Membre[];
  balance?: number;
}) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState(data.status);
  const [swapOpen, setSwapOpen] = useState(false);
  const [to, setTo] = useState(members[0]?.id ?? "");
  const [offer, setOffer] = useState("0");

  const done = status === "done";
  const validated = status === "validated";
  const actionable = status === "pending" || status === "claimed";

  const peutReporter = actionable && data.canDefer && !data.deferred;
  const peutEchanger = actionable && data.canSwap && members.length > 0;

  function act() {
    setError(null);
    start(async () => {
      const res = data.open && status === "pending"
        ? await claimOccurrence(data.id)
        : await completeOccurrence(data.id);
      if (res.error) setError(res.error);
      else if (!data.open) setStatus("done");
    });
  }

  function reporter() {
    setError(null);
    start(async () => {
      const res = await deferOccurrence(data.id);
      if (res.error) setError(res.error);
    });
  }

  function proposer() {
    setError(null);
    start(async () => {
      const res = await createSwap(data.id, to, Math.max(0, Number(offer) || 0));
      if (res.error) setError(res.error);
      else setSwapOpen(false);
    });
  }

  return (
    <div className={`task${validated ? " done" : ""}`}>
      <button
        className="tick"
        data-state={validated ? "done" : done ? "waiting" : undefined}
        onClick={act}
        disabled={pending || !actionable}
        aria-label={
          validated ? "Validée" : done ? "En attente de vérification" : `Marquer ${data.title} comme fait`
        }
      >
        <IconCheck style={{ width: 15, height: 15 }} />
      </button>

      <div>
        <div className="t">{data.title}</div>
        <div className="m">
          {validated ? (
            <span>Validée</span>
          ) : done ? (
            <span>En attente de vérification</span>
          ) : (
            <>
              {data.dueLabel ? (
                <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
                  <IconClock /> avant {data.dueLabel}
                </span>
              ) : null}
              {data.isHabit ? (
                <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
                  <IconFlame /> habitude
                </span>
              ) : null}
              {data.open ? <span className="chip">À prendre</span> : null}
            </>
          )}
          {data.deferred ? <span className="chip">Reportée</span> : null}
          {data.substitutedFor ? (
            <span className="chip acc">
              <IconRotate /> remplace {data.substitutedFor}
            </span>
          ) : null}
        </div>

        {peutReporter || peutEchanger ? (
          <div style={{ display: "flex", gap: 7, marginTop: 9, flexWrap: "wrap" }}>
            {peutReporter ? (
              <button className="btn" style={secondaire} onClick={reporter} disabled={pending}>
                <IconClock /> Reporter
              </button>
            ) : null}
            {peutEchanger ? (
              <button
                className="btn"
                style={secondaire}
                onClick={() => setSwapOpen((v) => !v)}
                disabled={pending}
                aria-expanded={swapOpen}
              >
                <IconRotate /> Échanger
              </button>
            ) : null}
          </div>
        ) : null}

        {swapOpen ? (
          <div style={{ marginTop: 10, display: "flex", flexDirection: "column", gap: 8 }}>
            <label style={{ fontSize: 12, color: "var(--ink-2)", fontWeight: 620 }}>
              Proposer à
              <select
                className="input"
                style={{ marginTop: 5, fontSize: 14, minHeight: 42 }}
                value={to}
                onChange={(e) => setTo(e.target.value)}
              >
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.firstName}
                  </option>
                ))}
              </select>
            </label>

            <label style={{ fontSize: 12, color: "var(--ink-2)", fontWeight: 620 }}>
              Points offerts en plus
              <input
                className="input"
                style={{ marginTop: 5, fontSize: 14, minHeight: 42 }}
                type="number"
                min={0}
                max={balance}
                inputMode="numeric"
                value={offer}
                onChange={(e) => setOffer(e.target.value)}
              />
              <span className="hint" style={{ display: "block", marginTop: 4 }}>
                Facultatif. Versés seulement si la proposition est acceptée.
              </span>
            </label>

            <button
              className="btn pri"
              style={{ ...secondaire, alignSelf: "flex-start" }}
              onClick={proposer}
              disabled={pending || !to}
            >
              {pending ? "Envoi…" : "Envoyer la proposition"}
            </button>
            <span style={{ fontSize: 11.5, color: "var(--ink-3)" }}>
              Le jeton n&apos;est débité que si l&apos;autre accepte.
            </span>
          </div>
        ) : null}

        {error ? (
          <div style={{ fontSize: 12, color: "var(--danger)", marginTop: 5 }}>{error}</div>
        ) : null}
      </div>

      <div className={`pts${validated ? " earned" : ""}`}>
        {validated ? `+${data.awarded ?? 0}` : `${data.points} pts`}
      </div>
    </div>
  );
}
