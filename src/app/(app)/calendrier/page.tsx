import { requireSession } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { IconLock, IconRotate } from "@/components/icons";
import { addDays, capitalize, longDate, timeOfDay, todayInTimezone } from "@/lib/domain/dates";

export const dynamic = "force-dynamic";
export const metadata = { title: "Calendrier" };

const KIND_LABEL: Record<string, string> = {
  medical: "Rendez-vous médical",
  school: "École",
  sport: "Sport",
  family: "Famille",
  other: "Autre",
};

export default async function CalendrierPage() {
  const { family } = await requireSession();
  const supabase = await createClient();

  const today = todayInTimezone(family.timezone);
  const horizon = addDays(today, 13);

  const [{ data: events }, { data: occurrences }, { data: members }] = await Promise.all([
    supabase
      .from("events")
      .select("id, title, kind, starts_at, all_day, location, visibility")
      .gte("starts_at", `${today}T00:00:00Z`)
      .lte("starts_at", `${horizon}T23:59:59Z`)
      .order("starts_at", { ascending: true }),
    supabase
      .from("task_occurrences")
      .select("id, task_id, scheduled_for, due_at, assignee_id, original_assignee_id, status")
      .gte("scheduled_for", today)
      .lte("scheduled_for", horizon)
      .order("scheduled_for", { ascending: true })
      .limit(200),
    supabase.from("profiles").select("id, first_name"),
  ]);

  const taskIds = [...new Set((occurrences ?? []).map((o) => o.task_id))];
  const { data: tasks } = taskIds.length
    ? await supabase.from("tasks").select("id, title").in("id", taskIds)
    : { data: [] as { id: string; title: string }[] };

  const taskTitle = new Map((tasks ?? []).map((t) => [t.id, t.title]));
  const nameById = new Map((members ?? []).map((m) => [m.id, m.first_name]));

  type Entry = {
    key: string;
    date: string;
    time: string | null;
    title: string;
    sub: string;
    chip?: "rotation" | "prive";
  };

  const byDate = new Map<string, Entry[]>();
  const push = (e: Entry) => {
    const list = byDate.get(e.date) ?? [];
    list.push(e);
    byDate.set(e.date, list);
  };

  for (const ev of events ?? []) {
    const date = new Intl.DateTimeFormat("en-CA", {
      timeZone: family.timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date(ev.starts_at));

    push({
      key: `e-${ev.id}`,
      date,
      time: ev.all_day ? null : timeOfDay(ev.starts_at, family.timezone),
      title: ev.title,
      sub: [KIND_LABEL[ev.kind] ?? "", ev.location ?? ""].filter(Boolean).join(" · "),
      chip: ev.visibility === "participants_only" ? "prive" : undefined,
    });
  }

  for (const o of occurrences ?? []) {
    if (o.status === "validated" || o.status === "skipped") continue;
    const who = o.assignee_id ? nameById.get(o.assignee_id) : null;
    const from = o.original_assignee_id ? nameById.get(o.original_assignee_id) : null;
    push({
      key: `o-${o.id}`,
      date: o.scheduled_for,
      time: timeOfDay(o.due_at, family.timezone),
      title: taskTitle.get(o.task_id) ?? "Tâche",
      sub: from && who ? `${who} remplace ${from}` : (who ?? "À prendre"),
      chip: from ? "rotation" : undefined,
    });
  }

  const days = [...byDate.keys()].sort();

  return (
    <>
      <div className="eyebrow">Deux prochaines semaines</div>
      <h1 className="serif" style={{ fontSize: 30, margin: "10px 0 4px" }}>
        Calendrier
      </h1>

      {days.length === 0 ? (
        <div className="empty">Rien de prévu pour l&apos;instant.</div>
      ) : (
        days.map((date) => {
          const list = (byDate.get(date) ?? []).sort((a, b) =>
            (a.time ?? "00:00").localeCompare(b.time ?? "00:00"),
          );
          return (
            <div key={date}>
              <div className="group-label">
                {date === today ? "Aujourd'hui" : capitalize(longDate(date, family.timezone))}
              </div>
              <div className="card" style={{ padding: "2px 15px" }}>
                {list.map((e) => (
                  <div
                    key={e.key}
                    className="led"
                    style={{ gridTemplateColumns: "54px 1fr", alignItems: "start" }}
                  >
                    <div
                      className="s tnum"
                      style={{ fontWeight: 620, paddingTop: 2, color: "var(--ink-3)" }}
                    >
                      {e.time ?? "jour"}
                    </div>
                    <div>
                      <div style={{ fontWeight: 550, letterSpacing: "-.005em" }}>{e.title}</div>
                      {e.sub ? <div className="s">{e.sub}</div> : null}
                      {e.chip === "rotation" ? (
                        <div style={{ marginTop: 7 }}>
                          <span className="chip acc">
                            <IconRotate /> Rotation
                          </span>
                        </div>
                      ) : null}
                      {e.chip === "prive" ? (
                        <div style={{ marginTop: 7 }}>
                          <span className="chip">
                            <IconLock /> Privé
                          </span>
                        </div>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          );
        })
      )}
    </>
  );
}
