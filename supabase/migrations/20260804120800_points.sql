-- Kynn 0008 — économie de points.
--
-- Le solde n'est jamais stocké : il est la somme d'un journal en ajout seul.
-- Aucune policy d'écriture n'existe sur point_transactions (migration 0013) :
-- seules les RPC SECURITY DEFINER y écrivent. Un enfant ne peut pas se créditer.
-- Voir ARCHITECTURE.md §6.
--
-- Down : drop view public.profile_balances, public.pot_progress; drop table public.point_transactions, public.family_pots;

-- Cagnottes collectives : contrepoids à la compétition entre frères et sœurs,
-- et principal puits de points de l'économie.
create table public.family_pots (
  id          uuid primary key default gen_random_uuid(),
  family_id   uuid not null references public.families on delete cascade,
  name        text not null check (length(btrim(name)) between 1 and 60),
  goal_points int not null check (goal_points > 0),
  reward_text text check (length(reward_text) <= 300),
  achieved_at timestamptz,
  is_active   boolean not null default true,
  created_by  uuid references public.profiles on delete set null,
  created_at  timestamptz not null default now()
);

create index family_pots_active_idx on public.family_pots (family_id) where is_active;

create table public.point_transactions (
  id         uuid primary key default gen_random_uuid(),
  family_id  uuid not null references public.families on delete cascade,

  -- Exactement une cible : un membre, ou une cagnotte.
  profile_id uuid references public.profiles on delete cascade,
  pot_id     uuid references public.family_pots on delete cascade,

  delta      int not null check (delta <> 0),
  reason     public.point_reason not null,

  ref_type   text check (length(ref_type) <= 40),
  ref_id     uuid,
  note       text check (length(note) <= 300),

  created_by uuid references public.profiles on delete set null,
  created_at timestamptz not null default now(),

  constraint point_transactions_one_target check (num_nonnulls(profile_id, pot_id) = 1)
);

create index point_transactions_profile_idx on public.point_transactions (profile_id, created_at desc);
create index point_transactions_family_idx  on public.point_transactions (family_id, created_at desc);
create index point_transactions_pot_idx     on public.point_transactions (pot_id, created_at desc) where pot_id is not null;
create index point_transactions_ref_idx     on public.point_transactions (ref_type, ref_id) where ref_id is not null;

-- Soldes. security_invoker : la vue respecte les policies de l'appelant, donc
-- un enfant n'y voit que ce que ses policies sur point_transactions autorisent.
create view public.profile_balances
with (security_invoker = on)
as
select
  p.id        as profile_id,
  p.family_id,
  coalesce(sum(t.delta), 0)::int as balance,
  coalesce(sum(t.delta) filter (
    where t.delta > 0 and t.created_at >= date_trunc('month', now())
  ), 0)::int as earned_this_month,
  coalesce(sum(-t.delta) filter (
    where t.delta < 0 and t.created_at >= date_trunc('month', now())
  ), 0)::int as spent_this_month
from public.profiles p
left join public.point_transactions t on t.profile_id = p.id
group by p.id, p.family_id;

create view public.pot_progress
with (security_invoker = on)
as
select
  pot.id as pot_id,
  pot.family_id,
  pot.name,
  pot.goal_points,
  pot.reward_text,
  pot.achieved_at,
  coalesce(sum(t.delta), 0)::int as current_points,
  least(100, round(coalesce(sum(t.delta), 0)::numeric * 100 / pot.goal_points))::int as percent
from public.family_pots pot
left join public.point_transactions t on t.pot_id = pot.id
where pot.is_active
group by pot.id, pot.family_id, pot.name, pot.goal_points, pot.reward_text, pot.achieved_at;
