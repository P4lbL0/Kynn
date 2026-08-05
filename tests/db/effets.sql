-- Test des effets in-app consommés (migration 0028).
-- Rejouable : purge et recrée son propre jeu de données.
--
--   node scripts/sql.mjs --file tests/db/effets.sql
--
-- Trois effets étaient vendus sans jamais être lus. On vérifie ici qu'ils sont
-- réellement débités, et surtout qu'ils ne le sont pas à tort :
--   1. le report décale l'occurrence d'un jour et dépense le jeton ;
--   2. une occurrence ne se reporte qu'une fois, même avec un second jeton ;
--   3. un report ne crée aucune dette et ne bouge pas le curseur de rotation ;
--   4. proposer un échange exige un jeton, mais ne le débite pas ;
--   5. un échange refusé rend le jeton intact, un échange accepté le consomme ;
--   6. l'immunité rattrape une validation « à moitié » et n'est dépensée que là.

create temporary table results (ordre int, controle text, attendu text, obtenu text, ok boolean);

do $$
declare
  fam  uuid := 'f0000000-0000-4000-8000-000000000003';
  p_id uuid := 'c0000000-0000-4000-8000-000000000000';
  a_id uuid := 'c0000000-0000-4000-8000-00000000000a';
  b_id uuid := 'c0000000-0000-4000-8000-00000000000b';
  t1   uuid := 'e1000000-0000-4000-8000-000000000001';  -- report
  t2   uuid := 'e1000000-0000-4000-8000-000000000002';  -- échange
  t3   uuid := 'e1000000-0000-4000-8000-000000000003';  -- immunité
  u    uuid;
  occ  public.task_occurrences%rowtype;
  occ2 public.task_occurrences%rowtype;
  sw   public.swap_requests%rowtype;
  jour date;
  ech  timestamptz;
  cur_avant int;
  reste int;
  msg  text;
begin
  delete from public.families where id = fam;
  delete from auth.users where id in (p_id, a_id, b_id);

  foreach u in array array[p_id, a_id, b_id] loop
    insert into auth.users (
      id, instance_id, aud, role, email, encrypted_password,
      email_confirmed_at, created_at, updated_at, raw_app_meta_data, raw_user_meta_data,
      confirmation_token, recovery_token, email_change,
      email_change_token_new, email_change_token_current,
      phone_change, phone_change_token, reauthentication_token
    ) values (
      u, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
      'test-kynn-' || u || '@members.kynn.app', '', now(), now(), now(),
      '{}'::jsonb, '{}'::jsonb,
      '', '', '', '', '', '', '', ''
    );
  end loop;

  insert into public.families (id, name) values (fam, 'Famille effets');
  insert into public.profiles (id, family_id, role, is_owner, first_name) values
    (p_id, fam, 'parent', true,  'Parent'),
    (a_id, fam, 'child',  false, 'Anna'),
    (b_id, fam, 'child',  false, 'Bruno');

  -- Rotation à un seul membre : toutes les occurrences tombent sur Anna, ce qui
  -- rend les vérifications déterministes sans dépendre du curseur.
  insert into public.tasks (id, family_id, created_by, title, type, assignment_mode,
                            points, freq, interval_n, dtstart, due_time)
  values (t1, fam, p_id, 'Poubelles', 'rotating', 'rotation', 10, 'daily', 1, current_date, '19:00');
  insert into public.task_assignees (task_id, profile_id, position) values (t1, a_id, 0);

  perform app.generate_occurrences(t1, 0);
  select * into occ from public.task_occurrences where task_id = t1 order by scheduled_for limit 1;
  jour := occ.scheduled_for;
  ech  := occ.due_at;
  select cursor_pos into cur_avant from public.rotation_state where task_id = t1;

  perform set_config('request.jwt.claims',
    jsonb_build_object('sub', a_id, 'family_id', fam, 'member_role', 'child')::text, true);

  -- 1. Sans jeton, le report doit être refusé.
  begin
    perform public.defer_occurrence(occ.id);
    insert into results values (1, 'Report refuse sans jeton',
      'exception', 'aucune exception', false);
  exception when others then
    get stacked diagnostics msg = message_text;
    insert into results values (1, 'Report refuse sans jeton', 'exception', msg,
      msg = 'Aucun report disponible');
  end;

  -- Deux jetons : le second sert à prouver que la limite porte sur l'occurrence.
  insert into public.active_effects (family_id, profile_id, type, config, remaining) values
    (fam, a_id, 'defer', '{"uses": 1}'::jsonb, 1),
    (fam, a_id, 'defer', '{"uses": 1}'::jsonb, 1);

  select * into occ from public.defer_occurrence(occ.id);

  insert into results values (2, 'Occurrence repoussee d un jour',
    (jour + 1)::text, occ.scheduled_for::text, occ.scheduled_for = jour + 1);

  insert into results values (3, 'Echeance repoussee de 24 h',
    (ech + interval '24 hours')::text, occ.due_at::text,
    occ.due_at = ech + interval '24 hours');

  select count(*)::int into reste from public.active_effects
   where profile_id = a_id and type = 'defer' and consumed_at is null;
  insert into results values (4, 'Un seul jeton de report debite',
    '1 restant', reste::text || ' restant', reste = 1);

  -- 5. Le second jeton ne doit pas permettre un deuxième report.
  begin
    perform public.defer_occurrence(occ.id);
    insert into results values (5, 'Second report refuse',
      'exception', 'aucune exception', false);
  exception when others then
    get stacked diagnostics msg = message_text;
    insert into results values (5, 'Second report refuse', 'exception', msg,
      msg = 'Cette tâche a déjà été reportée');
  end;

  insert into results values (6, 'Aucune dette creee par un report',
    '0', (select count(*)::text from public.rotation_ledger where task_id = t1),
    (select count(*) from public.rotation_ledger where task_id = t1) = 0);

  insert into results values (7, 'Curseur de rotation intact',
    cur_avant::text, (select cursor_pos::text from public.rotation_state where task_id = t1),
    (select cursor_pos from public.rotation_state where task_id = t1) = cur_avant);

  -- ---------------------------------------------------------------------------
  -- Échange de tâche
  -- ---------------------------------------------------------------------------
  insert into public.tasks (id, family_id, created_by, title, type, assignment_mode,
                            points, freq, interval_n, dtstart)
  values (t2, fam, p_id, 'Mettre la table', 'rotating', 'rotation', 8, 'daily', 1, current_date);
  insert into public.task_assignees (task_id, profile_id, position) values (t2, a_id, 0);

  -- Le générateur exige un parent : on reprend l'identité du parent le temps
  -- de la génération, puis on redevient Anna.
  perform set_config('request.jwt.claims',
    jsonb_build_object('sub', p_id, 'family_id', fam, 'member_role', 'parent')::text, true);
  perform app.generate_occurrences(t2, 0);
  perform set_config('request.jwt.claims',
    jsonb_build_object('sub', a_id, 'family_id', fam, 'member_role', 'child')::text, true);

  select * into occ2 from public.task_occurrences where task_id = t2 order by scheduled_for limit 1;

  -- 8. Sans jeton d'échange, la proposition est refusée.
  begin
    perform public.create_swap(occ2.id, b_id, 0, null);
    insert into results values (8, 'Echange refuse sans jeton',
      'exception', 'aucune exception', false);
  exception when others then
    get stacked diagnostics msg = message_text;
    insert into results values (8, 'Echange refuse sans jeton', 'exception', msg,
      msg = 'Il vous faut un jeton d''échange');
  end;

  insert into public.active_effects (family_id, profile_id, type, config, remaining)
  values (fam, a_id, 'swap_token', '{"uses": 1}'::jsonb, 1);

  select * into sw from public.create_swap(occ2.id, b_id, 0, 'Tu peux ?');

  select coalesce(sum(remaining), 0)::int into reste from public.active_effects
   where profile_id = a_id and type = 'swap_token' and consumed_at is null;
  insert into results values (9, 'Jeton non debite a la proposition',
    '1', reste::text, reste = 1);

  -- 10. Bruno refuse : le jeton doit rester intact.
  perform set_config('request.jwt.claims',
    jsonb_build_object('sub', b_id, 'family_id', fam, 'member_role', 'child')::text, true);
  perform public.respond_swap(sw.id, false);

  select coalesce(sum(remaining), 0)::int into reste from public.active_effects
   where profile_id = a_id and type = 'swap_token' and consumed_at is null;
  insert into results values (10, 'Refus ne coute pas le jeton',
    '1', reste::text, reste = 1);

  -- 11. Anna repropose, Bruno accepte : transfert, dette, jeton débité.
  perform set_config('request.jwt.claims',
    jsonb_build_object('sub', a_id, 'family_id', fam, 'member_role', 'child')::text, true);
  select * into sw from public.create_swap(occ2.id, b_id, 0, null);

  perform set_config('request.jwt.claims',
    jsonb_build_object('sub', b_id, 'family_id', fam, 'member_role', 'child')::text, true);
  perform public.respond_swap(sw.id, true);

  select * into occ2 from public.task_occurrences where id = occ2.id;
  insert into results values (11, 'Occurrence transferee a Bruno',
    'Bruno remplace Anna',
    (select p.first_name from public.profiles p where p.id = occ2.assignee_id) || ' remplace ' ||
    coalesce((select p.first_name from public.profiles p where p.id = occ2.original_assignee_id), '?'),
    occ2.assignee_id = b_id and occ2.original_assignee_id = a_id);

  insert into results values (12, 'Dette inscrite au registre',
    '1 (swap)',
    (select count(*)::text || ' (' || coalesce(max(reason::text), '?') || ')'
       from public.rotation_ledger where task_id = t2),
    (select count(*) from public.rotation_ledger where task_id = t2 and reason = 'swap') = 1);

  select coalesce(sum(remaining), 0)::int into reste from public.active_effects
   where profile_id = a_id and type = 'swap_token' and consumed_at is null;
  insert into results values (13, 'Jeton debite a l acceptation',
    '0', reste::text, reste = 0);

  -- ---------------------------------------------------------------------------
  -- Immunité d'inspection
  -- ---------------------------------------------------------------------------
  insert into public.tasks (id, family_id, created_by, title, type, assignment_mode,
                            points, freq, interval_n, dtstart)
  values (t3, fam, p_id, 'Ranger la chambre', 'rotating', 'rotation', 10, 'daily', 1, current_date);
  insert into public.task_assignees (task_id, profile_id, position) values (t3, b_id, 0);

  perform set_config('request.jwt.claims',
    jsonb_build_object('sub', p_id, 'family_id', fam, 'member_role', 'parent')::text, true);
  perform app.generate_occurrences(t3, 1);

  -- Deux usages : le second doit rester intact après une validation pleine.
  insert into public.active_effects (family_id, profile_id, type, config, remaining)
  values (fam, b_id, 'inspection_immunity', '{"uses": 2}'::jsonb, 2);

  select * into occ from public.task_occurrences
   where task_id = t3 order by scheduled_for limit 1;
  select * into occ2 from public.task_occurrences
   where task_id = t3 order by scheduled_for desc limit 1;

  perform set_config('request.jwt.claims',
    jsonb_build_object('sub', b_id, 'family_id', fam, 'member_role', 'child')::text, true);
  perform public.complete_occurrence(occ.id, null);
  perform public.complete_occurrence(occ2.id, null);

  perform set_config('request.jwt.claims',
    jsonb_build_object('sub', p_id, 'family_id', fam, 'member_role', 'parent')::text, true);

  -- Validation à moitié : l'immunité doit la remonter à « good » et payer plein.
  select * into occ from public.validate_occurrence(occ.id, 'partial', null);
  insert into results values (14, 'Immunite remonte la qualite',
    'good', occ.quality::text, occ.quality = 'good');
  insert into results values (15, 'Points pleins malgre le partial',
    '10', occ.points_awarded::text, occ.points_awarded = 10);

  select coalesce(sum(remaining), 0)::int into reste from public.active_effects
   where profile_id = b_id and type = 'inspection_immunity' and consumed_at is null;
  insert into results values (16, 'Un seul usage d immunite debite',
    '1', reste::text, reste = 1);

  -- Validation déjà pleine : rien à rattraper, donc rien à débiter.
  perform public.validate_occurrence(occ2.id, 'good', null);
  select coalesce(sum(remaining), 0)::int into reste from public.active_effects
   where profile_id = b_id and type = 'inspection_immunity' and consumed_at is null;
  insert into results values (17, 'Validation pleine ne consomme rien',
    '1', reste::text, reste = 1);

  perform set_config('request.jwt.claims', null, true);
end $$;

select ordre, controle, attendu, obtenu,
       case when ok then 'OK' else 'ECHEC' end as resultat
from results order by ordre;
