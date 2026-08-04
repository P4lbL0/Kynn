-- Kynn 0007 — rotation et registre d'équité.
--
-- Fonctionnalité signature du produit. Toute occurrence déplacée d'un membre à
-- un autre écrit ici une dette, remboursée automatiquement au tour suivant, et
-- le remplaçant touche une prime. Une récompense ne peut jamais devenir une
-- punition pour quelqu'un d'autre. Voir ARCHITECTURE.md §3.4.
--
-- Down : drop view public.rotation_debts; drop table public.rotation_ledger, public.member_absences, public.rotation_state;

create table public.rotation_state (
  task_id    uuid primary key references public.tasks on delete cascade,
  cursor_pos smallint not null default 0 check (cursor_pos >= 0),
  updated_at timestamptz not null default now()
);

create trigger rotation_state_touch before update on public.rotation_state
  for each row execute function app.touch_updated_at();

create table public.rotation_ledger (
  id            uuid primary key default gen_random_uuid(),
  family_id     uuid not null references public.families on delete cascade,
  task_id       uuid not null references public.tasks on delete cascade,
  occurrence_id uuid references public.task_occurrences on delete set null,

  from_profile uuid not null references public.profiles on delete cascade,  -- devait faire
  to_profile   uuid not null references public.profiles on delete cascade,  -- a repris

  reason     public.substitution_reason not null,
  debt_delta smallint not null default 1 check (debt_delta > 0),

  settled_at    timestamptz,
  settled_by_occurrence uuid references public.task_occurrences on delete set null,
  created_at    timestamptz not null default now(),

  constraint rotation_ledger_distinct_parties check (from_profile <> to_profile)
);

create index rotation_ledger_open_idx on public.rotation_ledger (task_id, from_profile)
  where settled_at is null;
create index rotation_ledger_family_idx on public.rotation_ledger (family_id, created_at desc);

-- Dettes de tours en cours, par tâche et par paire de membres.
create view public.rotation_debts
with (security_invoker = on)
as
select
  family_id,
  task_id,
  from_profile as debtor,
  to_profile   as creditor,
  sum(debt_delta)::int as tours_dus
from public.rotation_ledger
where settled_at is null
group by family_id, task_id, from_profile, to_profile
having sum(debt_delta) > 0;

-- Absences : vacances, garde, hospitalisation. Le moteur de génération saute le
-- membre absent et écrit la substitution au registre, exactement comme un pass.
create table public.member_absences (
  id         uuid primary key default gen_random_uuid(),
  family_id  uuid not null references public.families on delete cascade,
  profile_id uuid not null references public.profiles on delete cascade,
  starts_on  date not null,
  ends_on    date not null,
  reason     text check (length(reason) <= 200),
  created_by uuid references public.profiles on delete set null,
  created_at timestamptz not null default now(),
  constraint member_absences_range check (ends_on >= starts_on)
);

create index member_absences_lookup_idx on public.member_absences (profile_id, starts_on, ends_on);
