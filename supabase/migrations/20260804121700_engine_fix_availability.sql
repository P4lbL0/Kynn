-- Kynn 0017 — correctif du moteur : disponibilité d'un membre.
--
-- Défaut corrigé : la branche de remboursement de dette rappelait le débiteur
-- même lorsque son pass de corvée était encore actif. Un enfant qui achetait
-- « pas de vaisselle pendant trois semaines » se retrouvait rappelé dès le
-- lendemain pour rembourser, ce qui annulait la récompense qu'il venait de payer.
--
-- Le remboursement doit attendre la fin du pass. Pendant ce temps les dettes
-- s'accumulent au registre et se soldent ensuite, une par une.
--
-- La règle de disponibilité est désormais dans une seule fonction, utilisée par
-- les deux branches (remboursement et substitution).
--
-- Down : redéfinir app.generate_occurrences dans sa version 0014, drop app.member_unavailable.

create or replace function app.member_unavailable(
  p_profile uuid,
  p_task    uuid,
  p_date    date
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    exists (
      select 1 from public.active_effects ae
      where ae.profile_id = p_profile
        and ae.type = 'chore_pass'
        and ae.consumed_at is null
        and coalesce(ae.remaining, 0) > 0
        and (ae.expires_at is null or ae.expires_at > now())
        and (ae.config ->> 'task_id' is null or (ae.config ->> 'task_id')::uuid = p_task)
    )
    or exists (
      select 1 from public.member_absences ab
      where ab.profile_id = p_profile
        and p_date between ab.starts_on and ab.ends_on
    );
$$;

grant execute on function app.member_unavailable(uuid, uuid, date) to authenticated, service_role;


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

  if auth.uid() is not null then
    if t.family_id <> app.current_family_id() or not app.is_parent() then
      raise exception 'Non autorisé' using errcode = '42501';
    end if;
  end if;

  select * into fam from public.families where id = t.family_id;

  select array_agg(x.profile_id order by x.position)
    into members
  from (
    select ta.profile_id, ta.position
    from public.task_assignees ta
    join public.profiles p on p.id = ta.profile_id and p.is_active
    where ta.task_id = t.id and ta.is_active
  ) x;

  if t.assignment_mode = 'all_members' and (members is null or cardinality(members) = 0) then
    select array_agg(p.id order by p.sort_order, p.created_at)
      into members
    from public.profiles p
    where p.family_id = t.family_id and p.is_active;
  end if;

  n := coalesce(cardinality(members), 0);

  if t.assignment_mode in ('fixed', 'rotation', 'all_members') and n = 0 then
    return 0;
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

      -- 1. Remboursement. Le débiteur doit être réellement disponible : tant que
      --    son pass court, la dette reste ouverte et le créancier continue de
      --    couvrir. C'est le correctif apporté par cette migration.
      select rl.id, rl.from_profile
        into debt_id, debtor
      from public.rotation_ledger rl
      join public.profiles p on p.id = rl.from_profile and p.is_active
      where rl.task_id = t.id
        and rl.to_profile = target
        and rl.settled_at is null
        and not app.member_unavailable(rl.from_profile, t.id, d)
      order by rl.created_at
      limit 1;

      if debt_id is not null then
        target := debtor;
      else
        -- 2. Pass ou absence : on saute, on écrit la substitution.
        tries := 0;
        while tries < n loop
          exit when not app.member_unavailable(target, t.id, d);
          if skipped is null then skipped := target; end if;
          cur    := cur + 1;
          target := members[(cur % n) + 1];
          tries  := tries + 1;
        end loop;

        if tries >= n then
          -- Personne n'est disponible : le tour revient au membre initial.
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
        case when skipped is not null and skipped <> target then skipped else null end
      )
      on conflict do nothing
      returning id into occ_id;

      if occ_id is not null then
        created := created + 1;

        if debt_id is not null then
          update public.rotation_ledger
             set settled_at = now(), settled_by_occurrence = occ_id
           where id = debt_id;
        end if;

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

      cur := cur + 1;
    end if;
  end loop;

  if t.assignment_mode = 'rotation' then
    update public.rotation_state set cursor_pos = cur % greatest(n, 1) where task_id = t.id;
  end if;

  return created;
end;
$$;
