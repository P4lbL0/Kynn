/**
 * Parcours complet contre la base réelle, avec de vraies sessions.
 *
 *   node tests/e2e/parcours.mjs
 *
 * Exerce exactement les mêmes appels que l'application : inscription du parent,
 * création du foyer, ajout des enfants avec PIN, création d'une tâche en
 * rotation, pass de corvée, substitution, déclaration, validation, points.
 * Vérifie aussi ce qui doit ÉCHOUER : un enfant ne valide pas, un enfant ne lit
 * pas le grand livre d'un autre, un foyer ne voit pas les données d'un autre.
 *
 * Nettoie tout derrière lui.
 */

import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

/* ------------------------------------------------------------------ setup */

const env = {};
for (const line of readFileSync(new URL("../../.env.local", import.meta.url), "utf8").split(/\r?\n/)) {
  const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)$/);
  if (m) env[m[1]] = m[2].replace(/\s+#.*$/, "").trim();
}

const URL_ = env.NEXT_PUBLIC_SUPABASE_URL;
const ANON = env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const SECRET = env.SUPABASE_SERVICE_ROLE_KEY;
const PEPPER = env.MEMBER_PIN_PEPPER;
const DOMAIN = env.MEMBER_EMAIL_DOMAIN || "members.kynn.app";

const admin = createClient(URL_, SECRET, { auth: { persistSession: false } });
const anonClient = () => createClient(URL_, ANON, { auth: { persistSession: false } });

const stamp = Date.now();
const parentEmail = `e2e-parent-${stamp}@kynn-test.local`;
const otherEmail = `e2e-other-${stamp}@kynn-test.local`;
const PASSWORD = "MotDePasseKynn2026";
const memberPassword = (pin) => `${PEPPER}.${pin}`;
const memberEmail = (id) => `m-${id}@${DOMAIN}`;

const results = [];
let failures = 0;
const createdUsers = [];
const createdFamilies = [];

function check(name, condition, detail = "") {
  results.push({ controle: name, resultat: condition ? "OK" : "ECHEC", detail });
  if (!condition) failures++;
}

async function mustFail(name, promise, expectPattern) {
  const { error } = await promise;
  const matched = Boolean(error) && (!expectPattern || expectPattern.test(error.message));
  check(name, matched, error ? error.message.slice(0, 60) : "aucune erreur levée");
}

/* --------------------------------------------------------------- parcours */

async function signUpParent(email) {
  const c = anonClient();
  const { data, error } = await c.auth.signUp({ email, password: PASSWORD });
  if (error) throw new Error(`Inscription impossible : ${error.message}`);
  if (!data.session) throw new Error("Aucune session : la confirmation par e-mail est active.");
  createdUsers.push(data.user.id);
  return c;
}

async function addMember(parentClient, firstName, pin, role = "child") {
  // Même séquence que l'application : création, puis réécriture de l'adresse
  // technique à partir de l'identifiant réel attribué par Supabase.
  const { data, error } = await admin.auth.admin.createUser({
    email: memberEmail(randomUUID()),
    password: memberPassword(pin),
    email_confirm: true,
  });
  if (error) throw new Error(`Compte ${firstName} : ${error.message}`);
  createdUsers.push(data.user.id);

  const { error: renameError } = await admin.auth.admin.updateUserById(data.user.id, {
    email: memberEmail(data.user.id),
    email_confirm: true,
  });
  if (renameError) throw new Error(`Adresse ${firstName} : ${renameError.message}`);

  const { error: rpcError } = await parentClient.rpc("add_member", {
    p_profile_id: data.user.id,
    p_first_name: firstName,
    p_role: role,
  });
  if (rpcError) throw new Error(`add_member ${firstName} : ${rpcError.message}`);

  return data.user.id;
}

async function signInMember(profileId, pin) {
  const c = anonClient();
  const { error } = await c.auth.signInWithPassword({
    email: memberEmail(profileId),
    password: memberPassword(pin),
  });
  if (error) throw new Error(`Connexion PIN : ${error.message}`);
  return c;
}

async function run() {
  /* 1. Parent, foyer */
  const parent = await signUpParent(parentEmail);

  const { data: family, error: famError } = await parent.rpc("create_family", {
    p_family_name: "Foyer e2e",
    p_first_name: "Papa",
    p_timezone: "Europe/Paris",
  });
  check("Foyer créé", !famError && Boolean(family?.id), famError?.message ?? family?.name);
  if (family?.id) createdFamilies.push(family.id);

  // Le hook n'injecte family_id qu'à l'émission d'un jeton : sans rafraîchissement,
  // toutes les lectures seraient vides. C'est le piège documenté en §8.3.
  const { data: refreshed } = await parent.auth.refreshSession();
  const claims = JSON.parse(
    Buffer.from(refreshed.session.access_token.split(".")[1], "base64").toString(),
  );
  check("JWT enrichi par le hook", claims.family_id === family.id && claims.member_role === "parent",
    `family_id=${String(claims.family_id).slice(0, 8)} role=${claims.member_role}`);

  const { data: rewards } = await parent
    .from("rewards")
    .select("id, title, cost_points, effect, requires_approval");
  check("Contenu par défaut installé", (rewards?.length ?? 0) >= 10, `${rewards?.length} récompenses`);

  /* 2. Enfants */
  const anna = await addMember(parent, "Anna", "314159");
  const bruno = await addMember(parent, "Bruno", "271828");
  const chloe = await addMember(parent, "Chloé", "161803");
  check("Trois enfants ajoutés", Boolean(anna && bruno && chloe));

  /* 3. Tâche en rotation */
  const { data: task, error: taskError } = await parent
    .from("tasks")
    .insert({
      family_id: family.id,
      created_by: claims.sub,
      title: "Lave-vaisselle",
      points: 10,
      type: "rotating",
      assignment_mode: "rotation",
      freq: "daily",
      interval_n: 1,
      dtstart: new Date().toISOString().slice(0, 10),
      due_time: "20:00",
    })
    .select("id")
    .single();
  check("Tâche créée par le parent", !taskError && Boolean(task?.id), taskError?.message);

  const { error: rotError } = await parent.rpc("set_task_rotation", {
    p_task_id: task.id,
    p_profiles: [anna, bruno, chloe],
  });
  check("Ordre de rotation défini", !rotError, rotError?.message);

  /* 4. Anna reçoit un pass, puis génération */
  await admin.from("active_effects").insert({
    family_id: family.id,
    profile_id: anna,
    type: "chore_pass",
    config: { task_id: task.id, occurrences: 1 },
    remaining: 1,
  });

  const { data: created, error: genError } = await parent.rpc("generate_task_occurrences", {
    p_task_id: task.id,
    p_horizon_days: 0,
  });
  check("Occurrence générée", !genError && created === 1, genError?.message ?? `${created} créée(s)`);

  const { data: occ } = await parent
    .from("task_occurrences")
    .select("id, assignee_id, original_assignee_id, status")
    .eq("task_id", task.id)
    .single();

  check(
    "Substitution : Bruno remplace Anna",
    occ.assignee_id === bruno && occ.original_assignee_id === anna,
  );

  const { data: ledger } = await parent.from("rotation_ledger").select("from_profile, to_profile");
  check(
    "Dette inscrite au registre",
    ledger?.length === 1 && ledger[0].from_profile === anna && ledger[0].to_profile === bruno,
  );

  /* 5. Sessions enfants */
  const brunoClient = await signInMember(bruno, "271828");
  const annaClient = await signInMember(anna, "314159");
  check("Connexion enfant par PIN", true);

  /* 6. Ce qui doit échouer */
  await mustFail(
    "Un enfant ne peut pas déclarer la tâche d'un autre",
    annaClient.rpc("complete_occurrence", { p_occurrence_id: occ.id }),
    /assign/i,
  );

  await mustFail(
    "Un enfant ne peut pas s'attribuer des points",
    brunoClient.from("point_transactions").insert({
      family_id: family.id,
      profile_id: bruno,
      delta: 9999,
      reason: "manual_adjustment",
    }),
  );

  await mustFail(
    "Un enfant ne peut pas créer une tâche",
    brunoClient.from("tasks").insert({
      family_id: family.id,
      created_by: bruno,
      title: "Corvée fantôme",
      type: "one_off",
      assignment_mode: "open",
      dtstart: new Date().toISOString().slice(0, 10),
    }),
  );

  await mustFail(
    "Un enfant ne peut pas ajouter un membre",
    brunoClient.rpc("add_member", { p_profile_id: randomUUID(), p_first_name: "Intrus" }),
    /parent/i,
  );

  /* 7. Boucle métier */
  const { error: doneError } = await brunoClient.rpc("complete_occurrence", {
    p_occurrence_id: occ.id,
  });
  check("Bruno déclare la tâche faite", !doneError, doneError?.message);

  await mustFail(
    "Un enfant ne peut pas valider",
    brunoClient.rpc("validate_occurrence", { p_occurrence_id: occ.id, p_quality: "good" }),
    /parent/i,
  );

  const { data: validated, error: valError } = await parent.rpc("validate_occurrence", {
    p_occurrence_id: occ.id,
    p_quality: "good",
  });
  check("Le parent valide", !valError, valError?.message);
  check(
    "Points = 10 de base + 3 de prime de substitution",
    validated?.points_awarded === 13,
    `${validated?.points_awarded} attribués`,
  );

  const { data: balance } = await brunoClient
    .from("profile_balances")
    .select("balance")
    .eq("profile_id", bruno)
    .single();
  check("Solde de Bruno à 13", balance?.balance === 13, `${balance?.balance}`);

  const { data: annaBalance } = await annaClient
    .from("profile_balances")
    .select("balance")
    .eq("profile_id", anna)
    .single();
  check("Anna non créditée", (annaBalance?.balance ?? 0) === 0, `${annaBalance?.balance}`);

  const { data: annaSeesBruno } = await annaClient
    .from("point_transactions")
    .select("id")
    .eq("profile_id", bruno);
  check(
    "Un enfant ne lit pas le grand livre d'un autre",
    (annaSeesBruno?.length ?? 0) === 0,
    `${annaSeesBruno?.length ?? 0} ligne(s) visibles`,
  );

  /* 8. Boutique — récompense soumise à l'accord parental, pour exercer le refus */
  const item = rewards
    .filter((r) => r.requires_approval)
    .sort((a, b) => a.cost_points - b.cost_points)[0];
  check("Récompense à approbation trouvée", Boolean(item), item?.title);

  await admin.from("point_transactions").insert({
    family_id: family.id,
    profile_id: bruno,
    delta: 100,
    reason: "manual_adjustment",
    note: "dotation de test",
  });
  const funded = 113;

  const { data: purchase, error: buyError } = await brunoClient.rpc("purchase_reward", {
    p_reward_id: item.id,
  });
  check("Achat d'une récompense", !buyError && Boolean(purchase?.id), buyError?.message);

  const { data: afterBuy } = await brunoClient
    .from("profile_balances")
    .select("balance")
    .eq("profile_id", bruno)
    .single();
  check(
    "Points débités immédiatement",
    afterBuy?.balance === funded - item.cost_points,
    `${afterBuy?.balance} après ${item.cost_points} pts`,
  );

  const { error: refuseError } = await parent.rpc("decide_purchase", {
    p_purchase_id: purchase.id,
    p_approve: false,
    p_reason: "Pas cette fois",
  });
  check("Le parent refuse la demande", !refuseError, refuseError?.message);

  const { data: afterRefund } = await brunoClient
    .from("profile_balances")
    .select("balance")
    .eq("profile_id", bruno)
    .single();
  check(
    "Refus = remboursement intégral",
    afterRefund?.balance === funded,
    `${afterRefund?.balance}`,
  );

  /* 9. Cloisonnement entre foyers */
  const other = await signUpParent(otherEmail);
  const { data: otherFamily } = await other.rpc("create_family", {
    p_family_name: "Foyer voisin",
    p_first_name: "Voisin",
  });
  if (otherFamily?.id) createdFamilies.push(otherFamily.id);
  await other.auth.refreshSession();

  const { data: leak } = await other.from("task_occurrences").select("id");
  check("Un foyer ne voit pas les tâches d'un autre", (leak?.length ?? 0) === 0, `${leak?.length ?? 0} visibles`);

  const { data: leakProfiles } = await other.from("profiles").select("id, first_name");
  check(
    "Un foyer ne voit pas les membres d'un autre",
    (leakProfiles ?? []).every((p) => p.first_name === "Voisin"),
    (leakProfiles ?? []).map((p) => p.first_name).join(", "),
  );

  /* 10. Anti-force brute sur le PIN */
  for (let i = 0; i < 5; i++) {
    const c = anonClient();
    await c.auth.signInWithPassword({
      email: memberEmail(chloe),
      password: memberPassword("000000"),
    });
    await admin.rpc("pin_failed", { p_profile: chloe });
  }
  const { data: locked } = await admin.rpc("pin_gate", { p_profile: chloe });
  check("Cinq échecs verrouillent le profil", locked > 0, `${locked} s restantes`);
}

/* ------------------------------------------------------------- nettoyage */

async function cleanup() {
  for (const id of createdFamilies) await admin.from("families").delete().eq("id", id);
  for (const id of createdUsers) await admin.auth.admin.deleteUser(id).catch(() => {});
}

/* ------------------------------------------------------------------- run */

try {
  await run();
} catch (e) {
  check("Parcours interrompu", false, e.message);
} finally {
  await cleanup();
}

console.table(results);
const total = results.length;
console.log(
  failures === 0
    ? `\n${total} contrôles, tous verts. Jeux de test supprimés.`
    : `\n${failures} ECHEC(S) sur ${total} contrôles.`,
);
process.exit(failures === 0 ? 0 : 1);
