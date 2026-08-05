"use client";

import { useActionState, useState, useTransition } from "react";
import { FormMessage, SubmitButton } from "@/components/form";
import type { ActionState } from "@/app/(auth)/actions";
import {
  cancelPot,
  closeAuction,
  createAuction,
  createPot,
  createReward,
  fulfilPot,
  setRewardActive,
} from "../actions";

export type Rythme = { id: string; firstName: string; pointsPerDay: number };
export type Lot = { id: string; title: string };

const EFFETS = [
  { v: "defer", l: "Report de 24 heures" },
  { v: "swap_token", l: "Jeton d'échange" },
  { v: "streak_shield", l: "Bouclier de série" },
  { v: "inspection_immunity", l: "Immunité d'inspection" },
  { v: "double_points", l: "Double points" },
  { v: "chore_pass", l: "Pass corvée" },
] as const;

/**
 * Délai d'obtention au rythme réel de l'enfant (vue earning_rate, 28 jours
 * glissants). C'est le garde-fou du §6a : un parent qui lit « 4 mois » corrige
 * son prix tout seul, ce qui vaut mieux qu'un plafond qui l'empêcherait.
 */
function delai(cost: number, pointsPerDay: number): string {
  if (!Number.isFinite(cost) || cost <= 0) return "—";
  if (pointsPerDay <= 0) return "rythme encore inconnu";

  const jours = Math.ceil(cost / pointsPerDay);
  if (jours <= 1) return "moins d'un jour";
  if (jours < 45) return `${jours} jours`;
  const mois = Math.round(jours / 30);
  return `environ ${mois} mois`;
}

function Estimation({ cost, rythmes }: { cost: number; rythmes: Rythme[] }) {
  if (rythmes.length === 0) return null;

  return (
    <div className="card" style={{ marginBottom: 16, padding: "10px 15px" }}>
      <div className="group-label" style={{ margin: "4px 0 6px" }}>
        Au rythme actuel
      </div>
      {rythmes.map((r) => {
        const texte = delai(cost, r.pointsPerDay);
        const lointain = r.pointsPerDay > 0 && cost / r.pointsPerDay >= 45;
        return (
          <div key={r.id} className="led">
            <div>{r.firstName}</div>
            <div className="v" style={lointain ? { color: "var(--warn)" } : undefined}>
              {texte}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function RewardForm({ rythmes }: { rythmes: Rythme[] }) {
  const [state, action] = useActionState<ActionState, FormData>(createReward, {});
  const [type, setType] = useState("privilege");
  const [cost, setCost] = useState("40");
  const [effect, setEffect] = useState<string>("defer");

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
            placeholder="Choisir le film du soir"
            maxLength={120}
            required
          />
        </div>

        <div className="field">
          <label htmlFor="description">Précision</label>
          <input
            id="description"
            name="description"
            className="input"
            placeholder="Un vendredi ou un samedi."
            maxLength={300}
          />
        </div>

        <div className="field">
          <label htmlFor="type">Nature</label>
          <select
            id="type"
            name="type"
            className="input"
            value={type}
            onChange={(e) => setType(e.target.value)}
          >
            <option value="privilege">Privilège</option>
            <option value="material">Objet</option>
            <option value="in_app_effect">Effet dans l&apos;application</option>
          </select>
        </div>

        {type === "in_app_effect" ? (
          <>
            <div className="field">
              <label htmlFor="effect">Effet accordé</label>
              <select
                id="effect"
                name="effect"
                className="input"
                value={effect}
                onChange={(e) => setEffect(e.target.value)}
              >
                {EFFETS.map((e) => (
                  <option key={e.v} value={e.v}>
                    {e.l}
                  </option>
                ))}
              </select>
              {effect === "chore_pass" ? (
                <span className="hint">
                  Le pass déplace une corvée sur quelqu&apos;un d&apos;autre : il exige
                  toujours votre accord à l&apos;achat, et le remplaçant touche une prime.
                </span>
              ) : null}
            </div>

            <div className="field">
              <label htmlFor="uses">Nombre d&apos;usages</label>
              <input
                id="uses"
                name="uses"
                type="number"
                className="input tnum"
                min={1}
                max={50}
                defaultValue={1}
              />
            </div>
          </>
        ) : null}

        <div className="field">
          <label htmlFor="cost">Coût en points</label>
          <input
            id="cost"
            name="cost"
            type="number"
            className="input tnum"
            min={1}
            max={100000}
            value={cost}
            onChange={(e) => setCost(e.target.value)}
            required
          />
        </div>

        <Estimation cost={Number(cost)} rythmes={rythmes} />

        <div className="field">
          <label htmlFor="cooldownDays">Délai avant de pouvoir racheter</label>
          <input
            id="cooldownDays"
            name="cooldownDays"
            type="number"
            className="input tnum"
            min={0}
            max={365}
            placeholder="0"
          />
          <span className="hint">En jours. Vide ou zéro : rachetable sans attendre.</span>
        </div>

        <div className="field">
          <label htmlFor="minAge">Âge minimum</label>
          <input
            id="minAge"
            name="minAge"
            type="number"
            className="input tnum"
            min={0}
            max={25}
            placeholder="aucun"
          />
        </div>

        <label className="consent" style={{ margin: "4px 0 18px" }}>
          <input type="checkbox" name="requiresApproval" defaultChecked />
          <span>
            Exiger mon accord à chaque demande. Les points sont débités tout de suite et
            intégralement remboursés si je refuse.
          </span>
        </label>

        <SubmitButton pendingLabel="Création…">Mettre en boutique</SubmitButton>
      </form>
    </div>
  );
}

export function PotForm() {
  const [state, action] = useActionState<ActionState, FormData>(createPot, {});

  return (
    <div className="card">
      <form action={action}>
        <FormMessage error={state.error} ok={state.ok} />

        <div className="field">
          <label htmlFor="name">Nom de la cagnotte</label>
          <input
            id="name"
            name="name"
            className="input"
            placeholder="Sortie en famille"
            maxLength={60}
            required
          />
        </div>

        <div className="field">
          <label htmlFor="goal">Objectif en points</label>
          <input
            id="goal"
            name="goal"
            type="number"
            className="input tnum"
            min={1}
            defaultValue={1500}
            required
          />
          <span className="hint">
            Chacun y verse ce qu&apos;il veut. C&apos;est le seul endroit de
            l&apos;application où les enfants jouent ensemble plutôt que les uns contre les
            autres — un objectif hors d&apos;atteinte le rend inutile.
          </span>
        </div>

        <div className="field">
          <label htmlFor="rewardText">Ce que la famille y gagne</label>
          <input
            id="rewardText"
            name="rewardText"
            className="input"
            placeholder="Cinéma, bowling ou restaurant, au choix de toute la famille"
            maxLength={300}
          />
        </div>

        <SubmitButton pendingLabel="Ouverture…">Ouvrir la cagnotte</SubmitButton>
      </form>
    </div>
  );
}

export function AuctionForm({ lots }: { lots: Lot[] }) {
  const [state, action] = useActionState<ActionState, FormData>(createAuction, {});

  if (lots.length === 0) {
    return (
      <div className="empty">
        Créez d&apos;abord une récompense à mettre aux enchères.
      </div>
    );
  }

  return (
    <div className="card">
      <form action={action}>
        <FormMessage error={state.error} ok={state.ok} />

        <p style={{ fontSize: 12.5, color: "var(--ink-3)", margin: "0 0 16px", lineHeight: 1.5 }}>
          Les points du gagnant sont détruits, pas reversés. C&apos;est le seul mécanisme qui
          absorbe automatiquement un excès de points en circulation : mettez-y quelque chose de
          rare, sans quoi il ne servira à rien.
        </p>

        <div className="field">
          <label htmlFor="rewardId">Récompense mise en jeu</label>
          <select id="rewardId" name="rewardId" className="input" required>
            {lots.map((l) => (
              <option key={l.id} value={l.id}>
                {l.title}
              </option>
            ))}
          </select>
        </div>

        <div className="field">
          <label htmlFor="startPoints">Mise de départ</label>
          <input
            id="startPoints"
            name="startPoints"
            type="number"
            className="input tnum"
            min={1}
            defaultValue={50}
            required
          />
          <span className="hint">En dessous, aucune mise n&apos;est acceptée.</span>
        </div>

        <div className="field">
          <label htmlFor="days">Durée</label>
          <input
            id="days"
            name="days"
            type="number"
            className="input tnum"
            min={1}
            max={60}
            defaultValue={7}
            required
          />
          <span className="hint">
            En jours. La clôture est automatique chaque nuit, vous n&apos;avez rien à faire.
          </span>
        </div>

        <SubmitButton pendingLabel="Ouverture…">Ouvrir l&apos;enchère</SubmitButton>
      </form>
    </div>
  );
}

export function AuctionClose({ auctionId, best }: { auctionId: string; best: number }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);

  return (
    <div style={{ marginTop: 11 }}>
      <button
        className="btn"
        style={{ padding: "8px 14px", minHeight: 40, fontSize: 13 }}
        disabled={pending}
        onClick={() =>
          start(async () => {
            const res = await closeAuction(auctionId);
            setMsg(res.error ?? res.ok ?? null);
          })
        }
      >
        {pending ? "…" : best > 0 ? "Clore maintenant" : "Clore sans preneur"}
      </button>
      {msg ? (
        <span style={{ fontSize: 12, color: "var(--ink-3)", marginLeft: 10 }}>{msg}</span>
      ) : null}
    </div>
  );
}

export function RewardToggle({ rewardId, active }: { rewardId: string; active: boolean }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);

  return (
    <div style={{ display: "flex", alignItems: "center", gap: 9 }}>
      <button
        className="btn"
        style={{ padding: "7px 13px", minHeight: 38, fontSize: 12.5, borderRadius: 999 }}
        disabled={pending}
        onClick={() =>
          start(async () => {
            const res = await setRewardActive(rewardId, !active);
            setMsg(res.error ?? null);
          })
        }
      >
        {pending ? "…" : active ? "Retirer" : "Remettre"}
      </button>
      {msg ? <span style={{ fontSize: 11.5, color: "var(--danger)" }}>{msg}</span> : null}
    </div>
  );
}

export function PotActions({
  potId,
  potName,
  achieved,
  contributed,
}: {
  potId: string;
  potName: string;
  achieved: boolean;
  contributed: number;
}) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState(false);

  return (
    <div style={{ marginTop: 12 }}>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        {achieved ? (
          <button
            className="btn pri"
            style={{ padding: "8px 14px", minHeight: 40, fontSize: 13 }}
            disabled={pending}
            onClick={() =>
              start(async () => {
                const res = await fulfilPot(potId);
                setMsg(res.error ?? res.ok ?? null);
              })
            }
          >
            {pending ? "…" : "Marquer comme honorée"}
          </button>
        ) : null}

        <button
          className="btn"
          style={{ padding: "8px 14px", minHeight: 40, fontSize: 13 }}
          disabled={pending}
          onClick={() => setConfirmation((v) => !v)}
        >
          Annuler la cagnotte
        </button>
      </div>

      {confirmation ? (
        <div className="card" style={{ marginTop: 10, padding: "12px 14px" }}>
          <div style={{ fontSize: 13, lineHeight: 1.5 }}>
            Annuler « {potName} » ?{" "}
            {contributed > 0
              ? `Les ${contributed} points déjà versés seront rendus à ceux qui les ont donnés.`
              : "Rien n'a encore été versé."}
          </div>
          <button
            className="btn"
            style={{
              padding: "8px 14px",
              minHeight: 40,
              fontSize: 13,
              marginTop: 10,
              color: "var(--danger)",
              borderColor: "color-mix(in oklab, var(--danger) 40%, transparent)",
            }}
            disabled={pending}
            onClick={() =>
              start(async () => {
                const res = await cancelPot(potId);
                setMsg(res.error ?? res.ok ?? null);
                setConfirmation(false);
              })
            }
          >
            {pending ? "…" : "Oui, annuler et rembourser"}
          </button>
        </div>
      ) : null}

      {msg ? (
        <div style={{ fontSize: 12, color: "var(--ink-3)", marginTop: 8 }}>{msg}</div>
      ) : null}
    </div>
  );
}
