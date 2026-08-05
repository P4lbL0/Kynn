import Link from "next/link";
import { requireParent } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { remainingLabel } from "@/lib/domain/dates";
import {
  AuctionClose,
  AuctionForm,
  PotActions,
  PotForm,
  RewardForm,
  RewardToggle,
  type Rythme,
} from "./forms";

export const dynamic = "force-dynamic";
export const metadata = { title: "Boutique" };

const TYPE_LABEL: Record<string, string> = {
  privilege: "Privilège",
  material: "Objet",
  in_app_effect: "Effet",
  currency: "Argent de poche",
};

export default async function AdminBoutiquePage() {
  await requireParent();
  const supabase = await createClient();

  const [{ data: rewards }, { data: pots }, { data: rates }, { data: members }] =
    await Promise.all([
      supabase
        .from("rewards")
        .select("id, title, description, type, cost_points, requires_approval, is_active, effect")
        .order("is_active", { ascending: false })
        .order("cost_points", { ascending: true }),
      supabase.from("pot_progress").select("*"),
      supabase.from("earning_rate").select("profile_id, points_per_day"),
      supabase.from("profiles").select("id, first_name, role, is_active"),
    ]);

  // Le délai d'obtention ne concerne que les enfants : un parent n'achète rien.
  const enfants = (members ?? []).filter((m) => m.role === "child" && m.is_active);
  const rateById = new Map((rates ?? []).map((r) => [r.profile_id, Number(r.points_per_day ?? 0)]));
  const rythmes: Rythme[] = enfants.map((m) => ({
    id: m.id,
    firstName: m.first_name,
    pointsPerDay: rateById.get(m.id) ?? 0,
  }));

  const actives = (rewards ?? []).filter((r) => r.is_active);
  const retirees = (rewards ?? []).filter((r) => !r.is_active);
  const titreParId = new Map((rewards ?? []).map((r) => [r.id, r.title]));

  const { data: auctions } = await supabase
    .from("auctions")
    .select("id, reward_id, start_points, closes_at")
    .eq("status", "open")
    .order("closes_at", { ascending: true });

  const { data: bids } = (auctions ?? []).length
    ? await supabase
        .from("auction_bids")
        .select("auction_id, points")
        .in("auction_id", (auctions ?? []).map((a) => a.id))
    : { data: [] as { auction_id: string; points: number }[] };

  const encheres = (auctions ?? []).map((a) => ({
    id: a.id,
    title: titreParId.get(a.reward_id) ?? "Récompense",
    best: (bids ?? [])
      .filter((b) => b.auction_id === a.id)
      .reduce((haut, b) => Math.max(haut, b.points), 0),
    left: remainingLabel(a.closes_at),
  }));

  return (
    <>
      <Link href="/admin" style={{ fontSize: 13, color: "var(--ink-3)" }}>
        ← Espace parent
      </Link>

      <h1 className="serif" style={{ fontSize: 30, margin: "14px 0 4px" }}>
        Boutique
      </h1>
      <p style={{ fontSize: 14, color: "var(--ink-2)", margin: "0 0 6px", lineHeight: 1.55 }}>
        Une économie de points tient debout tant qu&apos;il y a de quoi dépenser. Si la boutique
        se vide ou devient hors de prix, les points ne valent plus rien et l&apos;application
        avec.
      </p>

      <div className="group-label">Cagnottes en cours</div>
      {(pots ?? []).length === 0 ? (
        <div className="empty">
          Aucune cagnotte ouverte. C&apos;est le seul contrepoids à la compétition entre frères
          et sœurs.
        </div>
      ) : (
        <div className="stack">
          {(pots ?? []).map((pot) => (
            <div key={pot.pot_id} className="card">
              <div className="row-between">
                <span style={{ fontSize: 15, fontWeight: 550 }}>{pot.name}</span>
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
                <div style={{ marginTop: 11 }}>
                  <span className="chip acc">Objectif atteint</span>
                </div>
              ) : null}
              {pot.pot_id ? (
                <PotActions
                  potId={pot.pot_id}
                  potName={pot.name ?? "cette cagnotte"}
                  achieved={pot.achieved_at !== null}
                  contributed={pot.current_points ?? 0}
                />
              ) : null}
            </div>
          ))}
        </div>
      )}

      <div className="group-label">Nouvelle cagnotte</div>
      <PotForm />

      <div className="group-label">Récompenses en vente</div>
      {actives.length === 0 ? (
        <div className="empty">Rien en vente. Les points gagnés ne servent à rien.</div>
      ) : (
        <div className="stack">
          {actives.map((r) => (
            <div key={r.id} className="task" style={{ gridTemplateColumns: "1fr auto" }}>
              <div>
                <div className="t">{r.title}</div>
                {r.description ? <div className="m">{r.description}</div> : null}
                <div className="m" style={{ marginTop: 6 }}>
                  <span className="chip">{TYPE_LABEL[r.type] ?? r.type}</span>
                  {r.requires_approval ? <span className="chip warn">Accord parental</span> : null}
                  <span className="pts tnum">{r.cost_points} pts</span>
                </div>
              </div>
              <RewardToggle rewardId={r.id} active />
            </div>
          ))}
        </div>
      )}

      {retirees.length > 0 ? (
        <>
          <div className="group-label">Retirées de la vente</div>
          <div className="stack">
            {retirees.map((r) => (
              <div key={r.id} className="task" style={{ gridTemplateColumns: "1fr auto" }}>
                <div>
                  <div className="t" style={{ color: "var(--ink-3)" }}>
                    {r.title}
                  </div>
                  <div className="m" style={{ marginTop: 6 }}>
                    <span className="pts tnum">{r.cost_points} pts</span>
                  </div>
                </div>
                <RewardToggle rewardId={r.id} active={false} />
              </div>
            ))}
          </div>
        </>
      ) : null}

      <div className="group-label">Nouvelle récompense</div>
      <RewardForm rythmes={rythmes} />

      {encheres.length > 0 ? (
        <>
          <div className="group-label">Enchères ouvertes</div>
          <div className="stack">
            {encheres.map((e) => (
              <div key={e.id} className="card">
                <div className="row-between">
                  <span style={{ fontSize: 15, fontWeight: 550 }}>{e.title}</span>
                  <span className="pts tnum">
                    {e.best > 0 ? `${e.best} pts` : "aucune mise"}
                  </span>
                </div>
                <div style={{ fontSize: 12, color: "var(--ink-3)", marginTop: 3 }}>
                  Clôture automatique dans {e.left}
                </div>
                <AuctionClose auctionId={e.id} best={e.best} />
              </div>
            ))}
          </div>
        </>
      ) : null}

      <div className="group-label">Nouvelle enchère</div>
      <AuctionForm lots={(rewards ?? []).map((r) => ({ id: r.id, title: r.title }))} />
    </>
  );
}
