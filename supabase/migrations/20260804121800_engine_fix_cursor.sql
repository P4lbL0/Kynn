-- Kynn 0018 — correctif du moteur : avance du curseur de rotation.
--
-- Défaut corrigé, mesuré par tests/db/rotation.sql sur 9 jours et 3 enfants :
--   avant  Anna 4 tours, Bruno 2, Chloe 3
--   après  Anna 3, Bruno 3, Chloe 3
--
-- Cause : lors d'une substitution, la recherche du remplaçant incrémentait le
-- curseur de rotation, puis la fin d'itération l'incrémentait à nouveau. Chaque
-- pass consommait donc deux crans au lieu d'un, et le remplaçant perdait ses
-- propres tours en plus de couvrir celui qu'il remplaçait. La dette était bien
-- remboursée, mais la répartition restait durablement faussée.
--
-- Correctif : la recherche du remplaçant utilise un index local (`probe`) ;
-- le curseur `cur` avance d'exactement un cran par occurrence, substitution ou non.
--
-- Conséquence assumée : le remplaçant peut enchaîner deux jours de suite. C'est
-- le prix du remplacement, et il est compensé deux fois — par la prime de
-- substitution à la validation, et par le remboursement inscrit au registre.
--
-- Down : redéfinir app.generate_occurrences dans sa version 0017.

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
  probe    int;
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

      -- 1. Remboursement : le membre du tour est créancier et son débiteur est
      --    disponible. Le débiteur prend sa place et une dette se solde.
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
        -- 2. Pass ou absence : recherche d'un remplaçant avec un index LOCAL.
        --    Le curseur de rotation n'est pas touché ici : c'est tout l'objet
        --    de ce correctif.
        probe := cur;
        tries := 0;
        while tries < n loop
          exit when not app.member_unavailable(target, t.id, d);
          if skipped is null then skipped := target; end if;
          probe  := probe + 1;
          target := members[(probe % n) + 1];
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

      -- Exactement un cran par occurrence.
      cur := cur + 1;
    end if;
  end loop;

  if t.assignment_mode = 'rotation' then
    update public.rotation_state set cursor_pos = cur % greatest(n, 1) where task_id = t.id;
  end if;

  return created;
end;
$$;
