import { requireSession } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { signOut } from "@/app/(auth)/actions";
import { NotificationSettings } from "./notifications";
import { Tirelire } from "./tirelire";

export const dynamic = "force-dynamic";
export const metadata = { title: "Moi" };

const EFFECT_LABELS: Record<string, string> = {
  chore_pass: "Pass corvée",
  double_points: "Double points",
  streak_shield: "Bouclier de série",
  defer: "Report de 24 heures",
  swap_token: "Jeton d'échange",
  inspection_immunity: "Immunité d'inspection",
  first_pick: "Choix prioritaire",
};

const REASON_LABELS: Record<string, string> = {
  task_validated: "Tâche validée",
  quality_bonus: "Bonus de qualité",
  early_bonus: "Bonus d'avance",
  substitution_bonus: "Prime de remplacement",
  penalty: "Retrait",
  purchase: "Achat",
  purchase_refund: "Remboursement",
  transfer_in: "Échange reçu",
  transfer_out: "Échange versé",
  currency_conversion: "Converti en euros",
  pot_contribution: "Versé à la cagnotte",
  manual_adjustment: "Ajustement",
  auction: "Enchère",
};

export default async function MoiPage() {
  const { profile, settings, isParent } = await requireSession();
  const supabase = await createClient();

  const [{ data: balance }, { data: effects }, { data: streaks }, { data: ledger }] =
    await Promise.all([
      supabase.from("profile_balances").select("*").eq("profile_id", profile.id).maybeSingle(),
      supabase
        .from("active_effects")
        .select("id, type, remaining, expires_at")
        .eq("profile_id", profile.id)
        .is("consumed_at", null)
        .order("created_at", { ascending: false }),
      supabase
        .from("habit_streaks")
        .select("task_id, current_len, best_len")
        .eq("profile_id", profile.id)
        .gt("current_len", 0)
        .order("current_len", { ascending: false })
        .limit(3),
      supabase
        .from("point_transactions")
        .select("id, delta, reason, note, created_at")
        .eq("profile_id", profile.id)
        .order("created_at", { ascending: false })
        .limit(15),
    ]);

  // Tirelire : la policy ne rend que la sienne, et la vue borne déjà le solde à
  // zéro pour un enfant de moins de douze ans.
  const [{ data: tirelire }, { data: conversions }] = await Promise.all([
    supabase
      .from("budget_account_balances")
      .select("account_id, balance_cents")
      .eq("owner_profile_id", profile.id)
      .eq("type", "child_envelope")
      .maybeSingle(),
    supabase
      .from("point_transactions")
      .select("delta")
      .eq("profile_id", profile.id)
      .eq("reason", "currency_conversion")
      .gte("created_at", new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString()),
  ]);

  const dejaConverti = (conversions ?? []).reduce((somme, t) => somme - t.delta, 0);

  const streakTaskIds = (streaks ?? []).map((s) => s.task_id);
  const { data: streakTasks } = streakTaskIds.length
    ? await supabase.from("tasks").select("id, title").in("id", streakTaskIds)
    : { data: [] as { id: string; title: string }[] };
  const streakTitle = new Map((streakTasks ?? []).map((t) => [t.id, t.title]));

  const live = (effects ?? []).filter(
    (e) => !e.expires_at || new Date(e.expires_at) > new Date(),
  );

  return (
    <>
      <div className="eyebrow">{profile.first_name}</div>

      <div className="hero-num">
        <span className="n tnum">{balance?.balance ?? 0}</span>
        <span className="lbl">points disponibles</span>
      </div>

      <div style={{ display: "flex", gap: 8, marginTop: 14, flexWrap: "wrap" }}>
        <span className="chip acc">+{balance?.earned_this_month ?? 0} ce mois</span>
        <span className="chip">−{balance?.spent_this_month ?? 0} dépensés</span>
      </div>

      {live.length > 0 ? (
        <>
          <div className="group-label">Effets actifs</div>
          <div className="card" style={{ padding: "2px 15px" }}>
            {live.map((e) => (
              <div key={e.id} className="led">
                <div>
                  <div>{EFFECT_LABELS[e.type] ?? e.type}</div>
                  {e.expires_at ? (
                    <div className="s">
                      Expire le{" "}
                      {new Intl.DateTimeFormat("fr-FR", {
                        day: "numeric",
                        month: "long",
                      }).format(new Date(e.expires_at))}
                    </div>
                  ) : null}
                </div>
                <div className="v">
                  {e.remaining !== null ? `${e.remaining} usage${e.remaining > 1 ? "s" : ""}` : "Actif"}
                </div>
              </div>
            ))}
          </div>
        </>
      ) : null}

      {(streaks ?? []).length > 0 ? (
        <>
          <div className="group-label">Séries</div>
          <div className="stack">
            {(streaks ?? []).map((s) => (
              <div key={s.task_id} className="card">
                <div style={{ display: "flex", alignItems: "baseline", gap: 12 }}>
                  <span
                    className="tnum"
                    style={{ fontSize: 34, fontWeight: 200, letterSpacing: "-.04em", lineHeight: 1 }}
                  >
                    {s.current_len}
                  </span>
                  <div>
                    <div style={{ fontSize: 14, fontWeight: 550 }}>
                      jours — {streakTitle.get(s.task_id) ?? "habitude"}
                    </div>
                    <div style={{ fontSize: 12, color: "var(--ink-3)" }}>
                      Meilleure série : {s.best_len} jours
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </>
      ) : null}

      <div className="group-label">Grand livre</div>
      {(ledger ?? []).length === 0 ? (
        <div className="empty">Aucun mouvement pour l&apos;instant.</div>
      ) : (
        <div className="card" style={{ padding: "2px 15px" }}>
          {(ledger ?? []).map((t) => (
            <div key={t.id} className="led">
              <div>
                <div>{t.note || (REASON_LABELS[t.reason] ?? t.reason)}</div>
                <div className="s">
                  {REASON_LABELS[t.reason] ?? t.reason} ·{" "}
                  {new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short" }).format(
                    new Date(t.created_at),
                  )}
                </div>
              </div>
              <div className={`v${t.delta > 0 ? " pos" : ""}`}>
                {t.delta > 0 ? `+${t.delta}` : t.delta}
              </div>
            </div>
          ))}
        </div>
      )}

      {tirelire && !isParent ? (
        <Tirelire
          soldeCentimes={Number(tirelire.balance_cents ?? 0)}
          conversionActive={settings.allow_points_to_currency}
          taux={settings.points_per_currency_unit}
          plafond={settings.monthly_conversion_cap_points}
          dejaConverti={dejaConverti}
          pointsDisponibles={balance?.balance ?? 0}
        />
      ) : null}

      <NotificationSettings clePublique={process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? ""} />

      <div className="group-label">Compte</div>
      <form action={signOut}>
        <button type="submit" className="btn block">
          Se déconnecter
        </button>
      </form>
    </>
  );
}
