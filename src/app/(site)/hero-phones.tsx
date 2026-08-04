import {
  IconCalendar,
  IconCheck,
  IconClock,
  IconFlame,
  IconHome,
  IconMe,
  IconRotate,
  IconShop,
} from "@/components/icons";

/**
 * Maquette du produit dans le vide à droite du titre. Deux écrans réels de
 * l'application, reconstruits en HTML plutôt qu'en capture : la maquette suit
 * donc les jetons de design et reste nette à toute densité.
 *
 * Le contenu reprend la séquence des tests : Lave-vaisselle à 10 points en
 * rotation Anna → Bruno → Chloé, prime de remplacement à 25 %, pass corvée à
 * 200 points. Décoratif, donc masqué aux lecteurs d'écran.
 */
export function HeroPhones() {
  return (
    <div className="phones" aria-hidden="true">
      <div className="phone back">
        <div className="screen">
          <PhoneStatus />
          <div className="ph-head">
            <span className="ph-title">Moi</span>
            <span className="ph-av">A</span>
          </div>
          <div className="ph-body">
            <div className="ph-eyebrow">Anna</div>
            <div className="ph-num">
              <span className="n">128</span>
              <span className="l">points disponibles</span>
            </div>
            <div className="ph-chips">
              <span className="ph-chip acc">+274 ce mois</span>
              <span className="ph-chip">−250 dépensés</span>
            </div>

            <div className="ph-glabel">Effets actifs</div>
            <div className="ph-card">
              <div className="ph-led">
                <div>
                  <div className="a">Pass corvée</div>
                  <div className="s">Lave-vaisselle</div>
                </div>
                <div className="v">2 usages</div>
              </div>
            </div>

            <div className="ph-glabel">Grand livre</div>
            <div className="ph-card">
              <div className="ph-led">
                <div>
                  <div className="a">Pass corvée, trois fois</div>
                  <div className="s">Achat · 3 févr.</div>
                </div>
                <div className="v">−200</div>
              </div>
              <div className="ph-led">
                <div>
                  <div className="a">Lave-vaisselle</div>
                  <div className="s">Tâche validée · 2 févr.</div>
                </div>
                <div className="v pos">+10</div>
              </div>
              <div className="ph-led">
                <div>
                  <div className="a">Bouclier de série</div>
                  <div className="s">Achat · 1 févr.</div>
                </div>
                <div className="v">−50</div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="phone front">
        <div className="screen">
          <PhoneStatus />
          <div className="ph-head">
            <span className="ph-title">Aujourd&apos;hui</span>
            <span className="ph-av">B</span>
          </div>
          <div className="ph-body">
            <div className="ph-eyebrow">Jeudi 5 février</div>
            <div className="ph-num">
              <span className="n">3</span>
              <span className="l">tâches à faire</span>
            </div>

            <div className="ph-glabel">Remplacement</div>
            <div className="ph-subst">
              <div className="h">Tu remplaces Anna</div>
              <div className="b">
                Prime de +3 points, et un tour te sera rendu dès que possible.
              </div>
            </div>

            <div className="ph-glabel">À faire</div>
            <div className="ph-stack">
              <div className="ph-task">
                <span className="ph-tick" />
                <div>
                  <div className="t">Lave-vaisselle</div>
                  <div className="m">
                    <span>
                      <IconClock /> avant 20:00
                    </span>
                    <span className="ph-chip acc">
                      <IconRotate /> remplace Anna
                    </span>
                  </div>
                </div>
                <div className="p">10 pts</div>
              </div>

              <div className="ph-task">
                <span className="ph-tick" />
                <div>
                  <div className="t">Linge à étendre</div>
                  <div className="m">
                    <span>
                      <IconClock /> avant 19:00
                    </span>
                  </div>
                </div>
                <div className="p">8 pts</div>
              </div>

              <div className="ph-task">
                <span className="ph-tick" />
                <div>
                  <div className="t">Table du soir</div>
                  <div className="m">
                    <span>
                      <IconFlame /> habitude
                    </span>
                  </div>
                </div>
                <div className="p">6 pts</div>
              </div>
            </div>

            <div className="ph-glabel">Validé</div>
            <div className="ph-stack">
              <div className="ph-task done">
                <span className="ph-tick on">
                  <IconCheck />
                </span>
                <div>
                  <div className="t">Sortir la poubelle</div>
                  <div className="m">
                    <span>Validée</span>
                  </div>
                </div>
                <div className="p earned">+6</div>
              </div>
            </div>
          </div>

          <div className="ph-tabbar">
            <span className="ph-tab on">
              <IconHome />
              <em>Aujourd&apos;hui</em>
            </span>
            <span className="ph-tab">
              <IconCalendar />
            </span>
            <span className="ph-tab">
              <IconShop />
            </span>
            <span className="ph-tab">
              <IconMe />
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

function PhoneStatus() {
  return (
    <div className="ph-status">
      <span>9:41</span>
      <span className="ph-notch" />
      <span className="ph-sig">
        <i style={{ height: 4 }} />
        <i style={{ height: 6 }} />
        <i style={{ height: 8 }} />
        <i style={{ height: 10 }} />
        <b />
      </span>
    </div>
  );
}
