"use client";

import { useActionState, useState, useTransition } from "react";
import { FormMessage, SubmitButton } from "@/components/form";
import { formaterCentimes, LIBELLES_NATURE_CATEGORIE } from "@/lib/domain/argent";
import type { ActionState } from "@/app/(auth)/actions";
import {
  closeAccount,
  confirmRecurring,
  convertForChild,
  createAccount,
  createCategory,
  createRecurring,
  deleteTransaction,
  recordTransaction,
  stopRecurring,
  transfer,
  updateConversionSettings,
} from "./actions";

export type Compte = { id: string; name: string; type: string };
export type Categorie = { id: string; name: string; kind: string };
export type Enfant = { id: string; firstName: string; points: number; hasEnvelope: boolean };

/* ------------------------------------------------------------------ Écriture */

export function TransactionForm({
  comptes,
  categories,
  aujourdhui,
}: {
  comptes: Compte[];
  categories: Categorie[];
  aujourdhui: string;
}) {
  const [state, action] = useActionState<ActionState, FormData>(recordTransaction, {});

  if (comptes.length === 0) return null;

  return (
    <div className="card">
      <form action={action}>
        <FormMessage error={state.error} ok={state.ok} />

        <div className="field">
          <label htmlFor="label">Libellé</label>
          <input id="label" name="label" className="input" maxLength={120} required />
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
          <div className="field">
            <label htmlFor="sens">Sens</label>
            <select id="sens" name="sens" className="input" defaultValue="out">
              <option value="out">Dépense</option>
              <option value="in">Entrée</option>
            </select>
          </div>
          <div className="field">
            <label htmlFor="montant">Montant</label>
            <input
              id="montant"
              name="montant"
              className="input tnum"
              inputMode="decimal"
              placeholder="12,34"
              required
            />
          </div>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
          <div className="field">
            <label htmlFor="accountId">Compte</label>
            <select id="accountId" name="accountId" className="input" required>
              {comptes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="occurredOn">Date</label>
            <input
              id="occurredOn"
              name="occurredOn"
              type="date"
              className="input"
              defaultValue={aujourdhui}
              required
            />
          </div>
        </div>

        <div className="field">
          <label htmlFor="categoryId">Catégorie</label>
          <select id="categoryId" name="categoryId" className="input" defaultValue="">
            <option value="">Sans catégorie</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} — {LIBELLES_NATURE_CATEGORIE[c.kind] ?? c.kind}
              </option>
            ))}
          </select>
        </div>

        <SubmitButton pendingLabel="Enregistrement…">Enregistrer l&apos;écriture</SubmitButton>
      </form>
    </div>
  );
}

/* ------------------------------------------------------------------- Comptes */

export function AccountForm() {
  const [state, action] = useActionState<ActionState, FormData>(createAccount, {});

  return (
    <div className="card">
      <form action={action}>
        <FormMessage error={state.error} ok={state.ok} />

        <div className="field">
          <label htmlFor="name">Nom du compte</label>
          <input id="name" name="name" className="input" maxLength={60} required />
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
          <div className="field">
            <label htmlFor="type">Type</label>
            <select id="type" name="type" className="input" defaultValue="checking">
              <option value="checking">Compte courant</option>
              <option value="savings">Épargne</option>
              <option value="cash">Espèces</option>
            </select>
          </div>
          <div className="field">
            <label htmlFor="opening">Solde d&apos;ouverture</label>
            <input
              id="opening"
              name="opening"
              className="input tnum"
              inputMode="decimal"
              placeholder="0,00"
            />
          </div>
        </div>

        <SubmitButton pendingLabel="Ouverture…">Ouvrir le compte</SubmitButton>
      </form>
    </div>
  );
}

export function ArchiveAccountButton({ accountId }: { accountId: string }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);

  return (
    <>
      <button
        type="button"
        className="btn compact"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const res = await closeAccount(accountId);
            setMsg(res.error ?? null);
          })
        }
      >
        Archiver
      </button>
      {msg ? <span style={{ fontSize: 12, color: "var(--danger)" }}>{msg}</span> : null}
    </>
  );
}

/* ---------------------------------------------------------------- Catégories */

export function CategoryForm() {
  const [state, action] = useActionState<ActionState, FormData>(createCategory, {});

  return (
    <div className="card">
      <form action={action}>
        <FormMessage error={state.error} ok={state.ok} />

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
          <div className="field">
            <label htmlFor="catName">Nom</label>
            <input id="catName" name="name" className="input" maxLength={60} required />
          </div>
          <div className="field">
            <label htmlFor="kind">Nature</label>
            <select id="kind" name="kind" className="input" defaultValue="variable_expense">
              <option value="income">Revenu</option>
              <option value="fixed_expense">Charge fixe</option>
              <option value="variable_expense">Dépense variable</option>
              <option value="saving">Épargne</option>
            </select>
          </div>
        </div>

        <SubmitButton pendingLabel="Création…">Créer la catégorie</SubmitButton>
      </form>
    </div>
  );
}

/* ------------------------------------------------------------------ Virement */

export function TransferForm({ comptes }: { comptes: Compte[] }) {
  const [state, action] = useActionState<ActionState, FormData>(transfer, {});

  if (comptes.length < 2) return null;

  return (
    <div className="card">
      <form action={action}>
        <FormMessage error={state.error} ok={state.ok} />

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
          <div className="field">
            <label htmlFor="from">Depuis</label>
            <select id="from" name="from" className="input" required>
              {comptes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="to">Vers</label>
            <select id="to" name="to" className="input" required defaultValue={comptes[1]?.id}>
              {comptes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
          <div className="field">
            <label htmlFor="vMontant">Montant</label>
            <input
              id="vMontant"
              name="montant"
              className="input tnum"
              inputMode="decimal"
              placeholder="10,00"
              required
            />
          </div>
          <div className="field">
            <label htmlFor="vLabel">Libellé</label>
            <input
              id="vLabel"
              name="label"
              className="input"
              maxLength={120}
              defaultValue="Argent de poche"
            />
          </div>
        </div>

        <SubmitButton pendingLabel="Virement…">Virer</SubmitButton>
      </form>
    </div>
  );
}

/* ---------------------------------------------------------------- Récurrents */

export function RecurringForm({
  comptes,
  categories,
  aujourdhui,
}: {
  comptes: Compte[];
  categories: Categorie[];
  aujourdhui: string;
}) {
  const [state, action] = useActionState<ActionState, FormData>(createRecurring, {});

  if (comptes.length === 0) return null;

  return (
    <div className="card">
      <form action={action}>
        <FormMessage error={state.error} ok={state.ok} />

        <div className="field">
          <label htmlFor="rLabel">Libellé</label>
          <input id="rLabel" name="label" className="input" maxLength={120} required />
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
          <div className="field">
            <label htmlFor="rSens">Sens</label>
            <select id="rSens" name="sens" className="input" defaultValue="out">
              <option value="out">Dépense</option>
              <option value="in">Entrée</option>
            </select>
          </div>
          <div className="field">
            <label htmlFor="rMontant">Montant</label>
            <input
              id="rMontant"
              name="montant"
              className="input tnum"
              inputMode="decimal"
              placeholder="60,00"
              required
            />
          </div>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
          <div className="field">
            <label htmlFor="rFreq">Rythme</label>
            <select id="rFreq" name="freq" className="input" defaultValue="monthly">
              <option value="monthly">Chaque mois</option>
              <option value="weekly">Chaque semaine</option>
              <option value="daily">Chaque jour</option>
            </select>
          </div>
          <div className="field">
            <label htmlFor="rNext">Prochaine échéance</label>
            <input
              id="rNext"
              name="nextDueOn"
              type="date"
              className="input"
              defaultValue={aujourdhui}
              required
            />
          </div>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
          <div className="field">
            <label htmlFor="rAccount">Compte</label>
            <select id="rAccount" name="accountId" className="input" required>
              {comptes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="rCat">Catégorie</label>
            <select id="rCat" name="categoryId" className="input" defaultValue="">
              <option value="">Sans catégorie</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <input type="hidden" name="intervalN" value="1" />

        <label className="consent" htmlFor="autoPost">
          <input id="autoPost" name="autoPost" type="checkbox" />
          <span>
            Poser l&apos;écriture automatiquement à l&apos;échéance. Sinon, elle vous sera
            proposée à confirmer — une ligne qui apparaît sans qu&apos;on l&apos;ait décidée
            fait douter du solde affiché.
          </span>
        </label>

        <SubmitButton pendingLabel="Ajout…">Ajouter le récurrent</SubmitButton>
      </form>
    </div>
  );
}

export function RecurringActions({
  recurringId,
  echu,
}: {
  recurringId: string;
  echu: boolean;
}) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);

  return (
    <div style={{ display: "flex", gap: 7, alignItems: "center", flexWrap: "wrap" }}>
      {echu ? (
        <button
          type="button"
          className="btn pri compact"
          disabled={pending}
          onClick={() =>
            start(async () => {
              const res = await confirmRecurring(recurringId);
              setMsg(res.error ?? res.ok ?? null);
            })
          }
        >
          Enregistrer
        </button>
      ) : null}
      <button
        type="button"
        className="btn compact"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const res = await stopRecurring(recurringId);
            setMsg(res.error ?? null);
          })
        }
      >
        Arrêter
      </button>
      {msg ? <span style={{ fontSize: 12, color: "var(--ink-3)" }}>{msg}</span> : null}
    </div>
  );
}

/* ------------------------------------------------------------------ Écriture : suppression */

export function DeleteTransactionButton({ transactionId }: { transactionId: string }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);

  return (
    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
      <button
        type="button"
        className="btn compact"
        style={{ color: "var(--danger)", borderColor: "color-mix(in oklab, var(--danger) 40%, transparent)" }}
        disabled={pending}
        onClick={() =>
          start(async () => {
            const res = await deleteTransaction(transactionId);
            setMsg(res.error ?? null);
          })
        }
      >
        Supprimer
      </button>
      {msg ? <span style={{ fontSize: 12, color: "var(--danger)" }}>{msg}</span> : null}
    </div>
  );
}

/* ----------------------------------------------------------------- Conversion */

export function ConversionSettings({
  active,
  taux,
  plafond,
  enfants,
}: {
  active: boolean;
  taux: number;
  plafond: number;
  enfants: Enfant[];
}) {
  const [state, action] = useActionState<ActionState, FormData>(updateConversionSettings, {});
  const [convState, convAction] = useActionState<ActionState, FormData>(convertForChild, {});

  return (
    <>
      <div className="card">
        <form action={action}>
          <FormMessage error={state.error} ok={state.ok} />

          <label className="consent" htmlFor="active">
            <input id="active" name="active" type="checkbox" defaultChecked={active} />
            <span>
              Autoriser la conversion des points en argent de poche. Désactivée, les points
              restent une monnaie interne — c&apos;est le réglage par défaut, et le plus simple
              à tenir.
            </span>
          </label>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            <div className="field">
              <label htmlFor="taux">Points pour 1 €</label>
              <input
                id="taux"
                name="taux"
                className="input tnum"
                type="number"
                min={1}
                max={10000}
                defaultValue={taux}
                required
              />
            </div>
            <div className="field">
              <label htmlFor="plafond">Plafond mensuel, par enfant</label>
              <input
                id="plafond"
                name="plafond"
                className="input tnum"
                type="number"
                min={0}
                max={100000}
                defaultValue={plafond}
                required
              />
              <span className="hint">
                En points. À zéro, aucune conversion n&apos;est possible.
              </span>
            </div>
          </div>

          <SubmitButton pendingLabel="Enregistrement…">Enregistrer</SubmitButton>
        </form>
      </div>

      {active && plafond > 0 && enfants.length > 0 ? (
        <>
          <div className="group-label">Convertir pour un enfant</div>
          <div className="card">
            <form action={convAction}>
              <FormMessage error={convState.error} ok={convState.ok} />

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                <div className="field">
                  <label htmlFor="cProfile">Enfant</label>
                  <select id="cProfile" name="profileId" className="input" required>
                    {enfants.map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.firstName} — {e.points} pts
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="cPoints">Points</label>
                  <input
                    id="cPoints"
                    name="points"
                    className="input tnum"
                    type="number"
                    min={taux}
                    step={taux}
                    defaultValue={taux}
                    required
                  />
                  <span className="hint">
                    Multiple de {taux} : {taux} points = {formaterCentimes(100)}.
                  </span>
                </div>
              </div>

              <SubmitButton pendingLabel="Conversion…">Convertir</SubmitButton>
            </form>
          </div>
        </>
      ) : null}
    </>
  );
}
