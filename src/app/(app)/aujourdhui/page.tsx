import Link from "next/link";
import { requireSession } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { capitalize, longDate, timeOfDay, todayInTimezone } from "@/lib/domain/dates";
import { TaskRow, type TaskRowData } from "./task-row";

export const dynamic = "force-dynamic";
export const metadata = { title: "Aujourd'hui" };

export default async function AujourdhuiPage() {
  const { profile, family, isParent } = await requireSession();
  const supabase = await createClient();
  const today = todayInTimezone(family.timezone);

  // Occurrences du jour, plus celles en retard non traitées : une corvée
  // d'hier oubliée doit rester visible, pas disparaître silencieusement.
  const { data: rows } = await supabase
    .from("task_occurrences")
    .select(
      "id, task_id, scheduled_for, due_at, status, points_awarded, assignee_id, original_assignee_id",
    )
    .lte("scheduled_for", today)
    .in("status", ["pending", "claimed", "done", "validated"])
    .or(`assignee_id.eq.${profile.id},assignee_id.is.null`)
    .order("scheduled_for", { ascending: true })
    .limit(60);

  const occurrences = rows ?? [];
  const taskIds = [...new Set(occurrences.map((o) => o.task_id))];

  const [{ data: tasks }, { data: members }, { data: balance }] = await Promise.all([
    taskIds.length
      ? supabase.from("tasks").select("id, title, points, type, assignment_mode").in("id", taskIds)
      : Promise.resolve({ data: [] as { id: string; title: string; points: number; type: string; assignment_mode: string }[] }),
    supabase.from("profiles").select("id, first_name"),
    supabase.from("profile_balances").select("balance").eq("profile_id", profile.id).maybeSingle(),
  ]);

  const taskById = new Map((tasks ?? []).map((t) => [t.id, t]));
  const nameById = new Map((members ?? []).map((m) => [m.id, m.first_name]));

  const toRow = (o: (typeof occurrences)[number]): TaskRowData | null => {
    const task = taskById.get(o.task_id);
    if (!task) return null;
    return {
      id: o.id,
      title: task.title,
      points: task.points,
      status: o.status,
      dueLabel: timeOfDay(o.due_at, family.timezone),
      substitutedFor:
        o.original_assignee_id && o.original_assignee_id !== o.assignee_id
          ? (nameById.get(o.original_assignee_id) ?? null)
          : null,
      isHabit: task.type === "habit",
      awarded: o.points_awarded,
      open: o.assignee_id === null,
    };
  };

  const all = occurrences.map(toRow).filter((r): r is TaskRowData => r !== null);
  const todo = all.filter((r) => r.status === "pending" || r.status === "claimed");
  const waiting = all.filter((r) => r.status === "done");
  const settled = all.filter((r) => r.status === "validated" && r.awarded !== null);

  const substitution = todo.find((r) => r.substitutedFor);

  // File de validation, pour les parents uniquement.
  let toReview = 0;
  if (isParent) {
    const { count } = await supabase
      .from("task_occurrences")
      .select("id", { count: "exact", head: true })
      .eq("status", "done");
    toReview = count ?? 0;
  }

  return (
    <>
      <div className="eyebrow">{capitalize(longDate(today, family.timezone))}</div>

      <div className="hero-num">
        <span className="n tnum">{todo.length}</span>
        <span className="lbl">
          {todo.length === 0
            ? "rien à faire, tout est déclaré"
            : todo.length === 1
              ? "tâche à faire"
              : "tâches à faire"}
        </span>
      </div>

      {isParent && toReview > 0 ? (
        <Link href="/admin" className="btn block" style={{ marginTop: 18 }}>
          {toReview} tâche{toReview > 1 ? "s" : ""} à vérifier
        </Link>
      ) : null}

      {substitution ? (
        <>
          <div className="group-label">Remplacement</div>
          <div className="subst">
            <div className="h">Tu remplaces {substitution.substitutedFor}</div>
            <div className="b">
              Tu touches les points de la tâche plus une prime, et un tour te sera rendu dès que
              possible. Le registre s&apos;en occupe, personne n&apos;a à arbitrer.
            </div>
          </div>
        </>
      ) : null}

      {todo.length > 0 ? (
        <>
          <div className="group-label">À faire</div>
          <div className="stack">
            {todo.map((r) => (
              <TaskRow key={r.id} data={r} />
            ))}
          </div>
        </>
      ) : null}

      {waiting.length > 0 ? (
        <>
          <div className="group-label">En attente de vérification</div>
          <div className="stack">
            {waiting.map((r) => (
              <TaskRow key={r.id} data={r} />
            ))}
          </div>
        </>
      ) : null}

      {settled.length > 0 ? (
        <>
          <div className="group-label">Validé</div>
          <div className="stack">
            {settled.slice(0, 6).map((r) => (
              <TaskRow key={r.id} data={r} />
            ))}
          </div>
        </>
      ) : null}

      {all.length === 0 ? (
        <div className="empty">
          Aucune tâche pour aujourd&apos;hui.
          {isParent ? (
            <>
              <br />
              <Link href="/admin/taches" style={{ color: "var(--accent-ink)" }}>
                Créer une première tâche
              </Link>
            </>
          ) : null}
        </div>
      ) : null}

      <div className="group-label">Mon solde</div>
      <div className="card row-between">
        <span style={{ fontSize: 14, color: "var(--ink-2)" }}>Points disponibles</span>
        <span className="tnum" style={{ fontSize: 26, fontWeight: 300, letterSpacing: "-.03em" }}>
          {balance?.balance ?? 0}
        </span>
      </div>
    </>
  );
}
