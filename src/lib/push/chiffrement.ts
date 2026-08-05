import { createCipheriv, createECDH, createHmac, randomBytes } from "node:crypto";

/**
 * Chiffrement du contenu d'un message Web Push (RFC 8291, encodage `aes128gcm`).
 *
 * Le service de push ne doit pas pouvoir lire ce qu'il transporte : le titre
 * d'une notification dit qui a fait quoi dans un foyer, avec des prénoms
 * d'enfants. Le message est donc chiffré pour la seule clé publique de
 * l'appareil abonné, et le serveur de push ne voit qu'un bloc opaque.
 *
 * Deux entrées viennent de l'abonnement du navigateur :
 *   p256dh — la clé publique de l'appareil (65 octets, non compressée) ;
 *   auth   — un secret de 16 octets, qui sert de sel à la première extraction.
 */

const HKDF_INFO_CLE = Buffer.from("Content-Encoding: aes128gcm\0", "utf8");
const HKDF_INFO_NONCE = Buffer.from("Content-Encoding: nonce\0", "utf8");
const HKDF_INFO_WEBPUSH = Buffer.from("WebPush: info\0", "utf8");

/** Taille d'enregistrement annoncée. Nos messages tiennent très en dessous. */
const TAILLE_ENREGISTREMENT = 4096;

const hmac = (cle: Buffer, donnees: Buffer) => createHmac("sha256", cle).update(donnees).digest();

/**
 * Ce module ne dépend de rien d'autre, volontairement : il se relit et se teste
 * seul (`npm run test:push`), ce qui compte pour la seule partie du projet dont
 * une erreur silencieuse ne produirait qu'un « message illisible » côté
 * navigateur, sans la moindre trace côté serveur.
 */
const depuisBase64url = (valeur: string): Buffer =>
  Buffer.from(valeur.replace(/-/g, "+").replace(/_/g, "/"), "base64");

/** HKDF réduit au cas d'usage : une seule itération suffit sous 32 octets. */
function derive(prk: Buffer, info: Buffer, longueur: number): Buffer {
  return hmac(prk, Buffer.concat([info, Buffer.from([1])])).subarray(0, longueur);
}

export function chiffrer(charge: string, p256dh: string, auth: string): Buffer {
  const cleAppareil = depuisBase64url(p256dh);
  const secretAuth = depuisBase64url(auth);
  if (cleAppareil.length !== 65 || secretAuth.length !== 16) {
    throw new Error("Abonnement illisible : clé ou secret de taille inattendue.");
  }

  // Paire éphémère, régénérée à chaque message : c'est elle qui donne au
  // chiffrement sa propriété de confidentialité persistante.
  const ephemere = createECDH("prime256v1");
  ephemere.generateKeys();
  const clePubliqueServeur = ephemere.getPublicKey();
  const secretPartage = ephemere.computeSecret(cleAppareil);

  const prkAuth = hmac(secretAuth, secretPartage);
  const infoWebPush = Buffer.concat([HKDF_INFO_WEBPUSH, cleAppareil, clePubliqueServeur]);
  const ikm = derive(prkAuth, infoWebPush, 32);

  const sel = randomBytes(16);
  const prk = hmac(sel, ikm);
  const cle = derive(prk, HKDF_INFO_CLE, 16);
  const nonce = derive(prk, HKDF_INFO_NONCE, 12);

  // 0x02 marque le dernier enregistrement. Il fait partie du clair, donc du
  // chiffré : c'est ce qui empêche de tronquer un message sans être vu.
  const clair = Buffer.concat([Buffer.from(charge, "utf8"), Buffer.from([2])]);

  const chiffreur = createCipheriv("aes-128-gcm", cle, nonce);
  const chiffre = Buffer.concat([chiffreur.update(clair), chiffreur.final(), chiffreur.getAuthTag()]);

  const tailleEnregistrement = Buffer.alloc(4);
  tailleEnregistrement.writeUInt32BE(TAILLE_ENREGISTREMENT);

  return Buffer.concat([
    sel,
    tailleEnregistrement,
    Buffer.from([clePubliqueServeur.length]),
    clePubliqueServeur,
    chiffre,
  ]);
}
