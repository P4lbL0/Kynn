-- Kynn 0032 — enchère mensuelle, troisième puits de points.
--
-- Boutique et cagnotte sortent des points de la circulation à prix fixe. Ni
-- l'une ni l'autre ne s'ajuste si les enfants gagnent plus que prévu : c'est
-- l'enchère qui joue ce rôle, parce que son prix est fixé par les soldes réels
-- et non par le parent. Les points du gagnant sont **brûlés**, pas transférés —
-- c'est précisément ce qui régule l'inflation (ARCHITECTURE.md §6c).
--
-- Deux règles de conception qui expliquent la forme du code :
--
--   1. **Miser ne débite pas.** Un enfant qui bloque ses points pendant une
--      semaine ne peut plus rien faire d'autre ; il ne miserait plus. Le débit
--      n'a lieu qu'à la clôture.
--   2. **Le solde du meilleur enchérisseur peut avoir fondu entre-temps.** Dans
--      ce cas on descend au suivant au lieu de creuser un solde négatif. Le
--      solde négatif est réservé au module budget V2, et sous le nom d'« avance ».
--
-- Down :
--   select cron.unschedule('kynn-close-auctions');
--   drop function app.close_due_auctions(), public.close_auction(uuid), public.place_bid(uuid, int);
--   drop table public.auction_bids, public.auctions;
--   drop type public.auction_status;

create type public.auction_status as enum ('open', 'closed', 'cancelled');

create table public.auctions (
  id        uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families on delete cascade,
  reward_id uuid not null references public.rewards on delete restrict,

  -- Mise plancher : évite qu'une récompense rare parte pour trois points parce
  -- que personne n'a osé ouvrir.
  start_points int not null default 10 check (start_points > 0 and start_points <= 100000),

  opens_at  timestamptz not null default now(),
  closes_at timestamptz not null,

  status       public.auction_status not null default 'open',
  winner_id    uuid references public.profiles on delete set null,
  winning_bid  int check (winning_bid > 0),
  closed_at    timestamptz,

  created_by uuid not null references public.profiles,
  created_at timestamptz not null default now(),

  constraint auctions_window check (closes_at > opens_at),
  constraint auctions_winner_has_bid
    check (winner_id is null or winning_bid is not null)
);

create index auctions_family_idx on public.auctions (family_id, closes_at desc);
-- Le job de clôture ne balaie que ce qui est encore ouvert.
create index auctions_due_idx on public.auctions (closes_at) where status = 'open';

create table public.auction_bids (
  id         uuid primary key default gen_random_uuid(),
  auction_id uuid not null references public.auctions on delete cascade,
  family_id  uuid not null references public.families on delete cascade,
  profile_id uuid not null references public.profiles on delete cascade,
  points     int not null check (points > 0),
  created_at timestamptz not null default now()
);

create index auction_bids_auction_idx on public.auction_bids (auction_id, points desc);

alter table public.auctions     enable row level security;
alter table public.auction_bids enable row level security;

-- Les mises s'écrivent uniquement par RPC : sans cela un enfant poserait
-- n'importe quel montant sans contrôle de solde.
revoke insert, update, delete on public.auction_bids from anon, authenticated;

create policy auctions_select on public.auctions
  for select to authenticated using (family_id = app.current_family_id());
create policy auctions_write on public.auctions
  for all to authenticated
  using (family_id = app.current_family_id() and app.is_parent())
  with check (family_id = app.current_family_id() and app.is_parent());

-- Les mises sont visibles de toute la famille : une enchère dont on ne voit pas
-- le prix n'est pas une enchère.
create policy auction_bids_select on public.auction_bids
  for select to authenticated using (family_id = app.current_family_id());


-- -----------------------------------------------------------------------------
-- Miser — ne débite rien
-- -----------------------------------------------------------------------------
create or replace function public.place_bid(p_auction_id uuid, p_points int)
returns public.auction_bids
language plpgsql
security definer
set search_path = ''
as $$
declare
  a        public.auctions%rowtype;
  r        public.rewards%rowtype;
  mise     public.auction_bids%rowtype;
  meilleur int;
  tenant   uuid;
begin
  select * into a from public.auctions
   where id = p_auction_id and family_id = app.current_family_id()
     for update;
  if not found then
    raise exception 'Enchère introuvable' using errcode = 'P0002';
  end if;
  if a.status <> 'open' then
    raise exception 'Cette enchère est terminée' using errcode = 'P0001';
  end if;
  if now() < a.opens_at then
    raise exception 'Cette enchère n''est pas encore ouverte' using errcode = 'P0001';
  end if;
  if now() >= a.closes_at then
    raise exception 'Cette enchère est terminée' using errcode = 'P0001';
  end if;
  if coalesce(p_points, 0) <= 0 then
    raise exception 'Montant invalide' using errcode = 'P0001';
  end if;
  if p_points < a.start_points then
    raise exception 'La mise de départ est de % points', a.start_points using errcode = 'P0001';
  end if;

  select coalesce(max(b.points), 0), (
    select b2.profile_id from public.auction_bids b2
     where b2.auction_id = a.id
     order by b2.points desc, b2.created_at
     limit 1
  )
    into meilleur, tenant
  from public.auction_bids b where b.auction_id = a.id;

  if p_points <= meilleur then
    raise exception 'Il faut miser plus que % points', meilleur using errcode = 'P0001';
  end if;

  -- Contrôle de solde à la mise, même si le débit n'a lieu qu'à la clôture :
  -- laisser miser au-delà de ses moyens revient à promettre une victoire qui
  -- sera retirée le jour de la clôture.
  if app.balance(auth.uid()) < p_points then
    raise exception 'Solde insuffisant' using errcode = 'P0001';
  end if;

  insert into public.auction_bids (auction_id, family_id, profile_id, points)
  values (a.id, a.family_id, auth.uid(), p_points)
  returning * into mise;

  select * into r from public.rewards where id = a.reward_id;

  -- Se faire dépasser sans le savoir, c'est perdre sans avoir joué.
  if tenant is not null and tenant <> auth.uid() then
    perform app.notify(a.family_id, tenant, 'auction.outbid',
                       'Vous avez été dépassé',
                       r.title || ' — ' || p_points::text || ' points', '/boutique');
  end if;

  return mise;
end;
$$;


-- -----------------------------------------------------------------------------
-- Clore — débite le gagnant, brûle les points
-- -----------------------------------------------------------------------------
create or replace function public.close_auction(p_auction_id uuid)
returns public.auctions
language plpgsql
security definer
set search_path = ''
as $$
declare
  a       public.auctions%rowtype;
  r       public.rewards%rowtype;
  pur     public.reward_purchases%rowtype;
  cand    record;
  gagnant uuid;
  montant int;
begin
  select * into a from public.auctions where id = p_auction_id for update;
  if not found then
    raise exception 'Enchère introuvable' using errcode = 'P0002';
  end if;

  -- auth.uid() est nul quand le job de clôture appelle : le contrôle ne
  -- s'applique qu'aux appels venant d'une vraie session, comme dans le moteur.
  if auth.uid() is not null then
    if a.family_id <> app.current_family_id() or not app.is_parent() then
      raise exception 'Seul un parent peut clore une enchère' using errcode = '42501';
    end if;
  end if;

  if a.status <> 'open' then
    raise exception 'Enchère déjà close' using errcode = 'P0001';
  end if;

  select * into r from public.rewards where id = a.reward_id;

  -- Meilleure mise par personne, de la plus forte à la plus faible. On descend
  -- jusqu'à trouver quelqu'un qui a encore les points : un solde qui a fondu
  -- depuis la mise fait perdre le tour, il ne crée pas de dette.
  for cand in
    select b.profile_id, max(b.points) as points, min(b.created_at) as premiere
    from public.auction_bids b
    where b.auction_id = a.id
    group by b.profile_id
    order by max(b.points) desc, min(b.created_at)
  loop
    if app.balance(cand.profile_id) >= cand.points then
      gagnant := cand.profile_id;
      montant := cand.points;
      exit;
    end if;
  end loop;

  if gagnant is null then
    update public.auctions
       set status = 'closed', closed_at = now()
     where id = a.id
    returning * into a;

    perform app.notify(a.family_id, p.id, 'auction.closed',
                       'Enchère terminée sans preneur', r.title, '/boutique')
    from public.profiles p
    where p.family_id = a.family_id and p.role = 'parent' and p.is_active;

    perform app.audit(a.family_id, 'auction.closed', 'auction', a.id, null,
                      jsonb_build_object('gagnant', null));
    return a;
  end if;

  update public.auctions
     set status = 'closed', closed_at = now(), winner_id = gagnant, winning_bid = montant
   where id = a.id
  returning * into a;

  -- Points brûlés : aucune écriture en contrepartie, nulle part. C'est tout
  -- l'intérêt du mécanisme.
  perform app.award_points(a.family_id, gagnant, -montant, 'auction',
                           'auction', a.id, 'Enchère remportée : ' || r.title);

  -- La récompense est attribuée par le même chemin qu'un achat, pour que
  -- l'historique de l'enfant et les effets in-app fonctionnent à l'identique.
  insert into public.reward_purchases
    (family_id, reward_id, profile_id, cost_points, status, decided_at)
  values (a.family_id, r.id, gagnant, montant, 'approved'::public.purchase_status, now())
  returning * into pur;

  perform app.grant_effect(pur.id);

  perform app.notify(a.family_id, p.id, 'auction.closed',
                     'Enchère remportée',
                     (select first_name from public.profiles where id = gagnant)
                       || ' remporte « ' || r.title || ' » pour ' || montant::text || ' points',
                     '/boutique')
  from public.profiles p
  where p.family_id = a.family_id and p.is_active;

  perform app.audit(a.family_id, 'auction.closed', 'auction', a.id, null,
                    jsonb_build_object('gagnant', gagnant, 'montant', montant));

  return a;
end;
$$;


-- Clôture automatique des enchères échues.
create or replace function app.close_due_auctions()
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  a      record;
  closes int := 0;
begin
  for a in
    select id from public.auctions
    where status = 'open' and closes_at <= now()
    order by closes_at
  loop
    perform public.close_auction(a.id);
    closes := closes + 1;
  end loop;

  return closes;
end;
$$;

select cron.schedule(
  'kynn-close-auctions',
  '55 3 * * *',
  $$ select app.close_due_auctions(); $$
);

grant execute on function public.place_bid(uuid, int)   to authenticated;
grant execute on function public.close_auction(uuid)    to authenticated;
