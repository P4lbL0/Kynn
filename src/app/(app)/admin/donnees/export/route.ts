import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/**
 * Téléchargement de l'export du foyer (droit d'accès, RGPD art. 15).
 *
 * Une route plutôt qu'une action serveur : le navigateur enregistre directement
 * un fichier, sans passer par un Blob reconstitué côté client. Le contrôle
 * d'accès reste entièrement dans export_family(), qui vérifie que l'appelant
 * est bien le parent à l'origine du foyer.
 */
export async function GET() {
  const supabase = await createClient();

  const { data, error } = await supabase.rpc("export_family");
  if (error) {
    return NextResponse.json({ erreur: error.message }, { status: 403 });
  }

  const jour = new Date().toISOString().slice(0, 10);

  return new NextResponse(JSON.stringify(data, null, 2), {
    headers: {
      "content-type": "application/json; charset=utf-8",
      "content-disposition": `attachment; filename="kynn-${jour}.json"`,
      // Ces données n'ont rien à traîner dans un cache intermédiaire.
      "cache-control": "no-store, private",
    },
  });
}
