-- Kynn 0011 — notifications applicatives et abonnements Web Push.
--
-- Web Push VAPID, pas de Firebase. Sur iOS le push n'existe que si la PWA est
-- installée sur l'écran d'accueil : l'onboarding l'impose. Voir ARCHITECTURE.md §10.
--
-- Down : drop table public.push_subscriptions, public.notifications;

create table public.notifications (
  id         uuid primary key default gen_random_uuid(),
  family_id  uuid not null references public.families on delete cascade,
  profile_id uuid not null references public.profiles on delete cascade,

  type    text not null check (length(type) between 1 and 60),
  title   text not null check (length(title) between 1 and 120),
  body    text check (length(body) <= 500),
  payload jsonb not null default '{}'::jsonb,

  -- Route à ouvrir au clic sur la notification.
  href text check (length(href) <= 300),

  read_at    timestamptz,
  pushed_at  timestamptz,
  created_at timestamptz not null default now(),

  constraint notifications_payload_is_object check (jsonb_typeof(payload) = 'object')
);

create index notifications_unread_idx on public.notifications (profile_id, created_at desc)
  where read_at is null;
create index notifications_pending_push_idx on public.notifications (created_at)
  where pushed_at is null;

create table public.push_subscriptions (
  id         uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles on delete cascade,

  endpoint text not null unique,
  p256dh   text not null,
  auth     text not null,

  user_agent   text check (length(user_agent) <= 300),
  last_seen_at timestamptz not null default now(),
  created_at   timestamptz not null default now()
);

create index push_subscriptions_profile_idx on public.push_subscriptions (profile_id);
