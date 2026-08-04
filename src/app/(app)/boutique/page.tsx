import { requireSession } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { BuyButton, PotButton } from "./buy-button";

export const dynamic = "force-dynamic";
export const metadata = { title: "Boutique" };

export default async function BoutiquePage() {
  const { profile } = await requireSession();
  const supabase = await createClient();

  const [{ data: balance }, { data: rewards }, { data: pots }, { data: mine }] = await Promise.all([
    supabase.from("profile_balances").select("balance").eq("profile_id", profile.id).maybeSingle(),
    supabase
      .from("rewards")
      .select("id, title, description, type, cost_points, requires_approval, min_age")
      .eq("is_active", true)
      .order("sort_order", { ascending: true }),
    supabase.from("pot_progress").select("*"),
    supabase
      .from("reward_purchases")
      .select("id, reward_id, status, requested_at")
      .eq("profile_id", profile.id)
      .in("status", ["pending", "approved"])
      .order("requested_at", { ascending: false })
      .limit(10),
  ]);

  const points = balance?.balance ?? 0;
  const pendingByReward = new Map(
    (mine ?? []).filter((p) => p.status === "pending").map((p) => [p.reward_id, p]),
  );

  return (
    <>
      <div className="eyebrow">Boutique</div>

      <div className="hero-num">
        <span className="n tnum">{points}</span>
        <span className="lbl">points disponibles</span>
      </div>

      {(pots ?? []).length > 0 ? (
        <>
          <div className="group-label">Cagnotte familiale</div>
          <div className="stack">
            {(pots ?? []).map((pot) => (
              <div key={pot.pot_id} className="card">
                <div className="row-between">
                  <span style={{ fontSize: 14.5, fontWeight: 600 }}>{pot.name}</span>
                  <span className="pts tnum">
                    {pot.current_points} / {pot.goal_points}
                  </span>
                </div>
                {pot.reward_text ? (
                  <div style={{ fontSize: 12, color: "var(--ink-3)", marginTop: 3 }}>
                    {pot.reward_text}
                  </div>
                ) : null}
                <div className="meter">
                  <i style={{ width: `${Math.min(100, pot.percent ?? 0)}%` }} />
                </div>
                {pot.achieved_at ? (
                  <div style={{ marginTop: 12 }}>
                    <span className="chip acc">Objectif atteint</span>
                  </div>
                ) : (
                  pot.pot_id && <PotButton potId={pot.pot_id} max={points} />
                )}
              </div>
            ))}
          </div>
        </>
      ) : null}

      <div className="group-label">Pour moi</div>
      {(rewards ?? []).length === 0 ? (
        <div className="empty">Aucune récompense pour l&apos;instant.</div>
      ) : (
        <div className="stack">
          {(rewards ?? []).map((r) => {
            const waiting = pendingByReward.get(r.id);
            return (
              <div key={r.id} className="task" style={{ gridTemplateColumns: "1fr auto" }}>
                <div>
                  <div className="t">{r.title}</div>
                  {r.description ? <div className="m">{r.description}</div> : null}
                  <div className="m" style={{ marginTop: 6 }}>
                    {r.requires_approval ? <span className="chip warn">Accord parental</span> : null}
                    {r.min_age ? <span className="chip">{r.min_age} ans et plus</span> : null}
                    {waiting ? <span className="chip acc">Demande en cours</span> : null}
                  </div>
                </div>
                <BuyButton
                  rewardId={r.id}
                  cost={r.cost_points}
                  affordable={points >= r.cost_points && !waiting}
                />
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}
