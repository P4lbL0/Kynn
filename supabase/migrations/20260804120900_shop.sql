-- Kynn 0009 — boutique, achats, effets in-app.
--
-- Les effets qui déplacent une charge (chore_pass, swap_token) sont appliqués par
-- le moteur de génération, qui écrit obligatoirement au registre d'équité et verse
-- la prime au remplaçant. Voir ARCHITECTURE.md §7.
--
-- Down : drop table public.swap_requests, public.active_effects, public.reward_purchases, public.rewards;

create table public.rewards (
  id        uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families on delete cascade,

  title       text not null check (length(btrim(title)) between 1 and 120),
  description text check (length(description) <= 1000),
  type        public.reward_type not null,
  cost_points int not null check (cost_points > 0 and cost_points <= 100000),

  effect        public.effect_type,
  -- { task_id, occurrences, duration_days, multiplier, uses }
  effect_config jsonb not null default '{}'::jsonb,

  -- Un enfant ne s'octroie pas un pass tout seul si le parent ne le veut pas.
  requires_approval boolean not null default true,

  stock            int      check (stock >= 0),          -- null = illimité
  per_member_limit int      check (per_member_limit > 0),
  cooldown_days    int      check (cooldown_days >= 0),
  min_age          smallint check (min_age between 0 and 25),

  image_path text,
  sort_order smallint not null default 0,
  is_active  boolean not null default true,

  created_by uuid not null references public.profiles,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint rewards_effect_required
    check (type <> 'in_app_effect' or effect is not null),
  constraint rewards_config_is_object
    check (jsonb_typeof(effect_config) = 'object')
);

create index rewards_family_active_idx on public.rewards (family_id, sort_order) where is_active;

create trigger rewards_touch before update on public.rewards
  for each row execute function app.touch_updated_at();

create table public.reward_purchases (
  id        uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families on delete cascade,
  reward_id uuid not null references public.rewards on delete restrict,
  profile_id uuid not null references public.profiles on delete cascade,

  -- Prix figé à l'achat : un parent qui change le tarif ensuite ne réécrit pas l'histoire.
  cost_points int not null check (cost_points > 0),

  status       public.purchase_status not null default 'pending',
  requested_at timestamptz not null default now(),
  decided_by   uuid references public.profiles on delete set null,
  decided_at   timestamptz,
  fulfilled_at timestamptz,
  decline_reason text check (length(decline_reason) <= 300)
);

create index reward_purchases_profile_idx on public.reward_purchases (profile_id, requested_at desc);
create index reward_purchases_pending_idx on public.reward_purchases (family_id, requested_at)
  where status = 'pending';

create table public.active_effects (
  id         uuid primary key default gen_random_uuid(),
  family_id  uuid not null references public.families on delete cascade,
  profile_id uuid not null references public.profiles on delete cascade,

  type   public.effect_type not null,
  config jsonb not null default '{}'::jsonb,

  -- Effets comptés en occurrences (chore_pass) ou bornés dans le temps (double_points).
  remaining int check (remaining >= 0),

  starts_at   timestamptz not null default now(),
  expires_at  timestamptz,
  consumed_at timestamptz,

  source_purchase_id uuid references public.reward_purchases on delete set null,
  created_at timestamptz not null default now(),

  constraint active_effects_bounded
    check (remaining is not null or expires_at is not null),
  constraint active_effects_config_is_object
    check (jsonb_typeof(config) = 'object')
);

create index active_effects_live_idx on public.active_effects (profile_id, type)
  where consumed_at is null;

-- Échange d'occurrence entre membres : exige l'accord explicite du destinataire.
create table public.swap_requests (
  id            uuid primary key default gen_random_uuid(),
  family_id     uuid not null references public.families on delete cascade,
  occurrence_id uuid not null references public.task_occurrences on delete cascade,

  from_profile uuid not null references public.profiles on delete cascade,
  to_profile   uuid not null references public.profiles on delete cascade,
  offer_points int not null default 0 check (offer_points >= 0),

  status       public.swap_status not null default 'pending',
  message      text check (length(message) <= 300),
  created_at   timestamptz not null default now(),
  responded_at timestamptz,
  expires_at   timestamptz not null default (now() + interval '48 hours'),

  constraint swap_requests_distinct_parties check (from_profile <> to_profile)
);

create unique index swap_requests_one_pending_idx
  on public.swap_requests (occurrence_id) where status = 'pending';
create index swap_requests_inbox_idx on public.swap_requests (to_profile, created_at desc)
  where status = 'pending';
