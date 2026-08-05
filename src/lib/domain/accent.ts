/**
 * Dérivation de l'accent du foyer.
 *
 * Le parent choisit n'importe quelle teinte (family_settings.accent_hex).
 * On garde sa teinte et sa saturation, mais on IMPOSE la luminosité en OKLCH
 * et on borne la chroma. C'est ce qui garantit qu'aucune couleur choisie ne
 * peut produire un bouton illisible : un jaune pâle devient un jaune utilisable,
 * un gris quasi neutre reçoit un minimum de saturation pour rester un accent.
 *
 * Les valeurs dérivées ne sont jamais stockées : elles dépendent du thème,
 * qui est une préférence de l'appareil et non du foyer.
 */

export const DEFAULT_ACCENT = "#0B9A88";

/** Chroma minimale : en dessous, l'accent se confond avec les gris. */
const CHROMA_MIN = 0.055;
/** Chroma maximale : au dessus, la couleur crie sur un fond monochrome. */
const CHROMA_MAX = 0.145;

/**
 * 0,52 et non 0,6 : à 0,6, les teintes cyan et orange tombent dans une bande de
 * luminance où NI le blanc NI l'encre sombre n'atteignent 4,5:1 sur l'aplat.
 * Mesuré, pas estimé — voir `npm run test:accent`.
 */
const L_ACCENT_LIGHT = 0.52;
const L_ACCENT_DARK = 0.8;
const L_INK_LIGHT = 0.48;
const L_INK_DARK = 0.86;

export type AccentPalette = {
  accent: string;
  accentInk: string;
  accentWash: string;
  onAccent: string;
};

export type AccentPalettes = { light: AccentPalette; dark: AccentPalette };

function hexToRgb(hex: string): [number, number, number] {
  let h = hex.replace("#", "").trim();
  if (h.length === 3) h = h.split("").map((c) => c + c).join("");
  return [
    parseInt(h.slice(0, 2), 16) / 255,
    parseInt(h.slice(2, 4), 16) / 255,
    parseInt(h.slice(4, 6), 16) / 255,
  ];
}

const toLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
const toSrgb = (c: number) => (c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055);

function rgbToOklch(rgb: [number, number, number]): [number, number, number] {
  const [r, g, b] = rgb.map(toLinear) as [number, number, number];
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);

  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;

  const C = Math.sqrt(A * A + B * B);
  let H = (Math.atan2(B, A) * 180) / Math.PI;
  if (H < 0) H += 360;
  return [L, C, H];
}

function oklchToRgb255(L: number, C: number, H: number): [number, number, number] {
  const h = (H * Math.PI) / 180;
  const A = C * Math.cos(h);
  const B = C * Math.sin(h);

  const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3;
  const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3;
  const s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;

  const r = 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s;
  const g = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s;
  const b = -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s;

  return [r, g, b].map((v) => Math.round(Math.min(1, Math.max(0, toSrgb(v))) * 255)) as [
    number,
    number,
    number,
  ];
}

const toHex = (rgb: [number, number, number]) =>
  "#" + rgb.map((n) => n.toString(16).padStart(2, "0")).join("").toUpperCase();

const ENCRE_CLAIRE = "#FFFFFF";
const ENCRE_SOMBRE = "#04211D";

/** Luminance relative WCAG 2.1. */
function luminance([r, g, b]: [number, number, number]): number {
  const [R, G, B] = [r, g, b].map((c) => toLinear(c / 255));
  return 0.2126 * R + 0.7152 * G + 0.0722 * B;
}

function contraste(a: [number, number, number], b: [number, number, number]): number {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/**
 * Encre du texte posé sur l'aplat d'accent.
 *
 * Elle se mesure, elle ne se devine pas : à luminosité OKLCH égale, un cyan est
 * bien plus clair qu'un bleu pour l'œil, et le blanc y tombait à 3,5:1 — sous
 * le seuil WCAG du petit texte. Choisir la meilleure des deux encres est la
 * seule règle qui tienne sur les 360 teintes (`npm run test:accent`).
 */
function meilleureEncre(fond: [number, number, number]): string {
  const clair = contraste(fond, [255, 255, 255]);
  const sombre = contraste(fond, [4, 33, 29]);
  return clair >= sombre ? ENCRE_CLAIRE : ENCRE_SOMBRE;
}

export function isValidHex(value: string | null | undefined): value is string {
  return typeof value === "string" && /^#[0-9A-Fa-f]{6}$/.test(value.trim());
}

/** Construit les deux palettes (claire et sombre) à partir d'une teinte brute. */
export function derivePalettes(rawHex: string | null | undefined): AccentPalettes {
  const source = isValidHex(rawHex) ? rawHex.trim() : DEFAULT_ACCENT;
  const [, chroma, hue] = rgbToOklch(hexToRgb(source));
  const C = Math.min(Math.max(chroma, CHROMA_MIN), CHROMA_MAX);

  const build = (lAccent: number, lInk: number, washAlpha: number): AccentPalette => {
    const rgb = oklchToRgb255(lAccent, C, hue);
    return {
      accent: toHex(rgb),
      accentInk: toHex(oklchToRgb255(lInk, Math.min(C, 0.12), hue)),
      accentWash: `rgba(${rgb.join(",")},${washAlpha})`,
      onAccent: meilleureEncre(rgb),
    };
  };

  return {
    light: build(L_ACCENT_LIGHT, L_INK_LIGHT, 0.1),
    dark: build(L_ACCENT_DARK, L_INK_DARK, 0.14),
  };
}

/**
 * Variables CSS à injecter dans le document. Les deux thèmes sont émis
 * simultanément : globals.css choisit ensuite selon la préférence de l'appareil,
 * ce qui évite tout clignotement au chargement.
 */
export function accentCssVars(rawHex: string | null | undefined): string {
  const { light, dark } = derivePalettes(rawHex);
  return [
    `--accent-l:${light.accent}`,
    `--accent-ink-l:${light.accentInk}`,
    `--accent-wash-l:${light.accentWash}`,
    `--on-accent-l:${light.onAccent}`,
    `--accent-d:${dark.accent}`,
    `--accent-ink-d:${dark.accentInk}`,
    `--accent-wash-d:${dark.accentWash}`,
    `--on-accent-d:${dark.onAccent}`,
  ].join(";");
}
