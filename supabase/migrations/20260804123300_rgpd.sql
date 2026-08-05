-- Kynn 0033 — droits d'accès et d'effacement, outillés.
--
-- Les documents publiés renvoient à une demande par e-mail, ce qui est licite
-- mais tiède : l'ARCHITECTURE.md §11 promet mieux, et un foyer qui ne peut pas
-- récupérer ses données ni partir sans écrire à quelqu'un ne partira jamais.
--
-- Deux fonctions, réservées au parent qui a créé le foyer — celui-là même qui a
-- donné le consentement enregistré dans families.consent_given_by.
--
-- Ce qui n'est volontairement pas fait ici :
--
--   * **aucune trace n'est conservée après la suppression.** Journaliser
--     l'effacement dans audit_log serait vain, la ligne partant avec le foyer,
--     et la conserver ailleurs contredirait la promesse. Un foyer supprimé ne
--     laisse rien.
--   * **les comptes auth ne sont pas supprimés ici.** profiles référence
--     auth.users en cascade, pas l'inverse : la fonction rend la liste des
--     identifiants et l'action serveur les supprime avec la clé de service,
--     comme elle les crée déjà pour les enfants.
--
-- Les photos de preuve partent d'elles-mêmes : la suppression en cascade des
-- occurrences déclenche le trigger de la migration 0027, qui met chaque fichier
-- dans storage_purge_queue. Cette table n'appartient à aucun foyer, elle survit
-- donc à la suppression et le cron vide le bucket la nuit suivante.
--
-- Down : drop function public.export_family(), public.delete_family(text);

create or replace function public.export_family()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  me  public.profiles%rowtype;
  fam uuid;
begin
  select * into me from public.profiles where id = auth.uid();
  if not found then
    raise exception 'Profil introuvable' using errcode = 'P0002';
  end if;
  if me.role <> 'parent' or not me.is_owner then
    raise exception 'Seul le parent qui a créé le foyer peut exporter les données'
      using errcode = '42501';
  end if;

  fam := me.family_id;

  return jsonb_build_object(
    'application',  'Kynn',
    'exporte_le',   now(),
    'exporte_par',  me.id,
    'foyer',        (select to_jsonb(f) from public.families f where f.id = fam),
    'reglages',     (select to_jsonb(s) from public.family_settings s where s.family_id = fam),

    'membres',      (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb)
                       from public.profiles t where t.family_id = fam),
    'categories',   (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb)
                       from public.task_categories t where t.family_id = fam),
    'taches',       (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb)
                       from public.tasks t where t.family_id = fam),
    'tours',        (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb)
                       from public.task_assignees t
                       join public.tasks k on k.id = t.task_id where k.family_id = fam),
    'etat_rotation',(select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb)
                       from public.rotation_state t
                       join public.tasks k on k.id = t.task_id where k.family_id = fam),
    'occurrences',  (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb)
                       from public.task_occurrences t where t.family_id = fam),
    'registre_equite', (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb)
                       from public.rotation_ledger t where t.family_id = fam),
    'series',       (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb)
                       from public.habit_streaks t
                       join public.profiles p on p.id = t.profile_id where p.family_id = fam),
    'absences',     (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb)
                       from public.member_absences t where t.family_id = fam),

    'grand_livre',  (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb)
                       from public.point_transactions t where t.family_id = fam),
    'recompenses',  (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb)
                       from public.rewards t where t.family_id = fam),
    'achats',       (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb)
                       from public.reward_purchases t where t.family_id = fam),
    'effets',       (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb)
                       from public.active_effects t where t.family_id = fam),
    'echanges',     (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb)
                       from public.swap_requests t where t.family_id = fam),
    'cagnottes',    (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb)
                       from public.family_pots t where t.family_id = fam),
    'encheres',     (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb)
                       from public.auctions t where t.family_id = fam),
    'mises',        (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb)
                       from public.auction_bids t where t.family_id = fam),

    'evenements',   (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb)
                       from public.events t where t.family_id = fam),
    'participants', (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb)
                       from public.event_participants t
                       join public.events e on e.id = t.event_id where e.family_id = fam),
    'notifications',(select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb)
                       from public.notifications t where t.family_id = fam),
    'journal',      (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb)
                       from public.audit_log t where t.family_id = fam)
  );
end;
$$;

comment on function public.export_family() is
  'Export complet du foyer au format JSON, pour le droit d''accès (RGPD art. 15).';


create or replace function public.delete_family(p_confirmation text)
returns setof uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  me      public.profiles%rowtype;
  fam     public.families%rowtype;
  membres uuid[];
begin
  select * into me from public.profiles where id = auth.uid();
  if not found then
    raise exception 'Profil introuvable' using errcode = 'P0002';
  end if;
  if me.role <> 'parent' or not me.is_owner then
    raise exception 'Seul le parent qui a créé le foyer peut le supprimer'
      using errcode = '42501';
  end if;

  select * into fam from public.families where id = me.family_id for update;
  if not found then
    raise exception 'Foyer introuvable' using errcode = 'P0002';
  end if;

  -- Le nom du foyer, saisi à la main. Une modale se clique par réflexe ; un nom
  -- se tape, ce qui laisse le temps de changer d'avis.
  if lower(btrim(coalesce(p_confirmation, ''))) <> lower(btrim(fam.name)) then
    raise exception 'Le nom du foyer ne correspond pas' using errcode = 'P0001';
  end if;

  select array_agg(p.id) into membres from public.profiles p where p.family_id = fam.id;

  -- Tout part en cascade depuis families. Les photos de preuve sont mises en
  -- file par le trigger de la 0027 pendant cette suppression.
  delete from public.families where id = fam.id;

  return query select unnest(coalesce(membres, '{}'::uuid[]));
end;
$$;

comment on function public.delete_family(text) is
  'Suppression en cascade du foyer, pour le droit à l''effacement (RGPD art. 17). Rend les comptes auth à supprimer.';

grant execute on function public.export_family()      to authenticated;
grant execute on function public.delete_family(text)  to authenticated;
