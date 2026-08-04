"use client";

import { useState, useTransition } from "react";
import { contributeToPot, purchaseReward } from "../actions";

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
