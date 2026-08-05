# Kynn — ce qui reste à coder

> Document à donner tel quel à une session de travail. Il décrit l'état réel du
> dépôt au **5 août 2026**, ce qui manque, et comment s'y prendre. Tout ce qui
> est affirmé ici a été vérifié dans le code, pas déduit de la documentation.
>
> **Les lots A et B sont faits** (migrations 0027 à 0033). Il reste le lot C
> (notifications et hors ligne), le lot D (finition et accessibilité), et
> **quatre gestes hors du dépôt** listés au chapitre 1 — dont deux bloquent une
> ouverture au public.

---

## 0. Contexte à lire avant de toucher quoi que ce soit

**Le projet.** Kynn, application d'organisation pour familles nombreuses :
répartition des tâches, rotation, registre d'équité, points, boutique,
calendrier. Next.js 15 (App Router, React 19, TypeScript strict, Tailwind 4) sur
Vercel, Supabase pour la base, l'authentification et le stockage.

**À lire en premier :** `ARCHITECTURE.md`. Il fait autorité. Les sections utiles
ici sont §6 (économie de points), §7 (effets in-app), §8 (RLS et RPC), §10
(design system), §13 (séquencement), §15 (points ouverts).

**Structure.**

```
src/app/(site)/     pages publiques : vitrine, tarifs, documents juridiques
src/app/(auth)/     inscription, vérification d'e-mail, connexion, appairage, PIN
src/app/(app)/      application : aujourd'hui, calendrier, boutique, moi, admin
src/app/api/        routes techniques (santé, cron)
src/app/auth/       retour du lien de confirmation d'adresse
src/lib/            session, clients Supabase, domaine (dates, PIN, accent), site
supabase/migrations/  schéma, RLS, moteur, RPC — numérotées, jamais réécrites
tests/db/           tests SQL rejouables, lancés par scripts/sql.mjs
tests/e2e/          parcours applicatif et contrôles HTTP
```

**Règles de travail, non négociables.**

1. **Tout en français** : identifiants métier, commentaires, messages
   d'erreur, textes d'interface. Les commentaires expliquent *pourquoi*, jamais
   *quoi* — regarde le style existant avant d'en écrire.
2. **Aucune écriture directe depuis le client, sauf policy explicite.** Toute
   mutation sensible passe par une RPC `security definer`, `set search_path =
   ''`, qui vérifie `family_id` et le rôle **en première ligne**. Trois tables
   font exception et portent une policy d'écriture réservée aux parents :
   `tasks`, `rewards`, `family_pots`. Tout ce qui touche `point_transactions`,
   `task_occurrences` ou `active_effects` passe obligatoirement par une RPC —
   ces tables sont en écriture révoquée pour `authenticated`.
3. **Une migration n'est jamais modifiée après coup.** On en ajoute une. La
   prochaine est `supabase/migrations/20260804123400_<sujet>.sql`, avec en
   en-tête le pourquoi et une ligne `-- Down :`.
4. **Reprendre une fonction, c'est repartir de sa dernière définition appliquée**,
   pas de celle qui porte le commentaire d'origine. La 0028 a repris
   `respond_swap` depuis la 0016 et effacé sans le voir le correctif de la 0026 ;
   il a fallu la 0029 pour réparer. Chercher `grep -rn "nom_de_la_fonction"
   supabase/migrations/` avant d'écrire, et partir du fichier le plus récent.
5. **Après une migration :** `npm run db:push`, puis `npm run db:types` pour
   régénérer `src/lib/types/database.ts`.
6. **Design :** `ARCHITECTURE.md` §10. Accent unique paramétrable par foyer,
   icônes au trait uniquement (`src/components/icons.tsx`), aucun emoji, verre
   réservé aux surfaces flottantes. Les jetons sont dans `src/app/globals.css` ;
   la classe `.night` est la coquille sombre des pages publiques.
7. **Git :** ne jamais faire `git add -A`. Lister les chemins réellement
   touchés. Pas de ligne `Co-Authored-By`. Messages de commit en français.
8. **Vérifier avant de livrer :** `npx tsc --noEmit`, `npx next build`,
   `npm run test:db` et `npm run test:e2e`. Le dossier `video/` est hors du build
   TypeScript, ne pas l'y remettre.

**Ce qui marche** (ne pas le refaire) : authentification parent et enfant avec
PIN poivré et verrouillage, création de foyer et de membres, tâches et moteur de
récurrence, occurrences, déclaration et file de validation, points et grand
livre, séries, **rotation et registre d'équité** (la fonctionnalité signature),
boutique avec approbation parentale, **les six effets in-app réellement
consommés**, **cagnottes créables, honorables et annulables avec remboursement**,
**enchères**, **calibrage des prix**, **enveloppe mensuelle**, points offerts,
gestion de la boutique côté parent, **export et suppression RGPD**, calendrier
sur deux semaines, vitrine publique sombre, tarifs, cinq documents juridiques,
icônes et manifeste PWA, image de partage, robots et sitemap.

---

## 1. Ce qui reste à faire **hors du dépôt**

Aucun de ces quatre points ne se règle en écrivant du code. Les deux premiers
bloquent une ouverture au public.

1. **`CRON_SECRET` dans les variables d'environnement Vercel.** La valeur est
   déjà dans `.env.local`. Sans elle, `/api/cron/purge-photos` répond 503 et
   aucune photo de preuve n'est réellement supprimée, alors que la politique de
   confidentialité promet une suppression sous vingt-quatre heures. Vérifier au
   passage que le cron déclaré dans `vercel.json` apparaît au tableau de bord.

2. **SMTP réel et `mailer_autoconfirm` à `false`** sur le projet Supabase.
   Aujourd'hui n'importe qui peut créer un compte avec une adresse qu'il ne
   possède pas. **Le code applicatif est prêt** : `signUp` détecte l'absence de
   session et envoie sur `/verifier-email`, la route `/auth/confirmation`
   échange le jeton. Les deux chemins coexistent, basculer le réglage ne casse
   rien. Ajouter `/auth/confirmation` aux URL de redirection autorisées.

3. **`NEXT_PUBLIC_SITE_URL` au vrai domaine sur Vercel.** En local elle vaut
   `http://localhost:3000`, et `src/lib/site.ts` s'en sert pour `metadataBase`,
   le sitemap, `robots.txt` et le lien de confirmation d'e-mail. Si elle reste
   sur localhost en production, les vignettes de partage et le sitemap pointent
   dans le vide.

4. **Vérifier la région Vercel (`cdg1`)** et l'absence de mise en cache au bord
   sur les routes de l'application, comme le promet `ARCHITECTURE.md` §11.

---

## LOT A — Économie de points — ✅ FAIT

Les trois garde-fous du §6 sont en place. Migrations 0028 à 0032.

### A1. Les effets vendus sont consommés *(0028, 0029)*

| Effet | État |
|---|---|
| `chore_pass` | moteur de génération |
| `double_points` | validation |
| `streak_shield` | calcul de série |
| `defer` | `defer_occurrence()`, bouton « Reporter » sur `/aujourdhui` |
| `swap_token` | exigé par `create_swap`, débité par `respond_swap` **à l'acceptation** |
| `inspection_immunity` | validation, vendu 60 points, rattrapage des foyers existants |
| `first_pick` | **non implémenté**, documenté comme tel dans `ARCHITECTURE.md` §7 |

Décisions, pour mémoire : le jeton d'échange n'est débité que si l'autre
accepte — faire payer un refus qu'on ne contrôle pas est le meilleur moyen qu'un
enfant cesse d'acheter ; l'immunité ne se dépense que si elle change le résultat,
et ne rattrape jamais un refus ; `first_pick` reste dans l'enum parce que
PostgreSQL ne sait pas retirer une valeur sans recréer le type et convertir deux
colonnes, ce qui ne vaut pas le gain cosmétique.

Helpers réutilisables : `app.effect_available()` et `app.consume_effect()`, qui
verrouillent la ligne avant de décrémenter. **Tout nouvel effet doit s'en servir**
plutôt que recopier le motif une quatrième fois.

### A2. Calibrage *(0031)*

Vue `earning_rate` en `security_invoker`, qui part des profils et non des
occurrences : un enfant sans validation apparaît à zéro au lieu de disparaître.
Exposée dans le formulaire de récompense de `/admin/boutique`, qui affiche le
délai d'obtention pour chaque enfant pendant que le parent saisit le coût.

### A3. Enveloppe mensuelle *(interface seule)*

`/admin` affiche la somme des points que les occurrences déjà planifiées du mois
peuvent distribuer, face à `family_settings.monthly_point_budget`, avec alerte au
dépassement. Informatif, jamais bloquant.

### A4. Enchères *(0032)*

Tables `auctions` et `auction_bids`, RPC `place_bid` et `close_auction`, job
`kynn-close-auctions` chaque nuit. Encart dans `/boutique`, création et clôture
manuelle dans `/admin/boutique`. Miser ne débite pas ; à la clôture, si le
meilleur enchérisseur n'a plus les points, le suivant l'emporte — aucun solde ne
devient négatif. Les points du gagnant sont brûlés.

### A5. Cagnottes *(0031)*

Création et modification dans `/admin/boutique`. Deux fins explicites :
`fulfil_pot()` quand la famille a eu sa récompense, `cancel_pot()` sinon — et
l'annulation **rembourse intégralement chaque contributeur**, sans quoi plus
personne ne verserait jamais.

### A6. Points offerts *(interface seule)*

`adjust_points` est exposée dans `/admin/membres`, **au crédit seulement**. Le
motif est obligatoire et apparaît dans le grand livre de l'enfant. Le retrait
reste volontairement non exposé : voir §15.4 de l'architecture.

### A7. Conversion points → euros — toujours à ne PAS coder

Dépend du module budget, prévu en V2 (`ARCHITECTURE.md` §14). Quand ce sera le
moment : transaction de points négative et écriture sur l'enveloppe de l'enfant
**dans une seule transaction Postgres**, avec un plafond mensuel par enfant.

---

## LOT B — Mise en ligne publique — ✅ FAIT côté code

- **B1.** Migration 0027 appliquée, types régénérés, cast inutile retiré de
  `src/app/api/cron/purge-photos/route.ts`. *Reste le point 1 du chapitre 1.*
- **B2.** Écran `/verifier-email` avec renvoi du lien, route
  `/auth/confirmation`, `signUp` qui bascule seul selon la présence de session.
  *Reste le point 2 du chapitre 1.*
- **B3.** `export_family()` et `delete_family(text)` en migration 0033, page
  `/admin/donnees`. Réservées au parent à l'origine du foyer. La suppression
  exige de recopier le nom du foyer, efface tout — journal d'audit compris — et
  met les photos en file de purge. Les comptes `auth.users` sont supprimés par
  l'action serveur avec la clé de service, la RPC en rendant la liste.
- **B4.** `src/app/icon.svg`, `favicon.ico`, `apple-icon.png`, et trois PNG dans
  `public/` dont une `maskable`. Le dessin est la rotation : trois places, un
  seul tour actif. Régénérer avec `node scripts/icones.mjs` si le SVG change.
- **B5.** `metadataBase`, bloc `openGraph` et `twitter` dans le layout racine,
  `src/app/opengraph-image.tsx` généré par `next/og` sans police externe.
- **B6.** `src/app/robots.ts` et `src/app/sitemap.ts`, alimentés par
  `src/lib/site.ts`.

---

## LOT C — Notifications et hors ligne — ✅ FAIT *(5 août 2026)*

Aucune dépendance ajoutée : `node:crypto` signe en ES256 et chiffre en AES-GCM.
Détail dans `ARCHITECTURE.md` §3.9.

- `src/lib/push/vapid.ts`, `chiffrement.ts`, `envoi.ts` — jeton RFC 8292,
  chiffrement RFC 8291, vidage de la file avec réservation atomique.
- `public/sw.js` — affichage, clic qui réutilise une fenêtre ouverte, repli
  hors ligne, message `kynn:oublier` qui vide les caches.
- `/moi` → réglage par appareil : activation, essai, désactivation. La demande
  de permission n'a lieu qu'au clic, jamais au chargement.
- Envoi immédiat depuis les Server Actions (foyer courant), rattrapage par
  `/api/cron/push` à 7 h (tous foyers), déclaré dans `vercel.json`.
- `npm run test:push` — 12 contrôles, dont le déchiffrement réel du message.

**Le hors ligne s'arrête à une page d'attente**, et c'est une décision, pas un
oubli : mettre en cache la vue du jour d'un enfant, c'est la laisser lisible à
qui prend le téléphone après lui. Le cache est vidé à l'arrivée sur `/connexion`.

Reste possible plus tard : un digest quotidien groupé (aujourd'hui chaque
notification part seule), et une purge des abonnements jamais joints depuis
plusieurs mois — les morts sont déjà supprimés au premier 404 ou 410.

---

## LOT D — Finition et accessibilité *(lot 8)*

- La **couleur du foyer** est réglable depuis `/admin/reglages` (page ajoutée le
  5 août, avec le nom du foyer, l'enveloppe mensuelle, la prime de remplacement
  et la rétention des photos). Elle était stockée et appliquée depuis la
  migration 0022, mais aucun écran ne permettait de la changer.
- ~~Cibles tactiles des boutons secondaires~~ — **fait**. Classe `.btn.compact`
  (+ `.pill`) : le dessin reste à 38 px, la cible d'appui est étendue à 44 px par
  un calque `::after`. Les onze boutons qui portaient un `minHeight` en style
  en ligne l'utilisent, les champs redescendus à 42 px sont revenus à 46.
- ~~Contrastes de l'accent~~ — **fait, et il y avait un vrai défaut**. Voir
  `ARCHITECTURE.md` §10 : la luminosité claire passe de 0,6 à 0,52 et l'encre du
  bouton est mesurée plutôt que déduite. `npm run test:accent` le prouve sur 366
  teintes.
- Parcourir l'application au clavier seul : le focus visible existe, mais rien
  n'a été audité sérieusement. C'est le principal reste de ce lot.
- États vides et états de chargement : plusieurs pages n'en ont pas.
- Étendre `tests/e2e/parcours.mjs` au lot A. Les tests SQL couvrent le domaine
  (`effets`, `cagnottes`, `encheres`, `rgpd`, 57 contrôles), mais aucun parcours
  applicatif n'exerce encore le report, l'échange ou l'enchère depuis
  l'interface.

---

## MODULE BUDGET (V2) — ✅ FAIT *(5 août 2026, migrations 0035 et 0036)*

Comptes, catégories, écritures, récurrents avec report automatique, tirelires
d'enfant, et le pont points → euros. Détail dans `ARCHITECTURE.md` §14.

- Écran parent `/admin/budget` : trésorerie, entrées et sorties du mois,
  répartition par nature, récurrents à confirmer, virements, réglages de
  conversion.
- Écran enfant : sa tirelire dans `/moi`, avec le bouton de conversion **si**
  ses parents l'ont activée et ont fixé un plafond.
- `npm run test:db` couvre le module par `tests/db/budget.sql` — 30 contrôles,
  dont le cloisonnement RLS mesuré sous le rôle `authenticated` (voir plus bas).

Deux choses valent d'être sues avant d'y toucher :

1. **Tester la RLS dans un fichier SQL demande `set local role authenticated`.**
   `scripts/sql.mjs` passe par l'API de gestion, donc en `postgres`, qui
   contourne toutes les policies : compter des lignes sans changer de rôle ne
   prouve strictement rien. Les autres fichiers de tests n'affirment d'ailleurs
   rien sur la RLS, c'est `tests/e2e/parcours.mjs` qui s'en charge avec de
   vraies sessions.
2. **Les comptes de test doivent renseigner les colonnes de jetons d'`auth.users`.**
   Laissées à NULL, elles font répondre 500 à l'API Auth du projet **entier**
   (« Database error finding users »), jusqu'au passage de `cleanup.sql`. Les
   huit fichiers de tests posent désormais des chaînes vides. C'est ce qui a
   cassé la création de la famille de démonstration pendant une demi-heure.

Ce qui n'est volontairement pas fait, et ne le sera pas : agrégation bancaire,
tableaux d'amortissement, catégorisation automatique.

---

## Ordre recommandé

1. **Chapitre 1**, points 1 à 3 — quelques minutes chacun, et deux promesses
   publiques deviennent vraies. `CRON_SECRET` sert désormais à **deux** crons :
   sans elle, ni les photos ne sont purgées, ni les notifications de la nuit ne
   partent.
2. **Lot D** — accessibilité et parcours e2e. C'est tout ce qui reste côté code.
3. Prouver les notifications sur un vrai téléphone : la cryptographie est
   testée, la livraison ne l'a jamais été.

## Ce qu'il ne faut pas faire

- Ne pas exposer les données du budget à un enfant « juste pour l'affichage » :
  la policy est le seul cloisonnement, et l'exception de la tirelire est déjà
  écrite.
- Ne pas ajouter de dépendance sans nécessité. Le projet tient en cinq paquets
  de production, c'est délibéré. `sharp` est utilisé par `scripts/icones.mjs`,
  mais il arrive avec Next et le script ne tourne pas au build.
- Ne pas contourner une RPC pour aller plus vite en écrivant depuis le client :
  la RLS n'est pas une formalité, c'est le seul cloisonnement entre deux foyers.
- Ne pas exposer les pénalités sans avoir tranché la question du §15.4.
- Ne pas ajouter d'effet in-app sans le brancher **et** sans test SQL. Un effet
  vendu qui ne fait rien est un bug de confiance, pas un manque de
  fonctionnalité : c'est ce qui a motivé toute la migration 0028.
