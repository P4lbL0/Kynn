/**
 * Contraste de l'accent paramétrable, sur toutes les teintes possibles.
 *
 *   npm run test:accent
 *
 * ARCHITECTURE.md §10 promet qu'« aucune couleur choisie ne peut produire un
 * bouton illisible » : la luminosité est imposée en OKLCH et la chroma bornée.
 * C'était une affirmation sans preuve. Ce test la vérifie sur 360 teintes plus
 * les cas extrêmes — blanc, noir, gris neutre, jaune pur — dans les deux
 * thèmes, avec le calcul de contraste de WCAG 2.1.
 *
 * Deux exigences, distinctes :
 *   - texte posé SUR l'accent (bouton plein) : 4,5:1, c'est du petit texte ;
 *   - accent-ink posé sur le fond (lien, valeur mise en avant) : 4,5:1 aussi ;
 *   - l'accent lui-même sur le fond : 3:1, il ne sert qu'à des aplats, des
 *     bordures et des icônes — un composant graphique, pas du texte.
 */

import { derivePalettes } from "../../src/lib/domain/accent.ts";

const FONDS = {
  light: { page: "#eff2f1", surface: "#ffffff" },
  dark: { page: "#070d0c", surface: "#101817" },
};

const TEXTE_MIN = 4.5;
const GRAPHIQUE_MIN = 3;

function versLineaire(canal) {
  const c = canal / 255;
  return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

function luminance(hex) {
  const h = hex.replace("#", "");
  const r = versLineaire(parseInt(h.slice(0, 2), 16));
  const g = versLineaire(parseInt(h.slice(2, 4), 16));
  const b = versLineaire(parseInt(h.slice(4, 6), 16));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contraste(a, b) {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** Une teinte donnée, en hexadécimal, depuis un angle sur le cercle. */
function teinte(angle) {
  const f = (n) => {
    const k = (n + angle / 30) % 12;
    const a = 0.5 * Math.min(1, Math.max(-1, Math.min(k - 3, 9 - k)));
    return Math.round(255 * (0.5 - a));
  };
  return `#${[f(0), f(8), f(4)].map((v) => v.toString(16).padStart(2, "0")).join("")}`;
}

const entrees = [
  ...Array.from({ length: 360 }, (_, i) => ({ nom: `teinte ${i}°`, hex: teinte(i) })),
  { nom: "blanc", hex: "#FFFFFF" },
  { nom: "noir", hex: "#000000" },
  { nom: "gris neutre", hex: "#808080" },
  { nom: "jaune pur", hex: "#FFFF00" },
  { nom: "cyan pur", hex: "#00FFFF" },
  { nom: "valeur absente", hex: null },
];

const pires = {
  onAccent: { valeur: Infinity, quoi: "" },
  encreSurPage: { valeur: Infinity, quoi: "" },
  encreSurSurface: { valeur: Infinity, quoi: "" },
  accentSurPage: { valeur: Infinity, quoi: "" },
};

function retenir(cle, valeur, quoi) {
  if (valeur < pires[cle].valeur) pires[cle] = { valeur, quoi };
}

for (const entree of entrees) {
  const palettes = derivePalettes(entree.hex ?? undefined);

  for (const theme of ["light", "dark"]) {
    const p = palettes[theme];
    const fond = FONDS[theme];
    const ou = `${entree.nom} / ${theme}`;

    retenir("onAccent", contraste(p.onAccent, p.accent), ou);
    retenir("encreSurPage", contraste(p.accentInk, fond.page), ou);
    retenir("encreSurSurface", contraste(p.accentInk, fond.surface), ou);
    retenir("accentSurPage", contraste(p.accent, fond.page), ou);
  }
}

const controles = [
  {
    controle: "Texte sur bouton plein",
    seuil: TEXTE_MIN,
    mesure: pires.onAccent,
  },
  {
    controle: "Encre d'accent sur la page",
    seuil: TEXTE_MIN,
    mesure: pires.encreSurPage,
  },
  {
    controle: "Encre d'accent sur une carte",
    seuil: TEXTE_MIN,
    mesure: pires.encreSurSurface,
  },
  {
    controle: "Aplat d'accent sur la page",
    seuil: GRAPHIQUE_MIN,
    mesure: pires.accentSurPage,
  },
];

let echecs = 0;
console.table(
  controles.map((c) => {
    const passe = c.mesure.valeur >= c.seuil;
    if (!passe) echecs++;
    return {
      controle: c.controle,
      seuil: `${c.seuil}:1`,
      pire: `${c.mesure.valeur.toFixed(2)}:1`,
      cas: c.mesure.quoi,
      resultat: passe ? "OK" : "ECHEC",
    };
  }),
);

console.log(
  echecs === 0
    ? `${entrees.length} teintes × 2 thèmes : aucune ne descend sous son seuil.`
    : `${echecs} seuil(s) non tenu(s).`,
);
process.exit(echecs === 0 ? 0 : 1);
