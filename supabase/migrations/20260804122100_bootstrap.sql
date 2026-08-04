-- Kynn 0021 — amorçage d'une famille et contenu par défaut.
--
-- create_family est appelée juste après l'inscription du premier parent. Elle
-- crée la famille, le profil parent propriétaire, enregistre le consentement
-- parental (RGPD art. 8) et installe un contenu de départ.
--
-- Important côté client : après cet appel, le JWT courant ne contient pas encore
-- family_id. Il faut enchaîner sur supabase.auth.refreshSession() avant toute
-- lecture, sinon les policies renverront un ensemble vide.
--
-- Down : drop function public.create_family(text,text,text), app.seed_default_content(uuid,uuid);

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

    (p_family_id, 'Choisir le film du soir', 'Un vendredi ou un samedi.',
     'privilege', 60, null, '{}'::jsonb, true, 7, 5, p_parent_id),

    (p_family_id, 'Coucher décalé', 'Trente minutes de plus, le vendredi.',
     'privilege', 70, null, '{}'::jsonb, true, 7, 6, p_parent_id),

    (p_family_id, 'Choisir le repas du dimanche', 'Le menu complet.',
     'privilege', 80, null, '{}'::jsonb, true, 14, 7, p_parent_id),

    (p_family_id, 'Double points pendant 24 heures', 'Toutes les tâches validées comptent double.',
     'in_app_effect', 80, 'double_points', '{"multiplier": 2, "duration_days": 1}'::jsonb,
     false, 7, 8, p_parent_id),

    (p_family_id, 'Petit-déjeuner au lit', 'Un dimanche matin.',
     'privilege', 90, null, '{}'::jsonb, true, 21, 9, p_parent_id),

    (p_family_id, 'Inviter un ami à dormir', 'Un week-end, à convenir.',
     'privilege', 150, null, '{}'::jsonb, true, 21, 10, p_parent_id),

    -- Le pass est volontairement cher et soumis à approbation : il déplace une
    -- charge sur quelqu'un d'autre. Le parent choisit la tâche concernée en
    -- renseignant task_id dans la configuration de l'effet.
    (p_family_id, 'Pass corvée, trois fois', 'Sauter trois occurrences d''une tâche. Le remplaçant est indemnisé.',
     'in_app_effect', 200, 'chore_pass', '{"occurrences": 3}'::jsonb, true, 30, 11, p_parent_id),

    (p_family_id, 'Journée sans corvée', 'Aucune tâche pour la journée choisie.',
     'privilege', 250, null, '{}'::jsonb, true, 30, 12, p_parent_id);

  -- Une cagnotte collective dès le départ : c'est le contrepoids à la
  -- compétition entre frères et sœurs.
  insert into public.family_pots (family_id, name, goal_points, reward_text, created_by)
  values (p_family_id, 'Sortie en famille', 1500,
          'Cinéma, bowling ou restaurant, au choix de toute la famille', p_parent_id);
end;
$$;


create or replace function public.create_family(
  p_family_name text,
  p_first_name  text,
  p_timezone    text default 'Europe/Paris'
)
returns public.families
language plpgsql
security definer
set search_path = ''
as $$
declare
  fam public.families%rowtype;
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'Authentification requise' using errcode = '42501';
  end if;
  if exists (select 1 from public.profiles where id = uid) then
    raise exception 'Ce compte appartient déjà à une famille' using errcode = 'P0001';
  end if;
  if coalesce(length(btrim(p_family_name)), 0) = 0 or coalesce(length(btrim(p_first_name)), 0) = 0 then
    raise exception 'Nom de famille et prénom obligatoires' using errcode = 'P0001';
  end if;

  insert into public.families (name, timezone)
  values (btrim(p_family_name), coalesce(nullif(btrim(p_timezone), ''), 'Europe/Paris'))
  returning * into fam;

  insert into public.profiles (id, family_id, role, is_owner, first_name)
  values (uid, fam.id, 'parent', true, btrim(p_first_name));

  -- Consentement du titulaire de l'autorité parentale, horodaté.
  update public.families
     set consent_given_at = now(), consent_given_by = uid
   where id = fam.id
  returning * into fam;

  perform app.seed_default_content(fam.id, uid);
  perform app.audit(fam.id, 'family.created', 'family', fam.id, null,
                    jsonb_build_object('name', fam.name));

  return fam;
end;
$$;

grant execute on function public.create_family(text, text, text) to authenticated;
