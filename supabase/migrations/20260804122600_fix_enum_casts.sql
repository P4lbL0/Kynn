-- Kynn 0026 — correctif : transtypage explicite des CASE vers les enums.
--
-- Défaut trouvé par tests/e2e/parcours.mjs :
--   column "status" is of type public.purchase_status but expression is of type text
--
-- Un `case when ... then 'pending' else 'approved' end` produit du text : les
-- littéraux sont de type inconnu et PostgreSQL résout l'expression en text
-- avant de connaître la colonne cible. Le contexte de la colonne ne traverse
-- pas le CASE, contrairement à un littéral nu qui, lui, se coerce très bien.
--
-- Trois fonctions étaient concernées : purchase_reward (insertion),
-- decide_purchase et respond_swap (mises à jour). La boutique était donc
-- entièrement inopérante, sans qu'aucun test de base ne le montre puisque
-- ces chemins n'étaient exercés que par l'application.
--
-- Down : reprendre les versions des migrations 0016.

create or replace function public.purchase_reward(p_reward_id uuid)
returns public.reward_purchases
language plpgsql
security definer
set search_path = ''
as $$
declare
  r   public.rewards%rowtype;
  me  public.profiles%rowtype;
  pur public.reward_purchases%rowtype;
  sold int;
  mine int;
  last_at timestamptz;
begin
  select * into me from public.profiles where id = auth.uid();
  if not found then
    raise exception 'Profil introuvable' using errcode = 'P0002';
  end if;

  select * into r from public.rewards
   where id = p_reward_id and family_id = me.family_id and is_active
     for update;
  if not found then
    raise exception 'Récompense indisponible' using errcode = 'P0002';
  end if;

  if r.min_age is not null then
    if me.birth_date is null
       or extract(year from age(current_date, me.birth_date)) < r.min_age then
      raise exception 'Récompense réservée aux % ans et plus', r.min_age using errcode = 'P0001';
    end if;
  end if;

  if r.stock is not null then
    select count(*)::int into sold from public.reward_purchases
     where reward_id = r.id and status in ('pending', 'approved', 'fulfilled');
    if sold >= r.stock then
      raise exception 'Stock épuisé' using errcode = 'P0001';
    end if;
  end if;

  if r.per_member_limit is not null then
    select count(*)::int into mine from public.reward_purchases
     where reward_id = r.id and profile_id = me.id and status in ('pending', 'approved', 'fulfilled');
    if mine >= r.per_member_limit then
      raise exception 'Limite atteinte pour cette récompense' using errcode = 'P0001';
    end if;
  end if;

  if r.cooldown_days is not null and r.cooldown_days > 0 then
    select max(requested_at) into last_at from public.reward_purchases
     where reward_id = r.id and profile_id = me.id and status in ('pending', 'approved', 'fulfilled');
    if last_at is not null and last_at > now() - make_interval(days => r.cooldown_days) then
      raise exception 'Disponible à nouveau dans % jours',
        ceil(extract(epoch from (last_at + make_interval(days => r.cooldown_days)) - now()) / 86400)::int
        using errcode = 'P0001';
    end if;
  end if;

  if app.balance(me.id) < r.cost_points then
    raise exception 'Solde insuffisant' using errcode = 'P0001';
  end if;

  insert into public.reward_purchases (family_id, reward_id, profile_id, cost_points, status)
  values (
    me.family_id, r.id, me.id, r.cost_points,
    (case when r.requires_approval then 'pending' else 'approved' end)::public.purchase_status
  )
  returning * into pur;

  perform app.award_points(me.family_id, me.id, -r.cost_points, 'purchase',
                           'reward_purchase', pur.id, r.title);

  if r.requires_approval then
    perform app.notify(me.family_id, p.id, 'purchase.pending',
                       'Demande de récompense',
                       me.first_name || ' souhaite « ' || r.title || ' »',
                       '/admin')
    from public.profiles p
    where p.family_id = me.family_id and p.role = 'parent' and p.is_active;
  else
    perform app.grant_effect(pur.id);
  end if;

  return pur;
end;
$$;


create or replace function public.decide_purchase(
  p_purchase_id uuid,
  p_approve     boolean,
  p_reason      text default null
)
returns public.reward_purchases
language plpgsql
security definer
set search_path = ''
as $$
declare
  pur public.reward_purchases%rowtype;
  r   public.rewards%rowtype;
begin
  if not app.is_parent() then
    raise exception 'Seul un parent peut décider' using errcode = '42501';
  end if;

  select * into pur from public.reward_purchases
   where id = p_purchase_id and family_id = app.current_family_id()
     for update;
  if not found then
    raise exception 'Demande introuvable' using errcode = 'P0002';
  end if;
  if pur.status <> 'pending' then
    raise exception 'Demande déjà traitée' using errcode = 'P0001';
  end if;

  select * into r from public.rewards where id = pur.reward_id;

  update public.reward_purchases
     set status         = (case when p_approve then 'approved' else 'rejected' end)::public.purchase_status,
         decided_by     = auth.uid(),
         decided_at     = now(),
         decline_reason = case when p_approve then null else p_reason end
   where id = pur.id
  returning * into pur;

  if p_approve then
    perform app.grant_effect(pur.id);
    perform app.notify(pur.family_id, pur.profile_id, 'purchase.approved',
                       'Récompense accordée', r.title, '/moi');
  else
    perform app.award_points(pur.family_id, pur.profile_id, pur.cost_points, 'purchase_refund',
                             'reward_purchase', pur.id, 'Remboursement : ' || r.title);
    perform app.notify(pur.family_id, pur.profile_id, 'purchase.rejected',
                       'Demande refusée',
                       r.title || coalesce(' — ' || p_reason, '') || ' (points remboursés)', '/boutique');
  end if;

  perform app.audit(pur.family_id, 'purchase.decided', 'reward_purchase', pur.id,
                    null, jsonb_build_object('approved', p_approve, 'reason', p_reason));

  return pur;
end;
$$;


create or replace function public.respond_swap(p_swap_id uuid, p_accept boolean)
returns public.swap_requests
language plpgsql
security definer
set search_path = ''
as $$
declare
  sr public.swap_requests%rowtype;
begin
  select * into sr from public.swap_requests
   where id = p_swap_id and family_id = app.current_family_id()
     for update;
  if not found then
    raise exception 'Demande introuvable' using errcode = 'P0002';
  end if;
  if sr.to_profile <> auth.uid() then
    raise exception 'Cette demande ne vous est pas adressée' using errcode = '42501';
  end if;
  if sr.status <> 'pending' then
    raise exception 'Demande déjà traitée' using errcode = 'P0001';
  end if;
  if sr.expires_at < now() then
    update public.swap_requests set status = 'expired' where id = sr.id returning * into sr;
    return sr;
  end if;

  update public.swap_requests
     set status = (case when p_accept then 'accepted' else 'declined' end)::public.swap_status,
         responded_at = now()
   where id = sr.id
  returning * into sr;

  if p_accept then
    perform app.transfer_occurrence(sr.occurrence_id, sr.to_profile, 'swap');

    if sr.offer_points > 0 then
      perform app.award_points(sr.family_id, sr.from_profile, -sr.offer_points, 'transfer_out',
                               'swap_request', sr.id, 'Échange de tâche');
      perform app.award_points(sr.family_id, sr.to_profile, sr.offer_points, 'transfer_in',
                               'swap_request', sr.id, 'Échange de tâche');
    end if;
  end if;

  perform app.notify(sr.family_id, sr.from_profile,
                     case when p_accept then 'swap.accepted' else 'swap.declined' end,
                     case when p_accept then 'Échange accepté' else 'Échange refusé' end,
                     null, '/aujourdhui');

  return sr;
end;
$$;
