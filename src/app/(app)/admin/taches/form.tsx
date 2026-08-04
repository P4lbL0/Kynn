"use client";

import { useActionState, useState } from "react";
import { FormMessage, SubmitButton } from "@/components/form";
import type { ActionState } from "@/app/(auth)/actions";
import { createTask } from "../actions";

type Member = { id: string; first_name: string };

const DAYS = [
  { v: 0, l: "L" },
  { v: 1, l: "M" },
  { v: 2, l: "M" },
  { v: 3, l: "J" },
  { v: 4, l: "V" },
  { v: 5, l: "S" },
  { v: 6, l: "D" },
];

export function TaskForm({ members }: { members: Member[] }) {
  const [state, action] = useActionState<ActionState, FormData>(createTask, {});
  const [mode, setMode] = useState("rotation");
  const [freq, setFreq] = useState("daily");

  return (
    <div className="card">
      <form action={action}>
        <FormMessage error={state.error} ok={state.ok} />

        <div className="field">
          <label htmlFor="title">Intitulé</label>
          <input
            id="title"
            name="title"
            className="input"
            placeholder="Lave-vaisselle"
            maxLength={120}
            required
          />
        </div>

        <div className="field">
          <label htmlFor="points">Points</label>
          <input
            id="points"
            name="points"
            type="number"
            className="input tnum"
            min={0}
            max={1000}
            defaultValue={10}
            required
          />
          <span className="hint">
            Repère utile : une corvée quotidienne vaut 5 à 15 points. Au delà, l&apos;économie
            s&apos;emballe vite.
          </span>
        </div>

        <div className="field">
          <label htmlFor="mode">Attribution</label>
          <select
            id="mode"
            name="mode"
            className="input"
            value={mode}
            onChange={(e) => setMode(e.target.value)}
          >
            <option value="rotation">Rotation, chacun son tour</option>
            <option value="fixed">Toujours les mêmes</option>
            <option value="all_members">Toute la famille</option>
            <option value="open">Premier arrivé</option>
          </select>
          {mode === "rotation" ? (
            <span className="hint">
              L&apos;ordre de la liste est l&apos;ordre du tour. Le registre d&apos;équité
              s&apos;occupe des pass et des remplacements.
            </span>
          ) : null}
        </div>

        {mode !== "open" ? (
          <div className="field">
            <label>Membres</label>
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {members.map((m) => (
                <label
                  key={m.id}
                  style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 14.5 }}
                >
                  <input
                    type="checkbox"
                    name="assignees"
                    value={m.id}
                    style={{ width: 17, height: 17, accentColor: "var(--accent)" }}
                  />
                  {m.first_name}
                </label>
              ))}
            </div>
          </div>
        ) : null}

        <div className="field">
          <label htmlFor="freq">Fréquence</label>
          <select
            id="freq"
            name="freq"
            className="input"
            value={freq}
            onChange={(e) => setFreq(e.target.value)}
          >
            <option value="daily">Tous les jours</option>
            <option value="weekly">Certains jours de la semaine</option>
            <option value="monthly">Une fois par mois</option>
            <option value="none">Une seule fois</option>
          </select>
        </div>

        {freq === "weekly" ? (
          <div className="field">
            <label>Jours</label>
            <div style={{ display: "flex", gap: 6 }}>
              {DAYS.map((d) => (
                <label
                  key={d.v}
                  style={{
                    flex: 1,
                    textAlign: "center",
                    border: "1px solid var(--hairline)",
                    borderRadius: 10,
                    padding: "9px 0",
                    fontSize: 13,
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                >
                  <input
                    type="checkbox"
                    name="weekdays"
                    value={d.v}
                    style={{ display: "block", margin: "0 auto 4px", accentColor: "var(--accent)" }}
                  />
                  {d.l}
                </label>
              ))}
            </div>
          </div>
        ) : null}

        <div className="field">
          <label htmlFor="dueTime">Heure limite</label>
          <input id="dueTime" name="dueTime" type="time" className="input" defaultValue="20:00" />
          <span className="hint">
            Passé cette heure plus le délai de grâce, la tâche est marquée manquée.
          </span>
        </div>

        <SubmitButton pendingLabel="Création…">Créer et planifier</SubmitButton>
      </form>
    </div>
  );
}
