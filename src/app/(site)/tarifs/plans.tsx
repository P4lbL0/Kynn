"use client";

import Link from "next/link";
import { useState } from "react";
import { IconCheck } from "@/components/icons";

const PLANS = [
  {
    name: "Découverte",
    monthly: "0",
    yearly: "0",
    unit: "€",
    baseline: "Sans limite de durée",
    features: [
      ["Un parent et ", "deux enfants"],
      ["Tâches, rotation et calendrier", ""],
      ["Points et boutique", ""],
      ["Trente jours d'historique", ""],
    ],
    cta: "Commencer",
    ghost: true,
    foot: "De quoi valider l'usage dans votre foyer avant de payer quoi que ce soit.",
  },
  {
    name: "Foyer",
    monthly: "4,90",
    yearly: "3,25",
    unit: "€ / mois",
    baseline: "",
    popular: true,
    features: [
      ["", "Parents et enfants illimités"],
      ["Registre d'équité et pass de corvée", ""],
      ["Budget familial et enveloppes", ""],
      ["Photos de preuve et historique complet", ""],
      ["Export de toutes vos données", ""],
    ],
    cta: "Créer un foyer",
    ghost: false,
    foot: "Résiliable en un clic. Vos données restent exportables même après.",
  },
  {
    name: "À vie",
    monthly: "129",
    yearly: "129",
    unit: "€ une fois",
    baseline: "Paiement unique",
    features: [
      ["Tout ce que contient Foyer", ""],
      ["Toutes les évolutions à venir", ""],
      ["Aucun abonnement à surveiller", ""],
    ],
    cta: "Choisir",
    ghost: true,
    foot: "Pour ceux qui préfèrent en finir une bonne fois avec les prélèvements mensuels.",
  },
];

export function Plans() {
  const [yearly, setYearly] = useState(false);

  return (
    <>
      <div className="toggle">
        <button
          className="sw-track"
          role="switch"
          aria-checked={yearly}
          aria-label="Facturation annuelle"
          onClick={() => setYearly((v) => !v)}
        />
        <span>
          Facturation annuelle <span className="save">— deux mois offerts</span>
        </span>
      </div>

      <div className="plans">
        {PLANS.map((p) => (
          <div key={p.name} className={`plan${p.popular ? " pop" : ""}`}>
            {p.popular ? <span className="tag">Recommandé</span> : null}
            <div className="nm">{p.name}</div>
            <div className="pr">
              <span className="n">{yearly ? p.yearly : p.monthly}</span>
              <span className="u">{p.unit}</span>
            </div>
            <div className="bl">
              {p.popular
                ? yearly
                  ? "Soit 39 € par an, facturé en une fois"
                  : "Facturé mensuellement"
                : p.baseline}
            </div>
            <ul>
              {p.features.map(([plain, strong], i) => (
                <li key={i}>
                  <IconCheck />
                  <span>
                    {plain}
                    {strong ? <b>{strong}</b> : null}
                  </span>
                </li>
              ))}
            </ul>
            <Link href="/inscription" className={`cta${p.ghost ? " ghost" : ""}`}>
              {p.cta}
            </Link>
            <p className="foot">{p.foot}</p>
          </div>
        ))}
      </div>
    </>
  );
}
