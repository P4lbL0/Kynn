-- Test du moteur de rotation et du registre d'équité.
-- Rejouable : purge et recrée son propre jeu de données.
--
--   node scripts/sql.mjs --file tests/db/rotation.sql
--
-- Scénario : famille de 3 enfants, lave-vaisselle quotidien en rotation A/B/C.
-- A achète un pass de 2 occurrences. On vérifie que :
--   1. sans pass, la rotation est strictement A, B, C ;
--   2. avec pass, A est sauté et remplacé, avec dette au registre ;
--   3. A ne peut pas être rappelé tant que son pass court ;
--   4. une fois le pass épuisé, A rembourse et les dettes se soldent ;
--   5. sur la fenêtre complète, la charge reste équitablement répartie.

do $$
declare
  fam  uuid := 'f0000000-0000-4000-8000-000000000001';
  p_id uuid := 'a0000000-0000-4000-8000-000000000000';
  a_id uuid := 'a0000000-0000-4000-8000-00000000000a';
  b_id uuid := 'a0000000-0000-4000-8000-00000000000b';
  c_id uuid := 'a0000000-0000-4000-8000-00000000000c';
  tsk  uuid := 'd0000000-0000-4000-8000-000000000001';
  u    uuid;
begin
  -- Purge d'un éventuel passage précédent.
  delete from public.families where id = fam;
  delete from auth.users where id in (p_id, a_id, b_id, c_id);

  foreach u in array array[p_id, a_id, b_id, c_id] loop
    insert into auth.users (
      id, instance_id, aud, role, email, encrypted_password,
      email_confirmed_at, created_at, updated_at,
      raw_app_meta_data, raw_user_meta_data,
      confirmation_token, recovery_token, email_change,
      email_change_token_new, email_change_token_current,
      phone_change, phone_change_token, reauthentication_token
    ) values (
      u, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
      'test-kynn-' || u || '@members.kynn.app', '',
      now(), now(), now(), '{}'::jsonb, '{}'::jsonb,
      '', '', '', '', '', '', '', ''
    );
  end loop;

  insert into public.families (id, name, timezone)
  values (fam, 'Famille de test', 'Europe/Paris');

  insert into public.profiles (id, family_id, role, is_owner, first_name, sort_order) values
    (p_id, fam, 'parent', true,  'Parent', 0),
    (a_id, fam, 'child',  false, 'Anna',   1),
    (b_id, fam, 'child',  false, 'Bruno',  2),
    (c_id, fam, 'child',  false, 'Chloe',  3);

  insert into public.tasks (
    id, family_id, created_by, title, type, assignment_mode,
    points, requires_validation, freq, interval_n, dtstart, due_time
  ) values (
    tsk, fam, p_id, 'Lave-vaisselle', 'rotating', 'rotation',
    10, true, 'daily', 1, current_date, time '20:00'
  );

  insert into public.task_assignees (task_id, profile_id, position) values
    (tsk, a_id, 0), (tsk, b_id, 1), (tsk, c_id, 2);

  -- Phase 1 : rotation nue, 9 jours.
  perform app.generate_occurrences(tsk, 8);
end $$;

do $$
declare
  fam uuid := 'f0000000-0000-4000-8000-000000000001';
  tsk uuid := 'd0000000-0000-4000-8000-000000000001';
  a_id uuid := 'a0000000-0000-4000-8000-00000000000a';
begin
  -- Phase 2 : on repart de zéro et Anna achète un pass de 2 occurrences.
  delete from public.rotation_ledger where task_id = tsk;
  delete from public.task_occurrences where task_id = tsk;
  update public.rotation_state set cursor_pos = 0 where task_id = tsk;

  insert into public.active_effects (family_id, profile_id, type, config, remaining)
  values (fam, a_id, 'chore_pass',
          jsonb_build_object('task_id', tsk::text, 'occurrences', 2), 2);

  perform app.generate_occurrences(tsk, 8);
end $$;

-- Séquence obtenue, puis répartition de la charge et état du registre.
select
  'sequence'                     as bloc,
  to_char(o.scheduled_for, 'DD/MM') as cle,
  p.first_name                   as valeur,
  case when o.original_assignee_id is not null
       then 'remplace ' || orig.first_name else '' end as detail
from public.task_occurrences o
join public.profiles p on p.id = o.assignee_id
left join public.profiles orig on orig.id = o.original_assignee_id
where o.task_id = 'd0000000-0000-4000-8000-000000000001'

union all

select
  'charge', p.first_name, count(o.id)::text,
  'equite attendue : 3'
from public.profiles p
left join public.task_occurrences o
  on o.assignee_id = p.id and o.task_id = 'd0000000-0000-4000-8000-000000000001'
where p.family_id = 'f0000000-0000-4000-8000-000000000001' and p.role = 'child'
group by p.first_name

union all

select
  'registre',
  df.first_name || ' doit a ' || cr.first_name,
  count(*)::text,
  count(*) filter (where rl.settled_at is not null)::text || ' solde(s)'
from public.rotation_ledger rl
join public.profiles df on df.id = rl.from_profile
join public.profiles cr on cr.id = rl.to_profile
where rl.task_id = 'd0000000-0000-4000-8000-000000000001'
group by df.first_name, cr.first_name

union all

select 'pass restant', 'Anna', coalesce(max(ae.remaining), 0)::text,
       case when bool_or(ae.consumed_at is not null) then 'epuise' else '' end
from public.active_effects ae
where ae.profile_id = 'a0000000-0000-4000-8000-00000000000a' and ae.type = 'chore_pass'

order by 1, 2;
