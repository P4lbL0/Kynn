-- Kynn 0013 — Row Level Security, toutes tables.
--
-- Règle générale (ARCHITECTURE.md §8) :
--   lectures par RLS, écritures par RPC.
-- Une table sans policy d'écriture est en lecture seule pour le client : c'est
-- volontaire pour tout ce qui porte une règle métier (points, équité, effets,
-- occurrences, achats). Seules les fonctions SECURITY DEFINER y écrivent.
--
-- Les fonctions app.* sont SECURITY DEFINER et appartiennent au propriétaire des
-- tables : elles ne repassent donc pas par les policies, ce qui évite toute
-- récursion entre policies qui se référencent mutuellement.
--
-- Down : alter table ... disable row level security; drop policy ...;

-- -----------------------------------------------------------------------------
-- Helper de visibilité d'un événement (évite la récursion events <-> participants)
-- -----------------------------------------------------------------------------
create or replace function app.can_see_event(p_event uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.events e
    where e.id = p_event
      and e.family_id = app.current_family_id()
      and (
        e.visibility = 'family'
        or app.is_parent()
        or exists (
          select 1 from public.event_participants ep
          where ep.event_id = e.id and ep.profile_id = auth.uid()
        )
      )
  );
$$;

grant execute on function app.can_see_event(uuid) to authenticated, service_role;


-- -----------------------------------------------------------------------------
-- Activation
-- -----------------------------------------------------------------------------
alter table public.families            enable row level security;
alter table public.family_settings     enable row level security;
alter table public.profiles            enable row level security;
alter table public.task_categories     enable row level security;
alter table public.tasks               enable row level security;
alter table public.task_assignees      enable row level security;
alter table public.task_occurrences    enable row level security;
alter table public.habit_streaks       enable row level security;
alter table public.rotation_state      enable row level security;
alter table public.rotation_ledger     enable row level security;
alter table public.member_absences     enable row level security;
alter table public.family_pots         enable row level security;
alter table public.point_transactions  enable row level security;
alter table public.rewards             enable row level security;
alter table public.reward_purchases    enable row level security;
alter table public.active_effects      enable row level security;
alter table public.swap_requests       enable row level security;
alter table public.events              enable row level security;
alter table public.event_participants  enable row level security;
alter table public.notifications       enable row level security;
alter table public.push_subscriptions  enable row level security;
alter table public.audit_log           enable row level security;

-- Défense en profondeur : même si une policy était ajoutée par erreur, le
-- privilège d'écriture n'existe pas sur les tables du grand livre.
revoke insert, update, delete on public.point_transactions from anon, authenticated;
revoke insert, update, delete on public.rotation_ledger    from anon, authenticated;
revoke insert, update, delete on public.active_effects     from anon, authenticated;
revoke insert, update, delete on public.reward_purchases   from anon, authenticated;
revoke insert, update, delete on public.task_occurrences   from anon, authenticated;
revoke insert, update, delete on public.habit_streaks      from anon, authenticated;
revoke insert, update, delete on public.audit_log          from anon, authenticated;


-- -----------------------------------------------------------------------------
-- Famille et membres
-- -----------------------------------------------------------------------------
create policy families_select on public.families
  for select to authenticated
  using (id = app.current_family_id());

create policy families_update on public.families
  for update to authenticated
  using (id = app.current_family_id() and app.is_parent())
  with check (id = app.current_family_id() and app.is_parent());

create policy family_settings_select on public.family_settings
  for select to authenticated
  using (family_id = app.current_family_id());

create policy family_settings_update on public.family_settings
  for update to authenticated
  using (family_id = app.current_family_id() and app.is_parent())
  with check (family_id = app.current_family_id() and app.is_parent());

-- Tous les membres se voient : l'app est un outil de foyer, pas un réseau social.
create policy profiles_select on public.profiles
  for select to authenticated
  using (family_id = app.current_family_id());

-- Création et désactivation des membres : Edge Function `create-member` uniquement
-- (elle seule peut créer le compte auth associé). Les parents peuvent modifier
-- les champs d'affichage.
create policy profiles_update_by_parent on public.profiles
  for update to authenticated
  using (family_id = app.current_family_id() and app.is_parent())
  with check (family_id = app.current_family_id() and app.is_parent());


-- -----------------------------------------------------------------------------
-- Tâches
-- -----------------------------------------------------------------------------
create policy task_categories_select on public.task_categories
  for select to authenticated using (family_id = app.current_family_id());
create policy task_categories_write on public.task_categories
  for all to authenticated
  using (family_id = app.current_family_id() and app.is_parent())
  with check (family_id = app.current_family_id() and app.is_parent());

create policy tasks_select on public.tasks
  for select to authenticated using (family_id = app.current_family_id());
create policy tasks_write on public.tasks
  for all to authenticated
  using (family_id = app.current_family_id() and app.is_parent())
  with check (family_id = app.current_family_id() and app.is_parent());

create policy task_assignees_select on public.task_assignees
  for select to authenticated
  using (exists (
    select 1 from public.tasks t
    where t.id = task_assignees.task_id and t.family_id = app.current_family_id()
  ));
create policy task_assignees_write on public.task_assignees
  for all to authenticated
  using (app.is_parent() and exists (
    select 1 from public.tasks t
    where t.id = task_assignees.task_id and t.family_id = app.current_family_id()
  ))
  with check (app.is_parent() and exists (
    select 1 from public.tasks t
    where t.id = task_assignees.task_id and t.family_id = app.current_family_id()
  ));

-- Lecture seule : déclarer fait, valider, refuser et transférer passent par RPC.
create policy task_occurrences_select on public.task_occurrences
  for select to authenticated using (family_id = app.current_family_id());

create policy habit_streaks_select on public.habit_streaks
  for select to authenticated using (app.in_my_family(profile_id));


-- -----------------------------------------------------------------------------
-- Rotation et équité — visibles de tous : l'équité ne se démontre que si elle se voit.
-- -----------------------------------------------------------------------------
create policy rotation_state_select on public.rotation_state
  for select to authenticated
  using (exists (
    select 1 from public.tasks t
    where t.id = rotation_state.task_id and t.family_id = app.current_family_id()
  ));

create policy rotation_ledger_select on public.rotation_ledger
  for select to authenticated using (family_id = app.current_family_id());

create policy member_absences_select on public.member_absences
  for select to authenticated using (family_id = app.current_family_id());
create policy member_absences_write on public.member_absences
  for all to authenticated
  using (family_id = app.current_family_id() and app.is_parent())
  with check (family_id = app.current_family_id() and app.is_parent());


-- -----------------------------------------------------------------------------
-- Points
-- -----------------------------------------------------------------------------
create policy family_pots_select on public.family_pots
  for select to authenticated using (family_id = app.current_family_id());
create policy family_pots_write on public.family_pots
  for all to authenticated
  using (family_id = app.current_family_id() and app.is_parent())
  with check (family_id = app.current_family_id() and app.is_parent());

-- Un parent voit tout le grand livre. Un enfant voit ses propres lignes et
-- celles des cagnottes : il n'a pas à comparer son solde à celui de sa sœur.
create policy point_transactions_select on public.point_transactions
  for select to authenticated
  using (
    family_id = app.current_family_id()
    and (app.is_parent() or profile_id = auth.uid() or pot_id is not null)
  );


-- -----------------------------------------------------------------------------
-- Boutique
-- -----------------------------------------------------------------------------
create policy rewards_select on public.rewards
  for select to authenticated using (family_id = app.current_family_id());
create policy rewards_write on public.rewards
  for all to authenticated
  using (family_id = app.current_family_id() and app.is_parent())
  with check (family_id = app.current_family_id() and app.is_parent());

create policy reward_purchases_select on public.reward_purchases
  for select to authenticated
  using (family_id = app.current_family_id() and (app.is_parent() or profile_id = auth.uid()));

create policy active_effects_select on public.active_effects
  for select to authenticated
  using (family_id = app.current_family_id() and (app.is_parent() or profile_id = auth.uid()));

create policy swap_requests_select on public.swap_requests
  for select to authenticated
  using (
    family_id = app.current_family_id()
    and (app.is_parent() or from_profile = auth.uid() or to_profile = auth.uid())
  );


-- -----------------------------------------------------------------------------
-- Calendrier
-- -----------------------------------------------------------------------------
create policy events_select on public.events
  for select to authenticated using (app.can_see_event(id));
create policy events_write on public.events
  for all to authenticated
  using (family_id = app.current_family_id() and app.is_parent())
  with check (family_id = app.current_family_id() and app.is_parent());

create policy event_participants_select on public.event_participants
  for select to authenticated using (app.can_see_event(event_id));
create policy event_participants_write on public.event_participants
  for all to authenticated
  using (app.is_parent() and exists (
    select 1 from public.events e
    where e.id = event_participants.event_id and e.family_id = app.current_family_id()
  ))
  with check (app.is_parent() and exists (
    select 1 from public.events e
    where e.id = event_participants.event_id and e.family_id = app.current_family_id()
  ));


-- -----------------------------------------------------------------------------
-- Notifications
-- -----------------------------------------------------------------------------
create policy notifications_select on public.notifications
  for select to authenticated using (profile_id = auth.uid());
-- Marquage comme lue. Le champ read_at est le seul usage attendu ; un membre ne
-- peut de toute façon toucher qu'à ses propres notifications.
create policy notifications_update on public.notifications
  for update to authenticated
  using (profile_id = auth.uid())
  with check (profile_id = auth.uid());

create policy push_subscriptions_all on public.push_subscriptions
  for all to authenticated
  using (profile_id = auth.uid())
  with check (profile_id = auth.uid());


-- -----------------------------------------------------------------------------
-- Audit
-- -----------------------------------------------------------------------------
create policy audit_log_select on public.audit_log
  for select to authenticated
  using (family_id = app.current_family_id() and app.is_parent());
