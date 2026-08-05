"use client";

import { useState, useTransition } from "react";
import { contributeToPot, placeBid, purchaseReward } from "../actions";

export function BuyButton({
  rewardId,
  cost,
  affordable,
}: {
  rewardId: string;
  cost: number;
  affordable: boolean;
}) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);

  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 5 }}>
      <button
        className="btn"
        style={{ padding: "8px 15px", minHeight: 38, borderRadius: 999 }}
        disabled={pending || !affordable}
        onClick={() =>
          start(async () => {
            const res = await purchaseReward(rewardId);
            setMsg(res.error ?? res.ok ?? null);
          })
        }
      >
        {pending ? "…" : cost}
      </button>
      {msg ? (
        <span style={{ fontSize: 11, color: "var(--ink-3)", maxWidth: 150, textAlign: "right" }}>
          {msg}
        </span>
      ) : null}
    </div>
  );
}

/**
 * Mise sur une enchère. Rien n'est débité ici : le prélèvement n'a lieu qu'à la
 * clôture, sur celui qui tient encore le meilleur prix et qui a toujours les
 * points. C'est dit sous le bouton, parce qu'un enfant qui croit ses points
 * bloqués pendant une semaine ne mise pas.
 */
export function BidButton({
  auctionId,
  minimum,
  balance,
}: {
  auctionId: string;
  minimum: number;
  balance: number;
}) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  const [points, setPoints] = useState(String(minimum));

  const trop = Number(points) > balance;

  return (
    <div style={{ marginTop: 13 }}>
      <div style={{ display: "flex", gap: 8, alignItems: "flex-end", flexWrap: "wrap" }}>
        <label style={{ flex: "1 1 120px", fontSize: 12, color: "var(--ink-2)", fontWeight: 620 }}>
          Ma mise
          <input
            className="input tnum"
            style={{ marginTop: 5, minHeight: 42, fontSize: 15 }}
            type="number"
            inputMode="numeric"
            min={minimum}
            max={balance}
            value={points}
            onChange={(e) => setPoints(e.target.value)}
          />
        </label>
        <button
          className="btn pri"
          style={{ padding: "10px 16px", minHeight: 42, fontSize: 13 }}
          disabled={pending || trop || Number(points) < minimum}
          onClick={() =>
            start(async () => {
              const res = await placeBid(auctionId, Number(points) || 0);
              setMsg(res.error ?? res.ok ?? null);
            })
          }
        >
          {pending ? "…" : "Miser"}
        </button>
      </div>

      <div style={{ fontSize: 11.5, color: "var(--ink-3)", marginTop: 7, lineHeight: 1.45 }}>
        {trop
          ? "Tu n'as pas assez de points pour cette mise."
          : "Rien n'est prélevé maintenant. Tes points ne partent que si tu gagnes."}
      </div>
      {msg ? (
        <div style={{ fontSize: 12, color: "var(--ink-2)", marginTop: 6 }}>{msg}</div>
      ) : null}
    </div>
  );
}

export function PotButton({ potId, max }: { potId: string; max: number }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  const amount = Math.min(20, max);

  if (max < 5) return null;

  return (
    <div style={{ marginTop: 14 }}>
      <button
        className="btn"
        style={{ padding: "8px 15px", minHeight: 38 }}
        disabled={pending}
        onClick={() =>
          start(async () => {
            const res = await contributeToPot(potId, amount);
            setMsg(res.error ?? res.ok ?? null);
          })
        }
      >
        {pending ? "Versement…" : `Verser ${amount} points`}
      </button>
      {msg ? (
        <span style={{ fontSize: 12, color: "var(--ink-3)", marginLeft: 10 }}>{msg}</span>
      ) : null}
    </div>
  );
}
