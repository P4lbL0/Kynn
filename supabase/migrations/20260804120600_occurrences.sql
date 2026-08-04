-- Kynn 0006 — occurrences de tâches.
--
-- Une occurrence est une instance datée et assignée. Les tâches collectives sont
-- éclatées à la génération (une occurrence par membre, group_key commun) afin de
-- réutiliser une seule machine à états. Voir ARCHITECTURE.md §3.3 et §5.
--
-- Down : drop table public.task_occurrences;

create table public.task_occurrences (
  id        uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families on delete cascade,
  task_id   uuid not null references public.tasks on delete cascade,

  -- Regroupe à l'affichage les occurrences issues d'un même éclatement collectif.
  group_key uuid,

  scheduled_for date not null,
  due_at        timestamptz,

  assignee_id          uuid references public.profiles on delete set null,
  original_assignee_id uuid references public.profiles on delete set null,

  status public.occurrence_status not null default 'pending',

  claimed_by       uuid references public.profiles on delete set null,
  completed_at     timestamptz,
  completed_by     uuid references public.profiles on delete set null,
  validated_at     timestamptz,
  validated_by     uuid references public.profiles on delete set null,
  quality          public.occurrence_quality,
  rejection_reason text check (length(rejection_reason) <= 500),

  points_awarded int check (points_awarded >= 0),

  photo_path       text,
  photo_expires_on date,

  created_at timestamptz not null default now(),

  constraint occurrences_validated_has_points
    check (status <> 'validated' or points_awarded is not null),
  constraint occurrences_done_has_timestamp
    check (status not in ('done', 'validated') or completed_at is not null)
);

-- Idempotence de la génération : rejouer generate_occurrences ne crée pas de doublon.
-- coalesce car assignee_id est nul pour les tâches ouvertes (premier arrivé).
create unique index task_occurrences_dedupe_idx
  on public.task_occurrences (
    task_id,
    scheduled_for,
    coalesce(assignee_id, '00000000-0000-0000-0000-000000000000'::uuid)
  );

create index task_occurrences_family_date_idx on public.task_occurrences (family_id, scheduled_for);
create index task_occurrences_open_idx        on public.task_occurrences (assignee_id, status)
  where status in ('pending', 'claimed', 'done');
-- File de validation du parent : c'est la requête la plus fréquente de l'app.
create index task_occurrences_review_idx on public.task_occurrences (family_id, completed_at)
  where status = 'done';
create index task_occurrences_group_idx on public.task_occurrences (group_key) where group_key is not null;
create index task_occurrences_photo_purge_idx on public.task_occurrences (photo_expires_on)
  where photo_path is not null;

-- Séries d'habitudes. Mises à jour uniquement par la RPC de validation.
create table public.habit_streaks (
  profile_id  uuid not null references public.profiles on delete cascade,
  task_id     uuid not null references public.tasks on delete cascade,
  current_len int not null default 0 check (current_len >= 0),
  best_len    int not null default 0 check (best_len >= 0),
  last_date   date,
  updated_at  timestamptz not null default now(),
  primary key (profile_id, task_id)
);

create trigger habit_streaks_touch before update on public.habit_streaks
  for each row execute function app.touch_updated_at();
