import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { pousserEnAttente } from "@/lib/push/envoi";
import { clesVapid } from "@/lib/push/vapid";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Filet de sécurité de l'envoi des notifications.
 *
 * En usage normal, les Server Actions vident la file juste après l'écriture :
 * une validation sonne dans la seconde. Restent les notifications produites par
 * les jobs `pg_cron` de la nuit — génération des occurrences, péremption,
 * clôture des enchères — que personne n'est là pour pousser. Cette route les
 * ramasse au matin.
 *
 * Tous foyers confondus, volontairement : c'est le seul appelant qui a le droit
 * de ne pas se restreindre à une famille.
 */

function autorisee(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;

  const attendu = Buffer.from(`Bearer ${secret}`);
  const recu = Buffer.from(request.headers.get("authorization") ?? "");
  // timingSafeEqual jette sur des tampons de tailles différentes : la longueur
  // se compare à part.
  return recu.length === attendu.length && timingSafeEqual(recu, attendu);
}

export async function GET(request: Request) {
  if (!process.env.CRON_SECRET) {
    return NextResponse.json({ erreur: "CRON_SECRET manquant" }, { status: 503 });
  }
  if (!autorisee(request)) {
    return NextResponse.json({ erreur: "non autorisé" }, { status: 401 });
  }
  if (!clesVapid()) {
    return NextResponse.json({ erreur: "clés VAPID absentes" }, { status: 503 });
  }

  const bilan = await pousserEnAttente();

  return NextResponse.json({
    etat: bilan.echecs === 0 ? "ok" : "partiel",
    envoyes: bilan.envoyes,
    abonnementsSupprimes: bilan.abonnementsSupprimes,
    echecs: bilan.echecs,
  });
}
