import Link from "next/link";
import { requireSession } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { capitalize, longDate, shortDate, timeOfDay, todayInTimezone } from "@/lib/domain/dates";
import { TaskRow, type Membre, type TaskRowData } from "./task-row";
import { SwapInbox, type PropositionData } from "./swap-inbox";

export const dynamic = "force-dynamic";
export const metadata = { title: "Aujourd'hui" };

export default async function AujourdhuiPage() {
  const { profile, family, isParent } = await requireSession();
  const supabase = await createClient();
  const today = todayInTimezone(family.timezone);
  const maintenant = Date.now();

  // Occurrences du jour, plus celles en retard non traitées : une corvée
  // d'hier oubliée doit rester visible, pas disparaître silencieusement.
  const [{ data: rows }, { data: effects }, { data: swaps }] = await Promise.all([
    supabase
      .from("task_occurrences")
      .select(
        "id, task_id, scheduled_for, due_at, status, points_awarded, assignee_id, original_assignee_id, deferred_at",
      )
      .lte("scheduled_for", today)
      .in("status", ["pending", "claimed", "done", "validated"])
      .or(`assignee_id.eq.${profile.id},assignee_id.is.null`)
      .order("scheduled_for", { ascending: true })
      .limit(60),
    supabase
      .from("active_effects")
      .select("type, remaining, expires_at, config")
      .eq("profile_id", profile.id)
      .is("consumed_at", null),
    supabase
      .from("swap_requests")
      .select("id, occurrence_id, from_profile, offer_points, message")
      .eq("to_profile", profile.id)
      .eq("status", "pending")
      .gt("expires_at", new Date(maintenant).toISOString())
      .order("created_at", { ascending: false })
      .limit(10),
  ]);

  const occurrences = rows ?? [];
  const propositions = swaps ?? [];

  // Les occurrences visées par une proposition appartiennent à quelqu'un
  // d'autre : elles ne sont pas dans la liste ci-dessus.
  const { data: swapOccs } = propositions.length
    ? await supabase
        .from("task_occurrences")
        .select("id, task_id, scheduled_for")
        .in("id", propositions.map((s) => s.occurrence_id))
    : { data: [] as { id: string; task_id: string; scheduled_for: string }[] };

  const swapOccById = new Map((swapOccs ?? []).map((o) => [o.id, o]));
  const taskIds = [
    ...new Set([
      ...occurrences.map((o) => o.task_id),
      ...(swapOccs ?? []).map((o) => o.task_id),
    ]),
  ];

  const [{ data: tasks }, { data: members }, { data: balance }] = await Promise.all([
    taskIds.length
      ? supabase.from("tasks").select("id, title, points, type, assignment_mode").in("id", taskIds)
      : Promise.resolve({ data: [] as { id: string; title: string; points: number; type: string; assignment_mode: string }[] }),
    supabase.from("profiles").select("id, first_name, is_active"),
    supabase.from("profile_balances").select("balance").eq("profile_id", profile.id).maybeSingle(),
  ]);

  const taskById = new Map((tasks ?? []).map((t) => [t.id, t]));
  const nameById = new Map((members ?? []).map((m) => [m.id, m.first_name]));

  // Destinataires possibles d'un échange : tout membre actif sauf soi-même.
  const echangeables: Membre[] = (members ?? [])
    .filter((m) => m.is_active && m.id !== profile.id)
    .map((m) => ({ id: m.id, firstName: m.first_name }));

  // Un effet peut être restreint à une tâche : la disponibilité se juge donc
  // occurrence par occurrence, pas globalement.
  const effetDisponible = (type: string, taskId: string) =>
    (effects ?? []).some((e) => {
      if (e.type !== type) return false;
      if ((e.remaining ?? 1) <= 0) return false;
      if (e.expires_at && new Date(e.expires_at).getTime() <= maintenant) return false;
      const cible = (e.config as { task_id?: string } | null)?.task_id;
      return !cible || cible === taskId;
    });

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
      deferred: o.deferred_at !== null,
      // Les deux effets ne valent que sur une tâche qui est déjà la sienne.
      canDefer: o.assignee_id === profile.id && effetDisponible("defer", o.task_id),
      canSwap: o.assignee_id === profile.id && effetDisponible("swap_token", o.task_id),
    };
  };

  const all = occurrences.map(toRow).filter((r): r is TaskRowData => r !== null);
  const todo = all.filter((r) => r.status === "pending" || r.status === "claimed");
  const waiting = all.filter((r) => r.status === "done");
  const settled = all.filter((r) => r.status === "validated" && r.awarded !== null);

  const substitution = todo.find((r) => r.substitutedFor);
  const solde = balance?.balance ?? 0;

  const recues: PropositionData[] = propositions.flatMap((s) => {
    const occ = swapOccById.get(s.occurrence_id);
    const task = occ ? taskById.get(occ.task_id) : undefined;
    if (!occ || !task) return [];
    return [
      {
        id: s.id,
        taskTitle: task.title,
        dayLabel: shortDate(occ.scheduled_for),
        fromName: nameById.get(s.from_profile) ?? "Un membre",
        offerPoints: s.offer_points,
        message: s.message,
      },
    ];
  });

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

      {recues.length > 0 ? (
        <>
          <div className="group-label">
            Proposition{recues.length > 1 ? "s" : ""} d&apos;échange
          </div>
          <SwapInbox propositions={recues} />
        </>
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
              <TaskRow key={r.id} data={r} members={echangeables} balance={solde} />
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
          {solde}
        </span>
      </div>
    </>
  );
}
