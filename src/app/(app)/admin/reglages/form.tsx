"use client";

import { useActionState, useState } from "react";
import { FormMessage, SubmitButton } from "@/components/form";
import { accentCssVars } from "@/lib/domain/accent";
import type { ActionState } from "@/app/(auth)/actions";
import { updateFamilySettings } from "../actions";

/**
 * Teintes proposées. Ce ne sont que des raccourcis : le sélecteur natif reste
 * disponible, et n'importe quelle couleur donne un accent lisible puisque la
 * luminosité est imposée à la dérivation.
 */
const TEINTES = [
  { hex: "#0B9A88", nom: "Jade" },
  { hex: "#2563EB", nom: "Bleu" },
  { hex: "#7C3AED", nom: "Violet" },
  { hex: "#DB2777", nom: "Framboise" },
  { hex: "#E11D48", nom: "Rouge" },
  { hex: "#EA580C", nom: "Orange" },
  { hex: "#CA8A04", nom: "Ambre" },
  { hex: "#16A34A", nom: "Vert" },
  { hex: "#0891B2", nom: "Cyan" },
  { hex: "#57534E", nom: "Pierre" },
];

type Props = {
  familyName: string;
  accentHex: string;
  monthlyBudget: number;
  substitutionPct: number;
  photoRetentionDays: number;
};

export function SettingsForm(props: Props) {
  const [state, action] = useActionState<ActionState, FormData>(updateFamilySettings, {});
  const [accent, setAccent] = useState(props.accentHex);

  return (
    <div className="card">
      <form action={action}>
        <FormMessage error={state.error} ok={state.ok} />

        <div className="field">
          <label htmlFor="familyName">Nom du foyer</label>
          <input
            id="familyName"
            name="familyName"
            className="input"
            maxLength={60}
            defaultValue={props.familyName}
            required
          />
        </div>

        <div className="field">
          <label htmlFor="accentHex">Couleur du foyer</label>

          <div role="group" aria-label="Teintes proposées" className="swatches">
            {TEINTES.map((t) => (
              <button
                key={t.hex}
                type="button"
                className="swatch"
                style={{ background: t.hex }}
                aria-label={t.nom}
                aria-pressed={accent.toLowerCase() === t.hex.toLowerCase()}
                onClick={() => setAccent(t.hex)}
              />
            ))}
          </div>

          <div style={{ display: "flex", gap: 10, alignItems: "center", marginTop: 4 }}>
            <input
              type="color"
              className="input color"
              value={accent}
              onChange={(e) => setAccent(e.target.value)}
              aria-label="Choisir une autre teinte"
            />
            <input
              id="accentHex"
              name="accentHex"
              className="input tnum"
              value={accent.toUpperCase()}
              onChange={(e) => setAccent(e.target.value)}
              pattern="#[0-9A-Fa-f]{6}"
              maxLength={7}
              required
            />
          </div>

          <span className="hint">
            La couleur choisie n&apos;est jamais utilisée telle quelle : sa luminosité est
            imposée et sa saturation bornée, pour que le thème clair comme le thème sombre
            restent lisibles.
          </span>
        </div>

        {/*
          Aperçu réel : les variables dérivées sont posées sur ce bloc, donc les
          composants qui lisent --accent s'y colorent comme ils le feront partout.
        */}
        <div className="preview" style={accentStyle(accent)}>
          <span className="chip acc">Aperçu</span>
          <span className="btn pri" aria-hidden="true">
            Valider
          </span>
        </div>

        <div className="field" style={{ marginTop: 18 }}>
          <label htmlFor="monthlyBudget">Enveloppe mensuelle, en points</label>
          <input
            id="monthlyBudget"
            name="monthlyBudget"
            className="input tnum"
            type="number"
            min={0}
            max={100000}
            defaultValue={props.monthlyBudget}
            required
          />
          <span className="hint">
            Sert d&apos;alerte sur l&apos;espace parent quand les tâches planifiées distribuent
            plus que prévu. Jamais bloquante.
          </span>
        </div>

        <div className="field">
          <label htmlFor="substitutionPct">Prime de remplacement, en pourcentage</label>
          <input
            id="substitutionPct"
            name="substitutionPct"
            className="input tnum"
            type="number"
            min={0}
            max={200}
            defaultValue={props.substitutionPct}
            required
          />
          <span className="hint">
            Ce que touche en plus celui qui reprend la tâche d&apos;un autre. À zéro, plus
            personne n&apos;accepte de remplacer.
          </span>
        </div>

        <div className="field">
          <label htmlFor="photoRetentionDays">Conservation des photos, en jours</label>
          <input
            id="photoRetentionDays"
            name="photoRetentionDays"
            className="input tnum"
            type="number"
            min={1}
            max={365}
            defaultValue={props.photoRetentionDays}
            required
          />
          <span className="hint">
            Passé ce délai, les photos de preuve sont effacées automatiquement.
          </span>
        </div>

        <SubmitButton pendingLabel="Enregistrement…">Enregistrer</SubmitButton>
      </form>
    </div>
  );
}

/** Les variables dérivées, converties en propriétés de style React. */
function accentStyle(hex: string): React.CSSProperties {
  const valide = /^#[0-9A-Fa-f]{6}$/.test(hex.trim());
  const vars: Record<string, string> = {};
  for (const paire of accentCssVars(valide ? hex : undefined).split(";")) {
    const [nom, valeur] = paire.split(":");
    if (nom && valeur) vars[nom] = valeur;
  }
  return vars as React.CSSProperties;
}
