-- Kynn 0034 — correctif : le CASE de adjust_points ne se transtypait pas en enum.
--
--   function app.award_points(uuid, uuid, integer, text, unknown, unknown, text)
--   does not exist
--
-- Même défaut que celui traité par la 0026, à un endroit qu'elle n'avait pas
-- couvert : `case when p_delta > 0 then 'manual_adjustment' else 'penalty' end`
-- produit du text, et aucune surcharge de app.award_points ne prend un text en
-- quatrième position. Les points offerts par un parent depuis /admin/membres
-- échouaient donc systématiquement — la 0026 n'avait corrigé que la boutique
-- parce que seuls ces chemins-là étaient exercés par les tests.
--
-- Down : reprendre la version de la migration 0016.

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
                           (case when p_delta > 0 then 'manual_adjustment' else 'penalty' end)::public.point_reason,
                           'manual', null, p_note);

  perform app.notify(app.current_family_id(), p_profile_id, 'points.adjusted',
                     case when p_delta > 0 then 'Points ajoutés' else 'Points retirés' end,
                     p_delta::text || ' points — ' || p_note, '/moi');

  perform app.audit(app.current_family_id(), 'points.adjusted', 'profile', p_profile_id,
                    null, jsonb_build_object('delta', p_delta, 'note', p_note));

  return app.balance(p_profile_id);
end;
$$;

grant execute on function public.adjust_points(uuid, int, text) to authenticated;
