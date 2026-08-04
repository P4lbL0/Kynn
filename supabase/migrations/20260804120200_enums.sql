-- Kynn 0002 — types énumérés.
-- Regroupés en une seule migration : ajouter une valeur à un enum se fait ensuite
-- par `alter type ... add value`, dans une migration dédiée, jamais ici.
--
-- Down : drop type ... (dans l'ordre inverse des dépendances).

create type public.member_role        as enum ('parent', 'child');
create type public.validator_mode     as enum ('any_parent', 'creator_only', 'auto');

create type public.task_type          as enum ('one_off', 'recurring', 'rotating', 'collective', 'habit');
create type public.assignment_mode    as enum ('fixed', 'rotation', 'open', 'all_members');
create type public.recur_freq         as enum ('daily', 'weekly', 'monthly');

create type public.occurrence_status  as enum ('pending', 'claimed', 'done', 'validated', 'rejected', 'skipped', 'expired');
create type public.occurrence_quality as enum ('good', 'partial', 'redo');

create type public.substitution_reason as enum ('chore_pass', 'swap', 'absence', 'manual', 'debt_settlement');

create type public.point_reason as enum (
  'task_validated',
  'quality_bonus',
  'early_bonus',
  'substitution_bonus',
  'penalty',
  'purchase',
  'purchase_refund',
  'transfer_in',
  'transfer_out',
  'currency_conversion',
  'pot_contribution',
  'manual_adjustment',
  'auction'
);

create type public.reward_type     as enum ('privilege', 'material', 'in_app_effect', 'currency');
create type public.effect_type     as enum ('chore_pass', 'double_points', 'streak_shield', 'defer', 'swap_token', 'inspection_immunity', 'first_pick');
create type public.purchase_status as enum ('pending', 'approved', 'rejected', 'fulfilled', 'cancelled');
create type public.swap_status     as enum ('pending', 'accepted', 'declined', 'expired');

create type public.event_kind       as enum ('medical', 'school', 'sport', 'family', 'other');
create type public.event_visibility as enum ('family', 'participants_only');
