-- Kynn 0022 — couleur d'accent choisie par le foyer.
--
-- Le parent choisit n'importe quelle teinte. On ne stocke QUE son choix brut :
-- l'application dérive ensuite, en OKLCH, l'accent du thème clair, celui du
-- thème sombre, le fond teinté et la couleur du texte posé dessus. La luminosité
-- est imposée et la saturation bornée, donc aucune couleur choisie ne peut
-- produire un bouton illisible. Voir lib/domain/accent.ts.
--
-- Stocker les valeurs dérivées serait une erreur : elles dépendent du thème
-- courant, qui est une préférence de l'appareil et non du foyer.
--
-- Down : alter table public.family_settings drop column accent_hex;

alter table public.family_settings
  add column accent_hex text not null default '#0B9A88'
  check (accent_hex ~ '^#[0-9A-Fa-f]{6}$');

comment on column public.family_settings.accent_hex is
  'Teinte brute choisie par le foyer. Les variantes utilisables sont dérivées à l''exécution, jamais stockées.';
