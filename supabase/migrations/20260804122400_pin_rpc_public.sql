-- Kynn 0024 — les fonctions de portillon PIN passent dans le schéma public.
--
-- Motif : PostgREST n'expose que `public`. Une fonction dans `app` n'est donc
-- pas atteignable par supabase.rpc(), même avec la clé service_role.
--
-- La sécurité ne repose pas sur le schéma mais sur les privilèges : ces trois
-- fonctions sont révoquées à anon et authenticated, et accordées uniquement à
-- service_role, qui n'existe que côté serveur.
--
-- Down : recréer les fonctions dans app et les supprimer de public.

drop function if exists app.pin_gate(uuid);
drop function if exists app.pin_failed(uuid);
drop function if exists app.pin_succeeded(uuid);

create or replace function public.pin_gate(p_profile uuid)
returns int
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select greatest(0, ceil(extract(epoch from (a.locked_until - now()))))::int
    from public.auth_attempts a
    where a.profile_id = p_profile
      and a.locked_until is not null
      and a.locked_until > now()
  ), 0);
$$;

create or replace function public.pin_failed(p_profile uuid)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  n int;
begin
  insert into public.auth_attempts (profile_id, failed_count, last_failed_at)
  values (p_profile, 1, now())
  on conflict (profile_id) do update
    set failed_count   = case
                           when public.auth_attempts.locked_until is not null
                                and public.auth_attempts.locked_until < now()
                           then 1
                           else public.auth_attempts.failed_count + 1
                         end,
        last_failed_at = now(),
        updated_at     = now()
  returning failed_count into n;

  if n >= 5 then
    update public.auth_attempts
       set locked_until = now() + interval '15 minutes', failed_count = 0
     where profile_id = p_profile;
    return 0;
  end if;

  return 5 - n;
end;
$$;

create or replace function public.pin_succeeded(p_profile uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.auth_attempts where profile_id = p_profile;
$$;

revoke all on function public.pin_gate(uuid)      from public, anon, authenticated;
revoke all on function public.pin_failed(uuid)    from public, anon, authenticated;
revoke all on function public.pin_succeeded(uuid) from public, anon, authenticated;

grant execute on function public.pin_gate(uuid)      to service_role;
grant execute on function public.pin_failed(uuid)    to service_role;
grant execute on function public.pin_succeeded(uuid) to service_role;
