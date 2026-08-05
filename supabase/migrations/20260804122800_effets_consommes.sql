-- Kynn 0028 — les effets vendus sont enfin consommés.
--
-- Trois récompenses de la boutique créaient une ligne dans active_effects que
-- personne ne lisait jamais : « Report de 24 heures » et « Jeton d'échange »
-- étaient vendus sans rien faire, et inspection_immunity n'existait que dans
-- l'enum. Un enfant qui paie pour rien perd confiance dans l'application entière,
-- pas seulement dans la boutique. Voir ARCHITECTURE.md §7.
--
-- Trois décisions posées ici :
--
--   1. Le jeton d'échange est exigé pour proposer, mais débité seulement si
--      l'autre accepte. Une proposition refusée ou périmée ne coûte rien : sans
--      cela, un enfant paie 40 points pour un refus qu'il ne contrôle pas.
--   2. Le report est limité à une fois par occurrence, via une colonne dédiée
--      plutôt qu'un comptage du journal d'audit : la contrainte doit être lisible
--      là où elle s'applique.
--   3. L'immunité d'inspection ne se dépense que si elle change réellement le
--      résultat, c'est-à-dire sur une validation « à moitié ». Une validation
--      déjà pleine ne consomme rien.
--
-- La rotation n'est pas concernée par le report : l'occurrence reste assignée à
-- la même personne, aucune dette ne naît, et rotation_state n'est touché qu'à la
-- génération. Seul un transfert déplace une charge, et il passe obligatoirement
-- par app.transfer_occurrence.
--
-- Down :
--   alter table public.task_occurrences drop column deferred_at;
--   drop function public.defer_occurrence(uuid), app.consume_effect(uuid, public.effect_type, uuid),
--        app.effect_available(uuid, public.effect_type, uuid);
--   (create_swap, respond_swap, validate_occurrence et app.seed_default_content
--    reviennent aux définitions des migrations 0016, 0015 et 0021)

alter table public.task_occurrences
  add column deferred_at timestamptz;

comment on column public.task_occurrences.deferred_at is
  'Horodate l''unique report autorisé. Non nul = report déjà consommé.';


-- -----------------------------------------------------------------------------
-- Effets : disponibilité et consommation
--
-- Le patron était jusqu'ici recopié dans le moteur et dans app.bump_streak. Ces
-- deux helpers le rassemblent pour que les nouveaux effets n'en inventent pas
-- une quatrième variante.
-- -----------------------------------------------------------------------------
create or replace function app.effect_available(
  p_profile_id uuid,
  p_type       public.effect_type,
  p_task_id    uuid default null
)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select ae.id
  from public.active_effects ae
  where ae.profile_id = p_profile_id
    and ae.type = p_type
    and ae.consumed_at is null
    and coalesce(ae.remaining, 1) > 0
    and (ae.expires_at is null or ae.expires_at > now())
    -- Un effet peut être restreint à une tâche (le pass corvée l'est).
    and (ae.config ->> 'task_id' is null
         or (p_task_id is not null and (ae.config ->> 'task_id')::uuid = p_task_id))
  order by ae.expires_at nulls last, ae.created_at
  limit 1;
$$;

create or replace function app.consume_effect(
  p_profile_id uuid,
  p_type       public.effect_type,
  p_task_id    uuid default null
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  eff public.active_effects%rowtype;
begin
  -- Verrou dès la sélection : deux onglets ouverts ne doivent pas dépenser deux
  -- fois le même jeton. On prend celui qui expire le plus tôt, à défaut le plus
  -- ancien — un jeton périmé sans avoir servi est de l'argent perdu.
  select * into eff
  from public.active_effects ae
  where ae.profile_id = p_profile_id
    and ae.type = p_type
    and ae.consumed_at is null
    and coalesce(ae.remaining, 1) > 0
    and (ae.expires_at is null or ae.expires_at > now())
    and (ae.config ->> 'task_id' is null
         or (p_task_id is not null and (ae.config ->> 'task_id')::uuid = p_task_id))
  order by ae.expires_at nulls last, ae.created_at
  limit 1
  for update;

  if not found then
    return false;
  end if;

  update public.active_effects
     set remaining   = greatest(coalesce(eff.remaining, 1) - 1, 0),
         consumed_at = case when coalesce(eff.remaining, 1) - 1 <= 0 then now() else null end
   where id = eff.id;

  return true;
end;
$$;


-- -----------------------------------------------------------------------------
-- Reporter une occurrence de 24 heures — consomme un effet « defer »
-- -----------------------------------------------------------------------------
create or replace function public.defer_occurrence(p_occurrence_id uuid)
returns public.task_occurrences
language plpgsql
security definer
set search_path = ''
as $$
declare
  o public.task_occurrences%rowtype;
  t public.tasks%rowtype;
  veille date;
begin
  select * into o from public.task_occurrences
   where id = p_occurrence_id and family_id = app.current_family_id()
     for update;
  if not found then
    raise exception 'Occurrence introuvable' using errcode = 'P0002';
  end if;

  -- Volontairement réservé à l'assigné, parents compris : le report se paie avec
  -- un jeton personnel, il n'y a pas de raison qu'un tiers le dépense.
  if o.assignee_id is distinct from auth.uid() then
    raise exception 'Cette tâche ne vous est pas assignée' using errcode = '42501';
  end if;
  if o.status not in ('pending', 'claimed') then
    raise exception 'Occurrence déjà traitée' using errcode = 'P0001';
  end if;
  if o.deferred_at is not null then
    raise exception 'Cette tâche a déjà été reportée' using errcode = 'P0001';
  end if;
  if not app.consume_effect(auth.uid(), 'defer', o.task_id) then
    raise exception 'Aucun report disponible' using errcode = 'P0001';
  end if;

  select * into t from public.tasks where id = o.task_id;
  veille := o.scheduled_for;

  begin
    update public.task_occurrences
       set scheduled_for = o.scheduled_for + 1,
           due_at        = o.due_at + interval '24 hours',
           deferred_at   = now()
     where id = o.id
    returning * into o;
  exception when unique_violation then
    -- task_occurrences_dedupe_idx interdit deux occurrences d'une même tâche le
    -- même jour pour la même personne. Le jeton est préservé : l'exception fait
    -- tout retomber, consommation comprise.
    raise exception 'Cette tâche est déjà prévue demain' using errcode = 'P0001';
  end;

  perform app.notify(
    o.family_id, p.id, 'occurrence.deferred',
    'Tâche reportée',
    (select first_name from public.profiles where id = o.assignee_id)
      || ' a reporté « ' || t.title || ' » à demain',
    '/admin'
  )
  from public.profiles p
  where p.family_id = o.family_id and p.role = 'parent' and p.is_active;

  perform app.audit(o.family_id, 'occurrence.deferred', 'task_occurrence', o.id,
                    jsonb_build_object('scheduled_for', veille),
                    jsonb_build_object('scheduled_for', o.scheduled_for));

  return o;
end;
$$;


-- -----------------------------------------------------------------------------
-- create_swap — reprise de la 0016, avec l'exigence d'un jeton
--
-- Le jeton est seulement vérifié ici. Il est débité dans respond_swap, et
-- uniquement sur acceptation.
-- -----------------------------------------------------------------------------
create or replace function public.create_swap(
  p_occurrence_id uuid,
  p_to_profile    uuid,
  p_offer_points  int default 0,
  p_message       text default null
)
returns public.swap_requests
language plpgsql
security definer
set search_path = ''
as $$
declare
  o  public.task_occurrences%rowtype;
  sr public.swap_requests%rowtype;
  t  public.tasks%rowtype;
begin
  select * into o from public.task_occurrences
   where id = p_occurrence_id and family_id = app.current_family_id();
  if not found then
    raise exception 'Occurrence introuvable' using errcode = 'P0002';
  end if;
  if o.assignee_id is distinct from auth.uid() then
    raise exception 'Cette tâche ne vous est pas assignée' using errcode = '42501';
  end if;
  if o.status not in ('pending', 'claimed') then
    raise exception 'Occurrence déjà traitée' using errcode = 'P0001';
  end if;
  if not app.in_my_family(p_to_profile) then
    raise exception 'Membre hors de la famille' using errcode = 'P0001';
  end if;
  if p_offer_points > 0 and app.balance(auth.uid()) < p_offer_points then
    raise exception 'Solde insuffisant pour cette offre' using errcode = 'P0001';
  end if;
  if app.effect_available(auth.uid(), 'swap_token', o.task_id) is null then
    raise exception 'Il vous faut un jeton d''échange' using errcode = 'P0001';
  end if;

  select * into t from public.tasks where id = o.task_id;

  insert into public.swap_requests (family_id, occurrence_id, from_profile, to_profile, offer_points, message)
  values (o.family_id, o.id, auth.uid(), p_to_profile, greatest(p_offer_points, 0), p_message)
  returning * into sr;

  perform app.notify(o.family_id, p_to_profile, 'swap.requested',
                     'Proposition d''échange',
                     t.title || ' le ' || to_char(o.scheduled_for, 'DD/MM')
                       || case when p_offer_points > 0 then ' — ' || p_offer_points || ' points' else '' end,
                     '/aujourdhui');

  return sr;
end;
$$;


-- -----------------------------------------------------------------------------
-- respond_swap — reprise de la 0016, avec le débit du jeton à l'acceptation
-- -----------------------------------------------------------------------------
create or replace function public.respond_swap(p_swap_id uuid, p_accept boolean)
returns public.swap_requests
language plpgsql
security definer
set search_path = ''
as $$
declare
  sr      public.swap_requests%rowtype;
  tache   uuid;
begin
  select * into sr from public.swap_requests
   where id = p_swap_id and family_id = app.current_family_id()
     for update;
  if not found then
    raise exception 'Demande introuvable' using errcode = 'P0002';
  end if;
  if sr.to_profile <> auth.uid() then
    raise exception 'Cette demande ne vous est pas adressée' using errcode = '42501';
  end if;
  if sr.status <> 'pending' then
    raise exception 'Demande déjà traitée' using errcode = 'P0001';
  end if;
  if sr.expires_at < now() then
    update public.swap_requests set status = 'expired' where id = sr.id returning * into sr;
    return sr;
  end if;

  update public.swap_requests
     set status = case when p_accept then 'accepted' else 'declined' end,
         responded_at = now()
   where id = sr.id
  returning * into sr;

  if p_accept then
    select o.task_id into tache
    from public.task_occurrences o where o.id = sr.occurrence_id;

    -- Le jeton n'est débité qu'ici : un refus ou une expiration ne coûte rien à
    -- celui qui a proposé. Il peut avoir été dépensé ailleurs entre-temps.
    if not app.consume_effect(sr.from_profile, 'swap_token', tache) then
      raise exception 'Le jeton d''échange n''est plus disponible' using errcode = 'P0001';
    end if;

    perform app.transfer_occurrence(sr.occurrence_id, sr.to_profile, 'swap');

    if sr.offer_points > 0 then
      perform app.award_points(sr.family_id, sr.from_profile, -sr.offer_points, 'transfer_out',
                               'swap_request', sr.id, 'Échange de tâche');
      perform app.award_points(sr.family_id, sr.to_profile, sr.offer_points, 'transfer_in',
                               'swap_request', sr.id, 'Échange de tâche');
    end if;
  end if;

  perform app.notify(sr.family_id, sr.from_profile,
                     case when p_accept then 'swap.accepted' else 'swap.declined' end,
                     case when p_accept then 'Échange accepté' else 'Échange refusé' end,
                     null, '/aujourdhui');

  return sr;
end;
$$;


-- -----------------------------------------------------------------------------
-- validate_occurrence — reprise de la 0015, avec l'immunité d'inspection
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
  immunite    boolean := false;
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

  -- Immunité d'inspection : transforme une validation à moitié en validation
  -- pleine. Le jeton n'est dépensé que s'il change le résultat — une validation
  -- déjà bonne ne consomme rien.
  if p_quality = 'partial' and o.assignee_id is not null
     and app.consume_effect(o.assignee_id, 'inspection_immunity', o.task_id) then
    p_quality := 'good';
    immunite  := true;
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
        t.title || ' — ' || (total + bonus)::text || ' points'
          || case when immunite then ' (immunité d''inspection utilisée)' else '' end,
        '/moi'
      );
    end if;
  end if;

  perform app.audit(o.family_id, 'occurrence.validated', 'task_occurrence', o.id,
                    null, jsonb_build_object('points', total + bonus, 'quality', p_quality,
                                             'immunite', immunite));

  return o;
end;
$$;


-- -----------------------------------------------------------------------------
-- L'immunité devient achetable
--
-- Sans entrée en boutique, l'effet resterait hors d'atteinte : aucune interface
-- ne permet encore à un parent de créer une récompense. Reprise de la 0021 avec
-- une ligne de plus, puis rattrapage des familles déjà amorcées.
-- -----------------------------------------------------------------------------
create or replace function app.seed_default_content(p_family_id uuid, p_parent_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.task_categories (family_id, name, sort_order) values
    (p_family_id, 'Maison',    0),
    (p_family_id, 'Cuisine',   1),
    (p_family_id, 'Linge',     2),
    (p_family_id, 'Animaux',   3),
    (p_family_id, 'École',     4),
    (p_family_id, 'Extérieur', 5)
  on conflict (family_id, name) do nothing;

  -- Tarifs calibrés sur un gain d'environ 30 points par jour et par enfant.
  -- Les parents ajustent ensuite : l'admin affiche le délai d'obtention réel.
  insert into public.rewards
    (family_id, title, description, type, cost_points, effect, effect_config,
     requires_approval, cooldown_days, sort_order, created_by)
  values
    (p_family_id, 'Place avant en voiture', 'Pour un trajet.',
     'privilege', 20, null, '{}'::jsonb, false, null, 0, p_parent_id),

    (p_family_id, 'Report de 24 heures', 'Repousser une tâche d''un jour, une seule fois.',
     'in_app_effect', 30, 'defer', '{"uses": 1}'::jsonb, false, null, 1, p_parent_id),

    (p_family_id, 'Trente minutes d''écran', 'À utiliser le jour même.',
     'privilege', 40, null, '{}'::jsonb, true, 1, 2, p_parent_id),

    (p_family_id, 'Jeton d''échange', 'Proposer un échange de tâche. L''autre doit accepter.',
     'in_app_effect', 40, 'swap_token', '{"uses": 1}'::jsonb, false, null, 3, p_parent_id),

    (p_family_id, 'Bouclier de série', 'Protège une série d''un oubli.',
     'in_app_effect', 50, 'streak_shield', '{"uses": 1}'::jsonb, false, null, 4, p_parent_id),

    -- Ne rattrape qu'une validation « à moitié », jamais un refus : une tâche
    -- mal faite reste à refaire, l'immunité n'achète pas le droit de bâcler.
    (p_family_id, 'Immunité d''inspection', 'Une tâche validée à moitié compte pour une tâche pleine.',
     'in_app_effect', 60, 'inspection_immunity', '{"uses": 1}'::jsonb, false, 7, 5, p_parent_id),

    (p_family_id, 'Choisir le film du soir', 'Un vendredi ou un samedi.',
     'privilege', 60, null, '{}'::jsonb, true, 7, 6, p_parent_id),

    (p_family_id, 'Coucher décalé', 'Trente minutes de plus, le vendredi.',
     'privilege', 70, null, '{}'::jsonb, true, 7, 7, p_parent_id),

    (p_family_id, 'Choisir le repas du dimanche', 'Le menu complet.',
     'privilege', 80, null, '{}'::jsonb, true, 14, 8, p_parent_id),

    (p_family_id, 'Double points pendant 24 heures', 'Toutes les tâches validées comptent double.',
     'in_app_effect', 80, 'double_points', '{"multiplier": 2, "duration_days": 1}'::jsonb,
     false, 7, 9, p_parent_id),

    (p_family_id, 'Petit-déjeuner au lit', 'Un dimanche matin.',
     'privilege', 90, null, '{}'::jsonb, true, 21, 10, p_parent_id),

    (p_family_id, 'Inviter un ami à dormir', 'Un week-end, à convenir.',
     'privilege', 150, null, '{}'::jsonb, true, 21, 11, p_parent_id),

    -- Le pass est volontairement cher et soumis à approbation : il déplace une
    -- charge sur quelqu'un d'autre. Le parent choisit la tâche concernée en
    -- renseignant task_id dans la configuration de l'effet.
    (p_family_id, 'Pass corvée, trois fois', 'Sauter trois occurrences d''une tâche. Le remplaçant est indemnisé.',
     'in_app_effect', 200, 'chore_pass', '{"occurrences": 3}'::jsonb, true, 30, 12, p_parent_id),

    (p_family_id, 'Journée sans corvée', 'Aucune tâche pour la journée choisie.',
     'privilege', 250, null, '{}'::jsonb, true, 30, 13, p_parent_id);

  -- Une cagnotte collective dès le départ : c'est le contrepoids à la
  -- compétition entre frères et sœurs.
  insert into public.family_pots (family_id, name, goal_points, reward_text, created_by)
  values (p_family_id, 'Sortie en famille', 1500,
          'Cinéma, bowling ou restaurant, au choix de toute la famille', p_parent_id);
end;
$$;

-- Rattrapage : les familles créées avant cette migration n'ont pas la récompense.
insert into public.rewards
  (family_id, title, description, type, cost_points, effect, effect_config,
   requires_approval, cooldown_days, sort_order, created_by)
select f.id, 'Immunité d''inspection',
       'Une tâche validée à moitié compte pour une tâche pleine.',
       'in_app_effect', 60, 'inspection_immunity', '{"uses": 1}'::jsonb, false, 7, 5, proprio.id
from public.families f
join lateral (
  select p.id from public.profiles p
  where p.family_id = f.id and p.role = 'parent' and p.is_active
  order by p.is_owner desc, p.created_at
  limit 1
) proprio on true
where not exists (
  select 1 from public.rewards r
  where r.family_id = f.id and r.effect = 'inspection_immunity'
);

grant execute on function public.defer_occurrence(uuid) to authenticated;
