-- Test des cagnottes familiales et de la vue de calibrage (migration 0031).
-- Rejouable : purge et recrée son propre jeu de données.
--
--   node scripts/sql.mjs --file tests/db/cagnottes.sql
--
-- La cagnotte est le seul endroit où les enfants jouent ensemble plutôt que les
-- uns contre les autres. Ce qui se vérifie ici tient surtout à la confiance :
--   1. une contribution débite l'enfant et crédite la cagnotte ;
--   2. l'objectif atteint marque la cagnotte, sans rien débiter de plus ;
--   3. une cagnotte honorée sort de la boutique et n'est plus annulable ;
--   4. **une cagnotte annulée rembourse intégralement chaque contributeur** ;
--   5. un enfant ne peut ni clore ni annuler quoi que ce soit ;
--   6. earning_rate donne un rythme, et zéro plutôt que rien pour qui n'a rien fait.

create temporary table results (ordre int, controle text, attendu text, obtenu text, ok boolean);

do $$
declare
  fam  uuid := 'f0000000-0000-4000-8000-000000000004';
  p_id uuid := 'd1000000-0000-4000-8000-000000000000';
  a_id uuid := 'd1000000-0000-4000-8000-00000000000a';
  b_id uuid := 'd1000000-0000-4000-8000-00000000000b';
  pot1 uuid;
  pot2 uuid;
  pot  public.family_pots%rowtype;
  u    uuid;
  val  int;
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

  insert into public.families (id, name) values (fam, 'Famille cagnotte');
  insert into public.profiles (id, family_id, role, is_owner, first_name) values
    (p_id, fam, 'parent', true,  'Parent'),
    (a_id, fam, 'child',  false, 'Anna'),
    (b_id, fam, 'child',  false, 'Bruno');

  -- Soldes de départ, posés directement : la boucle de validation est déjà
  -- couverte par tests/db/points.sql.
  insert into public.point_transactions (family_id, profile_id, delta, reason, note) values
    (fam, a_id, 200, 'manual_adjustment', 'Solde de départ'),
    (fam, b_id, 150, 'manual_adjustment', 'Solde de départ');

  insert into public.family_pots (family_id, name, goal_points, reward_text, created_by)
  values (fam, 'Parc d''attractions', 100, 'Une journée entière', p_id)
  returning id into pot1;

  perform set_config('request.jwt.claims',
    jsonb_build_object('sub', a_id, 'family_id', fam, 'member_role', 'child')::text, true);
  perform public.contribute_to_pot(pot1, 60);

  perform set_config('request.jwt.claims',
    jsonb_build_object('sub', b_id, 'family_id', fam, 'member_role', 'child')::text, true);
  perform public.contribute_to_pot(pot1, 30);

  select current_points into val from public.pot_progress where pot_id = pot1;
  insert into results values (1, 'Cagnotte creditee', '90', val::text, val = 90);

  insert into results values (2, 'Anna debitee', '140', app.balance(a_id)::text, app.balance(a_id) = 140);
  insert into results values (3, 'Bruno debite',  '120', app.balance(b_id)::text, app.balance(b_id) = 120);

  -- 4. Un enfant ne clôt ni n'annule.
  begin
    perform public.cancel_pot(pot1);
    insert into results values (4, 'Enfant ne peut pas annuler', 'exception', 'aucune exception', false);
  exception when others then
    get stacked diagnostics msg = message_text;
    insert into results values (4, 'Enfant ne peut pas annuler', 'exception', msg,
      msg = 'Seul un parent peut annuler une cagnotte');
  end;

  -- 5. Annulation par le parent : remboursement intégral.
  perform set_config('request.jwt.claims',
    jsonb_build_object('sub', p_id, 'family_id', fam, 'member_role', 'parent')::text, true);
  select * into pot from public.cancel_pot(pot1);

  insert into results values (5, 'Anna remboursee', '200', app.balance(a_id)::text, app.balance(a_id) = 200);
  insert into results values (6, 'Bruno rembourse', '150', app.balance(b_id)::text, app.balance(b_id) = 150);

  insert into results values (7, 'Cagnotte annulee retiree de la boutique',
    '0 visible', (select count(*)::text || ' visible' from public.pot_progress where pot_id = pot1),
    (select count(*) from public.pot_progress where pot_id = pot1) = 0);

  -- La contrepartie côté cagnotte est neutralisée : plus rien n'y dort.
  select coalesce(sum(delta), 0)::int into val
    from public.point_transactions where pot_id = pot1;
  insert into results values (8, 'Solde de la cagnotte annulee remis a zero',
    '0', val::text, val = 0);

  -- 9. Objectif atteint puis cagnotte honorée.
  insert into public.family_pots (family_id, name, goal_points, reward_text, created_by)
  values (fam, 'Cinéma', 50, 'Séance pour tout le monde', p_id)
  returning id into pot2;

  perform set_config('request.jwt.claims',
    jsonb_build_object('sub', a_id, 'family_id', fam, 'member_role', 'child')::text, true);
  select * into pot from public.contribute_to_pot(pot2, 50);

  insert into results values (9, 'Objectif atteint marque',
    'atteint', case when pot.achieved_at is not null then 'atteint' else 'non marque' end,
    pot.achieved_at is not null);

  perform set_config('request.jwt.claims',
    jsonb_build_object('sub', p_id, 'family_id', fam, 'member_role', 'parent')::text, true);
  select * into pot from public.fulfil_pot(pot2);

  insert into results values (10, 'Cagnotte honoree',
    'honoree et close',
    case when pot.fulfilled_at is not null and not pot.is_active
         then 'honoree et close' else 'incomplet' end,
    pot.fulfilled_at is not null and not pot.is_active);

  insert into results values (11, 'Points honores non rendus',
    '150', app.balance(a_id)::text, app.balance(a_id) = 150);

  -- 12. Une cagnotte honorée ne s'annule plus : on ne rembourse pas ce qui a servi.
  begin
    perform public.cancel_pot(pot2);
    insert into results values (12, 'Cagnotte honoree non annulable',
      'exception', 'aucune exception', false);
  exception when others then
    get stacked diagnostics msg = message_text;
    insert into results values (12, 'Cagnotte honoree non annulable', 'exception', msg,
      msg = 'Cagnotte déjà honorée, elle ne peut plus être annulée');
  end;

  -- 13. Toute la famille est prévenue de la réussite, enfants compris.
  insert into results values (13, 'Famille prevenue de la reussite',
    '3', (select count(*)::text from public.notifications
           where family_id = fam and type = 'pot.fulfilled'),
    (select count(*) from public.notifications where family_id = fam and type = 'pot.fulfilled') = 3);

  -- 14. La vue de calibrage : un membre sans occurrence validée vaut zéro,
  --     il ne disparaît pas — sans quoi l'admin n'afficherait rien pour lui.
  select count(*)::int into val from public.earning_rate where family_id = fam;
  insert into results values (14, 'Rythme calcule pour tout le foyer',
    '3', val::text, val = 3);

  select points_28d into val from public.earning_rate where profile_id = a_id;
  insert into results values (15, 'Rythme nul plutot qu absent',
    '0', val::text, val = 0);

  perform set_config('request.jwt.claims', null, true);
end $$;

select ordre, controle, attendu, obtenu,
       case when ok then 'OK' else 'ECHEC' end as resultat
from results order by ordre;
