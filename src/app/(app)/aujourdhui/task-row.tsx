"use client";

import { useState, useTransition } from "react";
import { IconCheck, IconClock, IconFlame, IconRotate } from "@/components/icons";
import { claimOccurrence, completeOccurrence } from "../actions";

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
};

export function TaskRow({ data }: { data: TaskRowData }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState(data.status);

  const done = status === "done";
  const validated = status === "validated";
  const actionable = status === "pending" || status === "claimed";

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
          {data.substitutedFor ? (
            <span className="chip acc">
              <IconRotate /> remplace {data.substitutedFor}
            </span>
          ) : null}
        </div>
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
