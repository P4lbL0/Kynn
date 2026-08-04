import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/**
 * Diagnostic de configuration.
 *
 * Ne renvoie QUE des présences, jamais une valeur : de quoi savoir en une
 * requête si le déploiement est correctement configuré, sans exposer quoi que
 * ce soit d'exploitable. Les variables NEXT_PUBLIC_* sont figées à la
 * compilation : si elles apparaissent absentes ici alors qu'elles sont
 * renseignées dans Vercel, c'est qu'il faut redéployer.
 */
export async function GET() {
  const present = (name: string) => Boolean(process.env[name]?.trim());

  const config = {
    NEXT_PUBLIC_SUPABASE_URL: present("NEXT_PUBLIC_SUPABASE_URL"),
    NEXT_PUBLIC_SUPABASE_ANON_KEY: present("NEXT_PUBLIC_SUPABASE_ANON_KEY"),
    SUPABASE_SERVICE_ROLE_KEY: present("SUPABASE_SERVICE_ROLE_KEY"),
    MEMBER_PIN_PEPPER: present("MEMBER_PIN_PEPPER"),
    MEMBER_EMAIL_DOMAIN: present("MEMBER_EMAIL_DOMAIN"),
    NEXT_PUBLIC_SITE_URL: present("NEXT_PUBLIC_SITE_URL"),
    VAPID_PRIVATE_KEY: present("VAPID_PRIVATE_KEY"),
    CRON_SECRET: present("CRON_SECRET"),
  };

  const manquantes = Object.entries(config)
    .filter(([, ok]) => !ok)
    .map(([name]) => name);

  // Hôte seul, sans clé : utile pour vérifier qu'on parle au bon projet.
  let hote: string | null = null;
  try {
    hote = process.env.NEXT_PUBLIC_SUPABASE_URL
      ? new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).host
      : null;
  } catch {
    hote = "url invalide";
  }

  let supabase: string;
  if (!config.NEXT_PUBLIC_SUPABASE_URL || !config.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    supabase = "non configuré";
  } else {
    try {
      const r = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/health`, {
        headers: { apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY! },
        cache: "no-store",
      });
      supabase = r.ok ? "joignable" : `HTTP ${r.status}`;
    } catch {
      supabase = "injoignable";
    }
  }

  return NextResponse.json(
    {
      etat: manquantes.length === 0 && supabase === "joignable" ? "ok" : "incomplet",
      hote,
      supabase,
      manquantes,
      region: process.env.VERCEL_REGION ?? "local",
    },
    { status: manquantes.length === 0 ? 200 : 503 },
  );
}
