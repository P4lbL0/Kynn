-- Kynn 0012 — journal d'audit.
--
-- Alimenté explicitement par les RPC, pas par des triggers génériques : on ne
-- journalise que les gestes qui peuvent être contestés dans une famille
-- (validation, ajustement de points, remise à zéro de PIN, annulation de dette).
-- Lisible par les parents uniquement.
--
-- Down : drop table public.audit_log;

create table public.audit_log (
  id        bigint generated always as identity primary key,
  family_id uuid not null references public.families on delete cascade,
  actor_id  uuid references public.profiles on delete set null,

  action      text not null check (length(action) between 1 and 60),
  target_type text check (length(target_type) <= 40),
  target_id   uuid,

  before jsonb,
  after  jsonb,

  created_at timestamptz not null default now()
);

create index audit_log_family_idx on public.audit_log (family_id, created_at desc);
create index audit_log_target_idx on public.audit_log (target_type, target_id) where target_id is not null;

-- Écriture réservée aux RPC SECURITY DEFINER.
create or replace function app.audit(
  p_family_id   uuid,
  p_action      text,
  p_target_type text default null,
  p_target_id   uuid default null,
  p_before      jsonb default null,
  p_after       jsonb default null
)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.audit_log (family_id, actor_id, action, target_type, target_id, before, after)
  values (p_family_id, auth.uid(), p_action, p_target_type, p_target_id, p_before, p_after);
$$;
