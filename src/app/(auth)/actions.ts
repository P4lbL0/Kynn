"use server";

import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { memberPassword } from "@/lib/domain/member-pin";
import { SITE_URL } from "@/lib/site";

export type ActionState = { error?: string; ok?: string };

const FAMILY_COOKIE = "kynn_foyer";

/* ------------------------------------------------------------------ Parents */

const SignUpSchema = z.object({
  firstName: z.string().trim().min(1, "Votre prénom est obligatoire.").max(40),
  email: z.string().trim().email("Adresse e-mail invalide."),
  password: z.string().min(10, "Le mot de passe doit faire au moins 10 caractères."),
  consent: z.literal("on", {
    errorMap: () => ({ message: "Le consentement parental est obligatoire pour continuer." }),
  }),
});

export async function signUp(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = SignUpSchema.safeParse({
    firstName: formData.get("firstName"),
    email: formData.get("email"),
    password: formData.get("password"),
    consent: formData.get("consent"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      data: { first_name: parsed.data.firstName },
      emailRedirectTo: new URL("/auth/confirmation", SITE_URL).toString(),
    },
  });

  if (error) {
    return {
      error:
        error.code === "user_already_exists"
          ? "Un compte existe déjà avec cette adresse. Connectez-vous."
          : error.message,
    };
  }

  // Supabase ne rend pas de session quand la confirmation d'adresse est exigée.
  // Le code traite les deux cas : le jour où le réglage mailer_autoconfirm passe
  // à false sur le projet, l'écran d'attente s'intercale sans rien à modifier.
  if (!data.session) {
    redirect(`/verifier-email?adresse=${encodeURIComponent(parsed.data.email)}`);
  }

  redirect("/bienvenue");
}

export async function resendConfirmation(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const adresse = z.string().trim().email().safeParse(formData.get("adresse"));
  if (!adresse.success) return { error: "Adresse e-mail invalide." };

  const supabase = await createClient();
  const { error } = await supabase.auth.resend({
    type: "signup",
    email: adresse.data,
    options: { emailRedirectTo: new URL("/auth/confirmation", SITE_URL).toString() },
  });

  // Un message identique quoi qu'il arrive : dire « cette adresse est inconnue »
  // transformerait cet écran en outil pour savoir qui a un compte chez nous.
  if (error && error.status !== 429) {
    return { ok: "Si un compte attend une confirmation, le lien vient d'être renvoyé." };
  }
  if (error) {
    return { error: "Trop de demandes d'affilée. Réessayez dans quelques minutes." };
  }

  return { ok: "Lien renvoyé. Pensez à regarder dans les indésirables." };
}

const SignInSchema = z.object({
  email: z.string().trim().email("Adresse e-mail invalide."),
  password: z.string().min(1, "Mot de passe obligatoire."),
});

export async function signIn(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = SignInSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) return { error: "Adresse e-mail ou mot de passe incorrect." };

  const suite = String(formData.get("suite") || "");
  redirect(suite.startsWith("/") ? suite : "/aujourdhui");
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/connexion");
}

/* ------------------------------------------------------- Création du foyer */

const CreateFamilySchema = z.object({
  familyName: z.string().trim().min(1, "Le nom du foyer est obligatoire.").max(60),
  firstName: z.string().trim().min(1, "Votre prénom est obligatoire.").max(40),
});

export async function createFamily(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = CreateFamilySchema.safeParse({
    familyName: formData.get("familyName"),
    firstName: formData.get("firstName"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const supabase = await createClient();
  const { error } = await supabase.rpc("create_family", {
    p_family_name: parsed.data.familyName,
    p_first_name: parsed.data.firstName,
    p_timezone: "Europe/Paris",
  });
  if (error) return { error: error.message };

  // Indispensable : le hook n'injecte family_id qu'à l'émission d'un jeton.
  // Sans ce rafraîchissement, toutes les lectures suivantes seraient vides.
  await supabase.auth.refreshSession();

  redirect("/aujourdhui");
}

/* ------------------------------------------------------- Connexion enfants */

/** Mémorise le foyer sur l'appareil pour afficher le sélecteur de profils. */
export async function pairDevice(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const code = String(formData.get("code") || "").trim().toUpperCase();
  if (!/^[A-Z0-9]{8}$/.test(code)) return { error: "Le code d'appairage fait huit caractères." };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("family_members_for_code", { p_code: code });
  if (error) return { error: error.message };
  if (!data || data.length === 0) return { error: "Aucun foyer ne correspond à ce code." };

  const store = await cookies();
  store.set(FAMILY_COOKIE, code, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 60 * 60 * 24 * 365,
    path: "/",
  });

  redirect("/profils");
}

export async function getPairedFamilyCode(): Promise<string | null> {
  const store = await cookies();
  return store.get(FAMILY_COOKIE)?.value ?? null;
}

export async function unpairDevice() {
  const store = await cookies();
  store.delete(FAMILY_COOKIE);
  redirect("/rejoindre");
}

/**
 * Connexion d'un membre par PIN.
 *
 * L'identifiant technique du compte (m-<uuid>@members.kynn.app) ne quitte
 * jamais le serveur : le client n'envoie qu'un identifiant de profil et six
 * chiffres. Le verrouillage après cinq échecs est appliqué en base, pas ici,
 * pour qu'aucun appel direct ne puisse le contourner.
 */
export async function signInMember(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const profileId = String(formData.get("profileId") || "");
  const pin = String(formData.get("pin") || "");

  if (!/^[0-9a-f-]{36}$/i.test(profileId)) return { error: "Profil inconnu." };
  if (!/^\d{6}$/.test(pin)) return { error: "Le code fait six chiffres." };

  const admin = createAdminClient();

  const { data: locked } = await admin.rpc("pin_gate", { p_profile: profileId });
  if (typeof locked === "number" && locked > 0) {
    return {
      error: `Trop d'essais. Réessayez dans ${Math.ceil(locked / 60)} minute(s).`,
    };
  }

  const { data: authUser, error: lookupError } = await admin.auth.admin.getUserById(profileId);
  if (lookupError || !authUser?.user?.email) return { error: "Profil inconnu." };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: authUser.user.email,
    password: memberPassword(pin),
  });

  if (error) {
    const { data: left } = await admin.rpc("pin_failed", { p_profile: profileId });
    const remaining = typeof left === "number" ? left : 0;
    return {
      error:
        remaining > 0
          ? `Code incorrect. ${remaining} essai(s) avant blocage.`
          : "Trop d'essais. Profil bloqué quinze minutes.",
    };
  }

  await admin.rpc("pin_succeeded", { p_profile: profileId });
  redirect("/aujourdhui");
}
