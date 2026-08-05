import "server-only";

import { createECDH, createPrivateKey, sign } from "node:crypto";

/**
 * Signature VAPID (RFC 8292).
 *
 * Le service de push du navigateur n'accepte un message que si l'expéditeur
 * prouve qu'il possède la clé privée correspondant à la clé publique que le
 * navigateur a mémorisée à l'abonnement. Cette preuve est un JWT ES256.
 *
 * Aucune dépendance : `web-push` ferait la même chose, mais ce projet tient en
 * cinq paquets de production et node:crypto sait signer sur courbe elliptique.
 * Le seul point délicat est le format de signature : ES256 attend deux entiers
 * concaténés (`ieee-p1363`), pas l'enveloppe DER que Node produit par défaut.
 */

export function base64url(data: Buffer | Uint8Array): string {
  return Buffer.from(data).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function fromBase64url(value: string): Buffer {
  return Buffer.from(value.replace(/-/g, "+").replace(/_/g, "/"), "base64");
}

/**
 * Reconstruit une clé privée utilisable à partir des 32 octets bruts stockés
 * dans l'environnement. La clé publique est recalculée plutôt que lue : deux
 * valeurs à garder cohérentes dans un fichier .env sont une valeur de trop.
 */
function clePrivee(brute: Buffer) {
  const ecdh = createECDH("prime256v1");
  ecdh.setPrivateKey(brute);
  const publique = ecdh.getPublicKey();

  return createPrivateKey({
    format: "jwk",
    key: {
      kty: "EC",
      crv: "P-256",
      d: base64url(brute),
      x: base64url(publique.subarray(1, 33)),
      y: base64url(publique.subarray(33, 65)),
    },
  });
}

export type ClesVapid = { publique: string; privee: Buffer; sujet: string };

/** Null si l'environnement n'est pas configuré : l'appelant décide quoi en faire. */
export function clesVapid(): ClesVapid | null {
  const publique = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privee = process.env.VAPID_PRIVATE_KEY;
  const sujet = process.env.VAPID_SUBJECT;
  if (!publique || !privee || !sujet) return null;

  const brute = fromBase64url(privee);
  if (brute.length !== 32) return null;

  return { publique, privee: brute, sujet };
}

/**
 * Jeton d'autorisation pour un serveur de push donné. La durée de vie est
 * courte volontairement : douze heures est le maximum toléré par les principaux
 * services, et un jeton qui traîne n'apporte rien puisqu'on le régénère à
 * chaque envoi.
 */
export function enteteAutorisation(endpoint: string, cles: ClesVapid): string {
  const audience = new URL(endpoint).origin;

  const entete = base64url(Buffer.from(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const corps = base64url(
    Buffer.from(
      JSON.stringify({
        aud: audience,
        exp: Math.floor(Date.now() / 1000) + 12 * 3600,
        sub: cles.sujet,
      }),
    ),
  );

  const aSigner = `${entete}.${corps}`;
  const signature = sign("sha256", Buffer.from(aSigner), {
    key: clePrivee(cles.privee),
    dsaEncoding: "ieee-p1363",
  });

  return `vapid t=${aSigner}.${base64url(signature)}, k=${cles.publique}`;
}
