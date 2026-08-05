-- Test du module budget (migration 0035).
-- Rejouable : purge et recrée son propre jeu de données.
--
--   node scripts/sql.mjs --file tests/db/budget.sql
--
-- Le budget touche à de l'argent réel et à des données que les enfants ne
-- doivent pas voir. Ce qui se vérifie ici :
--   1. un enfant ne lit NI les comptes du foyer, NI ses catégories, NI ses
--      écritures — seulement sa propre tirelire ;
--   2. un enfant n'écrit rien, même sur sa tirelire ;
--   3. la conversion points → euros débite les points ET crédite l'enveloppe,
--      ou ne fait rien du tout ;
--   4. les trois verrous de la conversion tiennent : activation, plafond
--      mensuel, solde ;
--   5. l'arithmétique est entière et le taux respecté ;
--   6. une ligne née d'une conversion ne s'efface pas ;
--   7. un enfant de moins de douze ans ne voit pas sa tirelire en négatif,
--      alors que son parent la voit ;
--   8. les récurrents rattrapent leurs échéances sans les empiler deux fois.

create temporary table results (ordre int, controle text, attendu text, obtenu text, ok boolean);

do $$
declare
  fam    uuid := 'f0000000-0000-4000-8000-000000000008';
  p_id   uuid := 'd8000000-0000-4000-8000-000000000000';
  a_id   uuid := 'd8000000-0000-4000-8000-00000000000a';  -- 14 ans
  b_id   uuid := 'd8000000-0000-4000-8000-00000000000b';  -- 8 ans
  courant  uuid;
  tirelire uuid;
  cat      uuid;
  rec      uuid;
  ligne    public.budget_transactions%rowtype;
  compte   public.budget_accounts%rowtype;
  u        uuid;
  val      bigint;
  msg      text;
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

  -- family_settings est créé par le déclencheur d'amorçage, pas à la main.
  insert into public.families (id, name) values (fam, 'Famille budget');
  insert into public.profiles (id, family_id, role, is_owner, first_name, birth_date) values
    (p_id, fam, 'parent', true,  'Parent', null),
    (a_id, fam, 'child',  false, 'Alix',   current_date - interval '14 years'),
    (b_id, fam, 'child',  false, 'Basile', current_date - interval '8 years');

  insert into public.point_transactions (family_id, profile_id, delta, reason, note) values
    (fam, a_id, 500, 'manual_adjustment', 'Solde de départ'),
    (fam, b_id, 120, 'manual_adjustment', 'Solde de départ');

  perform set_config('request.jwt.claims',
    jsonb_build_object('sub', p_id, 'family_id', fam, 'member_role', 'parent')::text, true);

  insert into public.budget_accounts (family_id, name, type, opening_balance_cents)
  values (fam, 'Compte courant', 'checking', 250000) returning id into courant;

  insert into public.budget_categories (family_id, name, kind)
  values (fam, 'Courses', 'variable_expense') returning id into cat;

  -- ------------------------------------------------ 1. Écritures et soldes
  perform public.record_budget_transaction(courant, -8450, current_date, 'Supermarché', cat);
  perform public.record_budget_transaction(courant, 180000, current_date, 'Salaire', null);

  select balance_cents into val from public.budget_account_balances where account_id = courant;
  insert into results values (1, 'Solde = ouverture + ecritures',
    '421550', val::text, val = 421550);

  -- Une écriture à zéro ne dit rien : elle est refusée avant d'entrer.
  begin
    perform public.record_budget_transaction(courant, 0, current_date, 'Rien', null);
    insert into results values (2, 'Ecriture a zero refusee', 'exception', 'aucune', false);
  exception when others then
    get stacked diagnostics msg = message_text;
    insert into results values (2, 'Ecriture a zero refusee', 'exception', msg, true);
  end;

  -- ------------------------------------------------ 2. Cloisonnement enfant
  --
  -- scripts/sql.mjs exécute en `postgres`, qui contourne la RLS : mesurer la
  -- visibilité sans endosser le rôle `authenticated` ne prouverait rien. On
  -- compte donc sous ce rôle, puis on revient poser le résultat — la table
  -- temporaire des résultats appartient à postgres.
  perform set_config('request.jwt.claims',
    jsonb_build_object('sub', a_id, 'family_id', fam, 'member_role', 'child')::text, true);

  set local role authenticated;
  select count(*) into val from public.budget_accounts;
  reset role;
  insert into results values (3, 'Enfant ne voit pas les comptes du foyer',
    '0', val::text, val = 0);

  set local role authenticated;
  select count(*) into val from public.budget_categories;
  reset role;
  insert into results values (4, 'Enfant ne voit pas les categories',
    '0', val::text, val = 0);

  set local role authenticated;
  select count(*) into val from public.budget_transactions;
  reset role;
  insert into results values (5, 'Enfant ne voit pas les ecritures du foyer',
    '0', val::text, val = 0);

  begin
    perform public.record_budget_transaction(courant, -100, current_date, 'Bonbons', null);
    insert into results values (6, 'Enfant n ecrit pas', 'exception', 'aucune', false);
  exception when others then
    get stacked diagnostics msg = message_text;
    insert into results values (6, 'Enfant n ecrit pas', 'exception', msg,
      msg = 'Seul un parent tient le budget du foyer');
  end;

  -- ------------------------------------------------ 3. Verrous de conversion
  -- a) La conversion est désactivée par défaut.
  begin
    perform public.convert_points_to_currency(a_id, 100);
    insert into results values (7, 'Conversion desactivee par defaut', 'exception', 'aucune', false);
  exception when others then
    get stacked diagnostics msg = message_text;
    insert into results values (7, 'Conversion desactivee par defaut', 'exception', msg,
      msg like 'La conversion des points%');
  end;

  perform set_config('request.jwt.claims',
    jsonb_build_object('sub', p_id, 'family_id', fam, 'member_role', 'parent')::text, true);
  update public.family_settings set allow_points_to_currency = true where family_id = fam;

  -- b) Activée mais sans plafond : toujours rien.
  perform set_config('request.jwt.claims',
    jsonb_build_object('sub', a_id, 'family_id', fam, 'member_role', 'child')::text, true);
  begin
    perform public.convert_points_to_currency(a_id, 100);
    insert into results values (8, 'Sans plafond, rien ne se convertit', 'exception', 'aucune', false);
  exception when others then
    get stacked diagnostics msg = message_text;
    insert into results values (8, 'Sans plafond, rien ne se convertit', 'exception', msg,
      msg like 'Aucun plafond%');
  end;

  perform set_config('request.jwt.claims',
    jsonb_build_object('sub', p_id, 'family_id', fam, 'member_role', 'parent')::text, true);
  update public.family_settings set monthly_conversion_cap_points = 300 where family_id = fam;

  -- c) Un enfant ne convertit pas les points d'un autre.
  perform set_config('request.jwt.claims',
    jsonb_build_object('sub', b_id, 'family_id', fam, 'member_role', 'child')::text, true);
  begin
    perform public.convert_points_to_currency(a_id, 100);
    insert into results values (9, 'Conversion des points d un autre refusee', 'exception', 'aucune', false);
  exception when others then
    get stacked diagnostics msg = message_text;
    insert into results values (9, 'Conversion des points d un autre refusee', 'exception', msg,
      msg like 'On ne convertit pas%');
  end;

  -- ------------------------------------------------ 4. Conversion réussie
  perform set_config('request.jwt.claims',
    jsonb_build_object('sub', a_id, 'family_id', fam, 'member_role', 'child')::text, true);
  select * into ligne from public.convert_points_to_currency(a_id, 200);

  insert into results values (10, 'Taux respecte : 200 points = 2 euros',
    '200', ligne.amount_cents::text, ligne.amount_cents = 200);

  insert into results values (11, 'Points debites',
    '300', app.balance(a_id)::text, app.balance(a_id) = 300);

  insert into results values (12, 'Ecriture liee a sa transaction de points',
    'liee', case when ligne.point_transaction_id is not null then 'liee' else 'orpheline' end,
    ligne.point_transaction_id is not null);

  insert into results values (13, 'Tirelire ouverte automatiquement',
    '1', (select count(*)::text from public.budget_accounts
           where owner_profile_id = a_id and type = 'child_envelope'),
    (select count(*) from public.budget_accounts
      where owner_profile_id = a_id and type = 'child_envelope') = 1);

  -- L'enfant voit sa tirelire, et elle seule.
  set local role authenticated;
  select count(*) into val from public.budget_accounts;
  reset role;
  insert into results values (14, 'Enfant voit sa tirelire et rien d autre',
    '1', val::text, val = 1);

  -- d) Un multiple du taux est exigé : 150 points à 100 points/€ ne tombent pas juste.
  begin
    perform public.convert_points_to_currency(a_id, 150);
    insert into results values (15, 'Montant non multiple refuse', 'exception', 'aucune', false);
  exception when others then
    get stacked diagnostics msg = message_text;
    insert into results values (15, 'Montant non multiple refuse', 'exception', msg,
      msg like 'Convertissez un multiple%');
  end;

  -- e) Plafond mensuel : 200 déjà convertis sur 300, 200 de plus dépassent.
  begin
    perform public.convert_points_to_currency(a_id, 200);
    insert into results values (16, 'Plafond mensuel tenu', 'exception', 'aucune', false);
  exception when others then
    get stacked diagnostics msg = message_text;
    insert into results values (16, 'Plafond mensuel tenu', 'exception', msg,
      msg like 'Plafond mensuel atteint%');
  end;

  -- f) Solde insuffisant : Basile a 120 points, il en demande 300.
  perform set_config('request.jwt.claims',
    jsonb_build_object('sub', b_id, 'family_id', fam, 'member_role', 'child')::text, true);
  begin
    perform public.convert_points_to_currency(b_id, 300);
    insert into results values (17, 'Solde insuffisant refuse', 'exception', 'aucune', false);
  exception when others then
    get stacked diagnostics msg = message_text;
    insert into results values (17, 'Solde insuffisant refuse', 'exception', msg,
      msg like 'Solde insuffisant%');
  end;

  insert into results values (18, 'Aucun point perdu apres un refus',
    '120', app.balance(b_id)::text, app.balance(b_id) = 120);

  -- ------------------------------------------------ 5. Ligne de conversion inaltérable
  perform set_config('request.jwt.claims',
    jsonb_build_object('sub', p_id, 'family_id', fam, 'member_role', 'parent')::text, true);
  begin
    perform public.delete_budget_transaction(ligne.id);
    insert into results values (19, 'Ligne de conversion ineffacable', 'exception', 'aucune', false);
  exception when others then
    get stacked diagnostics msg = message_text;
    insert into results values (19, 'Ligne de conversion ineffacable', 'exception', msg,
      msg like 'Cette ligne vient d%');
  end;

  -- ------------------------------------------------ 6. Avance et âge
  compte := public.open_child_envelope(b_id);
  tirelire := compte.id;
  perform public.record_budget_transaction(tirelire, -1500, current_date, 'Avance pour la sortie', null);

  select balance_cents into val from public.budget_account_balances where account_id = tirelire;
  insert into results values (20, 'Le parent voit l avance en negatif',
    '-1500', val::text, val = -1500);

  perform set_config('request.jwt.claims',
    jsonb_build_object('sub', b_id, 'family_id', fam, 'member_role', 'child')::text, true);
  select balance_cents into val from public.budget_account_balances where account_id = tirelire;
  insert into results values (21, 'Un enfant de huit ans ne voit pas de negatif',
    '0', val::text, val = 0);

  select balance_cents_reel into val from public.budget_account_balances where account_id = tirelire;
  insert into results values (22, 'Le solde reel reste disponible pour le calcul',
    '-1500', val::text, val = -1500);

  -- Alix a quatorze ans : elle voit son solde tel quel, avance comprise.
  perform set_config('request.jwt.claims',
    jsonb_build_object('sub', p_id, 'family_id', fam, 'member_role', 'parent')::text, true);
  select id into tirelire from public.budget_accounts where owner_profile_id = a_id;
  perform public.record_budget_transaction(tirelire, -900, current_date, 'Avance', null);

  perform set_config('request.jwt.claims',
    jsonb_build_object('sub', a_id, 'family_id', fam, 'member_role', 'child')::text, true);
  select balance_cents into val from public.budget_account_balances where account_id = tirelire;
  insert into results values (23, 'A quatorze ans, le negatif est montre',
    '-700', val::text, val = -700);

  -- ------------------------------------------------ 7. Virement
  perform set_config('request.jwt.claims',
    jsonb_build_object('sub', p_id, 'family_id', fam, 'member_role', 'parent')::text, true);
  perform public.transfer_between_accounts(courant, tirelire, 1000, current_date, 'Argent de poche');

  select balance_cents into val from public.budget_account_balances where account_id = tirelire;
  insert into results values (24, 'Virement credite la tirelire',
    '300', val::text, val = 300);

  select balance_cents into val from public.budget_account_balances where account_id = courant;
  insert into results values (25, 'Virement debite le compte courant',
    '420550', val::text, val = 420550);

  -- ------------------------------------------------ 8. Récurrents
  -- Trois mois de retard, posté automatiquement : trois écritures, pas une de
  -- plus, et une prochaine échéance dans le futur.
  insert into public.budget_recurrings
    (family_id, label, amount_cents, account_id, freq, interval_n, next_due_on, auto_post)
  values (fam, 'Cantine', -6000, courant, 'monthly', 1,
          date_trunc('month', current_date)::date - interval '2 months', true)
  returning id into rec;

  perform app.post_due_recurrings();

  select count(*) into val from public.budget_transactions where recurring_id = rec;
  insert into results values (26, 'Retard rattrape echeance par echeance',
    '3', val::text, val = 3);

  select case when next_due_on > current_date then 1 else 0 end into val
    from public.budget_recurrings where id = rec;
  insert into results values (27, 'Prochaine echeance dans le futur', '1', val::text, val = 1);

  -- Rejouer le même jour ne doit rien reposter.
  perform app.post_due_recurrings();
  select count(*) into val from public.budget_transactions where recurring_id = rec;
  insert into results values (28, 'Second passage sans doublon', '3', val::text, val = 3);

  -- Un récurrent sans auto_post reste en attente d'une décision humaine.
  insert into public.budget_recurrings
    (family_id, label, amount_cents, account_id, freq, interval_n, next_due_on, auto_post)
  values (fam, 'Assurance', -3200, courant, 'monthly', 1, current_date - 1, false);

  perform app.post_due_recurrings();
  select count(*) into val from public.budget_transactions
   where label = 'Assurance';
  insert into results values (29, 'Sans auto_post, rien n est pose', '0', val::text, val = 0);

  -- ------------------------------------------------ 9. Cloisonnement entre foyers
  insert into public.families (id, name) values
    ('f0000000-0000-4000-8000-000000000009', 'Famille voisine');
  perform set_config('request.jwt.claims',
    jsonb_build_object('sub', p_id, 'family_id', 'f0000000-0000-4000-8000-000000000009',
                       'member_role', 'parent')::text, true);

  set local role authenticated;
  select count(*) into val from public.budget_transactions;
  reset role;
  insert into results values (30, 'Un foyer ne voit pas le budget d un autre',
    '0', val::text, val = 0);

  perform set_config('request.jwt.claims', null, true);
  delete from public.families where id = 'f0000000-0000-4000-8000-000000000009';
end $$;

select ordre, controle, attendu, obtenu,
       case when ok then 'OK' else 'ECHEC' end as resultat
from results order by ordre;
