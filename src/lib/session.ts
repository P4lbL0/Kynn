import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/lib/types/database";

export type Profile = Database["public"]["Tables"]["profiles"]["Row"];
export type Family = Database["public"]["Tables"]["families"]["Row"];
export type FamilySettings = Database["public"]["Tables"]["family_settings"]["Row"];

export type SessionContext = {
  userId: string;
  profile: Profile;
  family: Family;
  settings: FamilySettings;
  isParent: boolean;
};

/**
 * Contexte de session. Mis en cache pour la durée de la requête : plusieurs
 * composants serveur peuvent l'appeler sans multiplier les allers-retours.
 *
 * Retourne null si l'utilisateur n'est pas connecté, ou s'il est connecté mais
 * n'a pas encore de profil — c'est le cas juste après l'inscription, avant
 * la création du foyer.
 */
export const getSession = cache(async (): Promise<SessionContext | null> => {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .maybeSingle();
  if (!profile) return null;

  const [{ data: family }, { data: settings }] = await Promise.all([
    supabase.from("families").select("*").eq("id", profile.family_id).single(),
    supabase.from("family_settings").select("*").eq("family_id", profile.family_id).single(),
  ]);

  if (!family || !settings) return null;

  return {
    userId: user.id,
    profile,
    family,
    settings,
    isParent: profile.role === "parent",
  };
});

/** Variante bloquante pour les pages de l'application. */
export async function requireSession(): Promise<SessionContext> {
  const session = await getSession();
  if (!session) {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    // Connecté mais sans profil : il reste à créer le foyer.
    redirect(user ? "/bienvenue" : "/connexion");
  }
  return session;
}

/** Variante bloquante réservée aux parents. */
export async function requireParent(): Promise<SessionContext> {
  const session = await requireSession();
  if (!session.isParent) redirect("/aujourdhui");
  return session;
}
