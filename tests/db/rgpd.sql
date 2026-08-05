-- Test des droits d'accès et d'effacement (migration 0033).
-- Rejouable : purge et recrée son propre jeu de données.
--
--   node scripts/sql.mjs --file tests/db/rgpd.sql
--
-- Ce sont les deux fonctions les plus dangereuses du projet : l'une expose tout,
-- l'autre efface tout. Ce qui est vérifié :
--   1. seul le parent à l'origine du foyer exporte, un second parent non ;
--   2. l'export contient bien chaque table du foyer, pas une coquille vide ;
--   3. la suppression refuse un nom de foyer qui ne correspond pas ;
--   4. un second parent ne peut pas supprimer le foyer d'un autre ;
--   5. la suppression rend la liste des comptes auth à effacer ;
--   6. **plus rien ne subsiste** dans aucune table, journal d'audit compris ;
--   7. les photos de preuve partent en file de purge via le trigger de la 0027 ;
--   8. le foyer voisin est intact — une cascade qui déborde serait catastrophique.

create temporary table results (ordre int, controle text, attendu text, obtenu text, ok boolean);

do $$
declare
  fam    uuid := 'f0000000-0000-4000-8000-000000000006';
  voisin uuid := 'f0000000-0000-4000-8000-000000000007';
  p1_id  uuid := 'd3000000-0000-4000-8000-000000000001';
  p2_id  uuid := 'd3000000-0000-4000-8000-000000000002';
  a_id   uuid := 'd3000000-0000-4000-8000-00000000000a';
  v_id   uuid := 'd3000000-0000-4000-8000-00000000000f';
  tsk    uuid;
  occ    uuid;
  u      uuid;
  paquet jsonb;
  ids    uuid[];
  val    int;
  msg    text;
begin
  delete from public.families where id in (fam, voisin);
  delete from auth.users where id in (p1_id, p2_id, a_id, v_id);
  delete from public.storage_purge_queue where path like 'rgpd-test/%';

  foreach u in array array[p1_id, p2_id, a_id, v_id] loop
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

  insert into public.families (id, name) values (fam, 'Famille Martin');
  insert into public.profiles (id, family_id, role, is_owner, first_name) values
    (p1_id, fam, 'parent', true,  'Angelos'),
    (p2_id, fam, 'parent', false, 'Nèphèli'),
    (a_id,  fam, 'child',  false, 'Anna');

  -- Un foyer voisin, pour prouver que la cascade ne déborde pas.
  insert into public.families (id, name) values (voisin, 'Famille voisine');
  insert into public.profiles (id, family_id, role, is_owner, first_name)
  values (v_id, voisin, 'parent', true, 'Voisin');

  insert into public.tasks (family_id, created_by, title, type, assignment_mode,
                            points, freq, interval_n, dtstart)
  values (fam, p1_id, 'Lave-vaisselle', 'recurring', 'fixed', 10, 'daily', 1, current_date)
  returning id into tsk;

  insert into public.task_occurrences (family_id, task_id, scheduled_for, assignee_id,
                                       status, photo_path, photo_expires_on)
  values (fam, tsk, current_date, a_id, 'pending', 'rgpd-test/preuve.jpg', current_date + 30)
  returning id into occ;

  insert into public.point_transactions (family_id, profile_id, delta, reason, note)
  values (fam, a_id, 40, 'manual_adjustment', 'Solde de départ');

  perform app.audit(fam, 'test.rgpd', 'family', fam, null, '{}'::jsonb);

  -- 1. Un second parent n'exporte pas.
  perform set_config('request.jwt.claims',
    jsonb_build_object('sub', p2_id, 'family_id', fam, 'member_role', 'parent')::text, true);
  begin
    perform public.export_family();
    insert into results values (1, 'Second parent ne peut pas exporter', 'exception', 'aucune exception', false);
  exception when others then
    get stacked diagnostics msg = message_text;
    insert into results values (1, 'Second parent ne peut pas exporter', 'exception', msg,
      msg = 'Seul le parent qui a créé le foyer peut exporter les données');
  end;

  -- 2. Le propriétaire exporte, et l'export n'est pas une coquille vide.
  perform set_config('request.jwt.claims',
    jsonb_build_object('sub', p1_id, 'family_id', fam, 'member_role', 'parent')::text, true);
  paquet := public.export_family();

  insert into results values (2, 'Export : membres',
    '3', jsonb_array_length(paquet -> 'membres')::text,
    jsonb_array_length(paquet -> 'membres') = 3);

  insert into results values (3, 'Export : taches et occurrences',
    '1 et 1',
    jsonb_array_length(paquet -> 'taches')::text || ' et ' ||
    jsonb_array_length(paquet -> 'occurrences')::text,
    jsonb_array_length(paquet -> 'taches') = 1
      and jsonb_array_length(paquet -> 'occurrences') = 1);

  insert into results values (4, 'Export : grand livre et journal',
    'non vides',
    case when jsonb_array_length(paquet -> 'grand_livre') > 0
          and jsonb_array_length(paquet -> 'journal') > 0
         then 'non vides' else 'vides' end,
    jsonb_array_length(paquet -> 'grand_livre') > 0
      and jsonb_array_length(paquet -> 'journal') > 0);

  insert into results values (5, 'Export : nom du foyer',
    'Famille Martin', paquet #>> '{foyer,name}',
    (paquet #>> '{foyer,name}') = 'Famille Martin');

  -- 6. Nom de confirmation erroné.
  begin
    perform public.delete_family('Famille Dupont');
    insert into results values (6, 'Nom errone refuse', 'exception', 'aucune exception', false);
  exception when others then
    get stacked diagnostics msg = message_text;
    insert into results values (6, 'Nom errone refuse', 'exception', msg,
      msg = 'Le nom du foyer ne correspond pas');
  end;

  -- 7. Un second parent ne supprime pas le foyer.
  perform set_config('request.jwt.claims',
    jsonb_build_object('sub', p2_id, 'family_id', fam, 'member_role', 'parent')::text, true);
  begin
    perform public.delete_family('Famille Martin');
    insert into results values (7, 'Second parent ne peut pas supprimer', 'exception', 'aucune exception', false);
  exception when others then
    get stacked diagnostics msg = message_text;
    insert into results values (7, 'Second parent ne peut pas supprimer', 'exception', msg,
      msg = 'Seul le parent qui a créé le foyer peut le supprimer');
  end;

  -- 8. Suppression effective par le propriétaire.
  perform set_config('request.jwt.claims',
    jsonb_build_object('sub', p1_id, 'family_id', fam, 'member_role', 'parent')::text, true);
  select array_agg(x) into ids from public.delete_family('  famille MARTIN  ') as x;

  insert into results values (8, 'Comptes auth a supprimer rendus',
    '3', coalesce(array_length(ids, 1), 0)::text, coalesce(array_length(ids, 1), 0) = 3);

  insert into results values (9, 'Foyer supprime',
    '0', (select count(*)::text from public.families where id = fam),
    (select count(*) from public.families where id = fam) = 0);

  select (select count(*) from public.profiles          where family_id = fam)
       + (select count(*) from public.tasks             where family_id = fam)
       + (select count(*) from public.task_occurrences  where family_id = fam)
       + (select count(*) from public.point_transactions where family_id = fam)
       + (select count(*) from public.audit_log         where family_id = fam)
    into val;
  insert into results values (10, 'Plus rien ne subsiste, journal compris',
    '0', val::text, val = 0);

  -- 11. La photo de preuve est en file de suppression.
  insert into results values (11, 'Photo mise en file de purge',
    '1 en attente',
    (select count(*)::text || ' en attente' from public.storage_purge_queue
      where path = 'rgpd-test/preuve.jpg' and deleted_at is null),
    (select count(*) from public.storage_purge_queue
      where path = 'rgpd-test/preuve.jpg' and deleted_at is null) = 1);

  -- 12. Le foyer voisin n'a pas bougé.
  insert into results values (12, 'Foyer voisin intact',
    'Famille voisine', (select name from public.families where id = voisin),
    (select count(*) from public.profiles where family_id = voisin) = 1);

  perform set_config('request.jwt.claims', null, true);

  delete from public.families where id = voisin;
  delete from public.storage_purge_queue where path like 'rgpd-test/%';
end $$;

select ordre, controle, attendu, obtenu,
       case when ok then 'OK' else 'ECHEC' end as resultat
from results order by ordre;
