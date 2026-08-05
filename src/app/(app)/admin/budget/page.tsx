import Link from "next/link";
import { requireParent } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { monthBounds, shortDate, todayInTimezone } from "@/lib/domain/dates";
import {
  formaterCentimes,
  LIBELLES_NATURE_CATEGORIE,
  LIBELLES_TYPE_COMPTE,
} from "@/lib/domain/argent";
import { EnvelopeOpener } from "./envelope-opener";
import {
  AccountForm,
  ArchiveAccountButton,
  CategoryForm,
  ConversionSettings,
  DeleteTransactionButton,
  RecurringActions,
  RecurringForm,
  TransactionForm,
  TransferForm,
} from "./forms";

export const dynamic = "force-dynamic";
export const metadata = { title: "Budget du foyer" };

export default async function BudgetPage() {
  const { family, settings } = await requireParent();
  const supabase = await createClient();

  const aujourdhui = todayInTimezone(family.timezone);
  const [moisDebut, moisFin] = monthBounds(aujourdhui);

  const [{ data: soldes }, { data: categories }, { data: recurrents }, { data: membres }] =
    await Promise.all([
      supabase
        .from("budget_account_balances")
        .select("account_id, name, type, owner_profile_id, is_active, balance_cents")
        .eq("is_active", true)
        .order("type"),
      supabase.from("budget_categories").select("id, name, kind").order("kind").order("name"),
      supabase
        .from("budget_recurrings")
        .select("id, label, amount_cents, account_id, next_due_on, freq, auto_post")
        .eq("is_active", true)
        .order("next_due_on"),
      supabase.from("profiles").select("id, first_name, role, is_active").eq("is_active", true),
    ]);

  const [{ data: ecrituresDuMois }, { data: dernieres }, { data: soldesPoints }] =
    await Promise.all([
      supabase
        .from("budget_transactions")
        .select("amount_cents, category_id")
        .gte("occurred_on", moisDebut)
        .lte("occurred_on", moisFin)
        .limit(3000),
      supabase
        .from("budget_transactions")
        .select("id, label, amount_cents, occurred_on, account_id, category_id, point_transaction_id")
        .order("occurred_on", { ascending: false })
        .order("created_at", { ascending: false })
        .limit(25),
      supabase.from("profile_balances").select("profile_id, balance"),
    ]);

  // La vue expose des colonnes nullables : on les normalise une fois ici plutôt
  // que de semer des `!` dans tout le rendu.
  const comptes = (soldes ?? [])
    .filter((c): c is typeof c & { account_id: string } => Boolean(c.account_id))
    .map((c) => ({
      id: c.account_id,
      name: c.name ?? "Compte",
      type: c.type ?? "checking",
      ownerProfileId: c.owner_profile_id,
      solde: Number(c.balance_cents ?? 0),
    }));

  const comptesFoyer = comptes.filter((c) => c.type !== "child_envelope");
  const tirelires = comptes.filter((c) => c.type === "child_envelope");
  const nomCompte = new Map(comptes.map((c) => [c.id, c.name]));
  const nomCategorie = new Map((categories ?? []).map((c) => [c.id, c.name]));
  const natureCategorie = new Map((categories ?? []).map((c) => [c.id, c.kind]));
  const pointsPar = new Map((soldesPoints ?? []).map((s) => [s.profile_id, s.balance ?? 0]));

  const enfants = (membres ?? [])
    .filter((m) => m.role === "child")
    .map((m) => ({
      id: m.id,
      firstName: m.first_name,
      points: pointsPar.get(m.id) ?? 0,
      hasEnvelope: tirelires.some((t) => t.ownerProfileId === m.id),
    }));

  // Trésorerie du foyer : les tirelires en sont exclues, l'argent y est déjà
  // promis à quelqu'un.
  const tresorerie = comptesFoyer.reduce((somme, c) => somme + c.solde, 0);

  let entrees = 0;
  let sorties = 0;
  const parNature = new Map<string, number>();
  for (const e of ecrituresDuMois ?? []) {
    const montant = Number(e.amount_cents);
    if (montant > 0) entrees += montant;
    else sorties += -montant;

    const nature = e.category_id ? natureCategorie.get(e.category_id) : null;
    const cle = nature ?? "sans";
    parNature.set(cle, (parNature.get(cle) ?? 0) + Math.abs(montant));
  }

  const reste = entrees - sorties;
  const echus = (recurrents ?? []).filter((r) => !r.auto_post && r.next_due_on <= aujourdhui);

  return (
    <>
      <Link href="/admin" style={{ fontSize: 13, color: "var(--ink-3)" }}>
        ← Espace parent
      </Link>
      <h1 className="serif" style={{ fontSize: 30, margin: "14px 0 4px" }}>
        Budget du foyer
      </h1>
      <p style={{ fontSize: 13.5, color: "var(--ink-2)", margin: "0 0 4px", lineHeight: 1.55 }}>
        Visible des parents seulement. Aucun enfant ne lit cette page, ni les comptes, ni les
        montants — chacun voit uniquement sa propre tirelire.
      </p>

      <div className="hero-num">
        <span className="n tnum">{formaterCentimes(tresorerie)}</span>
        <span className="lbl">sur les comptes du foyer</span>
      </div>

      <div style={{ display: "flex", gap: 8, marginTop: 14, flexWrap: "wrap" }}>
        <span className="chip acc">+{formaterCentimes(entrees)} ce mois</span>
        <span className="chip">−{formaterCentimes(sorties)} ce mois</span>
        <span className={`chip${reste < 0 ? " warn" : ""}`}>
          Reste {formaterCentimes(reste)}
        </span>
      </div>

      {echus.length > 0 ? (
        <>
          <div className="group-label">À confirmer</div>
          <div className="stack">
            {echus.map((r) => (
              <div key={r.id} className="card">
                <div className="row-between">
                  <div>
                    <div style={{ fontSize: 15, fontWeight: 550 }}>{r.label}</div>
                    <div style={{ fontSize: 12, color: "var(--ink-3)", marginTop: 2 }}>
                      Échéance du {shortDate(r.next_due_on)} · {nomCompte.get(r.account_id)}
                    </div>
                  </div>
                  <span className="tnum" style={{ fontWeight: 650 }}>
                    {formaterCentimes(Number(r.amount_cents))}
                  </span>
                </div>
                <div style={{ marginTop: 11 }}>
                  <RecurringActions recurringId={r.id} echu />
                </div>
              </div>
            ))}
          </div>
        </>
      ) : null}

      <div className="group-label">Comptes</div>
      {comptesFoyer.length === 0 ? (
        <div className="empty">
          Aucun compte. Ouvrez-en un ci-dessous : un compte courant suffit pour commencer.
        </div>
      ) : (
        <div className="stack">
          {comptesFoyer.map((c) => (
            <div key={c.id} className="card">
              <div className="row-between">
                <div>
                  <div style={{ fontSize: 15, fontWeight: 550 }}>{c.name}</div>
                  <div style={{ fontSize: 12, color: "var(--ink-3)", marginTop: 2 }}>
                    {LIBELLES_TYPE_COMPTE[c.type] ?? c.type}
                  </div>
                </div>
                <span
                  className="tnum"
                  style={{
                    fontSize: 20,
                    fontWeight: 400,
                    color: c.solde < 0 ? "var(--warn)" : undefined,
                  }}
                >
                  {formaterCentimes(c.solde)}
                </span>
              </div>
              <div style={{ marginTop: 11, display: "flex", gap: 8, alignItems: "center" }}>
                <ArchiveAccountButton accountId={c.id} />
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="group-label">Ouvrir un compte</div>
      <AccountForm />

      <div className="group-label">Nouvelle écriture</div>
      {comptesFoyer.length === 0 ? (
        <div className="empty">Ouvrez d&apos;abord un compte.</div>
      ) : (
        <TransactionForm
          comptes={comptes}
          categories={categories ?? []}
          aujourdhui={aujourdhui}
        />
      )}

      <div className="group-label">Dernières écritures</div>
      {(dernieres ?? []).length === 0 ? (
        <div className="empty">Rien encore.</div>
      ) : (
        <div className="stack">
          {(dernieres ?? []).map((t) => (
            <div key={t.id} className="card">
              <div className="row-between">
                <div>
                  <div style={{ fontSize: 14.5 }}>{t.label}</div>
                  <div style={{ fontSize: 11.5, color: "var(--ink-3)", marginTop: 2 }}>
                    {shortDate(t.occurred_on)} · {nomCompte.get(t.account_id) ?? "—"}
                    {t.category_id ? ` · ${nomCategorie.get(t.category_id) ?? ""}` : ""}
                    {t.point_transaction_id ? " · conversion de points" : ""}
                  </div>
                </div>
                <span
                  className="tnum"
                  style={{
                    fontWeight: 650,
                    color: Number(t.amount_cents) > 0 ? "var(--accent-ink)" : undefined,
                  }}
                >
                  {formaterCentimes(Number(t.amount_cents))}
                </span>
              </div>
              {t.point_transaction_id ? null : (
                <div style={{ marginTop: 10 }}>
                  <DeleteTransactionButton transactionId={t.id} />
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      <div className="group-label">Répartition du mois</div>
      <div className="card" style={{ padding: "2px 15px" }}>
        {["income", "fixed_expense", "variable_expense", "saving", "sans"].map((nature) => {
          const total = parNature.get(nature) ?? 0;
          if (total === 0) return null;
          return (
            <div key={nature} className="led">
              <div>{LIBELLES_NATURE_CATEGORIE[nature] ?? "Sans catégorie"}</div>
              <div className="v">{formaterCentimes(total)}</div>
            </div>
          );
        })}
        {parNature.size === 0 ? (
          <div className="led">
            <div style={{ color: "var(--ink-3)" }}>Aucune écriture ce mois-ci.</div>
            <div className="v" />
          </div>
        ) : null}
      </div>

      <div className="group-label">Catégories</div>
      {(categories ?? []).length > 0 ? (
        <div className="card" style={{ padding: "2px 15px", marginBottom: 9 }}>
          {(categories ?? []).map((c) => (
            <div key={c.id} className="led">
              <div>{c.name}</div>
              <div className="v" style={{ fontWeight: 400, fontSize: 12, color: "var(--ink-3)" }}>
                {LIBELLES_NATURE_CATEGORIE[c.kind] ?? c.kind}
              </div>
            </div>
          ))}
        </div>
      ) : null}
      <CategoryForm />

      <div className="group-label">Récurrents</div>
      {(recurrents ?? []).length === 0 ? (
        <div className="empty">
          Aucun récurrent. Le loyer, la cantine et les abonnements se posent une fois ici plutôt
          que chaque mois à la main.
        </div>
      ) : (
        <div className="stack" style={{ marginBottom: 9 }}>
          {(recurrents ?? []).map((r) => (
            <div key={r.id} className="card">
              <div className="row-between">
                <div>
                  <div style={{ fontSize: 14.5, fontWeight: 550 }}>{r.label}</div>
                  <div style={{ fontSize: 11.5, color: "var(--ink-3)", marginTop: 2 }}>
                    Prochaine échéance le {shortDate(r.next_due_on)} ·{" "}
                    {r.auto_post ? "automatique" : "à confirmer"}
                  </div>
                </div>
                <span className="tnum" style={{ fontWeight: 650 }}>
                  {formaterCentimes(Number(r.amount_cents))}
                </span>
              </div>
              <div style={{ marginTop: 10 }}>
                <RecurringActions recurringId={r.id} echu={false} />
              </div>
            </div>
          ))}
        </div>
      )}
      <RecurringForm
        comptes={comptesFoyer}
        categories={categories ?? []}
        aujourdhui={aujourdhui}
      />

      <div className="group-label">Virement entre comptes</div>
      <TransferForm
        comptes={comptes}
      />

      <div className="group-label">Tirelires des enfants</div>
      {tirelires.length > 0 ? (
        <div className="card" style={{ padding: "2px 15px", marginBottom: 9 }}>
          {tirelires.map((t) => (
            <div key={t.id} className="led">
              <div>
                <div>{t.name}</div>
                {t.solde < 0 ? (
                  <div className="s" style={{ color: "var(--warn)" }}>
                    Avance en cours
                  </div>
                ) : null}
              </div>
              <div className="v" style={{ color: t.solde < 0 ? "var(--warn)" : undefined }}>
                {formaterCentimes(t.solde)}
              </div>
            </div>
          ))}
        </div>
      ) : null}
      <EnvelopeOpener enfants={enfants.filter((e) => !e.hasEnvelope)} />

      <div className="group-label">Points en argent de poche</div>
      <p style={{ fontSize: 12.5, color: "var(--ink-3)", margin: "0 0 10px", lineHeight: 1.55 }}>
        C&apos;est le seul pont entre les deux économies. Le débit des points et le crédit de la
        tirelire se font dans la même transaction : jamais l&apos;un sans l&apos;autre.
      </p>
      <ConversionSettings
        active={settings.allow_points_to_currency}
        taux={settings.points_per_currency_unit}
        plafond={settings.monthly_conversion_cap_points}
        enfants={enfants}
      />
    </>
  );
}
