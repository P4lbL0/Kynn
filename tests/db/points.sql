-- Test de la boucle métier complète : déclaration, validation, points,
-- prime de substitution, et refus d'une validation par un enfant.
--
--   node scripts/sql.mjs --file tests/db/points.sql
--
-- Les RPC lisent auth.uid() et auth.jwt(). On simule donc un vrai jeton en
-- posant request.jwt.claims, comme le fait PostgREST.

create temporary table results (ordre int, controle text, attendu text, obtenu text, ok boolean);

do $$
declare
  fam  uuid := 'f0000000-0000-4000-8000-000000000002';
  p_id uuid := 'b0000000-0000-4000-8000-000000000000';
  a_id uuid := 'b0000000-0000-4000-8000-00000000000a';
  b_id uuid := 'b0000000-0000-4000-8000-00000000000b';
  tsk  uuid := 'e0000000-0000-4000-8000-000000000001';
  u    uuid;
  occ  public.task_occurrences%rowtype;
  bal  int;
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

  insert into public.families (id, name) values (fam, 'Famille points');
  insert into public.profiles (id, family_id, role, is_owner, first_name) values
    (p_id, fam, 'parent', true,  'Parent'),
    (a_id, fam, 'child',  false, 'Anna'),
    (b_id, fam, 'child',  false, 'Bruno');

  -- Tâche quotidienne à 10 points, rotation Anna puis Bruno.
  insert into public.tasks (id, family_id, created_by, title, type, assignment_mode,
                            points, freq, interval_n, dtstart)
  values (tsk, fam, p_id, 'Lave-vaisselle', 'rotating', 'rotation', 10, 'daily', 1, current_date);
  insert into public.task_assignees (task_id, profile_id, position) values
    (tsk, a_id, 0), (tsk, b_id, 1);

  -- Anna dispose d'un pass : Bruno la remplacera dès la première occurrence.
  insert into public.active_effects (family_id, profile_id, type, config, remaining)
  values (fam, a_id, 'chore_pass', jsonb_build_object('task_id', tsk::text, 'occurrences', 1), 1);

  perform app.generate_occurrences(tsk, 0);

  select * into occ from public.task_occurrences where task_id = tsk order by scheduled_for limit 1;

  insert into results values (1, 'Substitution enregistree',
    'Bruno remplace Anna',
    (select p.first_name from public.profiles p where p.id = occ.assignee_id) || ' remplace ' ||
    (select p.first_name from public.profiles p where p.id = occ.original_assignee_id),
    occ.assignee_id = b_id and occ.original_assignee_id = a_id);

  insert into results values (2, 'Dette au registre',
    '1', (select count(*)::text from public.rotation_ledger where task_id = tsk),
    (select count(*) from public.rotation_ledger where task_id = tsk) = 1);

  -- Bruno declare la tache faite.
  perform set_config('request.jwt.claims',
    jsonb_build_object('sub', b_id, 'family_id', fam, 'member_role', 'child')::text, true);
  select * into occ from public.complete_occurrence(occ.id, null);

  insert into results values (3, 'Statut apres declaration',
    'done', occ.status::text, occ.status = 'done');

  -- Un enfant ne doit pas pouvoir valider.
  begin
    perform public.validate_occurrence(occ.id, 'good', null);
    insert into results values (4, 'Validation refusee a un enfant',
      'exception', 'aucune exception', false);
  exception when others then
    get stacked diagnostics msg = message_text;
    insert into results values (4, 'Validation refusee a un enfant',
      'exception', msg, true);
  end;

  -- Le parent valide.
  perform set_config('request.jwt.claims',
    jsonb_build_object('sub', p_id, 'family_id', fam, 'member_role', 'parent')::text, true);
  select * into occ from public.validate_occurrence(occ.id, 'good', null);

  -- 10 points de base + prime de substitution de 25 % arrondie, soit 3.
  insert into results values (5, 'Points attribues',
    '13', occ.points_awarded::text, occ.points_awarded = 13);

  select app.balance(b_id) into bal;
  insert into results values (6, 'Solde de Bruno',
    '13', bal::text, bal = 13);

  insert into results values (7, 'Detail du grand livre',
    'task_validated + substitution_bonus',
    (select string_agg(reason::text, ' + ' order by reason::text)
       from public.point_transactions where profile_id = b_id),
    (select count(*) from public.point_transactions where profile_id = b_id) = 2);

  insert into results values (8, 'Anna non creditee',
    '0', app.balance(a_id)::text, app.balance(a_id) = 0);

  -- Le pass a bien ete consomme.
  insert into results values (9, 'Pass consomme',
    '0 restant', (select coalesce(max(remaining), -1)::text || ' restant'
                    from public.active_effects where profile_id = a_id),
    (select max(remaining) from public.active_effects where profile_id = a_id) = 0);

  perform set_config('request.jwt.claims', null, true);
end $$;

select ordre, controle, attendu, obtenu,
       case when ok then 'OK' else 'ECHEC' end as resultat
from results order by ordre;
