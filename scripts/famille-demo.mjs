/**
 * Famille de démonstration, créée par les mêmes chemins que l'application.
 *
 *   node scripts/famille-demo.mjs            crée le foyer
 *   node scripts/famille-demo.mjs --reset    l'efface puis le recrée
 *
 * Aucune insertion directe là où l'application passerait par une RPC : le foyer
 * naît de `create_family`, les membres de `add_member`, les points de
 * `adjust_points`. Un jeu de données fabriqué à la main derrière la RLS ne
 * prouverait rien et masquerait justement les bugs qu'on cherche.
 *
 * Contrairement à tests/e2e/parcours.mjs, ce script ne nettoie rien derrière
 * lui : le foyer est fait pour rester et pour être visité.
 */

import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

/* ------------------------------------------------------------------ setup */

const env = {};
for (const line of readFileSync(new URL("../.env.local", import.meta.url), "utf8").split(/\r?\n/)) {
  const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)$/);
  if (m) env[m[1]] = m[2].replace(/\s+#.*$/, "").trim().replace(/^["']|["']$/g, "");
}

const URL_ = env.NEXT_PUBLIC_SUPABASE_URL;
const ANON = env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const SECRET = env.SUPABASE_SERVICE_ROLE_KEY;
const PEPPER = env.MEMBER_PIN_PEPPER;
const DOMAIN = env.MEMBER_EMAIL_DOMAIN || "members.kynn.app";
// Le foyer de démo vit en production : son mot de passe ne doit pas être dans le dépôt.
const MOT_DE_PASSE_PARENT = env.DEMO_PARENT_PASSWORD;

for (const [nom, valeur] of Object.entries({
  NEXT_PUBLIC_SUPABASE_URL: URL_,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: ANON,
  SUPABASE_SERVICE_ROLE_KEY: SECRET,
  MEMBER_PIN_PEPPER: PEPPER,
  DEMO_PARENT_PASSWORD: MOT_DE_PASSE_PARENT,
})) {
  if (!valeur) {
    console.error(`${nom} manquante dans .env.local`);
    process.exit(1);
  }
}

const admin = createClient(URL_, SECRET, { auth: { persistSession: false } });
const anonClient = () => createClient(URL_, ANON, { auth: { persistSession: false } });

const memberPassword = (pin) => `${PEPPER}.${pin}`;
const memberEmail = (id) => `m-${id}@${DOMAIN}`;

/* ------------------------------------------------------- la famille voulue */

const FOYER = "Foyer Démo";

const PAPA = { prenom: "Marc", email: "papa.demo@kynn-demo.local" };
const MAMAN = { prenom: "Claire", pin: "220220" };

const ENFANTS = [
  { prenom: "Léa", pin: "110011", naissance: "2012-03-14", points: 180 },
  { prenom: "Hugo", pin: "220022", naissance: "2014-07-02", points: 120 },
  { prenom: "Jade", pin: "330033", naissance: "2016-11-23", points: 95 },
  { prenom: "Noé", pin: "440044", naissance: "2019-01-09", points: 60 },
];

/* --------------------------------------------------------------- outillage */

async function trouverUtilisateur(email) {
  // listUsers pagine ; le projet de démo est petit, deux pages suffisent large.
  for (let page = 1; page <= 5; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw new Error(`Recherche de ${email} : ${error.message}`);
    const trouve = data.users.find((u) => u.email === email);
    if (trouve) return trouve;
    if (data.users.length < 200) return null;
  }
  return null;
}

async function effacerFoyerDemo() {
  const papa = await trouverUtilisateur(PAPA.email);
  if (!papa) return false;

  const { data: profil } = await admin
    .from("profiles")
    .select("family_id")
    .eq("id", papa.id)
    .maybeSingle();

  const membres = profil?.family_id
    ? (await admin.from("profiles").select("id").eq("family_id", profil.family_id)).data ?? []
    : [{ id: papa.id }];

  // La suppression du foyer cascade sur tout le schéma métier ; restent les
  // comptes auth, qui vivent dans un autre schéma et qu'aucune cascade n'atteint.
  if (profil?.family_id) {
    const { error } = await admin.from("families").delete().eq("id", profil.family_id);
    if (error) throw new Error(`Suppression du foyer : ${error.message}`);
  }
  for (const m of membres) await admin.auth.admin.deleteUser(m.id);
  return true;
}

/** Même séquence que createMember : compte auth, adresse réécrite, puis add_member. */
async function ajouterMembre(parent, prenom, pin, role, naissance) {
  const { data, error } = await admin.auth.admin.createUser({
    email: memberEmail(randomUUID()),
    password: memberPassword(pin),
    email_confirm: true,
    user_metadata: { first_name: prenom, kynn_member: true },
  });
  if (error) throw new Error(`Compte de ${prenom} : ${error.message}`);

  const { error: renommage } = await admin.auth.admin.updateUserById(data.user.id, {
    email: memberEmail(data.user.id),
    email_confirm: true,
  });
  if (renommage) throw new Error(`Adresse de ${prenom} : ${renommage.message}`);

  const { error: rpc } = await parent.rpc("add_member", {
    p_profile_id: data.user.id,
    p_first_name: prenom,
    p_role: role,
    p_birth_date: naissance ?? undefined,
    p_color_index: 0,
  });
  if (rpc) throw new Error(`add_member ${prenom} : ${rpc.message}`);

  return data.user.id;
}

async function sessionMembre(profileId, pin) {
  const c = anonClient();
  const { error } = await c.auth.signInWithPassword({
    email: memberEmail(profileId),
    password: memberPassword(pin),
  });
  if (error) throw new Error(`Connexion PIN : ${error.message}`);
  return c;
}

/* ---------------------------------------------------------------- création */

async function run() {
  if (process.argv.includes("--reset")) {
    const efface = await effacerFoyerDemo();
    console.log(efface ? "Ancien foyer de démo supprimé." : "Aucun foyer de démo à supprimer.");
  } else if (await trouverUtilisateur(PAPA.email)) {
    console.error(
      `Le foyer de démo existe déjà (${PAPA.email}).\n` +
        "Relance avec --reset pour l'effacer et le recréer.",
    );
    process.exit(1);
  }

  /* 1. Le parent fondateur, par l'inscription réelle */
  const papa = anonClient();
  const { data: inscription, error: erreurInscription } = await papa.auth.signUp({
    email: PAPA.email,
    password: MOT_DE_PASSE_PARENT,
    options: { data: { first_name: PAPA.prenom } },
  });
  if (erreurInscription) throw new Error(`Inscription : ${erreurInscription.message}`);
  if (!inscription.session) {
    throw new Error(
      "Aucune session rendue : la confirmation d'adresse est active sur le projet.\n" +
        "Confirme le compte à la main, ou remets mailer_autoconfirm à true le temps du script.",
    );
  }

  const { data: foyer, error: erreurFoyer } = await papa.rpc("create_family", {
    p_family_name: FOYER,
    p_first_name: PAPA.prenom,
    p_timezone: "Europe/Paris",
  });
  if (erreurFoyer) throw new Error(`create_family : ${erreurFoyer.message}`);

  // Le hook n'injecte family_id qu'à l'émission d'un jeton : sans ce
  // rafraîchissement, tout ce qui suit lirait un foyer vide.
  await papa.auth.refreshSession();

  /* 2. Le second parent et les quatre enfants */
  const mamanId = await ajouterMembre(papa, MAMAN.prenom, MAMAN.pin, "parent", null);

  const enfants = [];
  for (const e of ENFANTS) {
    const id = await ajouterMembre(papa, e.prenom, e.pin, "child", e.naissance);
    enfants.push({ ...e, id });
  }

  /* 3. Des tâches, dont une en rotation sur les quatre enfants */
  const aujourdhui = new Date().toISOString().slice(0, 10);
  const tache = async (champs) => {
    const { data, error } = await papa
      .from("tasks")
      .insert({
        family_id: foyer.id,
        created_by: inscription.user.id,
        dtstart: aujourdhui,
        ...champs,
      })
      .select("id, title")
      .single();
    if (error) throw new Error(`Tâche ${champs.title} : ${error.message}`);
    return data;
  };

  const vaisselle = await tache({
    title: "Lave-vaisselle",
    description: "Vider le matin, remplir le soir.",
    points: 10,
    type: "rotating",
    assignment_mode: "rotation",
    freq: "daily",
    interval_n: 1,
    due_time: "20:00",
  });
  const poubelles = await tache({
    title: "Sortir les poubelles",
    points: 8,
    type: "rotating",
    assignment_mode: "rotation",
    freq: "weekly",
    interval_n: 1,
    byweekday: [1, 4],
    due_time: "19:00",
  });
  const table = await tache({
    title: "Mettre la table",
    points: 5,
    type: "recurring",
    assignment_mode: "fixed",
    freq: "daily",
    interval_n: 1,
    due_time: "19:30",
  });
  const chambre = await tache({
    title: "Ranger sa chambre",
    points: 12,
    type: "recurring",
    assignment_mode: "all_members",
    freq: "weekly",
    interval_n: 1,
    byweekday: [5],
    due_time: "11:00",
    requires_photo: true,
  });
  const devoirs = await tache({
    title: "Devoirs faits",
    points: 6,
    type: "habit",
    assignment_mode: "all_members",
    freq: "weekly",
    interval_n: 1,
    byweekday: [0, 1, 2, 3],
    due_time: "18:00",
    requires_validation: false,
    validator_mode: "auto",
  });

  const ordre = enfants.map((e) => e.id);
  for (const t of [vaisselle, poubelles]) {
    const { error } = await papa.rpc("set_task_rotation", { p_task_id: t.id, p_profiles: ordre });
    if (error) throw new Error(`Rotation ${t.title} : ${error.message}`);
  }
  // « Mettre la table » revient toujours à l'aînée : de quoi comparer une charge
  // fixe et une charge tournante dans le registre d'équité.
  const { error: erreurFixe } = await papa.rpc("set_task_rotation", {
    p_task_id: table.id,
    p_profiles: [enfants[0].id],
  });
  if (erreurFixe) throw new Error(`Rotation table : ${erreurFixe.message}`);

  for (const t of [vaisselle, poubelles, table, chambre, devoirs]) {
    const { error } = await papa.rpc("generate_task_occurrences", {
      p_task_id: t.id,
      p_horizon_days: 14,
    });
    if (error) throw new Error(`Occurrences ${t.title} : ${error.message}`);
  }

  /* 4. Un peu d'histoire : des points déjà gagnés, une tâche en attente */
  for (const e of enfants) {
    const { error } = await papa.rpc("adjust_points", {
      p_profile_id: e.id,
      p_delta: e.points,
      p_note: "Solde de départ du foyer de démonstration",
    });
    if (error) throw new Error(`Points de ${e.prenom} : ${error.message}`);
  }

  const { data: duJour, error: erreurDuJour } = await papa
    .from("task_occurrences")
    .select("id, assignee_id, scheduled_for, status")
    .eq("scheduled_for", aujourdhui)
    .eq("status", "pending");
  if (erreurDuJour) throw new Error(`Occurrences du jour : ${erreurDuJour.message}`);

  let enAttente = 0;
  let validees = 0;
  for (const occ of duJour ?? []) {
    const enfant = enfants.find((e) => e.id === occ.assignee_id);
    if (!enfant) continue;
    const session = await sessionMembre(enfant.id, enfant.pin);
    const { error } = await session.rpc("complete_occurrence", { p_occurrence_id: occ.id });
    if (error) continue;
    enAttente++;
    // Une seule est validée : la file de validation du parent doit rester
    // visitée mais pas vide.
    if (validees === 0) {
      const { error: erreurValidation } = await papa.rpc("validate_occurrence", {
        p_occurrence_id: occ.id,
        p_quality: "good",
      });
      if (!erreurValidation) {
        validees++;
        enAttente--;
      }
    }
  }

  /* 5. Une cagnotte et une enchère, pour que la boutique ait quelque chose à montrer */
  const { error: erreurCagnotte } = await papa.from("family_pots").insert({
    family_id: foyer.id,
    name: "Sortie parc d'attractions",
    goal_points: 1200,
    reward_text: "Une journée au parc, tous ensemble, quand la cagnotte est pleine.",
    created_by: inscription.user.id,
  });
  if (erreurCagnotte) throw new Error(`Cagnotte : ${erreurCagnotte.message}`);

  const { data: recompense } = await papa
    .from("rewards")
    .select("id, title")
    .eq("title", "Inviter un ami à dormir")
    .maybeSingle();

  if (recompense) {
    const cloture = new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString();
    const { error } = await papa.from("auctions").insert({
      family_id: foyer.id,
      reward_id: recompense.id,
      start_points: 40,
      closes_at: cloture,
      created_by: inscription.user.id,
    });
    if (error) throw new Error(`Enchère : ${error.message}`);
  }

  /* 6. Un budget de foyer, pour que le module V2 ait de quoi se regarder */
  const { data: courant, error: erreurCompte } = await papa
    .from("budget_accounts")
    .insert({
      family_id: foyer.id,
      name: "Compte courant",
      type: "checking",
      opening_balance_cents: 250000,
    })
    .select("id")
    .single();
  if (erreurCompte) throw new Error(`Compte courant : ${erreurCompte.message}`);

  const { data: categories } = await papa
    .from("budget_categories")
    .insert([
      { family_id: foyer.id, name: "Salaires", kind: "income" },
      { family_id: foyer.id, name: "Loyer", kind: "fixed_expense" },
      { family_id: foyer.id, name: "Courses", kind: "variable_expense" },
      { family_id: foyer.id, name: "Épargne", kind: "saving" },
    ])
    .select("id, name");

  const categorie = (nom) => categories?.find((c) => c.name === nom)?.id;

  for (const ecriture of [
    { montant: 268000, libelle: "Salaire", categorie: "Salaires" },
    { montant: -95000, libelle: "Loyer", categorie: "Loyer" },
    { montant: -18450, libelle: "Courses de la semaine", categorie: "Courses" },
    { montant: -6200, libelle: "Cantine", categorie: null },
    { montant: -30000, libelle: "Virement épargne", categorie: "Épargne" },
  ]) {
    const { error } = await papa.rpc("record_budget_transaction", {
      p_account_id: courant.id,
      p_amount_cents: ecriture.montant,
      p_occurred_on: aujourdhui,
      p_label: ecriture.libelle,
      p_category_id: ecriture.categorie ? categorie(ecriture.categorie) : undefined,
    });
    if (error) throw new Error(`Écriture ${ecriture.libelle} : ${error.message}`);
  }

  // Un récurrent à confirmer plutôt qu'automatique : c'est l'état le plus
  // instructif à regarder sur l'écran du parent.
  await papa.from("budget_recurrings").insert({
    family_id: foyer.id,
    label: "Abonnement internet",
    amount_cents: -3990,
    account_id: courant.id,
    category_id: categorie("Loyer") ?? null,
    freq: "monthly",
    interval_n: 1,
    next_due_on: aujourdhui,
    auto_post: false,
  });

  // Conversion activée avec un plafond, et une tirelire par enfant.
  await papa
    .from("family_settings")
    .update({
      allow_points_to_currency: true,
      points_per_currency_unit: 100,
      monthly_conversion_cap_points: 300,
    })
    .eq("family_id", foyer.id);

  for (const e of enfants) {
    const { data: tirelire, error } = await papa.rpc("open_child_envelope", {
      p_profile_id: e.id,
    });
    if (error) throw new Error(`Tirelire de ${e.prenom} : ${error.message}`);
    await papa.rpc("transfer_between_accounts", {
      p_from_account: courant.id,
      p_to_account: tirelire.id,
      p_amount_cents: 500,
      p_occurred_on: aujourdhui,
      p_label: "Argent de poche",
    });
  }

  /* 7. Le récapitulatif */
  const { data: fam } = await papa.from("families").select("name, join_code").eq("id", foyer.id).single();

  console.log(`
Foyer « ${fam.name} » créé.
Code d'appairage : ${fam.join_code}

PARENTS
  ${PAPA.prenom} — /connexion — ${PAPA.email} / ${MOT_DE_PASSE_PARENT}
  ${MAMAN.prenom} — /rejoindre puis /profils — code PIN ${MAMAN.pin}   (profil ${mamanId})

ENFANTS — /rejoindre avec le code ci-dessus, puis /profils
${enfants.map((e) => `  ${e.prenom.padEnd(6)} PIN ${e.pin}   (profil ${e.id})`).join("\n")}

Contenu : 5 tâches dont 2 en rotation sur les quatre enfants, occurrences sur
14 jours, ${validees} tâche validée et ${enAttente} en attente de validation,
soldes de départ, une cagnotte de 1200 points, une enchère ouverte 7 jours.

Budget : un compte courant, quatre catégories, cinq écritures du mois, un
récurrent à confirmer, une tirelire par enfant à 5 €, conversion activée à
100 points pour 1 € avec un plafond de 300 points par mois.
`);
}

run().catch((e) => {
  console.error(`\nÉchec : ${e.message}`);
  process.exit(1);
});
