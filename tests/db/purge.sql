-- Test de la file de suppression des fichiers Storage (migration 0027).
-- Rejouable : purge et recrée son propre jeu de données.
--
--   node scripts/sql.mjs --file tests/db/purge.sql
--
-- Scénario : une occurrence reçoit une photo, la perd, puis est supprimée.
-- On vérifie que :
--   1. déposer une photo ne met rien en file ;
--   2. la retirer met exactement son chemin en file ;
--   3. réserver un lot le sort de la file, et l'acquitter le ferme ;
--   4. supprimer une occurrence encore photographiée met sa photo en file ;
--   5. un même chemin réutilisé après acquittement est réarmé, pas ignoré.

do $$
declare
  fam  uuid := 'f0000000-0000-4000-8000-000000000003';
  p_id uuid := 'a0000000-0000-4000-8000-00000000000d';
  tsk  uuid := 'd0000000-0000-4000-8000-000000000003';
  occ  uuid;
  n    int;
  ids  bigint[];
begin
  -- Purge d'un éventuel passage précédent.
  delete from public.families where id = fam;
  delete from auth.users where id = p_id;
  delete from public.storage_purge_queue where path like 'purge-test/%';

  insert into auth.users (
    id, instance_id, aud, role, email, encrypted_password,
    email_confirmed_at, created_at, updated_at,
    raw_app_meta_data, raw_user_meta_data,
      confirmation_token, recovery_token, email_change,
      email_change_token_new, email_change_token_current,
      phone_change, phone_change_token, reauthentication_token
  ) values (
    p_id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
    'test-kynn-' || p_id || '@members.kynn.app', '',
    now(), now(), now(), '{}'::jsonb, '{}'::jsonb,
      '', '', '', '', '', '', '', ''
  );

  insert into public.families (id, name, timezone)
  values (fam, 'Famille de test purge', 'Europe/Paris');

  insert into public.profiles (id, family_id, role, is_owner, first_name, sort_order)
  values (p_id, fam, 'parent', true, 'Parent', 0);

  insert into public.tasks (
    id, family_id, created_by, title, type, assignment_mode,
    points, requires_validation, freq, interval_n, dtstart, due_time
  ) values (
    tsk, fam, p_id, 'Tache de test purge', 'rotating', 'fixed',
    10, true, 'daily', 1, current_date, time '20:00'
  );

  insert into public.task_occurrences (family_id, task_id, scheduled_for, assignee_id)
  values (fam, tsk, current_date, p_id)
  returning id into occ;

  -- 1. Une photo qui arrive ne met rien en file.
  update public.task_occurrences
     set photo_path = 'purge-test/preuve.jpg', photo_expires_on = current_date + 30
   where id = occ;
  select count(*) into n from public.storage_purge_queue where path like 'purge-test/%';
  if n <> 0 then
    raise exception 'ajout d''une photo : % ligne(s) en file, 0 attendue', n;
  end if;

  -- 2. Une photo qui disparaît part en file, exactement une fois.
  update public.task_occurrences set photo_path = null, photo_expires_on = null where id = occ;
  select count(*) into n from public.storage_purge_queue
   where path = 'purge-test/preuve.jpg' and deleted_at is null;
  if n <> 1 then
    raise exception 'retrait de la photo : % ligne(s) en attente, 1 attendue', n;
  end if;

  -- 3. Réservation puis acquittement.
  select array_agg(id) into ids from public.claim_storage_purge(10);
  if coalesce(array_length(ids, 1), 0) <> 1 then
    raise exception 'reservation : % ligne(s), 1 attendue', coalesce(array_length(ids, 1), 0);
  end if;

  select public.ack_storage_purge(ids) into n;
  if n <> 1 then
    raise exception 'acquittement : % ligne(s), 1 attendue', n;
  end if;

  select count(*) into n from public.claim_storage_purge(10);
  if n <> 0 then
    raise exception 'apres acquittement : % ligne(s) encore reservables, 0 attendue', n;
  end if;

  -- 4. Une occurrence supprimée avec sa photo part aussi en file.
  update public.task_occurrences set photo_path = 'purge-test/seconde.jpg' where id = occ;
  delete from public.task_occurrences where id = occ;
  select count(*) into n from public.storage_purge_queue
   where path = 'purge-test/seconde.jpg' and deleted_at is null;
  if n <> 1 then
    raise exception 'suppression de l''occurrence : % ligne(s), 1 attendue', n;
  end if;

  -- 5. Un chemin déjà acquitté doit être réarmé s'il resservait.
  insert into public.task_occurrences (family_id, task_id, scheduled_for, assignee_id)
  values (fam, tsk, current_date + 1, p_id)
  returning id into occ;
  update public.task_occurrences set photo_path = 'purge-test/preuve.jpg' where id = occ;
  update public.task_occurrences set photo_path = null where id = occ;
  select count(*) into n from public.storage_purge_queue
   where path = 'purge-test/preuve.jpg' and deleted_at is null;
  if n <> 1 then
    raise exception 'chemin reutilise : % ligne(s) en attente, 1 attendue', n;
  end if;

  raise notice 'purge : les cinq verifications passent';
end $$;

-- État final, puis nettoyage du jeu de test.
select path, attempts, (deleted_at is null) as en_attente
  from public.storage_purge_queue
 where path like 'purge-test/%'
 order by path;

delete from public.storage_purge_queue where path like 'purge-test/%';
delete from public.families where id = 'f0000000-0000-4000-8000-000000000003';
delete from auth.users where id = 'a0000000-0000-4000-8000-00000000000d';
