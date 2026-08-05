/**
 * Contrôle de la chaîne Web Push, sans navigateur ni serveur de push.
 *
 *   npm run test:push
 *
 * Deux vérifications, et ce sont les seules qui comptent :
 *   1. le message chiffré par le serveur est déchiffrable par le destinataire,
 *      en refaisant côté « navigateur » exactement ce que fait la RFC 8291 ;
 *   2. le jeton VAPID se vérifie avec la clé publique déclarée.
 *
 * Sans ce test, une erreur de dérivation ne se verrait nulle part : le serveur
 * de push accepte le message, l'appareil le rejette en silence.
 *
 * Les modules sont importés tels quels : Node 24 sait retirer les annotations
 * de type, et --conditions=react-server neutralise le marqueur « server-only ».
 */

import { readFileSync } from "node:fs";
import { createDecipheriv, createECDH, createHmac, createPublicKey, verify } from "node:crypto";

import { chiffrer } from "../../src/lib/push/chiffrement.ts";
import { clesVapid, enteteAutorisation, base64url, fromBase64url } from "../../src/lib/push/vapid.ts";

/* ------------------------------------------------------------------ setup */

for (const ligne of readFileSync(new URL("../../.env.local", import.meta.url), "utf8").split(/\r?\n/)) {
  const m = ligne.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)$/);
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/\s+#.*$/, "").trim();
}

let echecs = 0;
const controles = [];

function verifier(nom, condition, detail = "") {
  controles.push({ controle: nom, resultat: condition ? "OK" : "ECHEC", detail });
  if (!condition) echecs++;
}

/* ------------------------------------ 1. le destinataire sait déchiffrer */

const hmac = (cle, donnees) => createHmac("sha256", cle).update(donnees).digest();
const derive = (prk, info, n) => hmac(prk, Buffer.concat([info, Buffer.from([1])])).subarray(0, n);

// L'« appareil » : une paire de clés et un secret d'authentification, comme ce
// que le navigateur remet à l'abonnement.
const appareil = createECDH("prime256v1");
appareil.generateKeys();
const secretAuth = Buffer.from("0123456789abcdef", "utf8");

const message = JSON.stringify({
  title: "Tâche validée",
  body: "Léa a rangé sa chambre. 12 points.",
  href: "/moi",
  tag: "task.validated",
});

const corps = chiffrer(
  message,
  base64url(appareil.getPublicKey()),
  base64url(secretAuth),
);

const sel = corps.subarray(0, 16);
const tailleEnregistrement = corps.readUInt32BE(16);
const longueurCle = corps[20];
const clePubliqueServeur = corps.subarray(21, 21 + longueurCle);
const chiffre = corps.subarray(21 + longueurCle);

verifier("En-tête : clé publique de 65 octets", longueurCle === 65, `${longueurCle} octets`);
verifier("En-tête : taille d'enregistrement", tailleEnregistrement === 4096, String(tailleEnregistrement));

const secretPartage = appareil.computeSecret(clePubliqueServeur);
const prkAuth = hmac(secretAuth, secretPartage);
const ikm = derive(
  prkAuth,
  Buffer.concat([Buffer.from("WebPush: info\0", "utf8"), appareil.getPublicKey(), clePubliqueServeur]),
  32,
);
const prk = hmac(sel, ikm);
const cle = derive(prk, Buffer.from("Content-Encoding: aes128gcm\0", "utf8"), 16);
const nonce = derive(prk, Buffer.from("Content-Encoding: nonce\0", "utf8"), 12);

let clair = null;
try {
  const dechiffreur = createDecipheriv("aes-128-gcm", cle, nonce);
  dechiffreur.setAuthTag(chiffre.subarray(chiffre.length - 16));
  const sortie = Buffer.concat([
    dechiffreur.update(chiffre.subarray(0, chiffre.length - 16)),
    dechiffreur.final(),
  ]);
  verifier("Délimiteur de dernier enregistrement", sortie[sortie.length - 1] === 2, String(sortie[sortie.length - 1]));
  clair = sortie.subarray(0, sortie.length - 1).toString("utf8");
} catch (e) {
  verifier("Déchiffrement", false, e.message);
}

verifier("Message déchiffré à l'identique", clair === message, clair ? `${clair.slice(0, 40)}…` : "aucun");

// Deux messages identiques ne doivent pas produire deux corps identiques :
// sans paire éphémère à chaque envoi, une écoute passive verrait les répétitions.
const second = chiffrer(message, base64url(appareil.getPublicKey()), base64url(secretAuth));
verifier("Chiffrement non déterministe", !second.equals(corps));

// Une clé de mauvaise taille doit être refusée avant l'envoi, pas après.
let refuse = false;
try {
  chiffrer(message, base64url(Buffer.alloc(10)), base64url(secretAuth));
} catch {
  refuse = true;
}
verifier("Abonnement malformé refusé", refuse);

/* ---------------------------------------------- 2. le jeton VAPID se vérifie */

const cles = clesVapid();
verifier("Clés VAPID lisibles dans l'environnement", Boolean(cles));

if (cles) {
  const entete = enteteAutorisation("https://fcm.googleapis.com/fcm/send/abc123", cles);
  const jeton = entete.match(/t=([^,]+)/)?.[1] ?? "";
  const [enteteJwt, charge, signature] = jeton.split(".");

  const publique = fromBase64url(cles.publique);
  const cleVerification = createPublicKey({
    format: "jwk",
    key: {
      kty: "EC",
      crv: "P-256",
      x: base64url(publique.subarray(1, 33)),
      y: base64url(publique.subarray(33, 65)),
    },
  });

  const valide = verify(
    "sha256",
    Buffer.from(`${enteteJwt}.${charge}`),
    { key: cleVerification, dsaEncoding: "ieee-p1363" },
    fromBase64url(signature),
  );
  verifier("Signature ES256 vérifiée par la clé publique déclarée", valide);

  const contenu = JSON.parse(fromBase64url(charge).toString("utf8"));
  verifier(
    "Audience = origine du serveur de push",
    contenu.aud === "https://fcm.googleapis.com",
    contenu.aud,
  );
  verifier("Expiration sous douze heures", contenu.exp - Math.floor(Date.now() / 1000) <= 12 * 3600);
  verifier("Sujet de contact présent", String(contenu.sub).startsWith("mailto:"), contenu.sub);
  verifier("Clé publique jointe à l'en-tête", entete.includes(`k=${cles.publique}`));
}

/* ------------------------------------------------------------------ bilan */

console.table(controles);
console.log(echecs === 0 ? `${controles.length} contrôles, tout passe.` : `${echecs} échec(s).`);
process.exit(echecs === 0 ? 0 : 1);
