import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { T } from "./theme";

/**
 * La séquence est celle de la landing (src/app/(site)/page.tsx), elle-même
 * produite par tests/db/rotation.sql. Neuf jours de vaisselle, trois enfants,
 * Anna consomme un pass de deux occurrences. Le 3/3/3 final n'est pas décoratif :
 * il tombe juste parce que la donnée est vraie.
 */
const SEQUENCE = [
  { d: "Lun", qui: "Bruno", type: "sub" },
  { d: "Mar", qui: "Bruno", type: "" },
  { d: "Mer", qui: "Chloé", type: "" },
  { d: "Jeu", qui: "Bruno", type: "sub" },
  { d: "Ven", qui: "Anna", type: "pay" },
  { d: "Sam", qui: "Chloé", type: "" },
  { d: "Dim", qui: "Anna", type: "" },
  { d: "Lun", qui: "Anna", type: "pay" },
  { d: "Mar", qui: "Chloé", type: "" },
] as const;

const APPARITION_LIGNES = 24; // frame où la première ligne entre
const DECALAGE = 7; // stagger entre deux lignes
const APPARITION_COMPTEURS = 118;
const APPARITION_CHUTE = 152;

const Ligne: React.FC<{ item: (typeof SEQUENCE)[number]; index: number }> = ({ item, index }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const entree = spring({
    frame: frame - (APPARITION_LIGNES + index * DECALAGE),
    fps,
    config: { damping: 200 },
  });

  const teinte =
    item.type === "sub" ? T.accent : item.type === "pay" ? T.warn : T.ink2;
  const fond =
    item.type === "sub" ? T.accentWash : item.type === "pay" ? T.warnWash : T.surface;

  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 28,
        padding: "0 34px",
        height: 96,
        borderRadius: 20,
        background: fond,
        border: `1px solid ${item.type ? teinte : T.hairline}`,
        // Seuls transform et opacity sont animés : pas de recalcul de layout.
        opacity: entree,
        transform: `translateX(${interpolate(entree, [0, 1], [-70, 0])}px)`,
      }}
    >
      <span style={{ color: T.ink3, fontSize: 34, width: 90, letterSpacing: "0.06em" }}>
        {item.d}
      </span>
      <span style={{ color: T.ink, fontSize: 44, fontWeight: 600, flex: 1 }}>{item.qui}</span>
      {item.type === "sub" && (
        <span style={{ color: T.accentInk, fontSize: 30 }}>dépanne&nbsp;· +prime</span>
      )}
      {item.type === "pay" && (
        <span style={{ color: T.warn, fontSize: 30 }}>rembourse</span>
      )}
    </div>
  );
};

const Compteur: React.FC<{ nom: string; index: number }> = ({ nom, index }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const entree = spring({
    frame: frame - (APPARITION_COMPTEURS + index * 5),
    fps,
    config: { damping: 12 },
  });

  // Le chiffre grimpe de 0 à 3 pendant que la carte arrive.
  const valeur = Math.round(
    interpolate(frame, [APPARITION_COMPTEURS + index * 5, APPARITION_COMPTEURS + 26 + index * 5], [0, 3], {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
    }),
  );

  return (
    <div
      style={{
        flex: 1,
        textAlign: "center",
        padding: "26px 0",
        borderRadius: 20,
        background: T.surface,
        border: `1px solid ${T.hairline}`,
        opacity: interpolate(entree, [0, 0.4], [0, 1], { extrapolateRight: "clamp" }),
        transform: `scale(${interpolate(entree, [0, 1], [0.82, 1])})`,
      }}
    >
      <div style={{ color: T.accent, fontSize: 88, fontWeight: 700, lineHeight: 1 }}>{valeur}</div>
      <div style={{ color: T.ink3, fontSize: 28, marginTop: 10 }}>{nom}</div>
    </div>
  );
};

export const ClipEquite: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const titre = spring({ frame: frame - 6, fps, config: { damping: 200 } });
  const chute = spring({ frame: frame - APPARITION_CHUTE, fps, config: { damping: 200 } });

  return (
    <AbsoluteFill
      style={{
        backgroundColor: T.page,
        fontFamily: T.sans,
        padding: "110px 70px",
        justifyContent: "space-between",
      }}
    >
      {/* Halo teal repris du hero de la vitrine. */}
      <AbsoluteFill
        style={{
          background: `radial-gradient(760px 620px at 78% 4%, ${T.accentWash}, transparent 70%)`,
        }}
      />

      <div style={{ opacity: titre, transform: `translateY(${interpolate(titre, [0, 1], [30, 0])}px)` }}>
        <div style={{ color: T.accentInk, fontSize: 30, letterSpacing: "0.16em", textTransform: "uppercase" }}>
          Kynn
        </div>
        <div style={{ color: T.ink, fontSize: 86, fontWeight: 700, lineHeight: 1.05, marginTop: 22 }}>
          La corvée tourne.
          <br />
          L&apos;équité aussi.
        </div>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        {SEQUENCE.map((item, i) => (
          <Ligne key={i} item={item} index={i} />
        ))}
      </div>

      <div>
        <div style={{ display: "flex", gap: 18 }}>
          {["Anna", "Bruno", "Chloé"].map((nom, i) => (
            <Compteur key={nom} nom={nom} index={i} />
          ))}
        </div>

        <div
          style={{
            color: T.ink,
            fontSize: 46,
            fontWeight: 600,
            textAlign: "center",
            marginTop: 40,
            opacity: chute,
            transform: `translateY(${interpolate(chute, [0, 1], [24, 0])}px)`,
          }}
        >
          Anna a sauté deux tours.
          <br />
          <span style={{ color: T.accent }}>La charge reste égale.</span>
        </div>
      </div>
    </AbsoluteFill>
  );
};
