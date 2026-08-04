import Link from "next/link";
import { requireParent } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { TaskForm } from "./form";

export const dynamic = "force-dynamic";
export const metadata = { title: "Tâches" };

const MODE_LABEL: Record<string, string> = {
  rotation: "Rotation",
  fixed: "Attribué",
  all_members: "Toute la famille",
  open: "Premier arrivé",
};

const FREQ_LABEL: Record<string, string> = {
  daily: "chaque jour",
  weekly: "certains jours",
  monthly: "chaque mois",
};

export default async function TachesPage() {
  await requireParent();
  const supabase = await createClient();

  const [{ data: tasks }, { data: members }, { data: assignees }] = await Promise.all([
    supabase
      .from("tasks")
      .select("id, title, points, assignment_mode, freq, is_active")
      .eq("is_active", true)
      .order("created_at", { ascending: false }),
    supabase
      .from("profiles")
      .select("id, first_name")
      .eq("is_active", true)
      .order("sort_order", { ascending: true }),
    supabase.from("task_assignees").select("task_id, profile_id, position").eq("is_active", true),
  ]);

  const nameById = new Map((members ?? []).map((m) => [m.id, m.first_name]));
  const rotationByTask = new Map<string, string[]>();
  for (const a of (assignees ?? []).sort((x, y) => x.position - y.position)) {
    const list = rotationByTask.get(a.task_id) ?? [];
    list.push(nameById.get(a.profile_id) ?? "—");
    rotationByTask.set(a.task_id, list);
  }

  return (
    <>
      <Link href="/admin" style={{ fontSize: 13, color: "var(--ink-3)" }}>
        ← Espace parent
      </Link>

      <h1 className="serif" style={{ fontSize: 30, margin: "14px 0 4px" }}>
        Tâches
      </h1>

      {(tasks ?? []).length > 0 ? (
        <>
          <div className="group-label">En cours</div>
          <div className="stack">
            {(tasks ?? []).map((t) => {
              const order = rotationByTask.get(t.id) ?? [];
              return (
                <div key={t.id} className="card">
                  <div className="row-between">
                    <span style={{ fontSize: 15, fontWeight: 550, letterSpacing: "-.008em" }}>
                      {t.title}
                    </span>
                    <span className="pts tnum">{t.points} pts</span>
                  </div>
                  <div style={{ fontSize: 12, color: "var(--ink-3)", marginTop: 3 }}>
                    {MODE_LABEL[t.assignment_mode] ?? t.assignment_mode}
                    {t.freq ? ` · ${FREQ_LABEL[t.freq] ?? t.freq}` : " · une seule fois"}
                  </div>
                  {t.assignment_mode === "rotation" && order.length > 0 ? (
                    <div className="rot">
                      {order.map((n, i) => (
                        <span key={`${t.id}-${i}`}>{n}</span>
                      ))}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        </>
      ) : (
        <div className="empty">
          Aucune tâche. Créez la première ci-dessous : les occurrences sont générées
          immédiatement, sans attendre la nuit.
        </div>
      )}

      <div className="group-label">Nouvelle tâche</div>
      <TaskForm members={members ?? []} />
    </>
  );
}
