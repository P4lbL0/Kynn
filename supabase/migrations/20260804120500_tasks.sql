-- Kynn 0005 — définitions de tâches.
--
-- La récurrence n'utilise pas RRULE : pg_rrule n'existe pas sur Supabase et la
-- génération doit rester dans la même transaction que la rotation. On stocke un
-- sous-ensemble en colonnes structurées, suffisant pour les corvées domestiques.
-- Voir ARCHITECTURE.md §4.
--
-- Down : drop table public.task_assignees, public.tasks, public.task_categories;

create table public.task_categories (
  id         uuid primary key default gen_random_uuid(),
  family_id  uuid not null references public.families on delete cascade,
  name       text not null check (length(btrim(name)) between 1 and 40),
  sort_order smallint not null default 0,
  created_at timestamptz not null default now(),
  unique (family_id, name)
);

create table public.tasks (
  id          uuid primary key default gen_random_uuid(),
  family_id   uuid not null references public.families on delete cascade,
  created_by  uuid not null references public.profiles,
  category_id uuid references public.task_categories on delete set null,

  title       text not null check (length(btrim(title)) between 1 and 120),
  description text check (length(description) <= 2000),

  type            public.task_type not null,
  assignment_mode public.assignment_mode not null,

  points              int not null default 0 check (points between 0 and 1000),
  requires_photo      boolean not null default false,
  requires_validation boolean not null default true,
  validator_mode      public.validator_mode not null default 'any_parent',

  -- Récurrence
  freq       public.recur_freq,
  interval_n smallint not null default 1 check (interval_n between 1 and 12),
  byweekday  smallint[],   -- 0 = lundi .. 6 = dimanche
  bymonthday smallint[],   -- 1..31, un 31 est rabattu sur le dernier jour du mois
  dtstart    date not null default current_date,
  until      date,

  due_time    time,
  grace_hours smallint not null default 6 check (grace_hours between 0 and 72),

  is_active   boolean not null default true,
  archived_at timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),

  constraint tasks_recurring_needs_freq
    check (type = 'one_off' or freq is not null),
  constraint tasks_until_after_start
    check (until is null or until >= dtstart),
  constraint tasks_byweekday_valid
    check (byweekday is null or (
      array_length(byweekday, 1) between 1 and 7
      and byweekday <@ array[0,1,2,3,4,5,6]::smallint[]
    )),
  constraint tasks_bymonthday_valid
    check (bymonthday is null or (
      array_length(bymonthday, 1) between 1 and 31
      and 0 < all(bymonthday) and 32 > all(bymonthday)
    )),
  -- Une récurrence hebdomadaire sans jour ciblé n'a pas de sens.
  constraint tasks_weekly_needs_days
    check (freq is distinct from 'weekly' or byweekday is not null),
  constraint tasks_monthly_needs_days
    check (freq is distinct from 'monthly' or bymonthday is not null)
);

create index tasks_family_active_idx on public.tasks (family_id) where is_active;
create index tasks_generation_idx    on public.tasks (family_id, is_active, dtstart)
  where is_active and archived_at is null;

create trigger tasks_touch before update on public.tasks
  for each row execute function app.touch_updated_at();

-- Membres concernés. Pour assignment_mode = 'rotation', `position` définit
-- l'ordre du tour ; le curseur vit dans rotation_state (migration 0007).
create table public.task_assignees (
  task_id    uuid not null references public.tasks on delete cascade,
  profile_id uuid not null references public.profiles on delete cascade,
  position   smallint not null check (position >= 0),
  is_active  boolean not null default true,
  primary key (task_id, profile_id)
);

-- Deferrable : réordonner une rotation implique des positions temporairement
-- en collision pendant la transaction.
alter table public.task_assignees
  add constraint task_assignees_position_unique unique (task_id, position)
  deferrable initially deferred;

create index task_assignees_profile_idx on public.task_assignees (profile_id) where is_active;
