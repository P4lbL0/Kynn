-- Kynn 0029 — correctif : la 0028 a fait régresser respond_swap.
--
-- En reprenant respond_swap pour y brancher le débit du jeton d'échange, la
-- migration 0028 est repartie du texte de la 0016 — donc d'avant le correctif
-- de transtypage de la 0026 :
--   column "status" is of type public.swap_status but expression is of type text
--
-- Un `case when ... then 'accepted' else 'declined' end` produit du text ; le
-- contexte de la colonne ne traverse pas le CASE. La 0026 l'expliquait déjà.
--
-- La leçon, pour les prochaines reprises de fonction : repartir de la dernière
-- définition appliquée, pas de celle qui porte le commentaire d'origine. Trouvé
-- par tests/db/effets.sql, qui exerce désormais ce chemin.
--
-- Down : reprendre la version de la migration 0028.

create or replace function public.respond_swap(p_swap_id uuid, p_accept boolean)
returns public.swap_requests
language plpgsql
security definer
set search_path = ''
as $$
declare
  sr    public.swap_requests%rowtype;
  tache uuid;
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
    select o.task_id into tache
    from public.task_occurrences o where o.id = sr.occurrence_id;

    -- Le jeton n'est débité qu'ici : un refus ou une expiration ne coûte rien à
    -- celui qui a proposé. Il peut avoir été dépensé ailleurs entre-temps.
    if not app.consume_effect(sr.from_profile, 'swap_token', tache) then
      raise exception 'Le jeton d''échange n''est plus disponible' using errcode = 'P0001';
    end if;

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
