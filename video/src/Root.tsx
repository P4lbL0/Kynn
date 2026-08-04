import { Composition } from "remotion";
import { ClipEquite } from "./ClipEquite";

/**
 * Une seule composition pour l'instant : le test de tuyauterie. Quand le produit
 * sera figé, les formats feed (1080x1350) et paysage (1920x1080) se déclarent
 * ici en réutilisant le même composant.
 */
export const Root: React.FC = () => (
  <Composition
    id="ClipEquite"
    component={ClipEquite}
    durationInFrames={180}
    fps={30}
    width={1080}
    height={1920}
  />
);
