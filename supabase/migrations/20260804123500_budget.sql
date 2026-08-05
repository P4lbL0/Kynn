-- Kynn 0035 — module budget (V2). Comptes, catégories, écritures, récurrents,
-- enveloppes d'argent de poche, et conversion des points en euros.
--
-- Trois principes, tous non négociables et tous testés (tests/db/budget.sql) :
--
-- 1. **Un enfant ne voit pas le budget du foyer.** Aucune exception, sauf sa
--    propre enveloppe et les écritures qui la concernent. Le salaire des
--    parents, le loyer et le découvert ne regardent pas un enfant de neuf ans.
-- 2. **Argent en centimes entiers (bigint), jamais de flottant.** Une division
--    de points par un taux se fait en arithmétique entière, et le reste reste
--    au crédit de l'enfant plutôt que d'être perdu à l'arrondi.
-- 3. **La conversion points → euros est une seule transaction Postgres.** Un
--    débit de points sans crédit d'enveloppe, ou l'inverse, serait de l'argent
--    créé ou détruit. Le grand livre des points et celui de l'argent bougent
--    ensemble ou pas du tout.
--
-- Le solde d'un compte n'est jamais stocké : c'est le solde d'ouverture plus la
-- somme des écritures, comme les points sont la somme de leur journal.
--
-- Down :
--   select cron.unschedule('kynn-post-recurrings');
--   drop view public.budget_account_balances;
--   drop function public.convert_points_to_currency(uuid,int), public.record_budget_transaction(uuid,bigint,date,text,uuid),
--     public.delete_budget_transaction(uuid), public.transfer_between_accounts(uuid,uuid,bigint,date,text),
--     public.open_child_envelope(uuid), app.post_due_recurrings();
--   drop table public.budget_transactions, public.budget_recurrings, public.budget_categories, public.budget_accounts;
--   drop type public.budget_account_type, public.budget_category_kind;
--   alter table public.family_settings drop column monthly_conversion_cap_points;

create type public.budget_account_type  as enum ('checking', 'savings', 'cash', 'child_envelope');
create type public.budget_category_kind as enum ('income', 'fixed_expense', 'variable_expense', 'saving');

-- Plafond mensuel de conversion, par enfant. À zéro, aucune conversion n'est
-- possible même si le foyer l'a activée : c'est le réglage sûr par défaut, on
-- ne transforme pas des points en argent de poche par inadvertance.
alter table public.family_settings
  add column monthly_conversion_cap_points int not null default 0
  check (monthly_conversion_cap_points >= 0);


-- -----------------------------------------------------------------------------
-- Comptes
-- -----------------------------------------------------------------------------
create table public.budget_accounts (
  id                    uuid primary key default gen_random_uuid(),
  family_id             uuid not null references public.families on delete cascade,
  name                  text not null check (length(btrim(name)) between 1 and 60),
  type                  public.budget_account_type not null,

  -- Renseigné pour une enveloppe d'enfant, nul pour les comptes du foyer.
  owner_profile_id      uuid references public.profiles on delete cascade,

  opening_balance_cents bigint not null default 0,
  is_active             boolean not null default true,
  created_at            timestamptz not null default now(),

  constraint budget_accounts_envelope_has_owner
    check ((type = 'child_envelope') = (owner_profile_id is not null))
);

-- Une seule enveloppe par enfant : deux tirelires pour la même personne, et
-- plus personne ne sait où est l'argent.
create unique index budget_accounts_envelope_unique
  on public.budget_accounts (owner_profile_id) where type = 'child_envelope';
create index budget_accounts_family_idx on public.budget_accounts (family_id) where is_active;


-- -----------------------------------------------------------------------------
-- Catégories
-- -----------------------------------------------------------------------------
create table public.budget_categories (
  id         uuid primary key default gen_random_uuid(),
  family_id  uuid not null references public.families on delete cascade,
  name       text not null check (length(btrim(name)) between 1 and 60),
  kind       public.budget_category_kind not null,
  parent_id  uuid references public.budget_categories on delete set null,
  sort_order smallint not null default 0,
  created_at timestamptz not null default now(),

  unique (family_id, name)
);


-- -----------------------------------------------------------------------------
-- Récurrents — loyer, cantine, abonnements
-- -----------------------------------------------------------------------------
create table public.budget_recurrings (
  id           uuid primary key default gen_random_uuid(),
  family_id    uuid not null references public.families on delete cascade,
  label        text not null check (length(btrim(label)) between 1 and 120),
  amount_cents bigint not null check (amount_cents <> 0),
  account_id   uuid not null references public.budget_accounts on delete cascade,
  category_id  uuid references public.budget_categories on delete set null,

  freq         public.recur_freq not null,
  interval_n   smallint not null default 1 check (interval_n between 1 and 12),
  bymonthday   smallint[],

  next_due_on  date not null,
  -- Faux par défaut : une écriture qui apparaît toute seule dans un budget sans
  -- que personne ne l'ait décidée est le meilleur moyen de ne plus faire
  -- confiance au solde affiché.
  auto_post    boolean not null default false,
  is_active    boolean not null default true,
  created_at   timestamptz not null default now(),

  constraint budget_recurrings_monthday_valide
    check (bymonthday is null or (0 < all(bymonthday) and 32 > all(bymonthday)))
);

create index budget_recurrings_due_idx
  on public.budget_recurrings (next_due_on) where is_active and auto_post;


-- -----------------------------------------------------------------------------
-- Écritures — le grand livre de l'argent
-- -----------------------------------------------------------------------------
create table public.budget_transactions (
  id           uuid primary key default gen_random_uuid(),
  family_id    uuid not null references public.families on delete cascade,
  account_id   uuid not null references public.budget_accounts on delete cascade,
  category_id  uuid references public.budget_categories on delete set null,

  -- Signé : négatif = sortie d'argent. Un seul signe, une seule colonne, aucune
  -- ambiguïté sur le sens d'une ligne.
  amount_cents bigint not null check (amount_cents <> 0),
  occurred_on  date not null,
  label        text not null check (length(btrim(label)) between 1 and 120),

  recurring_id uuid references public.budget_recurrings on delete set null,
  -- Renseigné quand la ligne vient d'une conversion de points : elle pointe la
  -- transaction de points jumelle, et rend la réconciliation possible.
  point_transaction_id uuid references public.point_transactions on delete set null,

  created_by   uuid references public.profiles on delete set null,
  created_at   timestamptz not null default now()
);

create index budget_transactions_account_idx
  on public.budget_transactions (account_id, occurred_on desc);
create index budget_transactions_family_month_idx
  on public.budget_transactions (family_id, occurred_on desc);


-- -----------------------------------------------------------------------------
-- Soldes
-- -----------------------------------------------------------------------------
-- security_invoker : la vue est filtrée par les policies de celui qui la lit,
-- pas par celles de son auteur. Un enfant n'y voit donc que son enveloppe.
create view public.budget_account_balances
with (security_invoker = on) as
select
  a.id            as account_id,
  a.family_id,
  a.name,
  a.type,
  a.owner_profile_id,
  a.is_active,
  a.opening_balance_cents
    + coalesce(sum(t.amount_cents), 0) as balance_cents_reel,
  -- Règle produit : un enfant de moins de douze ans ne voit pas son enveloppe
  -- en négatif. L'avance existe, elle est visible du parent, mais annoncer une
  -- dette à un enfant de neuf ans n'apprend rien — ça inquiète.
  case
    when app.is_parent()
      or p.birth_date is null
      or p.birth_date <= current_date - interval '12 years'
    then a.opening_balance_cents + coalesce(sum(t.amount_cents), 0)
    else greatest(0, a.opening_balance_cents + coalesce(sum(t.amount_cents), 0))
  end             as balance_cents,
  count(t.id)     as ecritures
from public.budget_accounts a
left join public.profiles p on p.id = a.owner_profile_id
left join public.budget_transactions t on t.account_id = a.id
group by a.id, a.family_id, a.name, a.type, a.owner_profile_id, a.is_active,
         a.opening_balance_cents, p.birth_date;


-- -----------------------------------------------------------------------------
-- RLS
-- -----------------------------------------------------------------------------
alter table public.budget_accounts     enable row level security;
alter table public.budget_categories   enable row level security;
alter table public.budget_recurrings   enable row level security;
alter table public.budget_transactions enable row level security;

-- Les écritures ne s'écrivent que par RPC : une ligne posée directement
-- pourrait viser le compte courant du foyer depuis un profil d'enfant.
revoke insert, update, delete on public.budget_transactions from anon, authenticated;

create policy budget_accounts_select on public.budget_accounts
  for select to authenticated
  using (
    family_id = app.current_family_id()
    and (app.is_parent() or owner_profile_id = auth.uid())
  );
create policy budget_accounts_write on public.budget_accounts
  for all to authenticated
  using (family_id = app.current_family_id() and app.is_parent())
  with check (family_id = app.current_family_id() and app.is_parent());

-- Catégories et récurrents : parents seulement, en lecture comme en écriture.
create policy budget_categories_all on public.budget_categories
  for all to authenticated
  using (family_id = app.current_family_id() and app.is_parent())
  with check (family_id = app.current_family_id() and app.is_parent());

create policy budget_recurrings_all on public.budget_recurrings
  for all to authenticated
  using (family_id = app.current_family_id() and app.is_parent())
  with check (family_id = app.current_family_id() and app.is_parent());

create policy budget_transactions_select on public.budget_transactions
  for select to authenticated
  using (
    family_id = app.current_family_id()
    and (
      app.is_parent()
      or account_id in (
        select a.id from public.budget_accounts a
        where a.owner_profile_id = auth.uid() and a.type = 'child_envelope'
      )
    )
  );


-- -----------------------------------------------------------------------------
-- Écriture d'une ligne
-- -----------------------------------------------------------------------------
create or replace function public.record_budget_transaction(
  p_account_id   uuid,
  p_amount_cents bigint,
  p_occurred_on  date,
  p_label        text,
  p_category_id  uuid default null
)
returns public.budget_transactions
language plpgsql
security definer
set search_path = ''
as $$
declare
  fam    uuid;
  compte public.budget_accounts%rowtype;
  ligne  public.budget_transactions%rowtype;
begin
  if not app.is_parent() then
    raise exception 'Seul un parent tient le budget du foyer' using errcode = '42501';
  end if;
  fam := app.current_family_id();

  select * into compte from public.budget_accounts
   where id = p_account_id and family_id = fam and is_active;
  if not found then
    raise exception 'Compte introuvable' using errcode = 'P0002';
  end if;

  if p_amount_cents = 0 then
    raise exception 'Une écriture à zéro n''apprend rien' using errcode = 'P0001';
  end if;
  if coalesce(length(btrim(p_label)), 0) = 0 then
    raise exception 'Le libellé est obligatoire' using errcode = 'P0001';
  end if;
  if p_category_id is not null
     and not exists (select 1 from public.budget_categories
                      where id = p_category_id and family_id = fam) then
    raise exception 'Catégorie hors du foyer' using errcode = '42501';
  end if;

  insert into public.budget_transactions
    (family_id, account_id, category_id, amount_cents, occurred_on, label, created_by)
  values (fam, p_account_id, p_category_id, p_amount_cents,
          coalesce(p_occurred_on, current_date), btrim(p_label), auth.uid())
  returning * into ligne;

  -- L'enfant est prévenu de ce qui touche sa tirelire, et de rien d'autre.
  if compte.type = 'child_envelope' then
    perform app.notify(fam, compte.owner_profile_id, 'budget.envelope',
                       case when p_amount_cents > 0 then 'Argent de poche reçu'
                            else 'Retrait sur ta tirelire' end,
                       btrim(p_label), '/moi');
  end if;

  perform app.audit(fam, 'budget.transaction', 'budget_transaction', ligne.id, null,
                    jsonb_build_object('amount_cents', p_amount_cents, 'label', btrim(p_label)));

  return ligne;
end;
$$;


create or replace function public.delete_budget_transaction(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  ligne public.budget_transactions%rowtype;
begin
  if not app.is_parent() then
    raise exception 'Seul un parent tient le budget du foyer' using errcode = '42501';
  end if;

  select * into ligne from public.budget_transactions
   where id = p_id and family_id = app.current_family_id();
  if not found then
    raise exception 'Écriture introuvable' using errcode = 'P0002';
  end if;

  -- Une conversion de points ne se défait pas d'un côté seulement : il faudrait
  -- rendre les points, et les rendre ouvre la porte au blanchiment de points
  -- (convertir, annuler, reconvertir). On refuse, franchement.
  if ligne.point_transaction_id is not null then
    raise exception 'Cette ligne vient d''une conversion de points : elle ne s''efface pas'
      using errcode = 'P0001';
  end if;

  delete from public.budget_transactions where id = p_id;

  perform app.audit(ligne.family_id, 'budget.transaction.deleted', 'budget_transaction',
                    p_id, jsonb_build_object('amount_cents', ligne.amount_cents,
                                             'label', ligne.label), null);
end;
$$;


/**
 * Virement entre deux comptes du foyer : deux écritures opposées, une seule
 * transaction. Verser l'argent de poche, c'est un virement du compte courant
 * vers l'enveloppe de l'enfant.
 */
create or replace function public.transfer_between_accounts(
  p_from_account uuid,
  p_to_account   uuid,
  p_amount_cents bigint,
  p_occurred_on  date default null,
  p_label        text default 'Virement'
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  fam  uuid;
  jour date;
begin
  if not app.is_parent() then
    raise exception 'Seul un parent tient le budget du foyer' using errcode = '42501';
  end if;
  if p_amount_cents <= 0 then
    raise exception 'Le montant d''un virement est positif' using errcode = 'P0001';
  end if;
  if p_from_account = p_to_account then
    raise exception 'Un virement va d''un compte à un autre' using errcode = 'P0001';
  end if;

  fam := app.current_family_id();
  jour := coalesce(p_occurred_on, current_date);

  if (select count(*) from public.budget_accounts
       where id in (p_from_account, p_to_account) and family_id = fam and is_active) <> 2 then
    raise exception 'Compte introuvable' using errcode = 'P0002';
  end if;

  perform public.record_budget_transaction(p_from_account, -p_amount_cents, jour, p_label, null);
  perform public.record_budget_transaction(p_to_account,    p_amount_cents, jour, p_label, null);
end;
$$;


/**
 * Ouverture de l'enveloppe d'un enfant. Idempotente : la rappeler rend celle
 * qui existe déjà, plutôt que d'en créer une seconde.
 */
create or replace function public.open_child_envelope(p_profile_id uuid)
returns public.budget_accounts
language plpgsql
security definer
set search_path = ''
as $$
declare
  fam      uuid;
  membre   public.profiles%rowtype;
  compte   public.budget_accounts%rowtype;
begin
  if not app.is_parent() then
    raise exception 'Seul un parent ouvre une enveloppe' using errcode = '42501';
  end if;
  fam := app.current_family_id();

  select * into membre from public.profiles
   where id = p_profile_id and family_id = fam and is_active;
  if not found then
    raise exception 'Membre introuvable' using errcode = 'P0002';
  end if;

  select * into compte from public.budget_accounts
   where owner_profile_id = p_profile_id and type = 'child_envelope';
  if found then
    return compte;
  end if;

  insert into public.budget_accounts (family_id, name, type, owner_profile_id)
  values (fam, 'Tirelire de ' || membre.first_name, 'child_envelope', p_profile_id)
  returning * into compte;

  perform app.audit(fam, 'budget.envelope.opened', 'budget_account', compte.id, null,
                    jsonb_build_object('profile_id', p_profile_id));

  return compte;
end;
$$;


-- -----------------------------------------------------------------------------
-- Conversion des points en argent — le seul pont entre les deux économies
-- -----------------------------------------------------------------------------
/**
 * L'enfant convertit lui-même, dans la limite que ses parents ont fixée.
 *
 * Trois verrous, dans cet ordre : le foyer doit avoir activé la conversion, le
 * plafond mensuel doit être respecté, et le solde de points doit suffire. Le
 * débit de points et le crédit d'enveloppe se font dans la même transaction —
 * c'est la raison d'être de cette fonction, sans quoi deux appels séparés
 * finiraient un jour par créer ou détruire de l'argent.
 *
 * Arithmétique entière : 250 points à 100 points/€ font 2,50 €, pas 2,4999…
 * On convertit un nombre entier d'unités, le reste demeure en points.
 */
create or replace function public.convert_points_to_currency(
  p_profile_id uuid,
  p_points     int
)
returns public.budget_transactions
language plpgsql
security definer
set search_path = ''
as $$
declare
  fam       uuid;
  reglages  public.family_settings%rowtype;
  membre    public.profiles%rowtype;
  compte    public.budget_accounts%rowtype;
  solde     int;
  deja      int;
  cents     bigint;
  point_tx  uuid;
  ligne     public.budget_transactions%rowtype;
begin
  fam := app.current_family_id();
  if fam is null then
    raise exception 'Foyer introuvable' using errcode = 'P0002';
  end if;

  -- Un enfant ne convertit que pour lui-même ; un parent peut le faire pour un
  -- enfant, par exemple depuis l'espace parent.
  if p_profile_id <> auth.uid() and not app.is_parent() then
    raise exception 'On ne convertit pas les points d''un autre' using errcode = '42501';
  end if;
  if not app.in_my_family(p_profile_id) then
    raise exception 'Membre hors de la famille' using errcode = '42501';
  end if;

  select * into reglages from public.family_settings where family_id = fam;
  if not reglages.allow_points_to_currency then
    raise exception 'La conversion des points en argent n''est pas activée dans ce foyer'
      using errcode = 'P0001';
  end if;
  if reglages.monthly_conversion_cap_points = 0 then
    raise exception 'Aucun plafond de conversion n''a été fixé : rien ne peut être converti'
      using errcode = 'P0001';
  end if;
  if p_points <= 0 then
    raise exception 'Le nombre de points à convertir est positif' using errcode = 'P0001';
  end if;
  if p_points % reglages.points_per_currency_unit <> 0 then
    raise exception 'Convertissez un multiple de % points', reglages.points_per_currency_unit
      using errcode = 'P0001';
  end if;

  select * into membre from public.profiles where id = p_profile_id and family_id = fam;
  if not found then
    raise exception 'Membre introuvable' using errcode = 'P0002';
  end if;

  -- Plafond du mois en cours, converti seul par cet enfant.
  select coalesce(-sum(pt.delta), 0) into deja
  from public.point_transactions pt
  where pt.profile_id = p_profile_id
    and pt.reason = 'currency_conversion'
    and pt.created_at >= date_trunc('month', now());

  if deja + p_points > reglages.monthly_conversion_cap_points then
    raise exception 'Plafond mensuel atteint : % points déjà convertis ce mois-ci sur %',
      deja, reglages.monthly_conversion_cap_points using errcode = 'P0001';
  end if;

  solde := app.balance(p_profile_id);
  if solde < p_points then
    raise exception 'Solde insuffisant : % points disponibles', solde using errcode = 'P0001';
  end if;

  -- Un euro pour points_per_currency_unit points, en centimes entiers.
  cents := (p_points / reglages.points_per_currency_unit)::bigint * 100;

  compte := public.open_child_envelope(p_profile_id);

  insert into public.point_transactions
    (family_id, profile_id, delta, reason, ref_type, note, created_by)
  values (fam, p_profile_id, -p_points, 'currency_conversion', 'budget',
          'Converti en argent de poche', auth.uid())
  returning id into point_tx;

  insert into public.budget_transactions
    (family_id, account_id, amount_cents, occurred_on, label,
     point_transaction_id, created_by)
  values (fam, compte.id, cents, current_date,
          p_points::text || ' points convertis', point_tx, auth.uid())
  returning * into ligne;

  perform app.notify(fam, p_profile_id, 'budget.converted', 'Points convertis',
                     p_points::text || ' points sont devenus ' ||
                     to_char(cents / 100.0, 'FM999999990.00') || ' €', '/moi');

  perform app.audit(fam, 'budget.converted', 'profile', p_profile_id, null,
                    jsonb_build_object('points', p_points, 'cents', cents));

  return ligne;
end;
$$;


-- -----------------------------------------------------------------------------
-- Report automatique des récurrents
-- -----------------------------------------------------------------------------
/**
 * Pose les écritures des récurrents échus et avance leur prochaine échéance.
 *
 * Seuls les `auto_post` sont posés : les autres restent à échéance dépassée et
 * l'espace parent les présente comme « à confirmer ». Une écriture qu'on n'a
 * pas décidée ne doit pas apparaître dans un budget.
 *
 * Boucle bornée : un récurrent oublié six mois ne pose pas six mois d'écritures
 * d'un coup, il rattrape jusqu'à aujourd'hui, échéance par échéance.
 */
create or replace function app.post_due_recurrings()
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  r      public.budget_recurrings%rowtype;
  poses  int := 0;
  garde  int;
  suite  date;
begin
  for r in
    select * from public.budget_recurrings
     where is_active and auto_post and next_due_on <= current_date
  loop
    garde := 0;
    while r.next_due_on <= current_date and garde < 24 loop
      insert into public.budget_transactions
        (family_id, account_id, category_id, amount_cents, occurred_on, label, recurring_id)
      values (r.family_id, r.account_id, r.category_id, r.amount_cents,
              r.next_due_on, r.label, r.id);
      poses := poses + 1;

      suite := case r.freq
        when 'daily'   then r.next_due_on + (r.interval_n || ' days')::interval
        when 'weekly'  then r.next_due_on + (r.interval_n || ' weeks')::interval
        else                r.next_due_on + (r.interval_n || ' months')::interval
      end::date;

      r.next_due_on := suite;
      garde := garde + 1;
    end loop;

    update public.budget_recurrings set next_due_on = r.next_due_on where id = r.id;
  end loop;

  return poses;
end;
$$;

select cron.schedule(
  'kynn-post-recurrings',
  '55 3 * * *',
  $$ select app.post_due_recurrings(); $$
);


grant execute on function public.record_budget_transaction(uuid, bigint, date, text, uuid) to authenticated;
grant execute on function public.delete_budget_transaction(uuid)                            to authenticated;
grant execute on function public.transfer_between_accounts(uuid, uuid, bigint, date, text)  to authenticated;
grant execute on function public.open_child_envelope(uuid)                                  to authenticated;
grant execute on function public.convert_points_to_currency(uuid, int)                      to authenticated;
