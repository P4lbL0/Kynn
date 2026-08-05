-- Kynn 0031 — calibrage des récompenses et fin de vie des cagnottes.
--
-- Deux manques du §6 étaient encore ouverts côté base.
--
-- 1. Le taux de gain réel (§6a) n'était calculable nulle part. Sans lui, un
--    parent fixe un prix au hasard : la vue `earning_rate` permet d'afficher
--    « au rythme actuel, Léa mettra 11 jours à se l'offrir » au moment où il
--    saisit le coût. Un parent qui lit « 4 mois » corrige tout seul, ce qui vaut
--    mieux qu'une contrainte qui l'empêcherait.
--
-- 2. Rien ne se passait quand une cagnotte atteignait son objectif, et rien ne
--    permettait de l'abandonner. Les deux fins sont désormais explicites :
--    `fulfil_pot` quand la famille a eu sa récompense, `cancel_pot` sinon —
--    et l'annulation **rembourse** chaque contributeur. Des points versés à une
--    cagnotte qu'un parent abandonne sans les rendre, c'est la garantie que
--    plus personne ne versera jamais.
--
-- La création et la modification d'une récompense ou d'une cagnotte ne passent
-- pas par une RPC : `rewards` et `family_pots` portent déjà une policy d'écriture
-- réservée aux parents, exactement comme `tasks`. Seules les fonctions ci-dessous
-- touchent au grand livre, qui est en écriture révoquée.
--
-- Down :
--   drop function public.fulfil_pot(uuid), public.cancel_pot(uuid);
--   alter table public.family_pots drop column fulfilled_at, drop column fulfilled_by;
--   drop view public.earning_rate;

-- -----------------------------------------------------------------------------
-- Taux de gain sur 28 jours glissants
--
-- security_invoker impératif : sans lui la vue s'exécuterait avec les droits de
-- son propriétaire et court-circuiterait la RLS, donc le cloisonnement entre
-- foyers. Les trois vues existantes suivent la même règle.
--
-- Le départ se fait des profils et non des occurrences : un enfant qui n'a
-- encore rien validé doit apparaître avec un taux nul, pas disparaître.
-- -----------------------------------------------------------------------------
create view public.earning_rate
with (security_invoker = on)
as
select
  p.id        as profile_id,
  p.family_id,
  coalesce(sum(o.points_awarded), 0)::int as points_28d,
  round(coalesce(sum(o.points_awarded), 0)::numeric / 28, 2) as points_per_day
from public.profiles p
left join public.task_occurrences o
       on o.assignee_id = p.id
      and o.status = 'validated'
      and o.validated_at >= now() - interval '28 days'
where p.is_active
group by p.id, p.family_id;

comment on view public.earning_rate is
  'Points réellement validés sur 28 jours glissants, par membre. Sert à estimer le délai d''obtention d''une récompense.';


-- -----------------------------------------------------------------------------
-- Fin de vie d'une cagnotte
-- -----------------------------------------------------------------------------
alter table public.family_pots
  add column fulfilled_at timestamptz,
  add column fulfilled_by uuid references public.profiles on delete set null;

comment on column public.family_pots.fulfilled_at is
  'Horodate le moment où un parent déclare la récompense collective honorée.';

-- Objectif atteint et récompense honorée : la cagnotte sort de la boutique en
-- gardant sa trace. Les points versés ne reviennent pas — ils ont été dépensés,
-- c'est le principe même du puits de points du §6c.
create or replace function public.fulfil_pot(p_pot_id uuid)
returns public.family_pots
language plpgsql
security definer
set search_path = ''
as $$
declare
  pot public.family_pots%rowtype;
begin
  if not app.is_parent() then
    raise exception 'Seul un parent peut clore une cagnotte' using errcode = '42501';
  end if;

  select * into pot from public.family_pots
   where id = p_pot_id and family_id = app.current_family_id()
     for update;
  if not found then
    raise exception 'Cagnotte introuvable' using errcode = 'P0002';
  end if;
  if pot.fulfilled_at is not null then
    raise exception 'Cagnotte déjà honorée' using errcode = 'P0001';
  end if;
  if pot.achieved_at is null then
    raise exception 'L''objectif n''est pas encore atteint' using errcode = 'P0001';
  end if;

  update public.family_pots
     set fulfilled_at = now(), fulfilled_by = auth.uid(), is_active = false
   where id = pot.id
  returning * into pot;

  -- Toute la famille est prévenue, enfants compris : c'est une réussite
  -- collective, elle n'a pas à être annoncée seulement aux parents.
  perform app.notify(pot.family_id, p.id, 'pot.fulfilled',
                     'Cagnotte honorée',
                     pot.name || coalesce(' — ' || pot.reward_text, ''), '/boutique')
  from public.profiles p
  where p.family_id = pot.family_id and p.is_active;

  perform app.audit(pot.family_id, 'pot.fulfilled', 'family_pot', pot.id, null,
                    jsonb_build_object('name', pot.name, 'goal', pot.goal_points));

  return pot;
end;
$$;

-- Abandon : chaque contributeur récupère l'intégralité de ce qu'il a versé.
create or replace function public.cancel_pot(p_pot_id uuid)
returns public.family_pots
language plpgsql
security definer
set search_path = ''
as $$
declare
  pot public.family_pots%rowtype;
  don record;
  total int := 0;
begin
  if not app.is_parent() then
    raise exception 'Seul un parent peut annuler une cagnotte' using errcode = '42501';
  end if;

  select * into pot from public.family_pots
   where id = p_pot_id and family_id = app.current_family_id()
     for update;
  if not found then
    raise exception 'Cagnotte introuvable' using errcode = 'P0002';
  end if;
  if pot.fulfilled_at is not null then
    raise exception 'Cagnotte déjà honorée, elle ne peut plus être annulée' using errcode = 'P0001';
  end if;
  if not pot.is_active then
    raise exception 'Cagnotte déjà close' using errcode = 'P0001';
  end if;

  -- Les débits des contributeurs ne portent pas pot_id — la contrainte
  -- point_transactions_one_target l'interdit — mais ils référencent la cagnotte
  -- par ref_type / ref_id. C'est par là qu'on les retrouve.
  for don in
    select t.profile_id, sum(-t.delta)::int as verse
    from public.point_transactions t
    where t.ref_type = 'family_pot'
      and t.ref_id = pot.id
      and t.profile_id is not null
      and t.reason = 'pot_contribution'
      and t.delta < 0
    group by t.profile_id
    having sum(-t.delta) > 0
  loop
    perform app.award_points(pot.family_id, don.profile_id, don.verse, 'pot_refund',
                             'family_pot', pot.id, 'Cagnotte annulée : ' || pot.name);
    perform app.notify(pot.family_id, don.profile_id, 'pot.cancelled',
                       'Cagnotte annulée',
                       pot.name || ' — ' || don.verse::text || ' points vous sont rendus', '/moi');
    total := total + don.verse;
  end loop;

  -- La contrepartie côté cagnotte est annulée elle aussi, sans quoi le grand
  -- livre du foyer garderait des points versés à une cagnotte qui n'existe plus.
  if total > 0 then
    insert into public.point_transactions
      (family_id, pot_id, delta, reason, ref_type, ref_id, note, created_by)
    values (pot.family_id, pot.id, -total, 'pot_refund', 'family_pot', pot.id,
            'Annulation : ' || pot.name, auth.uid());
  end if;

  update public.family_pots
     set is_active = false, achieved_at = null
   where id = pot.id
  returning * into pot;

  perform app.audit(pot.family_id, 'pot.cancelled', 'family_pot', pot.id, null,
                    jsonb_build_object('name', pot.name, 'rembourse', total));

  return pot;
end;
$$;

grant execute on function public.fulfil_pot(uuid) to authenticated;
grant execute on function public.cancel_pot(uuid) to authenticated;
