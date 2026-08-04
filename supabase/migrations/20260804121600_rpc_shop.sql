-- Kynn 0016 — RPC boutique, effets, cagnottes, échanges.
--
-- Règle absolue : tout transfert d'occurrence passe par app.transfer_occurrence,
-- qui écrit au registre d'équité. Aucun chemin alternatif. Voir ARCHITECTURE.md §7.
--
-- Down : drop function public.purchase_reward(uuid), public.decide_purchase(uuid,boolean,text),
--        public.contribute_to_pot(uuid,int), public.create_swap(uuid,uuid,int,text),
--        public.respond_swap(uuid,boolean), public.adjust_points(uuid,int,text),
--        app.transfer_occurrence(uuid,uuid,public.substitution_reason), app.balance(uuid);

create or replace function app.balance(p_profile_id uuid)
returns int
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(sum(delta), 0)::int
  from public.point_transactions
  where profile_id = p_profile_id;
$$;


-- -----------------------------------------------------------------------------
-- Transfert d'occurrence — unique voie autorisée. Écrit toujours la dette.
-- -----------------------------------------------------------------------------
create or replace function app.transfer_occurrence(
  p_occurrence_id uuid,
  p_to_profile    uuid,
  p_reason        public.substitution_reason
)
returns public.task_occurrences
language plpgsql
security definer
set search_path = ''
as $$
declare
  o    public.task_occurrences%rowtype;
  t    public.tasks%rowtype;
  from_profile uuid;
begin
  select * into o from public.task_occurrences where id = p_occurrence_id for update;
  if not found then
    raise exception 'Occurrence introuvable' using errcode = 'P0002';
  end if;
  if o.status not in ('pending', 'claimed') then
    raise exception 'Occurrence déjà traitée' using errcode = 'P0001';
  end if;
  if o.assignee_id is null then
    raise exception 'Occurrence non assignée' using errcode = 'P0001';
  end if;
  if o.assignee_id = p_to_profile then
    raise exception 'Transfert vers le même membre' using errcode = 'P0001';
  end if;
  -- Contrôle direct sur la famille de l'occurrence, et non sur celle de l'appelant :
  -- la fonction doit rester utilisable par le moteur, où auth.uid() est nul.
  if not exists (
    select 1 from public.profiles
    where id = p_to_profile and family_id = o.family_id and is_active
  ) then
    raise exception 'Membre hors de la famille' using errcode = 'P0001';
  end if;

  from_profile := o.assignee_id;
  select * into t from public.tasks where id = o.task_id;

  update public.task_occurrences
     set assignee_id          = p_to_profile,
         original_assignee_id = coalesce(original_assignee_id, from_profile),
         claimed_by           = null,
         status               = 'pending'
   where id = o.id
  returning * into o;

  insert into public.rotation_ledger (family_id, task_id, occurrence_id, from_profile, to_profile, reason)
  values (o.family_id, o.task_id, o.id, from_profile, p_to_profile, p_reason);

  perform app.notify(
    o.family_id, p_to_profile, 'occurrence.transferred',
    'Une tâche vous a été transférée',
    t.title || ' le ' || to_char(o.scheduled_for, 'DD/MM'),
    '/aujourdhui'
  );

  perform app.audit(o.family_id, 'occurrence.transferred', 'task_occurrence', o.id,
                    jsonb_build_object('from', from_profile),
                    jsonb_build_object('to', p_to_profile, 'reason', p_reason));

  return o;
end;
$$;


-- -----------------------------------------------------------------------------
-- Acheter une récompense
-- -----------------------------------------------------------------------------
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

  -- Les points sont débités immédiatement ; un refus les rembourse intégralement.
  insert into public.reward_purchases (family_id, reward_id, profile_id, cost_points, status)
  values (me.family_id, r.id, me.id, r.cost_points,
          case when r.requires_approval then 'pending' else 'approved' end)
  returning * into pur;

  perform app.award_points(me.family_id, me.id, -r.cost_points, 'purchase',
                           'reward_purchase', pur.id, r.title);

  if r.requires_approval then
    perform app.notify(me.family_id, p.id, 'purchase.pending',
                       'Demande de récompense',
                       me.first_name || ' souhaite « ' || r.title || ' »',
                       '/admin/boutique')
    from public.profiles p
    where p.family_id = me.family_id and p.role = 'parent' and p.is_active;
  else
    perform app.grant_effect(pur.id);
  end if;

  return pur;
end;
$$;


-- -----------------------------------------------------------------------------
-- Matérialiser l'effet in-app d'un achat approuvé
-- -----------------------------------------------------------------------------
create or replace function app.grant_effect(p_purchase_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  pur public.reward_purchases%rowtype;
  r   public.rewards%rowtype;
  uses int;
  days int;
begin
  select * into pur from public.reward_purchases where id = p_purchase_id;
  select * into r   from public.rewards          where id = pur.reward_id;

  if r.type <> 'in_app_effect' or r.effect is null then
    update public.reward_purchases set fulfilled_at = now() where id = pur.id;
    return;
  end if;

  uses := coalesce((r.effect_config ->> 'occurrences')::int, (r.effect_config ->> 'uses')::int);
  days := (r.effect_config ->> 'duration_days')::int;

  -- La contrainte active_effects_bounded impose une borne : à défaut, un seul usage.
  if uses is null and days is null then
    uses := 1;
  end if;

  insert into public.active_effects (family_id, profile_id, type, config, remaining, expires_at, source_purchase_id)
  values (
    pur.family_id, pur.profile_id, r.effect, r.effect_config, uses,
    case when days is not null then now() + make_interval(days => days) else null end,
    pur.id
  );

  update public.reward_purchases set fulfilled_at = now() where id = pur.id;
end;
$$;


-- -----------------------------------------------------------------------------
-- Approuver ou refuser un achat
-- -----------------------------------------------------------------------------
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
     set status         = case when p_approve then 'approved' else 'rejected' end,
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
    -- Remboursement intégral : un refus ne coûte rien à l'enfant.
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


-- -----------------------------------------------------------------------------
-- Verser des points à une cagnotte familiale
-- -----------------------------------------------------------------------------
create or replace function public.contribute_to_pot(p_pot_id uuid, p_points int)
returns public.family_pots
language plpgsql
security definer
set search_path = ''
as $$
declare
  pot     public.family_pots%rowtype;
  current int;
begin
  if p_points <= 0 then
    raise exception 'Montant invalide' using errcode = 'P0001';
  end if;

  select * into pot from public.family_pots
   where id = p_pot_id and family_id = app.current_family_id() and is_active
     for update;
  if not found then
    raise exception 'Cagnotte introuvable' using errcode = 'P0002';
  end if;
  if app.balance(auth.uid()) < p_points then
    raise exception 'Solde insuffisant' using errcode = 'P0001';
  end if;

  perform app.award_points(pot.family_id, auth.uid(), -p_points, 'pot_contribution',
                           'family_pot', pot.id, pot.name);

  insert into public.point_transactions (family_id, pot_id, delta, reason, ref_type, ref_id, created_by)
  values (pot.family_id, pot.id, p_points, 'pot_contribution', 'family_pot', pot.id, auth.uid());

  select coalesce(sum(delta), 0)::int into current
  from public.point_transactions where pot_id = pot.id;

  if current >= pot.goal_points and pot.achieved_at is null then
    update public.family_pots set achieved_at = now() where id = pot.id returning * into pot;
    perform app.notify(pot.family_id, p.id, 'pot.achieved',
                       'Objectif atteint',
                       pot.name || coalesce(' — ' || pot.reward_text, ''), '/boutique')
    from public.profiles p
    where p.family_id = pot.family_id and p.is_active;
  end if;

  return pot;
end;
$$;


-- -----------------------------------------------------------------------------
-- Échange d'occurrence entre membres — accord explicite du destinataire
-- -----------------------------------------------------------------------------
create or replace function public.create_swap(
  p_occurrence_id uuid,
  p_to_profile    uuid,
  p_offer_points  int default 0,
  p_message       text default null
)
returns public.swap_requests
language plpgsql
security definer
set search_path = ''
as $$
declare
  o  public.task_occurrences%rowtype;
  sr public.swap_requests%rowtype;
  t  public.tasks%rowtype;
begin
  select * into o from public.task_occurrences
   where id = p_occurrence_id and family_id = app.current_family_id();
  if not found then
    raise exception 'Occurrence introuvable' using errcode = 'P0002';
  end if;
  if o.assignee_id is distinct from auth.uid() then
    raise exception 'Cette tâche ne vous est pas assignée' using errcode = '42501';
  end if;
  if o.status not in ('pending', 'claimed') then
    raise exception 'Occurrence déjà traitée' using errcode = 'P0001';
  end if;
  if not app.in_my_family(p_to_profile) then
    raise exception 'Membre hors de la famille' using errcode = 'P0001';
  end if;
  if p_offer_points > 0 and app.balance(auth.uid()) < p_offer_points then
    raise exception 'Solde insuffisant pour cette offre' using errcode = 'P0001';
  end if;

  select * into t from public.tasks where id = o.task_id;

  insert into public.swap_requests (family_id, occurrence_id, from_profile, to_profile, offer_points, message)
  values (o.family_id, o.id, auth.uid(), p_to_profile, greatest(p_offer_points, 0), p_message)
  returning * into sr;

  perform app.notify(o.family_id, p_to_profile, 'swap.requested',
                     'Proposition d''échange',
                     t.title || ' le ' || to_char(o.scheduled_for, 'DD/MM')
                       || case when p_offer_points > 0 then ' — ' || p_offer_points || ' points' else '' end,
                     '/aujourdhui');

  return sr;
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
     set status = case when p_accept then 'accepted' else 'declined' end,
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


-- -----------------------------------------------------------------------------
-- Ajustement manuel de points par un parent — toujours journalisé
-- -----------------------------------------------------------------------------
create or replace function public.adjust_points(
  p_profile_id uuid,
  p_delta      int,
  p_note       text
)
returns int
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not app.is_parent() then
    raise exception 'Seul un parent peut ajuster les points' using errcode = '42501';
  end if;
  if not app.in_my_family(p_profile_id) then
    raise exception 'Membre hors de la famille' using errcode = '42501';
  end if;
  if p_delta = 0 then
    raise exception 'Ajustement nul' using errcode = 'P0001';
  end if;
  if coalesce(length(btrim(p_note)), 0) = 0 then
    raise exception 'Un motif est obligatoire' using errcode = 'P0001';
  end if;

  perform app.award_points(app.current_family_id(), p_profile_id, p_delta,
                           case when p_delta > 0 then 'manual_adjustment' else 'penalty' end,
                           'manual', null, p_note);

  perform app.notify(app.current_family_id(), p_profile_id, 'points.adjusted',
                     case when p_delta > 0 then 'Points ajoutés' else 'Points retirés' end,
                     p_delta::text || ' points — ' || p_note, '/moi');

  perform app.audit(app.current_family_id(), 'points.adjusted', 'profile', p_profile_id,
                    null, jsonb_build_object('delta', p_delta, 'note', p_note));

  return app.balance(p_profile_id);
end;
$$;

grant execute on function public.purchase_reward(uuid)                      to authenticated;
grant execute on function public.decide_purchase(uuid, boolean, text)       to authenticated;
grant execute on function public.contribute_to_pot(uuid, int)               to authenticated;
grant execute on function public.create_swap(uuid, uuid, int, text)         to authenticated;
grant execute on function public.respond_swap(uuid, boolean)                to authenticated;
grant execute on function public.adjust_points(uuid, int, text)             to authenticated;
