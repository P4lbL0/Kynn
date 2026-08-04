-- Kynn 0003 — familles, réglages, membres.
--
-- Un profil référence auth.users : parents (e-mail réel) comme enfants
-- (identifiant technique m-<uuid>@members.kynn.app, PIN à 6 chiffres).
-- Voir ARCHITECTURE.md §2.
--
-- Down : drop table public.profiles, public.family_settings, public.families;

create table public.families (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (length(btrim(name)) between 1 and 60),
  join_code   text not null unique default app.generate_join_code(),
  timezone    text not null default 'Europe/Paris',
  currency    char(3) not null default 'EUR',
  week_starts_on smallint not null default 1 check (week_starts_on between 0 and 6),

  -- Consentement parental au traitement des données des mineurs (RGPD art. 8).
  consent_given_at timestamptz,
  consent_given_by uuid,

  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table public.family_settings (
  family_id                uuid primary key references public.families on delete cascade,

  -- Enveloppe indicative de points distribuables par mois. Non bloquante :
  -- sert d'alerte dans l'admin pour éviter l'inflation. Voir ARCHITECTURE.md §6.
  monthly_point_budget     int not null default 400 check (monthly_point_budget >= 0),

  -- Prime versée au membre qui reprend l'occurrence d'un autre, en pourcentage
  -- des points de la tâche. Garantit qu'une substitution n'est jamais gratuite.
  substitution_bonus_pct   int not null default 25 check (substitution_bonus_pct between 0 and 200),

  -- Conversion points -> euros, désactivée par défaut. Dépend du module budget (V2).
  allow_points_to_currency boolean not null default false,
  points_per_currency_unit int not null default 100 check (points_per_currency_unit > 0),

  default_validator_mode   public.validator_mode not null default 'any_parent',

  -- Délai avant purge automatique des photos de preuve (minimisation RGPD).
  photo_retention_days     int not null default 30 check (photo_retention_days between 1 and 365),

  updated_at               timestamptz not null default now()
);

create table public.profiles (
  id           uuid primary key references auth.users on delete cascade,
  family_id    uuid not null references public.families on delete cascade,
  role         public.member_role not null,
  is_owner     boolean not null default false,

  first_name   text not null check (length(btrim(first_name)) between 1 and 40),
  birth_date   date check (birth_date > date '1900-01-01' and birth_date <= current_date),

  -- Identité visuelle par index de couleur : aucune photo de visage n'est stockée.
  color_index  smallint not null default 0 check (color_index between 0 and 11),
  sort_order   smallint not null default 0,

  is_active    boolean not null default true,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  deactivated_at timestamptz
);

create index profiles_family_active_idx on public.profiles (family_id, sort_order) where is_active;
create index profiles_family_role_idx   on public.profiles (family_id, role)       where is_active;

-- Un seul propriétaire par famille.
create unique index families_single_owner_idx on public.profiles (family_id) where is_owner;

create trigger families_touch        before update on public.families        for each row execute function app.touch_updated_at();
create trigger family_settings_touch before update on public.family_settings for each row execute function app.touch_updated_at();
create trigger profiles_touch        before update on public.profiles        for each row execute function app.touch_updated_at();

-- Toute famille possède exactement une ligne de réglages, créée automatiquement.
create or replace function app.create_default_family_settings()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.family_settings (family_id) values (new.id)
  on conflict (family_id) do nothing;
  return new;
end;
$$;

create trigger families_default_settings
  after insert on public.families
  for each row execute function app.create_default_family_settings();

-- Déclarée après profiles : la dépendance est circulaire à la création
-- (une famille existe avant son premier parent).
alter table public.families
  add constraint families_consent_given_by_fkey
  foreign key (consent_given_by) references public.profiles on delete set null;
