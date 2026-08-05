-- Test de l'enchère mensuelle (migration 0032).
-- Rejouable : purge et recrée son propre jeu de données.
--
--   node scripts/sql.mjs --file tests/db/encheres.sql
--
-- L'enchère est le régulateur d'inflation : son intérêt tient entièrement au
-- fait que les points partent en fumée. Ce qui est vérifié ici :
--   1. la mise plancher et la surenchère obligatoire ;
--   2. on ne mise pas au-delà de son solde ;
--   3. **miser ne débite rien** — sinon personne ne miserait ;
--   4. le tenant du meilleur prix est prévenu quand on le dépasse ;
--   5. un enfant ne clôt pas une enchère ;
--   6. **si le meilleur enchérisseur n'a plus les points, le suivant l'emporte**,
--      et aucun solde ne devient négatif ;
--   7. les points du gagnant sont brûlés : aucune écriture en contrepartie ;
--   8. une enchère sans preneur se clôt proprement.

create temporary table results (ordre int, controle text, attendu text, obtenu text, ok boolean);

do $$
declare
  fam  uuid := 'f0000000-0000-4000-8000-000000000005';
  p_id uuid := 'd2000000-0000-4000-8000-000000000000';
  a_id uuid := 'd2000000-0000-4000-8000-00000000000a';
  b_id uuid := 'd2000000-0000-4000-8000-00000000000b';
  rec1 uuid;
  rec2 uuid;
  enc1 uuid;
  enc2 uuid;
  enc  public.auctions%rowtype;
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

  insert into public.families (id, name) values (fam, 'Famille enchère');
  insert into public.profiles (id, family_id, role, is_owner, first_name) values
    (p_id, fam, 'parent', true,  'Parent'),
    (a_id, fam, 'child',  false, 'Anna'),
    (b_id, fam, 'child',  false, 'Bruno');

  insert into public.point_transactions (family_id, profile_id, delta, reason, note) values
    (fam, a_id, 200, 'manual_adjustment', 'Solde de départ'),
    (fam, b_id, 150, 'manual_adjustment', 'Solde de départ');

  insert into public.rewards (family_id, title, type, cost_points, requires_approval, created_by)
  values (fam, 'Console pour le week-end', 'privilege', 1, false, p_id)
  returning id into rec1;

  insert into public.rewards (family_id, title, type, cost_points, requires_approval, created_by)
  values (fam, 'Sortie au parc', 'privilege', 1, false, p_id)
  returning id into rec2;

  insert into public.auctions (family_id, reward_id, start_points, closes_at, created_by)
  values (fam, rec1, 10, now() + interval '1 hour', p_id)
  returning id into enc1;

  perform set_config('request.jwt.claims',
    jsonb_build_object('sub', a_id, 'family_id', fam, 'member_role', 'child')::text, true);

  -- 1. En dessous de la mise plancher.
  begin
    perform public.place_bid(enc1, 5);
    insert into results values (1, 'Mise sous le plancher refusee', 'exception', 'aucune exception', false);
  exception when others then
    get stacked diagnostics msg = message_text;
    insert into results values (1, 'Mise sous le plancher refusee', 'exception', msg,
      msg = 'La mise de départ est de 10 points');
  end;

  perform public.place_bid(enc1, 20);

  insert into results values (2, 'Miser ne debite pas',
    '200', app.balance(a_id)::text, app.balance(a_id) = 200);

  -- 3. Bruno doit surenchérir, pas égaler ni descendre.
  perform set_config('request.jwt.claims',
    jsonb_build_object('sub', b_id, 'family_id', fam, 'member_role', 'child')::text, true);
  begin
    perform public.place_bid(enc1, 20);
    insert into results values (3, 'Surenchere obligatoire', 'exception', 'aucune exception', false);
  exception when others then
    get stacked diagnostics msg = message_text;
    insert into results values (3, 'Surenchere obligatoire', 'exception', msg,
      msg = 'Il faut miser plus que 20 points');
  end;

  -- 4. Au-delà de son solde.
  begin
    perform public.place_bid(enc1, 400);
    insert into results values (4, 'Mise au dela du solde refusee', 'exception', 'aucune exception', false);
  exception when others then
    get stacked diagnostics msg = message_text;
    insert into results values (4, 'Mise au dela du solde refusee', 'exception', msg,
      msg = 'Solde insuffisant');
  end;

  perform public.place_bid(enc1, 50);

  insert into results values (5, 'Tenant du prix prevenu',
    '1', (select count(*)::text from public.notifications
           where profile_id = a_id and type = 'auction.outbid'),
    (select count(*) from public.notifications where profile_id = a_id and type = 'auction.outbid') = 1);

  -- 6. Un enfant ne clôt pas.
  begin
    perform public.close_auction(enc1);
    insert into results values (6, 'Enfant ne peut pas clore', 'exception', 'aucune exception', false);
  exception when others then
    get stacked diagnostics msg = message_text;
    insert into results values (6, 'Enfant ne peut pas clore', 'exception', msg,
      msg = 'Seul un parent peut clore une enchère');
  end;

  -- Le solde de Bruno fond entre sa mise et la clôture : c'est le piège du §6c.
  insert into public.point_transactions (family_id, profile_id, delta, reason, note)
  values (fam, b_id, -120, 'purchase', 'Dépense entre la mise et la clôture');

  perform set_config('request.jwt.claims',
    jsonb_build_object('sub', p_id, 'family_id', fam, 'member_role', 'parent')::text, true);
  select * into enc from public.close_auction(enc1);

  insert into results values (7, 'Le suivant l emporte',
    'Anna a 20', (select p.first_name from public.profiles p where p.id = enc.winner_id)
                   || ' a ' || enc.winning_bid::text,
    enc.winner_id = a_id and enc.winning_bid = 20);

  insert into results values (8, 'Gagnant debite',
    '180', app.balance(a_id)::text, app.balance(a_id) = 180);

  insert into results values (9, 'Perdant intact et jamais negatif',
    '30', app.balance(b_id)::text, app.balance(b_id) = 30);

  -- 10. Points brûlés : la seule écriture de motif 'auction' est le débit.
  select coalesce(sum(delta), 0)::int into val
    from public.point_transactions where family_id = fam and reason = 'auction';
  insert into results values (10, 'Points brules, aucune contrepartie',
    '-20', val::text, val = -20);

  insert into results values (11, 'Recompense attribuee au gagnant',
    '1 achat', (select count(*)::text || ' achat' from public.reward_purchases
                 where profile_id = a_id and reward_id = rec1),
    (select count(*) from public.reward_purchases where profile_id = a_id and reward_id = rec1) = 1);

  -- 12. Une enchère close ne se referme pas.
  begin
    perform public.close_auction(enc1);
    insert into results values (12, 'Cloture non rejouable', 'exception', 'aucune exception', false);
  exception when others then
    get stacked diagnostics msg = message_text;
    insert into results values (12, 'Cloture non rejouable', 'exception', msg,
      msg = 'Enchère déjà close');
  end;

  -- 13. Enchère échue sans aucune mise, close par le job.
  insert into public.auctions (family_id, reward_id, start_points, opens_at, closes_at, created_by)
  values (fam, rec2, 10, now() - interval '2 hours', now() - interval '1 hour', p_id)
  returning id into enc2;

  perform set_config('request.jwt.claims', null, true);
  perform app.close_due_auctions();

  select * into enc from public.auctions where id = enc2;
  insert into results values (13, 'Enchere sans preneur close proprement',
    'closed sans gagnant',
    enc.status::text || coalesce(' avec ' || enc.winner_id::text, ' sans gagnant'),
    enc.status = 'closed' and enc.winner_id is null);
end $$;

select ordre, controle, attendu, obtenu,
       case when ok then 'OK' else 'ECHEC' end as resultat
from results order by ordre;
