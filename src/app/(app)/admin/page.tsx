import Link from "next/link";
import { requireParent } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { monthBounds, shortDate, timeOfDay, todayInTimezone } from "@/lib/domain/dates";
import { PurchaseCard, ReviewCard } from "./review-card";

export const dynamic = "force-dynamic";
export const metadata = { title: "Espace parent" };

export default async function AdminPage() {
  const { family, settings } = await requireParent();
  const supabase = await createClient();
  const [moisDebut, moisFin] = monthBounds(todayInTimezone(family.timezone));

  const [{ data: pendingOcc }, { data: purchases }, { data: debts }, { data: members }] =
    await Promise.all([
      supabase
        .from("task_occurrences")
        .select(
          "id, task_id, scheduled_for, completed_at, assignee_id, original_assignee_id",
        )
        .eq("status", "done")
        .order("completed_at", { ascending: true })
        .limit(30),
      supabase
        .from("reward_purchases")
        .select("id, reward_id, profile_id, cost_points, requested_at")
        .eq("status", "pending")
        .order("requested_at", { ascending: true })
        .limit(20),
      supabase.from("rotation_debts").select("*").limit(20),
      supabase.from("profiles").select("id, first_name, role, is_active"),
    ]);

  // Enveloppe mensuelle (§6b) : ce que les occurrences déjà planifiées ce mois-ci
  // peuvent distribuer, primes de substitution exclues.
  const { data: moisOcc } = await supabase
    .from("task_occurrences")
    .select("task_id")
    .gte("scheduled_for", moisDebut)
    .lte("scheduled_for", moisFin)
    .limit(3000);

  const taskIds = [...new Set((pendingOcc ?? []).map((o) => o.task_id))];
  const rewardIds = [...new Set((purchases ?? []).map((p) => p.reward_id))];
  const debtTaskIds = [...new Set((debts ?? []).map((d) => d.task_id).filter(Boolean))] as string[];
  const moisTaskIds = [...new Set((moisOcc ?? []).map((o) => o.task_id))];

  const [{ data: tasks }, { data: rewards }] = await Promise.all([
    [...taskIds, ...debtTaskIds, ...moisTaskIds].length
      ? supabase
          .from("tasks")
          .select("id, title, points")
          .in("id", [...new Set([...taskIds, ...debtTaskIds, ...moisTaskIds])])
      : Promise.resolve({ data: [] as { id: string; title: string; points: number }[] }),
    rewardIds.length
      ? supabase.from("rewards").select("id, title").in("id", rewardIds)
      : Promise.resolve({ data: [] as { id: string; title: string }[] }),
  ]);

  const taskById = new Map((tasks ?? []).map((t) => [t.id, t]));
  const rewardById = new Map((rewards ?? []).map((r) => [r.id, r]));
  const nameById = new Map((members ?? []).map((m) => [m.id, m.first_name]));

  const distribuable = (moisOcc ?? []).reduce(
    (somme, o) => somme + (taskById.get(o.task_id)?.points ?? 0),
    0,
  );
  const enveloppe = settings.monthly_point_budget;
  const depassement = enveloppe > 0 && distribuable > enveloppe;
  const partEnveloppe = enveloppe > 0 ? Math.min(100, (distribuable * 100) / enveloppe) : 0;

  const reviews = (pendingOcc ?? []).flatMap((o) => {
    const task = taskById.get(o.task_id);
    if (!task) return [];
    const substituted =
      o.original_assignee_id && o.original_assignee_id !== o.assignee_id
        ? (nameById.get(o.original_assignee_id) ?? null)
        : null;
    return [
      {
        id: o.id,
        title: task.title,
        points: task.points,
        bonus: substituted ? Math.round((task.points * settings.substitution_bonus_pct) / 100) : 0,
        who: o.assignee_id ? (nameById.get(o.assignee_id) ?? "—") : "—",
        when: `${shortDate(o.scheduled_for)}${
          o.completed_at ? ` · ${timeOfDay(o.completed_at, family.timezone)}` : ""
        }`,
        substitutedFor: substituted,
      },
    ];
  });

  return (
    <>
      <div className="eyebrow">Espace parent</div>

      <div className="hero-num">
        <span className="n tnum">{reviews.length}</span>
        <span className="lbl">
          {reviews.length === 1 ? "tâche à vérifier" : "tâches à vérifier"}
        </span>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8, marginTop: 20 }}>
        <Link href="/admin/taches" className="btn">
          Tâches
        </Link>
        <Link href="/admin/membres" className="btn">
          Membres
        </Link>
        <Link href="/admin/boutique" className="btn">
          Boutique
        </Link>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8, marginTop: 8 }}>
        <Link href="/admin/budget" className="btn">
          Budget
        </Link>
        <Link href="/admin/reglages" className="btn">
          Réglages
        </Link>
        <Link href="/admin/donnees" className="btn">
          Mes données
        </Link>
      </div>

      <div className="group-label">Enveloppe du mois</div>
      <div className="card">
        <div className="row-between">
          <span style={{ fontSize: 14, color: "var(--ink-2)" }}>Points distribuables</span>
          <span
            className="tnum"
            style={{ fontSize: 22, fontWeight: 400, color: depassement ? "var(--warn)" : undefined }}
          >
            {distribuable} / {enveloppe}
          </span>
        </div>
        <div className="meter">
          <i
            style={{
              width: `${partEnveloppe}%`,
              background: depassement ? "var(--warn)" : undefined,
            }}
          />
        </div>
        <p style={{ fontSize: 12.5, color: "var(--ink-3)", marginTop: 10, lineHeight: 1.5 }}>
          {depassement
            ? "Les tâches planifiées ce mois-ci distribuent plus que votre enveloppe. Rien ne vous en empêche : c'est une alerte, pas une limite. Mais si la boutique ne suit pas, les points perdront leur valeur."
            : "Somme des points que les tâches déjà planifiées ce mois-ci peuvent rapporter, primes de remplacement exclues."}
        </p>
      </div>

      {reviews.length > 0 ? (
        <>
          <div className="group-label">File de validation</div>
          <div className="stack">
            {reviews.map((r) => (
              <ReviewCard
                key={r.id}
                occurrenceId={r.id}
                title={r.title}
                who={r.who}
                when={r.when}
                points={r.points}
                bonus={r.bonus}
                substitutedFor={r.substitutedFor}
              />
            ))}
          </div>
        </>
      ) : (
        <div className="empty">Rien à vérifier. Tout est à jour.</div>
      )}

      {(purchases ?? []).length > 0 ? (
        <>
          <div className="group-label">Demandes de récompense</div>
          <div className="stack">
            {(purchases ?? []).map((p) => (
              <PurchaseCard
                key={p.id}
                purchaseId={p.id}
                title={rewardById.get(p.reward_id)?.title ?? "Récompense"}
                who={nameById.get(p.profile_id) ?? "—"}
                cost={p.cost_points}
              />
            ))}
          </div>
        </>
      ) : null}

      {(debts ?? []).length > 0 ? (
        <>
          <div className="group-label">Dettes de rotation</div>
          <div className="card" style={{ padding: "2px 15px" }}>
            {(debts ?? []).map((d, i) => (
              <div key={i} className="led">
                <div>
                  <div>
                    {nameById.get(d.debtor ?? "") ?? "—"} doit à{" "}
                    {nameById.get(d.creditor ?? "") ?? "—"}
                  </div>
                  <div className="s">{taskById.get(d.task_id ?? "")?.title ?? "Tâche"}</div>
                </div>
                <div className="v">
                  {d.tours_dus} tour{(d.tours_dus ?? 0) > 1 ? "s" : ""}
                </div>
              </div>
            ))}
          </div>
          <p style={{ fontSize: 12.5, color: "var(--ink-3)", marginTop: 12, lineHeight: 1.55 }}>
            Le remboursement est automatique : le débiteur reprendra le tour de son créancier dès
            qu&apos;il sera disponible. Aucune action de votre part.
          </p>
        </>
      ) : null}
    </>
  );
}
