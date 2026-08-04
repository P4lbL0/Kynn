-- Kynn 0014 — moteur de récurrence et de rotation.
--
-- Génération idempotente : rejouer generate_occurrences ne crée jamais de doublon
-- (index task_occurrences_dedupe_idx). La rotation, les pass, les absences et le
-- remboursement des dettes sont décidés ici, dans une seule transaction.
-- Voir ARCHITECTURE.md §4.
--
-- Down : drop function app.expire_overdue(), app.generate_all(), app.generate_occurrences(uuid,int), app.occurrence_dates(...);

-- -----------------------------------------------------------------------------
-- Dates d'occurrence d'une définition de tâche, sur une fenêtre donnée.
-- Sous-ensemble de RRULE : quotidien, hebdomadaire avec masque de jours,
-- mensuel avec jours du mois (un 31 est rabattu sur le dernier jour du mois).
-- -----------------------------------------------------------------------------
create or replace function app.occurrence_dates(
  p_freq       public.recur_freq,
  p_interval   smallint,
  p_byweekday  smallint[],
  p_bymonthday smallint[],
  p_dtstart    date,
  p_until      date,
  p_from       date,
  p_to         date
)
returns setof date
language sql
immutable
set search_path = ''
as $$
  select g.d::date
  from generate_series(
         greatest(p_from, p_dtstart)::timestamp,
         least(p_to, coalesce(p_until, p_to))::timestamp,
         interval '1 day'
       ) as g(d)
  where
    case
      when p_freq is null then g.d::date = p_dtstart

      when p_freq = 'daily' then
        ((g.d::date - p_dtstart) % p_interval) = 0

      when p_freq = 'weekly' then
        (extract(isodow from g.d)::smallint - 1) = any(p_byweekday)
        and (((g.d::date - date_trunc('week', p_dtstart::timestamp)::date) / 7) % p_interval) = 0

      when p_freq = 'monthly' then
        ((extract(year from g.d)::int * 12 + extract(month from g.d)::int)
         - (extract(year from p_dtstart)::int * 12 + extract(month from p_dtstart)::int)
        ) % p_interval = 0
        and (
          extract(day from g.d)::smallint = any(p_bymonthday)
          or (
            -- dernier jour du mois : absorbe les 29, 30, 31 des mois plus courts
            g.d::date = (date_trunc('month', g.d) + interval '1 month' - interval '1 day')::date
            and exists (select 1 from unnest(p_bymonthday) x where x > extract(day from g.d)::int)
          )
        )

      else false
    end;
$$;


-- -----------------------------------------------------------------------------
-- Génération des occurrences d'une tâche sur un horizon glissant.
-- Retourne le nombre d'occurrences créées.
-- -----------------------------------------------------------------------------
create or replace function app.generate_occurrences(
  p_task_id       uuid,
  p_horizon_days  int default 21
)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  t        public.tasks%rowtype;
  fam      public.families%rowtype;
  members  uuid[];
  n        int;
  cur      int;
  d        date;
  due      timestamptz;
  gk       uuid;
  created  int := 0;
  occ_id   uuid;
  target   uuid;
  skipped  uuid;
  tries    int;
  eff_id   uuid;
  eff_rem  int;
  debt_id  uuid;
  debtor   uuid;
  m        uuid;
begin
  select * into t from public.tasks where id = p_task_id;
  if not found or not t.is_active or t.archived_at is not null then
    return 0;
  end if;

  -- Appel depuis le client : réservé aux parents de la famille concernée.
  -- Appel depuis pg_cron ou une Edge Function : auth.uid() est nul.
  if auth.uid() is not null then
    if t.family_id <> app.current_family_id() or not app.is_parent() then
      raise exception 'Non autorisé' using errcode = '42501';
    end if;
  end if;

  select * into fam from public.families where id = t.family_id;

  -- Liste ordonnée des membres concernés.
  select array_agg(x.profile_id order by x.position)
    into members
  from (
    select ta.profile_id, ta.position
    from public.task_assignees ta
    join public.profiles p on p.id = ta.profile_id and p.is_active
    where ta.task_id = t.id and ta.is_active
  ) x;

  -- Une tâche « toute la famille » sans liste explicite vise tous les membres actifs.
  if t.assignment_mode = 'all_members' and (members is null or cardinality(members) = 0) then
    select array_agg(p.id order by p.sort_order, p.created_at)
      into members
    from public.profiles p
    where p.family_id = t.family_id and p.is_active;
  end if;

  n := coalesce(cardinality(members), 0);

  if t.assignment_mode in ('fixed', 'rotation', 'all_members') and n = 0 then
    return 0;  -- rien à assigner
  end if;

  if t.assignment_mode = 'rotation' then
    insert into public.rotation_state (task_id) values (t.id) on conflict (task_id) do nothing;
    select rs.cursor_pos into cur from public.rotation_state rs where rs.task_id = t.id for update;
  end if;

  for d in
    select * from app.occurrence_dates(
      t.freq, t.interval_n, t.byweekday, t.bymonthday, t.dtstart, t.until,
      current_date, (current_date + p_horizon_days)::date
    )
  loop
    due := case
             when t.due_time is null
               then ((d + 1)::timestamp at time zone fam.timezone)
             else ((d + t.due_time)::timestamp at time zone fam.timezone)
           end;

    if t.assignment_mode = 'open' then
      occ_id := null;
      insert into public.task_occurrences (family_id, task_id, scheduled_for, due_at, assignee_id)
      values (t.family_id, t.id, d, due, null)
      on conflict do nothing
      returning id into occ_id;
      if occ_id is not null then created := created + 1; end if;

    elsif t.assignment_mode in ('fixed', 'all_members') then
      -- Éclatement : une occurrence par membre, regroupées par group_key.
      gk := case when n > 1 then gen_random_uuid() else null end;
      foreach m in array members loop
        occ_id := null;
        insert into public.task_occurrences (family_id, task_id, group_key, scheduled_for, due_at, assignee_id)
        values (t.family_id, t.id, gk, d, due, m)
        on conflict do nothing
        returning id into occ_id;
        if occ_id is not null then created := created + 1; end if;
      end loop;

    else  -- rotation
      target  := members[(cur % n) + 1];
      skipped := null;
      debt_id := null;
      debtor  := null;

      -- 1. Remboursement : si le membre du tour est créancier, son débiteur prend
      --    sa place. La dette se solde sans intervention parentale.
      select rl.id, rl.from_profile
        into debt_id, debtor
      from public.rotation_ledger rl
      join public.profiles p on p.id = rl.from_profile and p.is_active
      where rl.task_id = t.id
        and rl.to_profile = target
        and rl.settled_at is null
        and not exists (
          select 1 from public.member_absences ab
          where ab.profile_id = rl.from_profile and d between ab.starts_on and ab.ends_on
        )
      order by rl.created_at
      limit 1;

      if debt_id is not null then
        target := debtor;
      else
        -- 2. Pass de corvée ou absence : on saute et on écrit la substitution.
        tries := 0;
        while tries < n loop
          exit when not (
            exists (
              select 1 from public.active_effects ae
              where ae.profile_id = target
                and ae.type = 'chore_pass'
                and ae.consumed_at is null
                and coalesce(ae.remaining, 0) > 0
                and (ae.expires_at is null or ae.expires_at > now())
                and (ae.config ->> 'task_id' is null or (ae.config ->> 'task_id')::uuid = t.id)
            )
            or exists (
              select 1 from public.member_absences ab
              where ab.profile_id = target and d between ab.starts_on and ab.ends_on
            )
          );

          if skipped is null then skipped := target; end if;
          cur    := cur + 1;
          target := members[(cur % n) + 1];
          tries  := tries + 1;
        end loop;

        -- Toute la fratrie est indisponible : on laisse le tour au membre initial.
        if tries >= n then
          target  := coalesce(skipped, target);
          skipped := null;
        end if;
      end if;

      occ_id := null;
      insert into public.task_occurrences (
        family_id, task_id, scheduled_for, due_at, assignee_id, original_assignee_id
      )
      values (
        t.family_id, t.id, d, due, target,
        case when skipped is distinct from null and skipped <> target then skipped else null end
      )
      on conflict do nothing
      returning id into occ_id;

      if occ_id is not null then
        created := created + 1;

        -- Remboursement effectif : la dette est soldée par cette occurrence.
        if debt_id is not null then
          update public.rotation_ledger
             set settled_at = now(), settled_by_occurrence = occ_id
           where id = debt_id;
        end if;

        -- Substitution : dette au registre, et prime versée au remplaçant lors
        -- de la validation (calculée depuis original_assignee_id).
        if skipped is not null and skipped <> target then
          insert into public.rotation_ledger (
            family_id, task_id, occurrence_id, from_profile, to_profile, reason
          )
          values (
            t.family_id, t.id, occ_id, skipped, target,
            case
              when exists (
                select 1 from public.member_absences ab
                where ab.profile_id = skipped and d between ab.starts_on and ab.ends_on
              ) then 'absence'::public.substitution_reason
              else 'chore_pass'::public.substitution_reason
            end
          );

          -- Consommation du pass, s'il y en a un.
          select ae.id, ae.remaining into eff_id, eff_rem
          from public.active_effects ae
          where ae.profile_id = skipped
            and ae.type = 'chore_pass'
            and ae.consumed_at is null
            and coalesce(ae.remaining, 0) > 0
            and (ae.expires_at is null or ae.expires_at > now())
            and (ae.config ->> 'task_id' is null or (ae.config ->> 'task_id')::uuid = t.id)
          order by ae.created_at
          limit 1;

          if eff_id is not null then
            update public.active_effects
               set remaining   = eff_rem - 1,
                   consumed_at = case when eff_rem - 1 <= 0 then now() else null end
             where id = eff_id;
          end if;
        end if;
      end if;

      -- Le curseur avance d'un cran par occurrence, substitution ou non : un pass
      -- emprunte un tour, il ne décale pas la rotation en permanence.
      cur := cur + 1;
    end if;
  end loop;

  if t.assignment_mode = 'rotation' then
    update public.rotation_state set cursor_pos = cur % greatest(n, 1) where task_id = t.id;
  end if;

  return created;
end;
$$;


-- -----------------------------------------------------------------------------
-- Génération pour toutes les tâches actives. Appelée par pg_cron.
-- -----------------------------------------------------------------------------
create or replace function app.generate_all(p_horizon_days int default 21)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
  total int := 0;
begin
  for r in
    select id from public.tasks
    where is_active and archived_at is null
      and (until is null or until >= current_date)
    order by created_at
  loop
    total := total + app.generate_occurrences(r.id, p_horizon_days);
  end loop;
  return total;
end;
$$;


-- -----------------------------------------------------------------------------
-- Expiration des occurrences non déclarées après l'échéance et le délai de grâce.
-- -----------------------------------------------------------------------------
create or replace function app.expire_overdue()
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  affected int;
begin
  with expired as (
    update public.task_occurrences o
       set status = 'expired'
      from public.tasks t
     where t.id = o.task_id
       and o.status in ('pending', 'claimed')
       and o.due_at is not null
       and o.due_at + make_interval(hours => t.grace_hours) < now()
    returning o.id
  )
  select count(*)::int into affected from expired;
  return affected;
end;
$$;


-- -----------------------------------------------------------------------------
-- Purge des photos de preuve arrivées à échéance (minimisation RGPD).
-- Vide la référence en base ; l'objet Storage est supprimé par l'Edge Function.
-- -----------------------------------------------------------------------------
create or replace function app.purge_expired_photos()
returns table (occurrence_id uuid, path text)
language sql
security definer
set search_path = ''
as $$
  update public.task_occurrences o
     set photo_path = null, photo_expires_on = null
   where o.photo_path is not null
     and o.photo_expires_on is not null
     and o.photo_expires_on < current_date
  returning o.id, o.photo_path;
$$;

grant execute on function app.generate_occurrences(uuid, int) to authenticated, service_role;
grant execute on function app.generate_all(int)               to service_role;
grant execute on function app.expire_overdue()                to service_role;
grant execute on function app.purge_expired_photos()          to service_role;
