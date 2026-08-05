import { ImageResponse } from "next/og";

export const alt = "Kynn — l'organisation des familles nombreuses";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/**
 * Vignette affichée quand un lien Kynn est collé dans une conversation.
 *
 * Reprend la coquille sombre de la vitrine et le motif de rotation de l'icône :
 * trois places, un seul tour actif. Aucune police n'est chargée depuis un
 * fichier — celle intégrée à next/og suffit, et une requête réseau de plus
 * ferait échouer la génération sur un déploiement lent.
 */
export default function Image() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background: "#070D0C",
          padding: "72px 80px",
          color: "#EFF2F1",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 22 }}>
          <div style={{ width: 18, height: 18, borderRadius: 9, background: "#3ED8C0" }} />
          <div style={{ fontSize: 26, letterSpacing: 12, fontWeight: 600 }}>KYNN</div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 26 }}>
          <div style={{ fontSize: 68, lineHeight: 1.1, letterSpacing: -2, maxWidth: 900 }}>
            Chacun son tour, et personne n&apos;a à compter.
          </div>
          <div style={{ fontSize: 30, color: "#9AA6A3", maxWidth: 820, lineHeight: 1.35 }}>
            Tâches, rotation équitable, calendrier partagé et budget du foyer, pour les familles
            nombreuses.
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
          <div style={{ width: 30, height: 30, borderRadius: 15, background: "#3ED8C0" }} />
          <div style={{ width: 30, height: 30, borderRadius: 15, background: "#2C3B38" }} />
          <div style={{ width: 30, height: 30, borderRadius: 15, background: "#2C3B38" }} />
          <div style={{ fontSize: 22, color: "#78837F", marginLeft: 14 }}>
            Le registre d&apos;équité rend les tours sautés, tout seul.
          </div>
        </div>
      </div>
    ),
    size,
  );
}
