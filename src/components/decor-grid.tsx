/**
 * Grille de calendrier tracée en fond. Les lignes évoquent le sujet de
 * l'application, pas un effet décoratif — d'où le même motif sur la vitrine et
 * sur les écrans d'authentification.
 *
 * `fixed` la fige dans la fenêtre : sur une page longue, des lignes
 * horizontales placées en pourcentage du document seraient trop espacées.
 */
export function DecorGrid({ fixed = false }: { fixed?: boolean }) {
  return (
    <div className={`decor-grid${fixed ? " fixed" : ""}`} aria-hidden="true">
      <i className="h" style={{ top: "20%", animationDelay: ".10s" }} />
      <i className="h" style={{ top: "50%", animationDelay: ".22s" }} />
      <i className="h" style={{ top: "80%", animationDelay: ".34s" }} />
      <i className="v" style={{ left: "22%", animationDelay: ".46s" }} />
      <i className="v" style={{ left: "50%", animationDelay: ".58s" }} />
      <i className="v" style={{ left: "78%", animationDelay: ".70s" }} />
    </div>
  );
}
