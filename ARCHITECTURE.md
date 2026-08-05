# Kynn — Architecture technique

Document de référence : base de données, logique métier, architecture du code, design system, conformité.
Nom du produit : **Kynn**. Recherche d'antériorité INPI/EUIPO et réservation des domaines à faire avant tout dépôt de marque ou toute communication publique.

Version 1 du document — 4 août 2026.

---

## 0. Décisions actées

| Sujet | Décision | Conséquence |
|---|---|---|
| Plateforme | Next.js 15 (App Router) en PWA, Supabase, déploiement Vercel | Un seul code. Push iOS uniquement si l'app est installée sur l'écran d'accueil : on impose l'installation à l'onboarding. |
| Auth enfants | Compte Supabase réel, sans e-mail personnel, déverrouillé par PIN | RLS propre, chaque action attribuable. Création des comptes enfants côté serveur uniquement. |
| Périmètre V1 | Tâches, rotation, calendrier, points, boutique | Budget en V2, mais le schéma est réservé dès maintenant pour éviter une refonte. |
| Points → euros | Possible, désactivé par défaut, taux réglable par famille | Un seul flux d'écriture, verrouillé côté serveur. |
| Région | `eu-west-1` (Irlande), UE — vérifié sur le projet `zoocetikwcmxyirgzlni`, Postgres 17.6 | Conforme pour des données de mineurs. La région n'étant pas modifiable après création, ce point est définitivement clos. |

**Principes non négociables de l'architecture :**

1. **Lectures par RLS, écritures par RPC.** Toute mutation qui porte une règle métier (valider une tâche, acheter une récompense, transférer une occurrence) passe par une fonction Postgres `SECURITY DEFINER`. Les tables sensibles (`point_transactions`, `rotation_ledger`, `active_effects`) n'ont **aucune** policy d'INSERT/UPDATE côté client. Un enfant ne peut donc pas se créditer de points, même en manipulant les requêtes.
2. **Le grand livre est la seule vérité.** Les soldes de points ne sont jamais stockés comme un champ modifiable : ils sont la somme d'un journal append-only.
3. **Argent en centimes entiers (`bigint`).** Jamais de `float`, jamais de `numeric` pour les montants.
4. **Toute substitution de corvée est compensée.** Aucune récompense ne peut déplacer une charge sans écrire au registre d'équité.

---

## 1. Stack

| Couche | Choix | Justification |
|---|---|---|
| Framework | Next.js 15, App Router, React Server Components | Rendu serveur pour la vitesse sur mobile, Server Actions pour les écritures. |
| Base | Supabase (Postgres 15+), région UE | RLS native, Realtime, Auth, Storage, Edge Functions. |
| Styles | Tailwind CSS v4 + primitives shadcn/ui restylées | Rapidité, mais tokens entièrement remplacés (voir §10). |
| État serveur | Server Components + Supabase Realtime | Pas de React Query en V1 ; Realtime sur `task_occurrences` et `notifications` pour la synchro entre appareils. |
| Validation | Zod, schémas partagés client/serveur | Une seule source de vérité pour les formulaires et les Server Actions. |
| Jobs | `pg_cron` + `pg_net` vers Edge Functions | Génération nocturne des occurrences, expiration, purge des photos, envoi des push. |
| Push | Web Push (VAPID), `web-push` dans une Edge Function | Pas de dépendance à Firebase. |
| Tests | Vitest (domaine), pgTAP ou intégration sur branche Supabase (SQL), Playwright viewport mobile (E2E) | La logique de rotation et de points doit être testée en priorité absolue. |
| Fichiers | Supabase Storage, buckets privés, URLs signées | Photos de preuve et images de récompenses. |

---

## 2. Modèle d'authentification

### 2.1 Parents
Compte Supabase standard : e-mail + mot de passe, MFA optionnelle. Le premier parent qui s'inscrit crée la famille et devient `owner`.

### 2.2 Enfants
Un enfant est un **vrai `auth.users`**, créé exclusivement par une Edge Function `create-member` utilisant la clé `service_role` :

- e-mail technique généré : `m-<uuid>@members.kynn.app` (domaine possédé, aucun MX nécessaire), `email_confirm: true`, e-mail jamais affiché ni utilisable pour se connecter par mot de passe classique ;
- mot de passe = PIN à **6 chiffres** (pas 4) préfixé d'un sel constant applicatif, afin de rester au-dessus du minimum Supabase ;
- connexion en deux temps sur l'appareil : sélection du profil dans la famille (liste publique restreinte au foyer via le code famille déjà mémorisé sur l'appareil), puis PIN.

**Limites assumées, à écrire noir sur blanc :** un PIN à 6 chiffres est une sécurité de confort à l'échelle d'un foyer, pas une sécurité contre un attaquant distant. Mitigations obligatoires :

- table `auth_attempts` (profile_id, ip_hash, failed_count, locked_until) et verrouillage 15 minutes après 5 échecs, contrôlé dans l'Edge Function de connexion, pas côté client ;
- un enfant ne peut jamais lire ni écrire les données du module budget, ni changer son propre rôle ;
- un parent peut réinitialiser n'importe quel PIN ; un enfant ne peut changer que le sien, après saisie de l'ancien.

### 2.3 Claims JWT
Auth Hook `custom_access_token_hook` qui injecte dans le JWT :

```json
{ "family_id": "uuid", "member_role": "parent|child", "profile_id": "uuid" }
```

Les policies RLS lisent ces claims (`auth.jwt() ->> 'family_id'`) plutôt que de requêter `profiles` à chaque ligne : pas de récursion de policy, pas de coût par ligne.

Filet de sécurité : fonctions `SECURITY DEFINER` `app.current_family_id()` et `app.is_parent()` utilisées partout, pour pouvoir changer d'implémentation sans réécrire 60 policies.

---

## 3. Schéma de base de données — noyau

Extensions : `pgcrypto`, `pg_cron`, `pg_net`, `citext`.
Schémas : `public` (données), `app` (fonctions métier), `private` (fonctions internes non exposées à PostgREST).

### 3.1 Famille et membres

```sql
create type member_role as enum ('parent','child');

create table families (
  id                uuid primary key default gen_random_uuid(),
  name              text not null,
  join_code         text not null unique,            -- code court d'appairage d'appareil
  timezone          text not null default 'Europe/Paris',
  currency          char(3) not null default 'EUR',
  week_starts_on    smallint not null default 1,     -- 1 = lundi
  created_at        timestamptz not null default now()
);

create table family_settings (
  family_id                 uuid primary key references families on delete cascade,
  monthly_point_budget      int     not null default 400,   -- enveloppe théorique, voir §6
  substitution_bonus_pct    int     not null default 25,    -- prime au remplaçant
  allow_points_to_currency  boolean not null default false,
  points_per_currency_unit  int     not null default 100,   -- 100 pts = 1,00 EUR
  default_validator_mode    validator_mode not null default 'any_parent',
  photo_retention_days      int     not null default 30,
  updated_at                timestamptz not null default now()
);

create table profiles (
  id            uuid primary key references auth.users on delete cascade,
  family_id     uuid not null references families on delete cascade,
  role          member_role not null,
  is_owner      boolean not null default false,
  first_name    text not null,
  birth_date    date,                                 -- sert aux limites d'âge et aux anniversaires
  color_index   smallint not null default 0,          -- identité visuelle, pas d'avatar photo en V1
  sort_order    smallint not null default 0,
  is_active     boolean not null default true,
  created_at    timestamptz not null default now(),
  deactivated_at timestamptz
);

create index on profiles (family_id) where is_active;
```

`birth_date` est conservée car elle sert à deux usages légitimes : restriction d'âge sur certaines récompenses et rappel d'anniversaire. Rien d'autre.

**Note d'évolution — garde alternée.** En V1, un profil appartient à une seule famille (`profiles.family_id`). Les familles recomposées ou en garde alternée nécessiteront une table de jonction `family_memberships (family_id, profile_id, role)` et le remplacement de `family_id` par une fonction `app.current_family_ids()` retournant un tableau. Toutes les policies sont écrites avec `= app.current_family_id()` pour que le passage à `= any(app.current_family_ids())` soit une substitution mécanique. Ne pas le construire maintenant, mais ne pas fermer la porte.

### 3.2 Tâches

```sql
create type task_type       as enum ('one_off','recurring','rotating','collective','habit');
create type assignment_mode as enum ('fixed','rotation','open','all_members');
create type validator_mode  as enum ('any_parent','creator_only','auto');
create type recur_freq      as enum ('daily','weekly','monthly');

create table task_categories (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references families on delete cascade,
  name text not null,
  sort_order smallint not null default 0
);

create table tasks (
  id                uuid primary key default gen_random_uuid(),
  family_id         uuid not null references families on delete cascade,
  created_by        uuid not null references profiles,
  category_id       uuid references task_categories on delete set null,

  title             text not null,
  description       text,
  type              task_type not null,
  assignment_mode   assignment_mode not null,

  points            int  not null default 0 check (points >= 0),
  requires_photo    boolean not null default false,
  requires_validation boolean not null default true,
  validator_mode    validator_mode not null default 'any_parent',

  -- récurrence (sous-ensemble contrôlé, voir §4)
  freq              recur_freq,
  interval_n        smallint not null default 1 check (interval_n between 1 and 12),
  byweekday         smallint[],        -- 0 = lundi .. 6 = dimanche
  bymonthday        smallint[],
  dtstart           date not null,
  until             date,

  due_time          time,              -- heure limite dans la journée
  grace_hours       smallint not null default 6,

  is_active         boolean not null default true,
  archived_at       timestamptz,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),

  constraint recurring_needs_freq
    check (type in ('one_off') or freq is not null)
);

create table task_assignees (
  task_id    uuid not null references tasks on delete cascade,
  profile_id uuid not null references profiles on delete cascade,
  position   smallint not null,        -- ordre du tour pour assignment_mode = 'rotation'
  is_active  boolean not null default true,
  primary key (task_id, profile_id),
  unique (task_id, position) deferrable initially deferred
);
```

### 3.3 Occurrences

```sql
create type occurrence_status  as enum ('pending','claimed','done','validated','rejected','skipped','expired');
create type occurrence_quality as enum ('good','partial','redo');

create table task_occurrences (
  id                  uuid primary key default gen_random_uuid(),
  family_id           uuid not null references families on delete cascade,  -- dénormalisé pour RLS et index
  task_id             uuid not null references tasks on delete cascade,
  group_key           uuid,                       -- regroupe les occurrences éclatées d'une tâche collective

  scheduled_for       date not null,
  due_at              timestamptz,                -- calculé : (scheduled_for + due_time) dans le fuseau famille

  assignee_id         uuid references profiles on delete set null,   -- null si assignment_mode = 'open'
  original_assignee_id uuid references profiles,                     -- trace avant substitution

  status              occurrence_status not null default 'pending',
  claimed_by          uuid references profiles,
  completed_at        timestamptz,
  completed_by        uuid references profiles,
  validated_at        timestamptz,
  validated_by        uuid references profiles,
  quality             occurrence_quality,
  rejection_reason    text,

  points_awarded      int,
  photo_path          text,
  photo_expires_on    date,

  created_at          timestamptz not null default now()
);

create unique index task_occurrences_dedupe
  on task_occurrences (task_id, scheduled_for, coalesce(assignee_id, '00000000-0000-0000-0000-000000000000'::uuid));

create index on task_occurrences (family_id, scheduled_for);
create index on task_occurrences (assignee_id, status) where status in ('pending','claimed','done');
create index on task_occurrences (family_id, status) where status = 'done';   -- file de validation
```

**Choix structurant : les tâches collectives sont éclatées à la génération.** Une tâche « rangement du samedi, toute la famille » produit une occurrence par membre actif, partageant un même `group_key`. Cela évite une table de participants et une seconde machine à états : la validation, les points, les effets et les statistiques réutilisent exactement le même code. L'interface regroupe par `group_key` pour l'affichage.

### 3.4 Rotation et registre d'équité

C'est le cœur différenciant du produit.

```sql
create table rotation_state (
  task_id     uuid primary key references tasks on delete cascade,
  cursor_pos  smallint not null default 0,   -- position dans task_assignees
  updated_at  timestamptz not null default now()
);

create type substitution_reason as enum ('chore_pass','swap','absence','manual','debt_settlement');

create table rotation_ledger (
  id            uuid primary key default gen_random_uuid(),
  family_id     uuid not null references families on delete cascade,
  task_id       uuid not null references tasks on delete cascade,
  occurrence_id uuid references task_occurrences on delete set null,
  from_profile  uuid not null references profiles,   -- celui qui devait faire
  to_profile    uuid not null references profiles,   -- celui qui a repris
  reason        substitution_reason not null,
  debt_delta    smallint not null default 1,         -- nombre de tours dus
  settled_at    timestamptz,
  created_at    timestamptz not null default now()
);

create index on rotation_ledger (family_id, task_id) where settled_at is null;

create view rotation_debts as
select family_id, task_id, from_profile as debtor, to_profile as creditor,
       sum(debt_delta) as tours_dus
from rotation_ledger
where settled_at is null
group by 1,2,3,4
having sum(debt_delta) > 0;
```

**Règles d'équité appliquées automatiquement :**

1. Quand une occurrence de A est transférée à B, on écrit une ligne au registre (A doit un tour à B).
2. B encaisse les points de la tâche **plus** une prime `substitution_bonus_pct` (25 % par défaut). Le remplacement n'est jamais gratuit.
3. À la génération suivante, si A doit un tour à B sur cette tâche, le moteur **saute B et assigne A** à sa place, puis solde une ligne du registre. La dette se rembourse toute seule, sans intervention parentale.
4. Un parent voit l'état des dettes par tâche dans l'admin et peut annuler une ligne (geste explicite, journalisé).

### 3.5 Points

```sql
create type point_reason as enum (
  'task_validated','quality_bonus','early_bonus','substitution_bonus',
  'penalty','purchase','purchase_refund','transfer_in','transfer_out',
  'currency_conversion','pot_contribution','manual_adjustment','auction'
);

create table point_transactions (
  id          uuid primary key default gen_random_uuid(),
  family_id   uuid not null references families on delete cascade,
  profile_id  uuid references profiles on delete cascade,
  pot_id      uuid references family_pots on delete cascade,
  delta       int not null,
  reason      point_reason not null,
  ref_type    text,
  ref_id      uuid,
  note        text,
  created_by  uuid references profiles,
  created_at  timestamptz not null default now(),
  constraint one_target check (num_nonnulls(profile_id, pot_id) = 1)
);

create index on point_transactions (profile_id, created_at desc);
create index on point_transactions (family_id, created_at desc);

create view profile_balances as
select p.id as profile_id, p.family_id,
       coalesce(sum(t.delta), 0)::int as balance,
       coalesce(sum(t.delta) filter (where t.created_at >= date_trunc('month', now())), 0)::int as earned_this_month
from profiles p
left join point_transactions t on t.profile_id = p.id
group by p.id, p.family_id;

create table family_pots (
  id           uuid primary key default gen_random_uuid(),
  family_id    uuid not null references families on delete cascade,
  name         text not null,
  goal_points  int  not null check (goal_points > 0),
  reward_text  text,                      -- « sortie cinéma », « pizza du vendredi »
  achieved_at  timestamptz,
  is_active    boolean not null default true,
  created_at   timestamptz not null default now()
);
```

Le volume est minuscule à l'échelle d'un foyer (quelques milliers de lignes par an) : une vue suffit, pas de vue matérialisée, pas de colonne de solde cachée à resynchroniser.

### 3.6 Séries (habitudes)

```sql
create table habit_streaks (
  profile_id  uuid not null references profiles on delete cascade,
  task_id     uuid not null references tasks on delete cascade,
  current_len int not null default 0,
  best_len    int not null default 0,
  last_date   date,
  primary key (profile_id, task_id)
);
```

### 3.7 Boutique et effets

```sql
create type reward_type    as enum ('privilege','material','in_app_effect','currency');
create type effect_type    as enum ('chore_pass','double_points','streak_shield','defer','swap_token','inspection_immunity','first_pick');
create type purchase_status as enum ('pending','approved','rejected','fulfilled','cancelled');

create table rewards (
  id                uuid primary key default gen_random_uuid(),
  family_id         uuid not null references families on delete cascade,
  title             text not null,
  description       text,
  type              reward_type not null,
  cost_points       int  not null check (cost_points > 0),

  effect            effect_type,
  effect_config     jsonb not null default '{}'::jsonb,  -- { task_id, occurrences, duration_days, multiplier }

  requires_approval boolean not null default true,
  stock             int,                                  -- null = illimité
  per_member_limit  int,                                  -- null = illimité
  cooldown_days     int,
  min_age           smallint,
  image_path        text,
  is_active         boolean not null default true,
  created_by        uuid not null references profiles,
  created_at        timestamptz not null default now(),

  constraint effect_required check (type <> 'in_app_effect' or effect is not null)
);

create table reward_purchases (
  id            uuid primary key default gen_random_uuid(),
  family_id     uuid not null references families on delete cascade,
  reward_id     uuid not null references rewards,
  profile_id    uuid not null references profiles on delete cascade,
  cost_points   int not null,                 -- figé au moment de l'achat
  status        purchase_status not null default 'pending',
  requested_at  timestamptz not null default now(),
  decided_by    uuid references profiles,
  decided_at    timestamptz,
  fulfilled_at  timestamptz,
  decline_reason text
);

create table active_effects (
  id                uuid primary key default gen_random_uuid(),
  family_id         uuid not null references families on delete cascade,
  profile_id        uuid not null references profiles on delete cascade,
  type              effect_type not null,
  config            jsonb not null default '{}'::jsonb,
  remaining         int,                       -- occurrences restantes, null si borné par le temps
  starts_at         timestamptz not null default now(),
  expires_at        timestamptz,
  consumed_at       timestamptz,
  source_purchase_id uuid references reward_purchases,
  created_at        timestamptz not null default now()
);

create index on active_effects (profile_id, type) where consumed_at is null;

-- échange entre membres, nécessite l'accord du destinataire
create table swap_requests (
  id            uuid primary key default gen_random_uuid(),
  family_id     uuid not null references families on delete cascade,
  occurrence_id uuid not null references task_occurrences on delete cascade,
  from_profile  uuid not null references profiles,
  to_profile    uuid not null references profiles,
  offer_points  int not null default 0,
  status        text not null default 'pending',  -- pending | accepted | declined | expired
  created_at    timestamptz not null default now(),
  responded_at  timestamptz
);
```

### 3.8 Calendrier

```sql
create type event_kind       as enum ('medical','school','sport','family','other');
create type event_visibility as enum ('family','participants_only');

create table events (
  id            uuid primary key default gen_random_uuid(),
  family_id     uuid not null references families on delete cascade,
  title         text not null,
  description   text,
  kind          event_kind not null default 'other',
  location      text,
  starts_at     timestamptz not null,
  ends_at       timestamptz,
  all_day       boolean not null default false,
  visibility    event_visibility not null default 'family',
  reminders_min int[] not null default '{1440,60}',
  created_by    uuid not null references profiles,
  created_at    timestamptz not null default now()
);

create table event_participants (
  event_id   uuid not null references events on delete cascade,
  profile_id uuid not null references profiles on delete cascade,
  primary key (event_id, profile_id)
);

create index on events (family_id, starts_at);
```

Les rendez-vous médicaux sont des données de santé. Deux mesures : `visibility = 'participants_only'` par défaut pour `kind = 'medical'` (visible du concerné et des parents uniquement), et un texte d'avertissement dans le formulaire invitant à ne pas détailler le motif. Le champ `description` d'un événement médical n'est pas indexé en recherche plein texte.

### 3.9 Notifications

```sql
create table notifications (
  id         uuid primary key default gen_random_uuid(),
  family_id  uuid not null references families on delete cascade,
  profile_id uuid not null references profiles on delete cascade,
  type       text not null,
  title      text not null,
  body       text,
  payload    jsonb not null default '{}'::jsonb,
  read_at    timestamptz,
  created_at timestamptz not null default now()
);
create index on notifications (profile_id, created_at desc) where read_at is null;

create table push_subscriptions (
  id         uuid primary key default gen_random_uuid(),
  profile_id uuid not null references profiles on delete cascade,
  endpoint   text not null unique,
  p256dh     text not null,
  auth       text not null,
  user_agent text,
  last_seen_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
```

**Envoi (implémenté).** Les RPC n'envoient rien : elles écrivent une ligne par `app.notify()`. Trois modules côté application font le reste, sans aucune dépendance ajoutée — `web-push` ferait la même chose, mais node:crypto sait signer sur courbe elliptique et chiffrer en AES-GCM :

- `src/lib/push/vapid.ts` — jeton d'autorisation ES256 (RFC 8292). La clé privée est reconstruite depuis les 32 octets bruts de l'environnement, la clé publique **recalculée** plutôt que lue : deux valeurs à garder cohérentes dans un `.env` sont une valeur de trop. Piège : ES256 exige une signature `ieee-p1363`, pas l'enveloppe DER que Node produit par défaut.
- `src/lib/push/chiffrement.ts` — chiffrement du contenu (RFC 8291, `aes128gcm`). Le service de push ne doit pas lire ce qu'il transporte : un titre de notification nomme un enfant et dit ce qu'il a fait.
- `src/lib/push/envoi.ts` — vidage de la file. La réservation est atomique (`update … where pushed_at is null returning`), sans quoi deux onglets ouverts feraient sonner deux fois. Un abonnement qui répond 404 ou 410 est supprimé sur place.

Deux déclencheurs : les Server Actions vident la file du **foyer courant** juste après une écriture réussie — une validation sonne dans la seconde — et `/api/cron/push` la vide **tous foyers confondus** chaque matin, pour ramasser ce que les jobs `pg_cron` de la nuit ont produit. Une notification de plus de douze heures n'est jamais poussée : on ne réveille personne pour hier.

Le consentement est l'abonnement lui-même, demandé depuis `/moi` et jamais au premier chargement — un refus navigateur ne se rattrape pas. Se désabonner **supprime** la ligne.

`tests/e2e/push.mjs` déchiffre réellement le message en refaisant le travail du navigateur, et vérifie la signature avec la clé publique déclarée. C'est la seule partie du projet dont une erreur ne laisserait aucune trace côté serveur : le service de push accepte, l'appareil rejette en silence.

### 3.10 Journal d'audit

```sql
create table audit_log (
  id         bigserial primary key,
  family_id  uuid not null,
  actor_id   uuid,
  action     text not null,        -- 'occurrence.validated', 'points.adjusted', 'pin.reset', ...
  target_type text,
  target_id  uuid,
  before     jsonb,
  after      jsonb,
  created_at timestamptz not null default now()
);
```

Alimenté par les RPC, pas par des triggers génériques. Lisible par les parents uniquement. Sert à désamorcer les contestations et à déboguer l'économie de points.

---

## 4. Moteur de récurrence

**Décision : pas de moteur RRULE complet.** `pg_rrule` n'est pas disponible sur Supabase, et exporter la génération vers du JavaScript séparerait la récurrence de la rotation, qui doivent être décidées ensemble et de façon transactionnelle.

On implémente en SQL un sous-ensemble stocké en colonnes structurées :

- `daily` avec intervalle N ;
- `weekly` avec intervalle N et masque de jours (`byweekday`) ;
- `monthly` avec `bymonthday` (et gestion du 31 dans les mois courts : rabattu sur le dernier jour).

Ce sous-ensemble couvre la quasi-totalité des corvées domestiques. Une chaîne RRULE équivalente est générée à la volée pour l'export ICS, mais n'est jamais la source de vérité.

**Génération.** Fonction `app.generate_occurrences(p_task_id uuid, p_horizon_days int default 21)` :

1. calcule les dates candidates entre `max(dernière occurrence, aujourd'hui)` et l'horizon ;
2. pour chaque date, détermine l'assigné :
   - `fixed` : le ou les membres de `task_assignees` ;
   - `all_members` : éclatement, un enregistrement par membre actif, `group_key` commun ;
   - `open` : `assignee_id` nul, premier arrivé ;
   - `rotation` : voir l'algorithme ci-dessous ;
3. calcule `due_at` à partir de `due_time` et `families.timezone` ;
4. insère avec `on conflict do nothing` sur l'index de déduplication — la fonction est **idempotente**, on peut la rejouer sans risque.

**Algorithme de rotation, dans l'ordre de priorité :**

Un membre est dit *indisponible* sur une date s'il a un `chore_pass` actif sur cette tâche, ou s'il est couvert par une ligne de `member_absences` (vacances, garde, hospitalisation). Cette règle vit dans une seule fonction, `app.member_unavailable(profil, tâche, date)`.

```
pour chaque date candidate :
  candidat = membres[cursor_pos]

  1. REMBOURSEMENT
     si quelqu'un doit un tour au candidat (rotation_debts)
     et que ce débiteur est DISPONIBLE
       -> le débiteur prend l'occurrence à la place du candidat
       -> une ligne du registre est soldée
       -> pas de prime : c'est un remboursement, pas une substitution

  2. SUBSTITUTION (sinon)
     tant que le candidat est indisponible, chercher le suivant disponible
     avec un index LOCAL (le curseur de rotation n'est pas touché)
       -> occurrence créée au nom du remplaçant,
          original_assignee_id = celui qui a été sauté
       -> rotation_ledger(from = sauté, to = remplaçant, reason)
       -> consommation d'une unité du pass
       -> la prime est versée à la validation, calculée depuis original_assignee_id
     si personne n'est disponible, le tour revient au membre initial

  3. cursor_pos += 1   (exactement un cran, substitution ou non)
```

Deux points ont été établis par le test `tests/db/rotation.sql`, sur 9 jours et 3 enfants, et corrigés par les migrations 0017 et 0018 :

- **Le remboursement doit attendre la fin du pass.** Sans la condition de disponibilité en étape 1, un enfant qui vient d'acheter « pas de vaisselle pendant trois semaines » était rappelé dès le lendemain pour rembourser, ce qui annulait la récompense qu'il venait de payer. Tant que le pass court, les dettes s'accumulent et se soldent ensuite, une par une.
- **Le curseur doit avancer d'exactement un cran par occurrence.** Une première version l'incrémentait aussi pendant la recherche du remplaçant : chaque pass consommait deux crans, et le remplaçant perdait ses propres tours en plus de couvrir. Mesuré sur la fenêtre de test, cela donnait 4 / 2 / 3 au lieu de 3 / 3 / 3, malgré un registre soldé.

Conséquence assumée du correctif : le remplaçant peut enchaîner deux jours de suite. C'est le prix du remplacement, et il est compensé deux fois — par la prime de substitution à la validation, et par le remboursement inscrit au registre.

**Planification.** `pg_cron` toutes les nuits à 03:15 UTC :

```sql
select cron.schedule('generate-occurrences', '15 3 * * *', $$ select app.generate_all_families(); $$);
select cron.schedule('expire-occurrences',  '20 3 * * *', $$ select app.expire_overdue(); $$);
select cron.schedule('purge-photos',        '30 3 * * *', $$ select app.purge_expired_photos(); $$);
select cron.schedule('daily-digest',        '0  6 * * *', $$ select app.enqueue_daily_digest(); $$);
```

Une modification de tâche par un parent déclenche une régénération immédiate de son horizon (occurrences futures non commencées supprimées puis recréées ; les occurrences déjà `done` ou `validated` sont intouchables).

**Fuseau et heure d'été.** On planifie sur des `date` + `time` locales, et `due_at` est dérivé au moment de la génération avec `at time zone families.timezone`. Aucun décalage au passage à l'heure d'hiver.

---

## 5. Machine à états d'une occurrence

```
pending ──(claim, si mode 'open')──> claimed
pending / claimed ──(marquer fait)──> done
done ──(parent valide)──> validated        [points crédités]
done ──(parent refuse)──> rejected ──(remise en jeu)──> pending
pending ──(échéance + grâce dépassée)──> expired      [cron]
pending ──(pass / substitution / absence)──> skipped  [remplacée par une nouvelle occurrence]
```

Transitions autorisées par rôle :

| Transition | Enfant | Parent |
|---|---|---|
| claim | oui, sur tâche ouverte de sa famille | oui |
| marquer fait | oui, uniquement sur **sa** occurrence | oui, sur n'importe laquelle |
| valider / refuser | non | oui (selon `validator_mode`) |
| modifier les points attribués | non | oui, dans la limite de `points` ± bonus qualité |
| annuler une validation | non | oui, sous 48 h, écrit une transaction inverse |

`validator_mode` :
- `any_parent` (défaut) — n'importe quel parent valide, le créateur reçoit une notification ;
- `creator_only` — seul le créateur valide, avec **escalade automatique** : si rien après 48 h, tout parent peut valider ;
- `auto` — validation immédiate à la déclaration, pour les petites tâches de confiance.

L'escalade est indispensable : sans elle, un parent absent gèle la file et l'app perd sa crédibilité en une semaine.

---

## 6. Économie de points

Le risque numéro un du produit est l'effondrement de l'économie. Trois garde-fous, **tous les trois en place** depuis les migrations 0031 et 0032.

**a) Calibrage automatique.** Le taux de gain réel par enfant est calculable :

```sql
create view earning_rate as
select o.assignee_id, o.family_id,
       sum(o.points_awarded) filter (where o.validated_at >= now() - interval '28 days') as points_28d
from task_occurrences o
where o.status = 'validated'
group by 1,2;
```

La vue réelle part des **profils** et non des occurrences, avec `security_invoker = on` : un enfant qui n'a encore rien validé doit apparaître à zéro, pas disparaître de l'écran du parent. Elle expose aussi `points_per_day`, dont `/admin/boutique` tire *« au rythme actuel, Léa mettra 11 jours à se l'offrir »* pendant que le parent saisit le coût. Un parent qui voit « 4 mois » corrige le prix de lui-même. C'est plus efficace qu'une contrainte.

**b) Enveloppe mensuelle.** `family_settings.monthly_point_budget` : la somme des points distribuables par les occurrences déjà planifiées du mois est affichée sur `/admin`, avec alerte au dépassement. Non bloquante, informative — un parent doit pouvoir dépasser son enveloppe sans que l'application l'en empêche.

**c) Puits de points.** Une économie a besoin de dépenses. Trois puits fournis en standard :
- boutique classique ;
- **cagnotte familiale** (`family_pots`) : chacun peut y verser des points, la récompense est collective. C'est le seul contrepoids à la compétition entre frères et sœurs, et c'est ce qui rend l'app acceptable dans une fratrie nombreuse. Deux fins possibles, toutes deux explicites : `fulfil_pot()` quand la famille a eu sa récompense — les points sont consommés — et `cancel_pot()` sinon, qui **rembourse intégralement chaque contributeur**. Une cagnotte abandonnée sans remboursement, et plus personne ne verse jamais ;
- **enchère mensuelle** (`auctions`, `auction_bids`) : une récompense rare mise aux enchères, les points du gagnant sont brûlés. Deux règles portent tout le mécanisme : **miser ne débite pas** — un enfant dont les points seraient bloqués une semaine ne miserait plus — et si le meilleur enchérisseur n'a plus les points à la clôture, **on descend au suivant** au lieu de creuser un solde négatif. La clôture est automatique (`kynn-close-auctions`, chaque nuit).

**Conversion en euros.** `allow_points_to_currency = false` par défaut. Si activée : `points_per_currency_unit` (100 pts = 1 €), plafond mensuel par enfant, chaque conversion crée simultanément une `point_transactions` négative et une `budget_transactions` sur l'enveloppe de l'enfant, dans **une seule transaction Postgres**. Réservé à la V2 puisqu'il dépend du module budget ; l'enum et le réglage sont posés dès la V1 pour éviter une migration de type.

---

## 7. Effets in-app

| Effet | Config | Moment d'application | État |
|---|---|---|---|
| `chore_pass` | `{ task_id, occurrences: 9 }` | à la génération : saute l'assigné, écrit au registre, prime au remplaçant | fait |
| `double_points` | `{ multiplier: 2, duration_days: 1 }` | à la validation : multiplie `points_awarded` | fait |
| `streak_shield` | `{ uses: 1 }` | au calcul de série : absorbe une rupture | fait |
| `defer` | `{ uses: 1 }` | `defer_occurrence()` : décale `scheduled_for` d'un jour et `due_at` de 24 h, une seule fois par occurrence (`deferred_at`) | fait (0028) |
| `swap_token` | `{ uses: 1 }` | `create_swap()` exige le jeton, `respond_swap()` le débite **seulement si l'échange est accepté** | fait (0028) |
| `inspection_immunity` | `{ uses: 1 }` | à la validation : remonte `quality = 'partial'` en `'good'`. Ne se dépense que si elle change le résultat, et ne rattrape jamais un refus | fait (0028) |
| `first_pick` | `{ week }` | priorité sur le choix des tâches ouvertes de la semaine | **non implémenté** |

`first_pick` existe dans l'enum `effect_type` mais n'est ni vendu, ni lu par une ligne de code. La valeur est conservée parce que PostgreSQL ne sait pas retirer une valeur d'enum sans recréer le type et convertir `active_effects.type` et `rewards.effect` — un coût réel pour un gain cosmétique. À implémenter ou à retirer lors d'une refonte du type, pas avant.

Deux effets sont débités en différé plutôt qu'à l'usage apparent, et c'est délibéré : le jeton d'échange n'est perdu que si la proposition aboutit, l'immunité seulement si elle rattrape quelque chose. Un enfant qui perd un jeton payé sur un refus qu'il ne contrôle pas cesse d'acheter, et la boutique meurt.

Tous les effets qui déplacent une charge (`chore_pass`, `swap_token`) **doivent** passer par `app.transfer_occurrence()`, qui écrit au registre d'équité et crédite la prime. Aucun chemin alternatif dans le code. Le report, lui, ne déplace rien : l'occurrence reste assignée à la même personne, aucune dette ne naît et le curseur de rotation n'est pas touché.

La disponibilité et la consommation passent par `app.effect_available()` et `app.consume_effect()` (migration 0028), qui verrouillent la ligne avant de décrémenter. Tout nouvel effet doit les réutiliser plutôt que recopier le motif.

---

## 8. Sécurité — RLS et RPC

### 8.1 Fonctions d'aide

```sql
create or replace function app.current_family_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select nullif(auth.jwt() ->> 'family_id', '')::uuid;
$$;

create or replace function app.is_parent() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(auth.jwt() ->> 'member_role', '') = 'parent';
$$;
```

### 8.2 Patron de policies

```sql
alter table task_occurrences enable row level security;

create policy occ_select on task_occurrences
  for select using (family_id = app.current_family_id());

-- aucune policy insert/update/delete : tout passe par les RPC
```

```sql
alter table tasks enable row level security;
create policy tasks_select on tasks for select using (family_id = app.current_family_id());
create policy tasks_write  on tasks for all
  using (family_id = app.current_family_id() and app.is_parent())
  with check (family_id = app.current_family_id() and app.is_parent());
```

Tables **en lecture seule côté client, écriture RPC uniquement** : `point_transactions`, `rotation_ledger`, `active_effects`, `habit_streaks`, `audit_log`, `task_occurrences`, `reward_purchases`.

Événements médicaux :

```sql
create policy events_select on events for select using (
  family_id = app.current_family_id()
  and (
    visibility = 'family'
    or app.is_parent()
    or exists (select 1 from event_participants ep
               where ep.event_id = events.id and ep.profile_id = auth.uid())
  )
);
```

Budget (V2) : `using (family_id = app.current_family_id() and app.is_parent())` sur **toutes** les tables, sauf la vue de l'enveloppe personnelle d'un enfant qui filtre sur `owner_profile_id = auth.uid()`.

### 8.3 RPC métier (liste exhaustive V1)

**Répartition des schémas.** Les RPC appelables par le client vivent dans `public`, seul schéma exposé à PostgREST : elles sont donc invocables via `supabase.rpc('nom', {...})` sans reconfigurer l'API. Les helpers et le moteur vivent dans `app`, qui n'est pas exposé et n'est atteignable que depuis d'autres fonctions ou depuis `pg_cron`.

| Fonction | Appelant | Effets |
|---|---|---|
| `public.claim_occurrence(occ_id)` | membre | verrouille une tâche ouverte (premier arrivé, `for update`) |
| `public.complete_occurrence(occ_id, photo_path)` | assigné ou parent | `done`, horodatage, exigence de photo, échéance de purge ; validation immédiate si `auto` |
| `public.validate_occurrence(occ_id, quality, points_override)` | parent habilité | `validated`, crédite points + prime de substitution + effets, série, notification, audit |
| `public.reject_occurrence(occ_id, reason)` | parent | retour en `pending`, notifie, audit |
| `public.purchase_reward(reward_id)` | membre | vérifie âge, stock, limite, cooldown, solde ; débite ; crée la demande |
| `public.decide_purchase(purchase_id, approve, reason)` | parent | approuve (matérialise l'effet) ou refuse (rembourse intégralement) |
| `public.contribute_to_pot(pot_id, points)` | membre | débite, crédite la cagnotte, détecte l'objectif atteint |
| `public.create_swap(...)` / `public.respond_swap(id, accept)` | membre | échange soumis à l'accord du destinataire |
| `public.adjust_points(profile_id, delta, note)` | parent | ajustement manuel, motif obligatoire, tracé à l'audit |
| `public.create_family(nom, prénom, fuseau)` | parent fraîchement inscrit | crée famille, profil propriétaire, consentement, contenu par défaut |
| `app.transfer_occurrence(occ_id, to_profile, reason)` | interne | substitution + registre d'équité — **unique voie de transfert** |
| `app.generate_occurrences(task_id, horizon)` | cron / parent | génération idempotente, rotation, pass, absences, dettes |
| `app.expire_overdue()`, `app.purge_expired_photos()` | cron | maintenance |

Toutes en `SECURITY DEFINER`, `search_path = ''`, avec vérification explicite de `family_id` et de rôle en première ligne. Aucune ne fait confiance à un paramètre d'appartenance transmis par le client.

**Piège d'amorçage à connaître.** Juste après `create_family`, le JWT en cours ne contient pas encore `family_id` : le hook ne s'exécute qu'à l'émission d'un jeton. Le client doit enchaîner sur `supabase.auth.refreshSession()`, sans quoi toutes les lectures renvoient un ensemble vide. Les helpers `app.current_family_id()` et `app.is_parent()` prévoient d'ailleurs un repli par lecture directe de `profiles`, précisément pour que ce cas ne verrouille jamais la base.

### 8.4 Storage

Deux buckets privés : `proofs` et `rewards`. Chemins `"<family_id>/<occurrence_id>.jpg"`. Policies Storage vérifiant que le premier segment du chemin correspond au `family_id` du JWT. Accès par URL signée à 60 secondes uniquement. Compression et redimensionnement côté client avant envoi (max 1600 px, WebP).

Les photos de preuve sont purgées automatiquement après `photo_retention_days` (30 par défaut) : c'est de la minimisation, et cela évite de constituer un album d'enfants dans un bucket.

---

## 9. Architecture du code

```
/app
  /(marketing)/                page publique, tarifs, mentions légales
  /(auth)/
    connexion/                 parents : e-mail + mot de passe
    profils/                   sélection du membre sur appareil appairé
    pin/                       saisie PIN
    rejoindre/[code]/          appairage d'un nouvel appareil
  /(app)/
    aujourdhui/                écran par défaut, vue du jour
    calendrier/                semaine et mois
    taches/[id]/
    boutique/
    moi/                       solde, historique, effets actifs, séries
    admin/                     réservé parents
      validation/              file d'attente, action principale du parent
      taches/
      rotations/               ordre des tours, dettes en cours
      membres/
      boutique/
      reglages/
    budget/                    V2
  /api/push/                   souscription Web Push
/components
  /ui/                         primitives restylées
  /task/ /calendar/ /shop/ /member/
/lib
  /supabase/                   client.ts, server.ts, middleware.ts, admin.ts
  /domain/                     logique pure, sans I/O, testée unitairement
    recurrence.ts              miroir TypeScript du moteur SQL, pour la prévisualisation
    rotation.ts                simulation de l'ordre des tours dans l'admin
    points.ts
    effects.ts
  /validation/                 schémas Zod partagés
  /format/                     dates, montants, pluriels
/supabase
  /migrations/
  /functions/
    create-member/             création de compte enfant (service_role)
    member-signin/             PIN, anti-brute-force
    send-push/                 Web Push VAPID
  seed.sql                     famille de démonstration
/tests
  /unit /db /e2e
/public
  manifest.webmanifest, sw.js, icônes
```

**Conventions.**
- Lectures : Server Components, client Supabase serveur avec cookies (`@supabase/ssr`).
- Écritures : Server Actions qui appellent les RPC. Aucun `insert`/`update` direct depuis un composant client sur une table métier.
- La clé `service_role` n'existe **que** dans les Edge Functions. Jamais dans Next.js, jamais dans une variable d'environnement Vercel non préfixée `SERVER_`.
- Middleware Next.js : rafraîchissement de session et protection des routes `/admin` sur le claim `member_role`, en plus des policies (défense en profondeur, pas à la place).
- `lib/domain` est du TypeScript pur, sans import Supabase : c'est ce qui rend la logique de rotation testable en isolation. La règle métier réelle vit en SQL ; le miroir TS ne sert qu'à prévisualiser (« voici qui fera le lave-vaisselle les 14 prochains jours »). Un test compare les deux implémentations sur des jeux de données identiques.

---

## 10. Design system

**Fondations.**
- Deux thèmes, sombre par défaut. Fond `#0A0A0A` / `#FFFFFF`. Échelle de gris en 10 crans, jamais de gris arbitraire.
- Un seul accent, très désaturé : `#C7B899`. Utilisé uniquement pour l'état « validé » et les soldes. Interdit ailleurs.
- Rouge d'erreur unique, jamais de vert de succès (le succès se signale par un trait et un changement de graisse, pas par une couleur).

**Typographie.** Une seule famille : Inter (variable), chiffres tabulaires activés partout où un nombre peut changer. Échelle : 12 / 14 / 16 / 20 / 28 / 40 / 64. Les nombres — solde de points, nombre de tâches restantes — sont les héros visuels, en 40 ou 64, graisse 300.

**Formes.** Rayon 2 px maximum. Aucune ombre portée. Séparateurs 1 px à 8 % d'opacité. Grille 4 pt. Densité généreuse : l'espace blanc est le seul luxe qui coûte zéro.

**Interdits.** Emoji, illustration, dégradé, glassmorphism, icône pleine, badge coloré, confetti.

**Résolution de la tension enfants / luxe.** Le style ne change pas selon le rôle, la **densité** change. Vue enfant : échelle typographique multipliée par 1,3, cibles tactiles 56 px, une seule action visible par écran, validation par glissement latéral avec retour haptique. La récompense visuelle est une animation de compteur, pas un emoji.

**Mobile.** Barre de navigation basse, 4 entrées maximum : Aujourd'hui, Calendrier, Boutique, Moi (la 5e, Admin, remplace Boutique chez les parents). `env(safe-area-inset-bottom)` respecté. Toute cible tactile ≥ 44 px. Aucun tableau : listes et cartes uniquement. Test obligatoire à 360 px de large.

**PWA.** `display: standalone`, icônes maskable, écran d'accueil personnalisé, et un onboarding qui **impose** l'ajout à l'écran d'accueil sur iOS (sans quoi il n'y a pas de notification). Service worker : notifications, et repli hors ligne sur une page d'attente. **Aucune mise en cache des pages de l'application** — ni les points, ni les tâches, ni le calendrier : l'appareil est souvent partagé dans une fratrie, et un cache de pages personnelles survit à la déconnexion. La file d'attente hors ligne pour la déclaration de tâche reste à faire, et supposera de résoudre cette question d'abord.

**Accent paramétrable, et sa preuve.** Le foyer choisit une teinte brute (`family_settings.accent_hex`, réglage dans `/admin/reglages`) ; l'application en dérive huit variables CSS en OKLCH, jamais stockées. La luminosité est imposée — **0,52** en thème clair, 0,8 en sombre — et la chroma bornée à [0,055 ; 0,145]. L'encre posée sur l'aplat n'est pas déduite de cette luminosité mais **mesurée** : on garde celle des deux qui contraste le mieux.

Ces deux règles ne sont pas des intuitions. `npm run test:accent` vérifie 366 teintes × 2 thèmes contre WCAG 2.1 : 4,5:1 pour le texte sur bouton plein et pour l'encre d'accent sur fond, 3:1 pour l'aplat. Le pire cas tient à 4,71:1. C'est ce test qui a montré que la valeur d'origine (0,6, encre choisie par seuil) laissait les cyans et les oranges à **3,5:1** — sous le seuil, sur le bouton principal de l'application.

---

## 11. Conformité

- **Hébergement UE.** Région Supabase européenne, à fixer à la création. Vercel : région `cdg1`, et rendu dynamique uniquement (pas de mise en cache de données personnelles au bord).
- **Consentement parental.** En France, sous 15 ans, le titulaire de l'autorité parentale consent. Le parent qui crée les comptes enfants coche une case explicite et horodatée, conservée dans `families`.
- **Minimisation.** Aucun e-mail, aucun téléphone, aucune photo de visage pour les enfants. Prénom, date de naissance, PIN. C'est tout.
- **Photos de preuve.** Purge automatique à 30 jours, bucket privé, URL signées courtes, jamais servies par le CDN public.
- **Données de santé.** Les rendez-vous médicaux sont restreints par défaut aux participants et aux parents, avec un avertissement à la saisie.
- **Droits.** Export JSON complet d'une famille et suppression en cascade, tous deux exposés dans les réglages parent, pas seulement sur demande par e-mail. Faits en migration 0033 : `export_family()` et `delete_family(text)`, réservées au parent à l'origine du foyer, page `/admin/donnees`. La suppression exige de recopier le nom du foyer et ne laisse **aucune trace**, journal d'audit compris — une ligne « ce foyer a été supprimé » contredirait la promesse. Les photos encore stockées partent en file de purge par le trigger de la 0027.
- **Documents à produire.** Politique de confidentialité, CGU, registre des traitements, mention de sous-traitance Supabase et Vercel.

---

## 12. Plan de migrations

Appliquées sur `zoocetikwcmxyirgzlni` :

```
20260804120100_extensions.sql              schémas app/private, pgcrypto, helpers transverses
20260804120200_enums.sql                   tous les types énumérés
20260804120300_families_profiles.sql       families, family_settings, profiles
20260804120400_auth_helpers.sql            current_family_id, is_parent, hook JWT
20260804120500_tasks.sql                   task_categories, tasks, task_assignees
20260804120600_occurrences.sql             task_occurrences, habit_streaks, déduplication
20260804120700_rotation.sql                rotation_state, rotation_ledger, member_absences, vue rotation_debts
20260804120800_points.sql                  family_pots, point_transactions, vues de soldes
20260804120900_shop.sql                    rewards, reward_purchases, active_effects, swap_requests
20260804121000_events.sql                  events, event_participants, visibilité médicale
20260804121100_notifications.sql           notifications, push_subscriptions
20260804121200_audit.sql                   audit_log et app.audit()
20260804121300_rls_policies.sql            22 tables, RLS + policies
20260804121400_engine.sql                  occurrence_dates, generate_occurrences, expire, purge
20260804121500_rpc_tasks.sql               claim / complete / validate / reject
20260804121600_rpc_shop.sql                purchase / decide / pot / swap / transfer / adjust
20260804121700_engine_fix_availability.sql correctif : le remboursement attend la fin du pass
20260804121800_engine_fix_cursor.sql       correctif : un seul cran de curseur par occurrence
20260804121900_cron.sql                    pg_cron, pg_net, 4 jobs nocturnes
20260804122000_storage.sql                 buckets proofs et rewards, policies par famille
20260804122100_bootstrap.sql               create_family et contenu par défaut
20260804122200_family_accent.sql           couleur d'accent choisie par le foyer
20260804122300_member_auth.sql             appairage par code, anti-force brute sur le PIN
20260804122400_pin_rpc_public.sql          portillon PIN déplacé dans public (PostgREST)
20260804122500_admin_rpc.sql               add_member, set_task_rotation, façade du moteur
20260804122600_fix_enum_casts.sql          correctif : CASE non transtypé vers les enums
20260804122700_storage_purge.sql           file de suppression des objets Storage, alimentée par trigger
20260804122800_effets_consommes.sql        defer, swap_token et inspection_immunity réellement débités
20260804122900_respond_swap_cast.sql       correctif : la 0028 avait effacé le transtypage de la 0026
20260804123000_point_reason_pot_refund.sql motif de grand livre « pot_refund », seul dans sa migration
20260804123100_calibrage_et_cagnottes.sql  vue earning_rate, fulfil_pot, cancel_pot avec remboursement
20260804123200_encheres.sql                auctions, auction_bids, place_bid, close_auction, job nocturne
20260804123300_rgpd.sql                    export_family et delete_family
20260804123400_adjust_points_cast.sql      correctif : le CASE d'adjust_points, oublié par la 0026
20260804123500_budget.sql                  module budget : comptes, écritures, récurrents, conversion
20260804123600_budget_envelope_fix.sql     correctif : l'enfant ne pouvait pas ouvrir sa tirelire
```

Règle : une migration par sujet, jamais de modification d'un fichier déjà appliqué, un `down` documenté en commentaire. Les deux correctifs 0017 et 0018 illustrent la règle : les défauts trouvés par les tests ont donné lieu à des migrations correctives et non à une réécriture des fichiers déjà poussés.

**Tests de base de données** (`node scripts/sql.mjs --file <fichier>`) :

| Fichier | Couvre |
|---|---|
| `tests/db/rotation.sql` | rotation nue, pass, substitution, dettes, remboursement, équité de charge |
| `tests/db/points.sql` | déclaration, refus de validation par un enfant, validation parent, points et prime, grand livre, consommation du pass |
| `tests/db/effets.sql` | report, jeton d'échange, immunité : 17 contrôles, autant sur les débits que sur les **non-débits** |
| `tests/db/cagnottes.sql` | contribution, objectif atteint, cagnotte honorée, annulation avec remboursement, vue de calibrage : 15 contrôles |
| `tests/db/encheres.sql` | mise plancher, surenchère, solde qui fond entre la mise et la clôture, points brûlés : 13 contrôles |
| `tests/db/budget.sql` | cloisonnement enfant, trois verrous de la conversion, avance et âge, récurrents : 30 contrôles |
| `tests/db/rgpd.sql` | export réservé au propriétaire, suppression en cascade, photos mises en file, foyer voisin intact : 12 contrôles |
| `tests/db/purge.sql` | mise en file des photos expirées |
| `tests/db/cleanup.sql` | purge des jeux de test |
| `tests/e2e/parcours.mjs` | parcours applicatif complet avec de vraies sessions : 29 contrôles |
| `tests/e2e/push.mjs` | déchiffrement réel du message poussé, signature VAPID vérifiée : 12 contrôles |
| `tests/e2e/accent.mjs` | contraste WCAG de l'accent paramétrable, 366 teintes × 2 thèmes |
| `tests/e2e/http.mjs` | rendu des pages publiques et garde des routes protégées : 14 contrôles |

Les tests SQL simulent de vrais jetons en posant `request.jwt.claims`, exactement comme le fait PostgREST. Le parcours `parcours.mjs` va plus loin : il utilise de véritables sessions Supabase et exerce autant ce qui doit réussir que **ce qui doit échouer** — un enfant qui tente de valider, de s'attribuer des points, de créer une tâche, de lire le grand livre d'un autre, ou un foyer qui tente de voir les données d'un autre.

**Trois défauts trouvés par ces tests, non détectables à la relecture :**

- `tests/db/rotation.sql` a mesuré une répartition de 4 / 2 / 3 au lieu de 3 / 3 / 3 alors même que le registre était correctement soldé (migrations 0017 et 0018).
- `tests/e2e/parcours.mjs` a révélé que `purchase_reward`, `decide_purchase` et `respond_swap` échouaient toutes avec *« column status is of type purchase_status but expression is of type text »* : un `case when … then 'pending' else 'approved' end` produit du `text`, le contexte de la colonne ne traversant pas le CASE. **La boutique était intégralement inopérante**, et aucun test SQL ne pouvait le montrer puisque ces chemins n'étaient exercés que depuis l'application (migration 0026).
- `tests/db/effets.sql` a montré que la migration 0028, en reprenant `respond_swap` pour y brancher le débit du jeton d'échange, était repartie du texte de la 0016 et avait **effacé le correctif de la 0026** qu'elle ne pouvait pas voir. D'où la règle du §12 : reprendre une fonction, c'est repartir de sa dernière définition appliquée (migration 0029).

---

## 13. Séquencement

État au 4 août 2026 : **lots 0 à 6 livrés et testés.** Base de données complète (schéma, RLS, moteur, RPC, jobs, Storage, amorçage) ; application Next.js branchée dessus, avec authentification parent et enfant, écran du jour, calendrier, boutique, espace personnel, espace parent, pages publiques et tarifs. Build de production vert, 29 contrôles de parcours et 14 contrôles HTTP au vert.

**Lot 7 livré le 5 août 2026** : notifications push complètes (§3.9), service worker, page hors ligne, réglage par appareil dans `/moi`, cron de rattrapage. Le mode hors ligne s'arrête volontairement à une page d'attente : mettre en cache les tâches d'un enfant, c'est les laisser lisibles à qui prend le téléphone après lui, et l'appareil est souvent partagé dans une fratrie. Le cache est de toute façon vidé à l'arrivée sur `/connexion`.

**Module budget livré le 5 août 2026** (§14). Restent : passe de finition et accessibilité (lot 8), et la marque (lot 9).

| Lot | Contenu | Sortie attendue |
|---|---|---|
| 0 | Dépôt, CI, Supabase, migrations 0001-0004, design tokens | Squelette déployé |
| 1 | Auth parents, création de famille, création de membres, PIN, appairage | Une vraie famille peut se connecter |
| 2 | Tâches, assignation, moteur de récurrence, occurrences, vue Aujourd'hui | Les corvées apparaissent toutes seules |
| 3 | Déclaration, file de validation, points, historique, séries | La boucle complète fonctionne |
| 4 | Rotation, registre d'équité, absences, prévisualisation des tours | La fonctionnalité signature |
| 5 | Boutique, achats, approbation, effets in-app dont le pass | L'économie tourne |
| 6 | Calendrier, événements, export ICS | Charge mentale traitée |
| 7 | Notifications, Web Push, digest quotidien, mode hors ligne | Rétention |
| 8 | Passe de design, animations, accessibilité, tests E2E | Qualité de finition |
| 9 | Marque : nom déposé, logo, capture produit, page publique, vidéo | Lancement |
| V2 | Budget familial | Second module |

Le lot 4 avant le lot 5 : le pass boutique n'a aucun sens sans le registre d'équité.

---

## 14. Module budget — **livré le 5 août 2026** (migrations 0035 et 0036)

Ce chapitre décrivait une réserve. Il décrit maintenant du code en place : tables, RLS, RPC, vue des soldes, écrans parent et enfant, report automatique des récurrents, et le pont points → euros. Schéma effectif ci-dessous, à quelques colonnes près de l'esquisse d'origine.

**Trois principes, tous testés (`tests/db/budget.sql`, 30 contrôles) :**

1. **Un enfant ne voit pas le budget du foyer.** Ni les comptes, ni les catégories, ni les écritures. Une seule exception : sa propre tirelire et les lignes qui la concernent. Le salaire des parents et le découvert ne regardent pas un enfant de neuf ans.
2. **Centimes entiers de bout en bout** (`bigint` en base, `src/lib/domain/argent.ts` côté application). Aucun montant ne devient un flottant, même le temps d'un affichage.
3. **La conversion points → euros est une seule transaction Postgres.** Un débit de points sans crédit de tirelire, ou l'inverse, serait de l'argent créé ou détruit.

**Écritures.** `budget_transactions` est en écriture révoquée pour `authenticated`, comme `point_transactions` : tout passe par `record_budget_transaction`, `transfer_between_accounts` ou `convert_points_to_currency`. Comptes, catégories et récurrents portent en revanche une policy d'écriture réservée aux parents — ce sont des réglages, pas un grand livre.

**Conversion.** Trois verrous, dans cet ordre : le foyer doit l'avoir activée (`allow_points_to_currency`, faux par défaut), le plafond mensuel par enfant doit être respecté (`monthly_conversion_cap_points`, **zéro par défaut** — activer et fixer combien sont deux décisions distinctes, la seconde est celle qui coûte de l'argent), et le solde doit suffire. Le montant doit être un multiple du taux : l'arithmétique est entière, le reste demeure en points plutôt que de disparaître à l'arrondi. Une écriture née d'une conversion **ne s'efface pas** : la défaire rendrait les points et ouvrirait la porte au blanchiment (convertir, annuler, reconvertir).

**Récurrents.** `auto_post` est faux par défaut : une écriture qui apparaît sans que personne ne l'ait décidée fait douter du solde affiché. Les autres sont présentées « à confirmer » sur l'écran du parent. Le job `kynn-post-recurrings` rattrape échéance par échéance, borné à vingt-quatre, et ne double jamais une ligne.

```sql
create type budget_account_type  as enum ('checking','savings','cash','child_envelope');
create type budget_category_kind as enum ('income','fixed_expense','variable_expense','saving');

create table budget_accounts (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references families on delete cascade,
  name text not null,
  type budget_account_type not null,
  owner_profile_id uuid references profiles,   -- renseigné pour une tirelire
  opening_balance_cents bigint not null default 0,
  is_active boolean not null default true,
  constraint budget_accounts_envelope_has_owner
    check ((type = 'child_envelope') = (owner_profile_id is not null))
);
-- Une seule tirelire par enfant : deux, et plus personne ne sait où est l'argent.
create unique index on budget_accounts (owner_profile_id) where type = 'child_envelope';

create table budget_categories (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references families on delete cascade,
  name text not null,
  kind text not null,                    -- income | fixed_expense | variable_expense | saving
  parent_id uuid references budget_categories
);

create table budget_transactions (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references families on delete cascade,
  account_id uuid not null references budget_accounts,
  category_id uuid references budget_categories,
  amount_cents bigint not null,          -- signé : négatif = dépense
  occurred_on date not null,
  label text not null,
  recurring_id uuid references budget_recurrings,
  -- Renseigné quand la ligne vient d'une conversion : elle pointe la
  -- transaction de points jumelle et rend la réconciliation possible.
  point_transaction_id uuid references point_transactions,
  created_by uuid references profiles,
  created_at timestamptz not null default now()
);

create table budget_recurrings (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references families on delete cascade,
  label text not null,
  amount_cents bigint not null,
  account_id uuid not null references budget_accounts,
  category_id uuid references budget_categories,
  freq recur_freq not null,
  interval_n smallint not null default 1,
  bymonthday smallint[],
  next_due_on date not null,
  auto_post boolean not null default false
);
```

L'enveloppe d'un enfant est un `budget_accounts` de type `child_envelope`. Son solde n'est jamais stocké : c'est le solde d'ouverture plus la somme des écritures, exposé par la vue `budget_account_balances` en `security_invoker`. Il peut être négatif — c'est le cas « avance consentie par les parents ». Vocabulaire imposé dans l'interface : **« avance »**, jamais « dette ».

La règle des douze ans est appliquée **dans la vue**, pas dans l'interface : `balance_cents` est borné à zéro pour un enfant de moins de douze ans qui lit son propre solde, tandis que `balance_cents_reel` reste disponible pour le parent et pour les calculs. La vue étant `security_invoker`, la même ligne rend un chiffre différent selon qui la lit — c'est exactement l'intention.

Hors périmètre, définitivement : agrégation bancaire (réglementée, payante), tableaux d'amortissement de prêts, catégorisation automatique.

---

## 15. Points laissés ouverts

1. **Marque Kynn.** Nom acté. Restent à faire, avant toute communication publique : recherche d'antériorité INPI (classes 9 et 42) et EUIPO, réservation de `kynn.app`, `kynn.fr` et `kynn.com` si disponible, et du domaine `members.kynn.app` qui sert aux identifiants techniques des comptes enfants (§2.2). Attention à la confusion phonétique avec l'anglais « kin » : c'est un atout mnémotechnique, mais cela peut rapprocher Kynn de marques existantes lors de l'examen d'antériorité.
2. **Modèle économique — proposition posée, à trancher.** Trois offres, avec pour argument central *un prix par foyer et non par membre*, puisque facturer au membre est exactement le mauvais modèle pour une famille de six : Découverte gratuite (1 parent, 2 enfants, 30 jours d'historique), Foyer à 4,90 €/mois ou 39 €/an (membres illimités, registre d'équité, budget, historique complet), et À vie à 129 € en paiement unique. La question ouverte est le placement du module budget : réservé au payant, ou offert pour servir d'argument d'entrée. Un module de paiement reste à choisir ; sans impact sur le schéma actuel.

3. **Couleur d'accent du foyer.** Implémentée en base (`family_settings.accent_hex`, migration 0022). Seule la teinte brute choisie est stockée ; l'accent clair, l'accent sombre, le fond teinté et la couleur du texte posé dessus sont dérivés à l'exécution en OKLCH, avec luminosité imposée et saturation bornée entre 0,055 et 0,145. Aucune couleur choisie ne peut donc rendre un bouton illisible, et la règle de l'accent unique tient toujours : une seule couleur dans toute l'application, simplement paramétrable.
3. **Nombre maximal de membres** par famille : à borner (12 ?) pour éviter des usages détournés en collectivité.
4. **Pénalités.** Le schéma les permet (`point_reason = 'penalty'`). À trancher : les exposer dans l'interface ou non. Mon avis : non en V1, le retrait de points crée plus de conflits qu'il n'en résout.
5. **Photos de preuve** activées par défaut ou non. Mon avis : désactivées par défaut, activables tâche par tâche.
6. **Familles recomposées et garde alternée.** Non traité en V1, chemin de migration documenté au §3.1.

7. **Confirmation d'adresse e-mail désactivée — un réglage à basculer avant le lancement.** `mailer_autoconfirm` est encore à `true` sur le projet, pour que l'inscription fonctionne de bout en bout sans dépendre du SMTP de démonstration de Supabase (limité à quelques envois par heure). Conséquence : n'importe qui peut créer un compte avec une adresse qu'il ne possède pas. Ce n'est pas acceptable en production.

   **Le code, lui, est prêt.** `signUp` regarde si Supabase a rendu une session : quand la confirmation est exigée, il n'y en a pas, et le parent est envoyé sur `/verifier-email` — écran d'attente avec renvoi du lien. La route `/auth/confirmation` échange le `token_hash` contre une session via `verifyOtp`, puis enchaîne sur `/bienvenue`. Les deux chemins coexistent, donc rien ne casse aujourd'hui.

   Il reste **deux gestes hors du dépôt** : configurer un vrai fournisseur SMTP, et repasser `mailer_autoconfirm` à `false`. Vérifier au passage que l'URL de redirection autorisée du projet couvre `/auth/confirmation`.

---

## 16. Environnement

Dépôt : `https://github.com/P4lbL0/Kynn.git`. Projet Supabase : `zoocetikwcmxyirgzlni`, région `eu-west-1`, Postgres 17.6.

Configuration locale dans `.env.local` (ignoré par git, modèle dans `.env.example`). Outils :

```bash
node scripts/check-env.mjs                     # complétude et accès Supabase
powershell -File scripts/with-env.ps1 supabase db push
node scripts/sql.mjs "select ..."              # requête ponctuelle
node scripts/sql.mjs --file tests/db/points.sql
```

Reste attendu : les exemples de code, pour caler le style avant d'écrire les premiers composants.
