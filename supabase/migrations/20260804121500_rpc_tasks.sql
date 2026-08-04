-- Kynn 0015 — RPC du cycle de vie d'une occurrence.
--
-- Ces fonctions sont la seule voie d'écriture sur task_occurrences,
-- point_transactions et habit_streaks. Voir ARCHITECTURE.md §5 et §8.3.
--
-- Down : drop function public.claim_occurrence(uuid), public.complete_occurrence(uuid,text),
--        public.validate_occurrence(uuid,public.occurrence_quality,int), public.reject_occurrence(uuid,text),
--        app.award_points(...), app.notify(...), app.bump_streak(...);

-- -----------------------------------------------------------------------------
-- Helpers internes
-- -----------------------------------------------------------------------------
create or replace function app.notify(
  p_family_id  uuid,
  p_profile_id uuid,
  p_type       text,
  p_title      text,
  p_body       text default null,
  p_href       text default null,
  p_payload    jsonb default '{}'::jsonb
)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.notifications (family_id, profile_id, type, title, body, href, payload)
  values (p_family_id, p_profile_id, p_type, p_title, p_body, p_href, p_payload);
$$;

create or replace function app.award_points(
  p_family_id  uuid,
  p_profile_id uuid,
  p_delta      int,
  p_reason     public.point_reason,
  p_ref_type   text default null,
  p_ref_id     uuid default null,
  p_note       text default null
)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.point_transactions (family_id, profile_id, delta, reason, ref_type, ref_id, note, created_by)
  select p_family_id, p_profile_id, p_delta, p_reason, p_ref_type, p_ref_id, p_note, auth.uid()
  where p_delta <> 0;
$$;

-- Met à jour la série d'un membre sur une tâche d'habitude.
-- Un bouclier actif absorbe une rupture au lieu de remettre le compteur à zéro.
create or replace function app.bump_streak(
  p_profile_id uuid,
  p_task_id    uuid,
  p_date       date
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  s public.habit_streaks%rowtype;
  shield_id uuid;
  new_len int;
begin
  select * into s from public.habit_streaks
   where profile_id = p_profile_id and task_id = p_task_id;

  if not found then
    insert into public.habit_streaks (profile_id, task_id, current_len, best_len, last_date)
    values (p_profile_id, p_task_id, 1, 1, p_date);
    return;
  end if;

  if s.last_date = p_date then
    return;                                   -- déjà comptée
  elsif s.last_date = p_date - 1 then
    new_len := s.current_len + 1;             -- continuité
  else
    select ae.id into shield_id
    from public.active_effects ae
    where ae.profile_id = p_profile_id
      and ae.type = 'streak_shield'
      and ae.consumed_at is null
      and coalesce(ae.remaining, 1) > 0
      and (ae.expires_at is null or ae.expires_at > now())
    order by ae.created_at
    limit 1;

    if shield_id is not null then
      update public.active_effects
         set remaining   = greatest(coalesce(remaining, 1) - 1, 0),
             consumed_at = case when coalesce(remaining, 1) - 1 <= 0 then now() else null end
       where id = shield_id;
      new_len := s.current_len + 1;
    else
      new_len := 1;
    end if;
  end if;

  update public.habit_streaks
     set current_len = new_len,
         best_len    = greatest(best_len, new_len),
         last_date   = p_date
   where profile_id = p_profile_id and task_id = p_task_id;
end;
$$;


-- -----------------------------------------------------------------------------
-- Prendre une tâche ouverte (premier arrivé)
-- -----------------------------------------------------------------------------
create or replace function public.claim_occurrence(p_occurrence_id uuid)
returns public.task_occurrences
language plpgsql
security definer
set search_path = ''
as $$
declare
  o public.task_occurrences%rowtype;
begin
  select * into o from public.task_occurrences
   where id = p_occurrence_id and family_id = app.current_family_id()
     for update;

  if not found then
    raise exception 'Occurrence introuvable' using errcode = 'P0002';
  end if;
  if o.assignee_id is not null then
    raise exception 'Cette tâche est déjà prise' using errcode = 'P0001';
  end if;
  if o.status <> 'pending' then
    raise exception 'Cette tâche n''est plus disponible' using errcode = 'P0001';
  end if;

  update public.task_occurrences
     set assignee_id = auth.uid(), claimed_by = auth.uid(), status = 'claimed'
   where id = o.id
  returning * into o;

  return o;
end;
$$;


-- -----------------------------------------------------------------------------
-- Déclarer une tâche faite
-- -----------------------------------------------------------------------------
create or replace function public.complete_occurrence(
  p_occurrence_id uuid,
  p_photo_path    text default null
)
returns public.task_occurrences
language plpgsql
security definer
set search_path = ''
as $$
declare
  o public.task_occurrences%rowtype;
  t public.tasks%rowtype;
  st public.family_settings%rowtype;
begin
  select * into o from public.task_occurrences
   where id = p_occurrence_id and family_id = app.current_family_id()
     for update;
  if not found then
    raise exception 'Occurrence introuvable' using errcode = 'P0002';
  end if;

  select * into t  from public.tasks           where id = o.task_id;
  select * into st from public.family_settings where family_id = o.family_id;

  if not app.is_parent() and o.assignee_id is distinct from auth.uid() then
    raise exception 'Cette tâche ne vous est pas assignée' using errcode = '42501';
  end if;
  if o.status not in ('pending', 'claimed') then
    raise exception 'Statut incompatible : %', o.status using errcode = 'P0001';
  end if;
  if t.requires_photo and coalesce(p_photo_path, '') = '' then
    raise exception 'Une photo est requise pour cette tâche' using errcode = 'P0001';
  end if;

  update public.task_occurrences
     set status       = 'done',
         completed_at = now(),
         completed_by = auth.uid(),
         assignee_id  = coalesce(assignee_id, auth.uid()),
         photo_path   = coalesce(p_photo_path, photo_path),
         photo_expires_on = case
                              when p_photo_path is not null
                                then (current_date + make_interval(days => st.photo_retention_days))::date
                              else photo_expires_on
                            end,
         rejection_reason = null
   where id = o.id
  returning * into o;

  -- Validation automatique : petites tâches de confiance.
  if t.validator_mode = 'auto' or not t.requires_validation then
    return public.validate_occurrence(o.id, 'good', null);
  end if;

  -- Sinon, on prévient les parents habilités à valider.
  perform app.notify(
    o.family_id, p.id, 'occurrence.awaiting_review',
    'Tâche à vérifier',
    (select first_name from public.profiles where id = o.assignee_id) || ' a terminé « ' || t.title || ' »',
    '/admin/validation'
  )
  from public.profiles p
  where p.family_id = o.family_id and p.role = 'parent' and p.is_active
    and (t.validator_mode <> 'creator_only' or p.id = t.created_by);

  return o;
end;
$$;


-- -----------------------------------------------------------------------------
-- Valider une tâche et attribuer les points
-- -----------------------------------------------------------------------------
create or replace function public.validate_occurrence(
  p_occurrence_id uuid,
  p_quality       public.occurrence_quality default 'good',
  p_points_override int default null
)
returns public.task_occurrences
language plpgsql
security definer
set search_path = ''
as $$
declare
  o   public.task_occurrences%rowtype;
  t   public.tasks%rowtype;
  st  public.family_settings%rowtype;
  base        int;
  total       int;
  bonus       int := 0;
  multiplier  int := 1;
  auto        boolean;
begin
  select * into o from public.task_occurrences
   where id = p_occurrence_id and family_id = app.current_family_id()
     for update;
  if not found then
    raise exception 'Occurrence introuvable' using errcode = 'P0002';
  end if;

  select * into t  from public.tasks           where id = o.task_id;
  select * into st from public.family_settings where family_id = o.family_id;

  auto := (t.validator_mode = 'auto' or not t.requires_validation);

  if not auto then
    if not app.is_parent() then
      raise exception 'Seul un parent peut valider' using errcode = '42501';
    end if;
    -- creator_only, avec escalade : passé 48 h, tout parent peut valider, sans quoi
    -- un parent absent gèlerait la file.
    if t.validator_mode = 'creator_only'
       and t.created_by <> auth.uid()
       and o.completed_at > now() - interval '48 hours' then
      raise exception 'Seul le parent à l''origine de la tâche peut valider avant 48 h'
        using errcode = '42501';
    end if;
  end if;

  if o.status <> 'done' then
    raise exception 'La tâche doit être déclarée faite avant validation' using errcode = 'P0001';
  end if;
  if p_quality = 'redo' then
    raise exception 'Utiliser reject_occurrence pour demander de refaire' using errcode = 'P0001';
  end if;

  base := t.points;

  -- Effet double points actif sur l'assigné.
  if exists (
    select 1 from public.active_effects ae
    where ae.profile_id = o.assignee_id
      and ae.type = 'double_points'
      and ae.consumed_at is null
      and (ae.expires_at is null or ae.expires_at > now())
  ) then
    multiplier := 2;
  end if;

  total := base * multiplier;
  if p_quality = 'partial' then
    total := (total / 2);
  end if;

  -- Prime de substitution : le remplaçant n'a jamais travaillé gratuitement.
  if o.original_assignee_id is not null and o.original_assignee_id <> o.assignee_id then
    bonus := round(base::numeric * st.substitution_bonus_pct / 100)::int;
  end if;

  -- Un parent peut corriger, dans une limite qui empêche l'inflation accidentelle.
  if p_points_override is not null and app.is_parent() then
    total := least(greatest(p_points_override, 0), greatest(base * 3, 10));
    bonus := 0;
  end if;

  update public.task_occurrences
     set status         = 'validated',
         validated_at   = now(),
         validated_by   = coalesce(auth.uid(), o.assignee_id),
         quality        = p_quality,
         points_awarded = total + bonus
   where id = o.id
  returning * into o;

  if o.assignee_id is not null then
    perform app.award_points(o.family_id, o.assignee_id, total, 'task_validated',
                             'task_occurrence', o.id, t.title);
    if bonus > 0 then
      perform app.award_points(o.family_id, o.assignee_id, bonus, 'substitution_bonus',
                               'task_occurrence', o.id, 'Remplacement sur « ' || t.title || ' »');
    end if;

    if t.type = 'habit' then
      perform app.bump_streak(o.assignee_id, o.task_id, o.scheduled_for);
    end if;

    if not auto then
      perform app.notify(
        o.family_id, o.assignee_id, 'occurrence.validated',
        'Tâche validée',
        t.title || ' — ' || (total + bonus)::text || ' points',
        '/moi'
      );
    end if;
  end if;

  perform app.audit(o.family_id, 'occurrence.validated', 'task_occurrence', o.id,
                    null, jsonb_build_object('points', total + bonus, 'quality', p_quality));

  return o;
end;
$$;


-- -----------------------------------------------------------------------------
-- Refuser une tâche : elle repart en attente, aucun point n'est débité.
-- -----------------------------------------------------------------------------
create or replace function public.reject_occurrence(
  p_occurrence_id uuid,
  p_reason        text default null
)
returns public.task_occurrences
language plpgsql
security definer
set search_path = ''
as $$
declare
  o public.task_occurrences%rowtype;
  t public.tasks%rowtype;
begin
  if not app.is_parent() then
    raise exception 'Seul un parent peut refuser une tâche' using errcode = '42501';
  end if;

  select * into o from public.task_occurrences
   where id = p_occurrence_id and family_id = app.current_family_id()
     for update;
  if not found then
    raise exception 'Occurrence introuvable' using errcode = 'P0002';
  end if;
  if o.status <> 'done' then
    raise exception 'Seule une tâche déclarée faite peut être refusée' using errcode = 'P0001';
  end if;

  select * into t from public.tasks where id = o.task_id;

  update public.task_occurrences
     set status           = 'pending',
         quality          = 'redo',
         rejection_reason = p_reason,
         completed_at     = null,
         completed_by     = null
   where id = o.id
  returning * into o;

  if o.assignee_id is not null then
    perform app.notify(
      o.family_id, o.assignee_id, 'occurrence.rejected',
      'Tâche à refaire',
      t.title || coalesce(' — ' || p_reason, ''),
      '/aujourdhui'
    );
  end if;

  perform app.audit(o.family_id, 'occurrence.rejected', 'task_occurrence', o.id,
                    null, jsonb_build_object('reason', p_reason));

  return o;
end;
$$;

grant execute on function public.claim_occurrence(uuid)                                                to authenticated;
grant execute on function public.complete_occurrence(uuid, text)                                       to authenticated;
grant execute on function public.validate_occurrence(uuid, public.occurrence_quality, int)             to authenticated;
grant execute on function public.reject_occurrence(uuid, text)                                         to authenticated;
