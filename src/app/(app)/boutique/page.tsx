import { requireSession } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { remainingLabel } from "@/lib/domain/dates";
import { BidButton, BuyButton, PotButton } from "./buy-button";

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

  // Enchères ouvertes. Les mises sont visibles de toute la famille : une
  // enchère dont personne ne voit le prix n'en est pas une.
  const { data: auctions } = await supabase
    .from("auctions")
    .select("id, reward_id, start_points, closes_at")
    .eq("status", "open")
    .lte("opens_at", new Date().toISOString())
    .order("closes_at", { ascending: true })
    .limit(3);

  const { data: bids } = (auctions ?? []).length
    ? await supabase
        .from("auction_bids")
        .select("auction_id, profile_id, points")
        .in("auction_id", (auctions ?? []).map((a) => a.id))
    : { data: [] as { auction_id: string; profile_id: string; points: number }[] };

  const { data: bidders } = (bids ?? []).length
    ? await supabase
        .from("profiles")
        .select("id, first_name")
        .in("id", [...new Set((bids ?? []).map((b) => b.profile_id))])
    : { data: [] as { id: string; first_name: string }[] };

  // La récompense mise aux enchères est souvent retirée de la vente : elle ne
  // figure donc pas dans la liste ci-dessus, qui ne prend que les actives.
  const { data: lots } = (auctions ?? []).length
    ? await supabase
        .from("rewards")
        .select("id, title, description")
        .in("id", (auctions ?? []).map((a) => a.reward_id))
    : { data: [] as { id: string; title: string; description: string | null }[] };

  const bidderName = new Map((bidders ?? []).map((p) => [p.id, p.first_name]));
  const rewardById = new Map((lots ?? []).map((r) => [r.id, r]));

  const encheres = (auctions ?? []).map((a) => {
    const siennes = (bids ?? []).filter((b) => b.auction_id === a.id);
    const meilleure = siennes.reduce(
      (haut, b) => (b.points > haut.points ? b : haut),
      { points: 0, profile_id: "" },
    );
    return {
      id: a.id,
      title: rewardById.get(a.reward_id)?.title ?? "Récompense",
      description: rewardById.get(a.reward_id)?.description ?? null,
      best: meilleure.points,
      bestName: meilleure.points > 0 ? (bidderName.get(meilleure.profile_id) ?? "—") : null,
      mine: meilleure.points > 0 && meilleure.profile_id === profile.id,
      minimum: Math.max(a.start_points, meilleure.points + 1),
      left: remainingLabel(a.closes_at),
    };
  });

  return (
    <>
      <div className="eyebrow">Boutique</div>

      <div className="hero-num">
        <span className="n tnum">{points}</span>
        <span className="lbl">points disponibles</span>
      </div>

      {encheres.length > 0 ? (
        <>
          <div className="group-label">
            {encheres.length > 1 ? "Enchères" : "Enchère"} en cours
          </div>
          <div className="stack">
            {encheres.map((e) => (
              <div key={e.id} className="card">
                <div className="row-between">
                  <span style={{ fontSize: 14.5, fontWeight: 600 }}>{e.title}</span>
                  <span className="pts tnum">{e.best > 0 ? `${e.best} pts` : "aucune mise"}</span>
                </div>
                {e.description ? (
                  <div style={{ fontSize: 12, color: "var(--ink-3)", marginTop: 3 }}>
                    {e.description}
                  </div>
                ) : null}

                <div className="m" style={{ marginTop: 9 }}>
                  <span className="chip">Clôture dans {e.left}</span>
                  {e.mine ? (
                    <span className="chip acc">Tu tiens le meilleur prix</span>
                  ) : e.bestName ? (
                    <span className="chip">Meilleure mise : {e.bestName}</span>
                  ) : null}
                </div>

                <BidButton auctionId={e.id} minimum={e.minimum} balance={points} />
              </div>
            ))}
          </div>
          <p style={{ fontSize: 12, color: "var(--ink-3)", marginTop: 12, lineHeight: 1.55 }}>
            Les points de celui qui remporte l&apos;enchère disparaissent au lieu de changer de
            mains. C&apos;est ce qui empêche les points de perdre leur valeur quand tout le monde
            en gagne beaucoup.
          </p>
        </>
      ) : null}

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
