# Kynn — ce qui reste à coder

> Document à donner tel quel à une session de travail. Il décrit l'état réel du
> dépôt au 4 août 2026, ce qui manque, et comment s'y prendre. Tout ce qui est
> affirmé ici a été vérifié dans le code, pas déduit de la documentation.
>
> **Mise à jour du 5 août 2026 :** les lots **B1** et **A1** sont faits (migrations
> 0027 à 0029, `tests/db/effets.sql`, interface `/aujourdhui`). Il reste une action
> manuelle sur Vercel, décrite en fin de §B1. Le reste du document est inchangé.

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
src/app/(auth)/     inscription, connexion parent, appairage et PIN enfant
src/app/(app)/      application : aujourd'hui, calendrier, boutique, moi, admin
src/app/api/        routes techniques (santé, cron)
src/lib/            session, clients Supabase, domaine (dates, PIN, accent)
supabase/migrations/  schéma, RLS, moteur, RPC — numérotées, jamais réécrites
tests/db/           tests SQL rejouables, lancés par scripts/sql.mjs
tests/e2e/          parcours applicatif et contrôles HTTP
```

**Règles de travail, non négociables.**

1. **Tout en français** : identifiants métier, commentaires, messages
   d'erreur, textes d'interface. Les commentaires expliquent *pourquoi*, jamais
   *quoi* — regarde le style existant avant d'en écrire.
2. **Aucune écriture directe depuis le client.** Toute mutation passe par une
   RPC `security definer`, `set search_path = ''`, qui vérifie `family_id` et le
   rôle **en première ligne**. Aucune RPC ne fait confiance à un paramètre
   d'appartenance transmis par le client. Patron dans `ARCHITECTURE.md` §8.2.
3. **Une migration n'est jamais modifiée après coup.** On en ajoute une. La
   prochaine est `supabase/migrations/20260804123000_<sujet>.sql`, avec en
   en-tête le pourquoi et une ligne `-- Down :`.
4. **Après une migration :** `npm run db:push`, puis `npm run db:types` pour
   régénérer `src/lib/types/database.ts`.
5. **Design :** `ARCHITECTURE.md` §10. Accent unique paramétrable par foyer,
   icônes au trait uniquement (`src/components/icons.tsx`), aucun emoji, verre
   réservé aux surfaces flottantes. Les jetons sont dans `src/app/globals.css` ;
   la classe `.night` est la coquille sombre des pages publiques.
6. **Git :** ne jamais faire `git add -A`. Lister les chemins réellement
   touchés. Pas de ligne `Co-Authored-By`. Messages de commit en français.
7. **Vérifier avant de livrer :** `npx tsc --noEmit`, `npx next build`, et le
   test SQL correspondant. Le dossier `video/` est hors du build TypeScript, ne
   pas l'y remettre.

**Ce qui marche déjà** (ne pas le refaire) : authentification parent et enfant
avec PIN poivré et verrouillage, création de foyer et de membres, tâches et
moteur de récurrence, occurrences, déclaration et file de validation, points et
grand livre, séries, **rotation et registre d'équité** (la fonctionnalité
signature), boutique avec approbation parentale, cagnotte en lecture et
contribution, calendrier sur deux semaines, vitrine publique sombre, tarifs,
cinq documents juridiques.

---

## LOT A — Économie de points *(priorité 1)*

C'est le lot le plus important et le plus incomplet. Le risque produit numéro un
est l'effondrement de l'économie : trop de points gagnés, rien pour les
dépenser, la boutique perd son sens et l'application avec. `ARCHITECTURE.md` §6
pose trois garde-fous — **aucun des trois n'est implémenté côté application.**

### A1. Trois effets vendus qui ne font rien — ✅ FAIT (migrations 0028 et 0029)

| Effet | État |
|---|---|
| `chore_pass` | implémenté dans le moteur |
| `double_points` | implémenté à la validation |
| `streak_shield` | implémenté au calcul de série |
| `defer` | RPC `defer_occurrence()` + bouton « Reporter » sur `/aujourdhui` |
| `swap_token` | exigé par `create_swap`, débité par `respond_swap` à l'acceptation, interface complète |
| `inspection_immunity` | implémenté à la validation, vendu 60 points, rattrapage des foyers existants |
| `first_pick` | **non implémenté**, et documenté comme tel dans `ARCHITECTURE.md` §7 |

Décisions prises, pour mémoire :

- **le jeton d'échange est exigé à la proposition mais débité seulement si
  l'autre accepte.** Un refus ou une expiration ne coûte rien : faire payer un
  enfant pour un refus qu'il ne contrôle pas est le meilleur moyen qu'il cesse
  d'acheter ;
- **l'immunité ne se dépense que si elle change le résultat**, c'est-à-dire sur
  une validation « à moitié ». Elle ne rattrape jamais un refus : une tâche
  bâclée reste à refaire ;
- **`first_pick` reste dans l'enum.** PostgreSQL ne sait pas retirer une valeur
  d'enum sans recréer le type et convertir `active_effects.type` et
  `rewards.effect`. Le document conseillait de le retirer ; le coût réel ne le
  justifie pas. La ligne fausse a été corrigée là où elle nuisait, dans §7.

Le report ne touche ni le registre d'équité ni le curseur de rotation : l'occurrence
reste assignée à la même personne. `tests/db/effets.sql` le vérifie explicitement,
avec seize autres contrôles, et tourne désormais dans `npm run test:db`.

**Reste ouvert sur ce lot :** aucune interface ne permet encore à un parent de
créer une récompense, donc les effets ne sont achetables que via le contenu
d'amorçage. C'est ce qui a obligé à modifier `app.seed_default_content()` pour
vendre l'immunité. Une page de gestion de la boutique dans l'espace parent
réglerait ce point une fois pour toutes — à traiter avec A5.

**Où c'est codé.** RPC `public.defer_occurrence()`, helpers
`app.effect_available()` et `app.consume_effect()`, colonne
`task_occurrences.deferred_at` : migration 0028. Correctif du transtypage de
`respond_swap` : migration 0029 — la 0028 était repartie du texte de la 0016 et
avait effacé le correctif de la 0026. **Leçon à retenir avant toute reprise de
fonction : repartir de la dernière définition appliquée, pas de celle qui porte
le commentaire d'origine.**

Interface : bouton « Reporter » et formulaire d'échange dans
`src/app/(app)/aujourdhui/task-row.tsx`, file des propositions reçues dans
`swap-inbox.tsx`, lectures de `active_effects` et `swap_requests` dans
`aujourdhui/page.tsx`, trois actions serveur dans `(app)/actions.ts`. Le job cron
`kynn-expire-swaps` périmait déjà les propositions sans réponse, il n'a pas été
touché.

### A2. Le calibrage automatique n'existe pas

`ARCHITECTURE.md` §6a décrit une vue `earning_rate` et l'affichage, à la
création d'une récompense, de *« au rythme actuel, Léa mettra 11 jours à se
l'offrir »*. **La vue n'existe pas** — la base n'a que trois vues :
`pot_progress`, `profile_balances`, `rotation_debts`.

À faire :

1. créer la vue dans la prochaine migration, sur le modèle donné au §6a (points
   validés sur 28 jours glissants, par profil et par foyer). **Impératif :
   `with (security_invoker = on)`**, comme les trois vues existantes
   (`rotation_debts`, `profile_balances`, `pot_progress`) — sans cette option, la
   vue s'exécute avec les droits de son propriétaire et court-circuite la RLS,
   donc le cloisonnement entre foyers ;
2. l'exposer dans `src/app/(app)/admin/taches/form.tsx` et dans le formulaire de
   récompense : au moment où le parent saisit un coût, afficher le délai estimé
   pour chaque enfant. Un parent qui lit « 4 mois » corrige son prix tout seul,
   c'est plus efficace qu'une contrainte.

### A3. L'enveloppe mensuelle n'est jamais lue

`family_settings.monthly_point_budget` existe en base (400 par défaut) et
**aucune ligne de l'application ne la lit** — vérifié : la colonne n'apparaît que
dans les types générés.

À faire, dans `src/app/(app)/admin/page.tsx` : calculer la somme des points
distribuables par les tâches actives du mois (points × nombre d'occurrences
générées sur la période) et l'afficher face à l'enveloppe, avec une alerte au
dépassement. **Informatif, jamais bloquant** : un parent doit pouvoir dépasser
son enveloppe sans que l'application l'en empêche.

### A4. L'enchère mensuelle n'existe pas du tout

Troisième puits de points du §6c. Rien n'est construit : ni table, ni RPC, ni
interface. Seul le motif `'auction'` existe dans l'enum des transactions.

À construire dans une nouvelle migration :

- table `auctions` (foyer, récompense, ouverture, clôture, statut) et
  `auction_bids` (enchère, profil, montant, horodatage) ;
- RPC `place_bid(p_auction_id, p_points)` : vérifie le solde disponible, refuse
  une enchère inférieure à la meilleure, **ne débite pas immédiatement** ;
- RPC `close_auction(p_auction_id)` : débite le gagnant, écrit une transaction de
  motif `auction`, attribue la récompense, notifie tout le monde. Les points sont
  **brûlés**, pas transférés : c'est ce qui régule l'inflation ;
- job cron quotidien qui clôt les enchères échues, sur le modèle de
  `supabase/migrations/20260804121900_cron.sql` ;
- interface : un encart dans `/boutique`, et la création d'une enchère dans
  l'espace parent.

Piège : le solde d'un enfant peut baisser entre son enchère et la clôture. Au
moment de clôturer, si le gagnant n'a plus les points, passer au suivant plutôt
que de créer un solde négatif — le solde négatif est réservé au module budget
V2, et sous le nom d'« avance », jamais de « dette ».

### A5. La cagnotte n'est gérable par personne

`family_pots`, la vue `pot_progress` et la RPC `contribute_to_pot` existent et
fonctionnent ; `/boutique` affiche la progression et permet de contribuer. Mais :

- **aucune interface de création ou de modification** d'une cagnotte. La seule
  qui existe est celle posée par l'amorçage (« Sortie en famille », 1500
  points). À ajouter dans l'espace parent ;
- **rien ne se passe quand l'objectif est atteint.** Aucune RPC de clôture,
  aucune notification. À définir puis coder : qui déclare la cagnotte honorée,
  que deviennent les points versés, et que voit la famille ensuite.

La cagnotte est le seul contrepoids à la compétition entre frères et sœurs.
C'est ce qui rend l'application acceptable dans une fratrie nombreuse : la
traiter comme un détail serait une erreur de conception, pas seulement un oubli.

### A6. Les ajustements de points sont invisibles

La RPC `adjust_points` existe, **aucune page ne l'appelle**. Elle permet à un
parent de créditer ou retirer des points à la main. Le §15.4 laisse ouverte la
question des pénalités, avec un avis tranché : ne pas les exposer en V1, un
retrait de points crée plus de conflits qu'il n'en résout.

Proposition : exposer l'ajustement **positif** seulement (un coup de pouce, une
tâche exceptionnelle), garder le retrait pour plus tard. Dans les deux cas, la
raison doit être obligatoire et visible dans le grand livre de l'enfant : un
point retiré sans explication est le meilleur moyen de faire détester
l'application à un enfant.

### A7. Conversion points → euros — à ne PAS coder maintenant

`allow_points_to_currency` (faux par défaut) et `points_per_currency_unit`
existent déjà en base. La conversion dépend du module budget, prévu en V2
(`ARCHITECTURE.md` §14). Quand ce sera le moment : la transaction de points
négative et l'écriture sur l'enveloppe de l'enfant doivent se faire **dans une
seule transaction Postgres**, avec un plafond mensuel par enfant.

---

## LOT B — Ce qui bloque une mise en ligne publique *(priorité 2)*

### B1. La migration 0027 — ✅ FAIT côté code, une action reste sur Vercel

`supabase/migrations/20260804122700_storage_purge.sql` est appliquée sur la base
réelle, les types sont régénérés, `npm run test:db` passe (la file de purge
contient bien les deux fichiers du scénario de test), et le cast
`as unknown as SupabaseClient` a disparu de
`src/app/api/cron/purge-photos/route.ts` : le client typé suffit désormais.

**Ce qui reste, et qui ne peut pas se faire depuis le dépôt :**

1. renseigner `CRON_SECRET` dans les variables d'environnement Vercel — la valeur
   est déjà dans `.env.local`. Sans elle, la route répond 503 et aucune photo
   n'est supprimée ;
2. vérifier dans le tableau de bord Vercel que le cron déclaré dans
   `vercel.json` apparaît bien.

Tant que le point 1 n'est pas fait, la politique de confidentialité promet une
suppression sous 24 heures qui n'a pas lieu. C'est la dernière marche.

### B2. La confirmation d'e-mail est désactivée

`ARCHITECTURE.md` §15.7 : `mailer_autoconfirm` est à `true` sur le projet
Supabase. **N'importe qui peut créer un compte avec une adresse qu'il ne possède
pas.** Avant toute ouverture au public : configurer un vrai SMTP, repasser le
réglage à `false`, et ajouter un écran « vérifiez votre boîte mail » entre
l'inscription et la création du foyer.

### B3. Les droits RGPD ne sont pas outillés

Les documents publiés (`/confidentialite`, `/donnees-des-mineurs`) renvoient à
une demande par e-mail, ce qui est licite. Mais `ARCHITECTURE.md` §11 promet
mieux, et c'est un argument produit : **export JSON complet du foyer et
suppression en cascade, exposés dans les réglages parent.**

À faire : deux RPC `security definer` réservées au parent propriétaire —
`export_family()` qui renvoie un JSON de toutes les tables du foyer, et
`delete_family()` qui supprime en cascade — plus une page dans l'espace parent.
Prévoir une confirmation forte pour la suppression : saisie du nom du foyer, pas
une simple modale. Vérifier que la suppression met bien les photos en file via
le trigger de la migration 0027.

### B4. L'application n'a aucune icône

`public/` ne contient que `manifest.webmanifest`, dont le tableau `icons` est
**vide**. Conséquences : onglet de navigateur sans favicon, et « ajouter à
l'écran d'accueil » produit une vignette vide — ce qui est éliminatoire pour une
application censée vivre sur le téléphone d'un enfant.

À produire : `icon.svg`, `favicon.ico`, `apple-icon.png` (180 px), et les icônes
PWA 192 et 512 px, dont une `maskable`. Next les prend automatiquement si elles
sont posées dans `src/app/` (`icon.svg`, `apple-icon.png`). Remplir ensuite le
tableau `icons` du manifeste.

### B5. Aucune image de partage

Ni `metadataBase` ni bloc `openGraph` dans `src/app/layout.tsx` : un lien Kynn
collé dans une conversation n'affiche ni vignette ni description. Ajouter
`metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL!)`, un bloc `openGraph`
et une image `opengraph-image.tsx` — la maquette téléphone de
`src/app/(site)/hero-phones.tsx` fait une base toute trouvée.

### B6. Ni robots ni sitemap

Ajouter `src/app/robots.ts` et `src/app/sitemap.ts`. Le sitemap doit lister la
vitrine, les tarifs et les cinq documents juridiques. `robots.ts` doit
**interdire** `/aujourdhui`, `/moi`, `/boutique`, `/calendrier`, `/admin`,
`/profils` et `/api` : rien de tout cela n'a à être exploré.

---

## LOT C — Notifications et hors ligne *(lot 7 du séquencement)*

Le socle est posé : table `notifications`, table `push_subscriptions`, clés VAPID
dans l'environnement, helper `app.notify()` déjà appelé par les RPC. **Rien
n'envoie.**

À construire : l'abonnement côté navigateur (service worker, demande de
permission au bon moment, pas au premier chargement), une route d'envoi qui
signe en VAPID, un digest quotidien, et une purge des abonnements morts. Le
service worker donne aussi le mode hors ligne : mettre en cache la vue du jour
pour qu'un enfant sans réseau voie quand même ses tâches.

Attention au consentement : la politique de confidentialité déclare les
notifications comme reposant sur le consentement, révocable. Il faut donc un
vrai réglage de désabonnement, et supprimer la ligne `push_subscriptions`
correspondante.

---

## LOT D — Finition et accessibilité *(lot 8)*

- Parcourir l'application au clavier seul : les cibles de 44 px sont respectées,
  le focus visible existe, mais rien n'a été audité sérieusement.
- Vérifier les contrastes de l'accent paramétrable dans ses valeurs extrêmes.
  Le calcul OKLCH borne déjà la saturation (`src/lib/domain/accent.ts`), mais
  aucun test ne le prouve.
- États vides et états de chargement : plusieurs pages n'en ont pas.
- Étendre `tests/e2e/parcours.mjs` à ce qui aura été ajouté par le lot A.

---

## Ordre recommandé

1. ~~**B1**~~ et ~~**A1**~~ — faits le 5 août 2026. Il ne reste que `CRON_SECRET`
   à poser sur Vercel, voir §B1.
2. **A5, A2, A3** — cagnotte gérable, calibrage, enveloppe. L'économie tient
   debout. À traiter avec la page de gestion de la boutique manquante (voir A1).
3. **A4** — l'enchère, qui est le régulateur d'inflation.
4. **B4, B5, B6** — icônes, partage, indexation. Peu de travail, effet immédiat.
5. **B2, B3** — confirmation d'e-mail et outillage RGPD, avant toute ouverture.
6. **Lot C**, puis **lot D**.

## Ce qu'il ne faut pas faire

- Ne pas commencer par le module budget V2 : il dépend de tout le reste.
- Ne pas ajouter de dépendance sans nécessité. Le projet tient en cinq paquets
  de production, c'est délibéré.
- Ne pas contourner une RPC pour aller plus vite en écrivant depuis le client :
  la RLS n'est pas une formalité, c'est le seul cloisonnement entre deux foyers.
- Ne pas exposer les pénalités sans avoir tranché la question du §15.4.
