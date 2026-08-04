import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Vide la file des fichiers Storage à supprimer (migration 0027).
 *
 * La base met en file, cette route supprime : Postgres ne sait pas parler à
 * Storage, et le rôle de service ne doit pas vivre dans la base. Déclenchée par
 * Vercel Cron une fois par jour, après le job pg_cron qui périme les photos.
 *
 * Idempotente : ce qui échoue reste en file et repasse au tour suivant, jusqu'à
 * cinq tentatives.
 */

const LOT = 200;

function autorisee(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;

  const attendu = Buffer.from(`Bearer ${secret}`);
  const recu = Buffer.from(request.headers.get("authorization") ?? "");
  // Comparaison à temps constant : la longueur doit être vérifiée à part, car
  // timingSafeEqual jette sur des tampons de tailles différentes.
  return recu.length === attendu.length && timingSafeEqual(recu, attendu);
}

export async function GET(request: Request) {
  if (!process.env.CRON_SECRET) {
    return NextResponse.json({ erreur: "CRON_SECRET manquant" }, { status: 503 });
  }
  if (!autorisee(request)) {
    return NextResponse.json({ erreur: "non autorisé" }, { status: 401 });
  }

  const admin = createAdminClient();
  // Les types Supabase sont générés depuis la base : les trois RPC de la
  // migration 0027 n'y figureront qu'après `npm run db:types`. Le client non
  // typé est cantonné à ce fichier.
  const db = admin as unknown as SupabaseClient;

  const { data, error } = await db.rpc("claim_storage_purge", { p_limit: LOT });
  if (error) {
    return NextResponse.json({ erreur: error.message }, { status: 500 });
  }

  const lot = (data ?? []) as { id: number; bucket: string; path: string }[];
  if (lot.length === 0) {
    return NextResponse.json({ etat: "ok", reserves: 0, supprimes: 0, echecs: 0 });
  }

  // Un appel Storage par bucket, pas par fichier.
  const parBucket = new Map<string, typeof lot>();
  for (const ligne of lot) {
    const liste = parBucket.get(ligne.bucket) ?? [];
    liste.push(ligne);
    parBucket.set(ligne.bucket, liste);
  }

  const supprimes: number[] = [];
  const echecs: { ids: number[]; message: string }[] = [];

  for (const [bucket, lignes] of parBucket) {
    const { error: erreurStorage } = await admin.storage
      .from(bucket)
      .remove(lignes.map((l) => l.path));

    if (erreurStorage) {
      echecs.push({ ids: lignes.map((l) => l.id), message: erreurStorage.message });
    } else {
      // Storage ne se plaint pas d'un objet déjà absent : un fichier supprimé
      // à la main hors de l'application sort donc aussi de la file.
      supprimes.push(...lignes.map((l) => l.id));
    }
  }

  if (supprimes.length > 0) {
    await db.rpc("ack_storage_purge", { p_ids: supprimes });
  }
  for (const echec of echecs) {
    await db.rpc("fail_storage_purge", { p_ids: echec.ids, p_error: echec.message });
  }

  return NextResponse.json({
    etat: echecs.length === 0 ? "ok" : "partiel",
    reserves: lot.length,
    supprimes: supprimes.length,
    echecs: echecs.reduce((n, e) => n + e.ids.length, 0),
  });
}
