-- Kynn 0004 — helpers d'autorisation et hook JWT.
--
-- Toutes les policies RLS passent par app.current_family_id() et app.is_parent().
-- Les deux lisent d'abord les claims du JWT (coût nul), et retombent sur une
-- lecture de public.profiles si le hook n'est pas encore actif. Ce repli évite
-- de verrouiller entièrement la base tant que le hook n'est pas configuré.
--
-- Down : drop function public.custom_access_token_hook(jsonb), app.is_parent(), app.current_family_id();

create or replace function app.current_family_id()
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  fid uuid;
begin
  fid := nullif(auth.jwt() ->> 'family_id', '')::uuid;
  if fid is not null then
    return fid;
  end if;

  -- Repli : lecture directe. La fonction étant SECURITY DEFINER, cette lecture
  -- ne repasse pas par les policies de profiles, donc aucune récursion possible.
  select p.family_id into fid
  from public.profiles p
  where p.id = auth.uid() and p.is_active;

  return fid;
end;
$$;

create or replace function app.is_parent()
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  r text;
begin
  r := nullif(auth.jwt() ->> 'member_role', '');
  if r is not null then
    return r = 'parent';
  end if;

  select p.role::text into r
  from public.profiles p
  where p.id = auth.uid() and p.is_active;

  return coalesce(r, '') = 'parent';
end;
$$;

-- Vrai si le profil visé appartient à la famille de l'appelant.
create or replace function app.in_my_family(target uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = target and p.family_id = app.current_family_id()
  );
$$;

grant execute on function app.current_family_id() to anon, authenticated, service_role;
grant execute on function app.is_parent()         to anon, authenticated, service_role;
grant execute on function app.in_my_family(uuid)  to anon, authenticated, service_role;


-- -----------------------------------------------------------------------------
-- Hook Supabase Auth : injecte family_id et member_role dans l'access token.
-- Doit rester tolérant aux pannes : une exception ici bloquerait toute connexion.
-- Activation côté projet : Authentication > Hooks > Customize Access Token.
-- -----------------------------------------------------------------------------
create or replace function public.custom_access_token_hook(event jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  claims jsonb;
  fam uuid;
  rol text;
begin
  claims := coalesce(event -> 'claims', '{}'::jsonb);

  select pr.family_id, pr.role::text
    into fam, rol
  from public.profiles pr
  where pr.id = (event ->> 'user_id')::uuid;

  if fam is not null then
    claims := jsonb_set(claims, '{family_id}',   to_jsonb(fam::text));
    claims := jsonb_set(claims, '{member_role}', to_jsonb(rol));
  end if;

  return jsonb_set(event, '{claims}', claims);
exception
  when others then
    -- Un profil manquant ou une erreur inattendue ne doit jamais empêcher
    -- la connexion : les helpers retombent alors sur la lecture directe.
    return event;
end;
$$;

grant execute on function public.custom_access_token_hook(jsonb) to supabase_auth_admin;
revoke execute on function public.custom_access_token_hook(jsonb) from authenticated, anon, public;
