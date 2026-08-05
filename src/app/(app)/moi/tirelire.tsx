"use client";

import { useState, useTransition } from "react";
import { formaterCentimes } from "@/lib/domain/argent";
import { convertirMesPoints } from "../actions";

/**
 * La tirelire d'un enfant, dans son espace.
 *
 * Vocabulaire imposé : « avance », jamais « dette ». Un enfant de neuf ans ne
 * voit d'ailleurs pas son solde en négatif du tout — la vue le borne à zéro
 * côté base, et le parent voit le vrai chiffre de son côté.
 */
export function Tirelire({
  soldeCentimes,
  conversionActive,
  taux,
  plafond,
  dejaConverti,
  pointsDisponibles,
}: {
  soldeCentimes: number;
  conversionActive: boolean;
  taux: number;
  plafond: number;
  dejaConverti: number;
  pointsDisponibles: number;
}) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);

  const restantAuPlafond = Math.max(0, plafond - dejaConverti);
  const convertibles =
    Math.floor(Math.min(pointsDisponibles, restantAuPlafond) / taux) * taux;
  const peutConvertir = conversionActive && plafond > 0 && convertibles >= taux;

  return (
    <>
      <div className="group-label">Ma tirelire</div>
      <div className="card">
        <div className="row-between">
          <span style={{ fontSize: 14, color: "var(--ink-2)" }}>
            {soldeCentimes < 0 ? "Avance en cours" : "Argent disponible"}
          </span>
          <span
            className="tnum"
            style={{ fontSize: 24, fontWeight: 400, color: soldeCentimes < 0 ? "var(--warn)" : undefined }}
          >
            {formaterCentimes(soldeCentimes)}
          </span>
        </div>

        {conversionActive && plafond > 0 ? (
          <>
            <p style={{ fontSize: 12.5, color: "var(--ink-3)", margin: "12px 0 0", lineHeight: 1.55 }}>
              {taux} points valent 1 €. Tu peux encore convertir {restantAuPlafond} points ce
              mois-ci{dejaConverti > 0 ? ` (${dejaConverti} déjà convertis)` : ""}.
            </p>

            {peutConvertir ? (
              <button
                type="button"
                className="btn pri compact"
                style={{ marginTop: 12 }}
                disabled={pending}
                onClick={() =>
                  start(async () => {
                    setErreur(null);
                    setMsg(null);
                    const res = await convertirMesPoints(convertibles);
                    if (res.error) setErreur(res.error);
                    else setMsg(res.ok ?? null);
                  })
                }
              >
                {pending
                  ? "Conversion…"
                  : `Convertir ${convertibles} points en ${formaterCentimes((convertibles / taux) * 100)}`}
              </button>
            ) : (
              <p style={{ fontSize: 12.5, color: "var(--ink-3)", margin: "10px 0 0" }}>
                {restantAuPlafond < taux
                  ? "Plafond du mois atteint. Ça repart le mois prochain."
                  : `Il te faut au moins ${taux} points pour convertir.`}
              </p>
            )}
          </>
        ) : (
          <p style={{ fontSize: 12.5, color: "var(--ink-3)", margin: "12px 0 0", lineHeight: 1.55 }}>
            Tes parents remplissent ta tirelire. Les points, eux, restent des points : ils
            servent à la boutique.
          </p>
        )}

        {msg ? <p className="form-ok" style={{ margin: "14px 0 0" }}>{msg}</p> : null}
        {erreur ? <p className="form-error" style={{ margin: "14px 0 0" }}>{erreur}</p> : null}
      </div>
    </>
  );
}
