-- Kynn 0023 — connexion des enfants : appairage par code et anti-force brute.
--
-- Un PIN à 6 chiffres, c'est un million de combinaisons : suffisant à l'échelle
-- d'un foyer, insuffisant face à un script. Le verrouillage temporaire est donc
-- la mesure qui rend le dispositif acceptable, et il doit vivre côté serveur.
-- Voir ARCHITECTURE.md §2.2.
--
-- Down : drop function public.family_members_for_code(text), app.pin_gate(uuid),
--        app.pin_failed(uuid), app.pin_succeeded(uuid); drop table public.auth_attempts;

create table public.auth_attempts (
  profile_id   uuid primary key references public.profiles on delete cascade,
  failed_count smallint not null default 0 check (failed_count >= 0),
  locked_until timestamptz,
  last_failed_at timestamptz,
  updated_at   timestamptz not null default now()
);

alter table public.auth_attempts enable row level security;
-- Aucune policy : uniquement accessible aux fonctions SECURITY DEFINER.
revoke all on public.auth_attempts from anon, authenticated;


-- Liste des membres d'un foyer à partir de son code d'appairage.
-- Nécessairement accessible sans session : c'est l'écran de sélection de profil.
-- Ne renvoie que le prénom et le rôle, jamais de date de naissance ni de solde.
create or replace function public.family_members_for_code(p_code text)
returns table (
  profile_id  uuid,
  first_name  text,
  role        public.member_role,
  color_index smallint,
  family_name text
)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, p.first_name, p.role, p.color_index, f.name
  from public.families f
  join public.profiles p on p.family_id = f.id and p.is_active
  where f.join_code = upper(btrim(p_code))
  order by p.role desc, p.sort_order, p.created_at;
$$;

grant execute on function public.family_members_for_code(text) to anon, authenticated;


-- Portillon : renvoie le nombre de secondes de verrouillage restantes, 0 si libre.
create or replace function app.pin_gate(p_profile uuid)
returns int
language sql
stable
security definer
set search_path = ''
as $$
  select greatest(0, ceil(extract(epoch from (a.locked_until - now()))))::int
  from public.auth_attempts a
  where a.profile_id = p_profile and a.locked_until is not null and a.locked_until > now();
$$;

-- Cinq échecs verrouillent quinze minutes. Le compteur repart à zéro ensuite.
create or replace function app.pin_failed(p_profile uuid)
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

create or replace function app.pin_succeeded(p_profile uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.auth_attempts where profile_id = p_profile;
$$;

grant execute on function app.pin_gate(uuid)      to service_role;
grant execute on function app.pin_failed(uuid)    to service_role;
grant execute on function app.pin_succeeded(uuid) to service_role;
