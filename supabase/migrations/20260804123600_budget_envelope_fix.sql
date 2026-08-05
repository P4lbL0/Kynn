-- Kynn 0036 — correctif : la conversion échouait pour l'enfant lui-même.
--
--   ERROR 42501: Seul un parent ouvre une enveloppe
--
-- convert_points_to_currency appelait la RPC publique open_child_envelope, qui
-- exige d'être parent. Or la conversion est justement le geste de l'enfant : la
-- première conversion de chaque enfant échouait donc systématiquement, tant que
-- personne n'avait ouvert sa tirelire à la main.
--
-- La création d'enveloppe descend dans `app`, sans contrôle de rôle : c'est
-- l'appelant qui a déjà vérifié qui a le droit de faire quoi. Les deux RPC
-- publiques gardent leurs contrôles, chacune selon son usage.
--
-- Down : reprendre les versions de la migration 0035.

create or replace function app.ensure_child_envelope(p_family_id uuid, p_profile_id uuid)
returns public.budget_accounts
language plpgsql
security definer
set search_path = ''
as $$
declare
  membre public.profiles%rowtype;
  compte public.budget_accounts%rowtype;
begin
  select * into compte from public.budget_accounts
   where owner_profile_id = p_profile_id and type = 'child_envelope';
  if found then
    return compte;
  end if;

  select * into membre from public.profiles
   where id = p_profile_id and family_id = p_family_id and is_active;
  if not found then
    raise exception 'Membre introuvable' using errcode = 'P0002';
  end if;

  insert into public.budget_accounts (family_id, name, type, owner_profile_id)
  values (p_family_id, 'Tirelire de ' || membre.first_name, 'child_envelope', p_profile_id)
  returning * into compte;

  perform app.audit(p_family_id, 'budget.envelope.opened', 'budget_account', compte.id, null,
                    jsonb_build_object('profile_id', p_profile_id));

  return compte;
end;
$$;


create or replace function public.open_child_envelope(p_profile_id uuid)
returns public.budget_accounts
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not app.is_parent() then
    raise exception 'Seul un parent ouvre une enveloppe' using errcode = '42501';
  end if;
  return app.ensure_child_envelope(app.current_family_id(), p_profile_id);
end;
$$;


-- Reprise de la 0035, à l'identique sauf la ligne d'ouverture de l'enveloppe.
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

  cents := (p_points / reglages.points_per_currency_unit)::bigint * 100;

  compte := app.ensure_child_envelope(fam, p_profile_id);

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
