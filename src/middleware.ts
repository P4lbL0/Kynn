import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

const PROTECTED = ["/aujourdhui", "/calendrier", "/boutique", "/moi", "/admin", "/bienvenue"];

/**
 * Rafraîchit la session à chaque requête et bloque l'accès aux routes de
 * l'application sans session. Défense en profondeur : les policies RLS restent
 * la vraie barrière, le middleware évite seulement un aller-retour inutile.
 *
 * Le middleware s'exécute sur TOUTES les requêtes : une exception ici met le
 * site entier hors service, page d'accueil comprise. Il ne doit donc jamais
 * lever. Configuration absente ou Supabase injoignable : on laisse passer le
 * public et on renvoie les routes protégées vers la connexion, où l'erreur
 * sera visible et explicable.
 */
export async function middleware(request: NextRequest) {
  const path = request.nextUrl.pathname;
  const needsAuth = PROTECTED.some((p) => path === p || path.startsWith(p + "/"));

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !key) {
    // Les variables NEXT_PUBLIC_* sont figées à la compilation : si elles ont été
    // ajoutées après le build, il faut redéployer. /api/sante le diagnostique.
    if (needsAuth) {
      const to = request.nextUrl.clone();
      to.pathname = "/connexion";
      to.searchParams.set("erreur", "configuration");
      return NextResponse.redirect(to);
    }
    return NextResponse.next({ request });
  }

  let response = NextResponse.next({ request });

  try {
    const supabase = createServerClient(url, key, {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options),
          );
        },
      },
    });

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (needsAuth && !user) {
      const to = request.nextUrl.clone();
      to.pathname = "/connexion";
      to.searchParams.set("suite", path);
      return NextResponse.redirect(to);
    }
  } catch (e) {
    console.error("[middleware] session non vérifiable", e);
    if (needsAuth) {
      const to = request.nextUrl.clone();
      to.pathname = "/connexion";
      to.searchParams.set("erreur", "session");
      return NextResponse.redirect(to);
    }
  }

  return response;
}

export const config = {
  matcher: [
    "/((?!api|_next/static|_next/image|favicon.ico|manifest.webmanifest|sw.js|.*\\.png$).*)",
  ],
};
