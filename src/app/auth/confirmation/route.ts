import { NextResponse, type NextRequest } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/**
 * Cible du lien envoyé par e-mail à l'inscription.
 *
 * Supabase y ajoute token_hash et type ; verifyOtp échange le jeton contre une
 * vraie session, posée dans les cookies par le client SSR. L'adresse est alors
 * confirmée et le parent enchaîne sur la création de son foyer.
 *
 * Un lien périmé ou déjà utilisé ne doit pas afficher une trace technique : on
 * renvoie vers l'écran d'attente, qui sait proposer un nouvel envoi.
 */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const tokenHash = params.get("token_hash");
  const type = params.get("type") as EmailOtpType | null;

  if (!tokenHash || !type) {
    return NextResponse.redirect(new URL("/verifier-email?etat=lien-invalide", request.url));
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });

  if (error) {
    return NextResponse.redirect(new URL("/verifier-email?etat=lien-expire", request.url));
  }

  // Un compte qui a déjà un foyer n'a rien à refaire : la page d'accueil de
  // l'application le remettra au bon endroit.
  return NextResponse.redirect(new URL("/bienvenue", request.url));
}
