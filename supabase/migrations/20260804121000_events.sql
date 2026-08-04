-- Kynn 0010 — calendrier et événements.
--
-- Les rendez-vous médicaux sont des données de santé : visibilité restreinte par
-- défaut aux participants et aux parents, et pas d'indexation plein texte.
-- Voir ARCHITECTURE.md §3.8 et §11.
--
-- Down : drop table public.event_participants, public.events;

create table public.events (
  id        uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families on delete cascade,

  title       text not null check (length(btrim(title)) between 1 and 120),
  description text check (length(description) <= 2000),
  kind        public.event_kind not null default 'other',
  location    text check (length(location) <= 200),

  starts_at timestamptz not null,
  ends_at   timestamptz,
  all_day   boolean not null default false,

  visibility public.event_visibility not null default 'family',

  -- Minutes avant le début. Par défaut : la veille, puis une heure avant.
  reminders_min int[] not null default '{1440,60}',

  created_by uuid not null references public.profiles,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint events_range check (ends_at is null or ends_at >= starts_at)
);

create index events_family_start_idx on public.events (family_id, starts_at);

create trigger events_touch before update on public.events
  for each row execute function app.touch_updated_at();

-- Un événement médical est restreint par défaut, sans que le parent ait à y penser.
create or replace function app.default_medical_visibility()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.kind = 'medical' and new.visibility = 'family' then
    new.visibility := 'participants_only';
  end if;
  return new;
end;
$$;

create trigger events_medical_visibility
  before insert on public.events
  for each row execute function app.default_medical_visibility();

create table public.event_participants (
  event_id   uuid not null references public.events on delete cascade,
  profile_id uuid not null references public.profiles on delete cascade,
  primary key (event_id, profile_id)
);

create index event_participants_profile_idx on public.event_participants (profile_id);
