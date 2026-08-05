/**
 * Rasterise src/app/icon.svg vers les formats que les navigateurs et Android
 * réclament encore en PNG.
 *
 *   node scripts/icones.mjs
 *
 * À relancer seulement si le dessin change : les fichiers produits sont commités,
 * ils ne sont pas régénérés au build. sharp arrive avec Next et sert déjà à
 * l'optimisation d'images ; ce script ne l'ajoute pas aux dépendances du projet.
 */

import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import sharp from "sharp";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const svg = readFileSync(join(root, "src/app/icon.svg"));

const png = (taille) =>
  sharp(svg, { density: 384 }).resize(taille, taille).png({ compressionLevel: 9 }).toBuffer();

/**
 * Un .ico moderne n'est qu'un conteneur autour d'un PNG : en-tête de 6 octets,
 * une entrée de répertoire de 16, puis l'image telle quelle. Écrit à la main
 * pour ne pas tirer une bibliothèque entière au service d'un seul fichier.
 */
function ico(pngBuffer, taille) {
  const entete = Buffer.alloc(6);
  entete.writeUInt16LE(0, 0); // réservé
  entete.writeUInt16LE(1, 2); // type : icône
  entete.writeUInt16LE(1, 4); // une seule image

  const entree = Buffer.alloc(16);
  entree.writeUInt8(taille === 256 ? 0 : taille, 0); // 0 signifie 256
  entree.writeUInt8(taille === 256 ? 0 : taille, 1);
  entree.writeUInt8(0, 2); // palette
  entree.writeUInt8(0, 3); // réservé
  entree.writeUInt16LE(1, 4); // plans
  entree.writeUInt16LE(32, 6); // bits par pixel
  entree.writeUInt32LE(pngBuffer.length, 8);
  entree.writeUInt32LE(entete.length + entree.length, 12);

  return Buffer.concat([entete, entree, pngBuffer]);
}

const sorties = [
  ["public/icon-192.png", 192],
  ["public/icon-512.png", 512],
  ["src/app/apple-icon.png", 180],
];

for (const [chemin, taille] of sorties) {
  writeFileSync(join(root, chemin), await png(taille));
  console.log(`${chemin} — ${taille}px`);
}

// Version « maskable » : Android rogne l'icône en cercle, en losange ou en
// goutte selon le constructeur. On ajoute donc une marge de 10 % de chaque côté
// pour que les trois points survivent à n'importe quelle découpe.
const marge = Math.round(512 * 0.1);
const maskable = await sharp({
  create: {
    width: 512,
    height: 512,
    channels: 4,
    background: { r: 7, g: 13, b: 12, alpha: 1 },
  },
})
  .composite([{ input: await png(512 - marge * 2), top: marge, left: marge }])
  .png({ compressionLevel: 9 })
  .toBuffer();

writeFileSync(join(root, "public/icon-maskable-512.png"), maskable);
console.log("public/icon-maskable-512.png — 512px, marge de sécurité");

writeFileSync(join(root, "src/app/favicon.ico"), ico(await png(32), 32));
console.log("src/app/favicon.ico — 32px");
