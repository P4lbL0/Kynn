-- Kynn 0025 — RPC d'administration du foyer.
--
-- add_member : le compte auth de l'enfant est créé côté serveur avec la clé
-- service_role (seule capable de créer un utilisateur sans e-mail réel), mais
-- l'autorisation reste en base. La règle « seul un parent du foyer peut ajouter
-- un membre » n'est donc pas seulement dans le code Next.js.
--
-- generate_task_occurrences : simple façade publique sur le moteur, qui vit
-- dans `app` et n'est pas exposé à PostgREST.
--
-- Down : drop function public.add_member(uuid,text,public.member_role,date,smallint),
--        public.generate_task_occurrences(uuid,int), public.set_task_rotation(uuid,uuid[]);

create or replace function public.add_member(
  p_profile_id uuid,
  p_first_name text,
  p_role       public.member_role default 'child',
  p_birth_date date default null,
  p_color_index smallint default 0
)
returns public.profiles
language plpgsql
security definer
set search_path = ''
as $$
declare
  fam uuid;
  next_order smallint;
  created public.profiles%rowtype;
begin
  if not app.is_parent() then
    raise exception 'Seul un parent peut ajouter un membre' using errcode = '42501';
  end if;

  fam := app.current_family_id();
  if fam is null then
    raise exception 'Foyer introuvable' using errcode = 'P0002';
  end if;

  -- Garde-fou produit : au delà, il ne s'agit plus d'un foyer.
  if (select count(*) from public.profiles where family_id = fam and is_active) >= 12 then
    raise exception 'Un foyer est limité à douze membres' using errcode = 'P0001';
  end if;

  select coalesce(max(sort_order), 0) + 1 into next_order
  from public.profiles where family_id = fam;

  insert into public.profiles (id, family_id, role, first_name, birth_date, color_index, sort_order)
  values (p_profile_id, fam, p_role, btrim(p_first_name), p_birth_date,
          greatest(0, least(11, p_color_index)), next_order)
  returning * into created;

  perform app.audit(fam, 'member.created', 'profile', created.id, null,
                    jsonb_build_object('first_name', created.first_name, 'role', created.role));

  return created;
end;
$$;

grant execute on function public.add_member(uuid, text, public.member_role, date, smallint)
  to authenticated;


create or replace function public.generate_task_occurrences(
  p_task_id uuid,
  p_horizon_days int default 21
)
returns int
language sql
security definer
set search_path = ''
as $$
  select app.generate_occurrences(p_task_id, p_horizon_days);
$$;

grant execute on function public.generate_task_occurrences(uuid, int) to authenticated;


-- Définit l'ordre du tour d'une tâche en rotation, en une seule transaction.
-- Passer par une fonction évite les collisions de `position` que produirait
-- une série d'écritures client par client.
create or replace function public.set_task_rotation(p_task_id uuid, p_profiles uuid[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  fam uuid;
  i int;
begin
  if not app.is_parent() then
    raise exception 'Seul un parent peut modifier une rotation' using errcode = '42501';
  end if;

  select t.family_id into fam from public.tasks t where t.id = p_task_id;
  if fam is null or fam <> app.current_family_id() then
    raise exception 'Tâche introuvable' using errcode = 'P0002';
  end if;

  if array_length(p_profiles, 1) is null then
    raise exception 'Au moins un membre est requis' using errcode = 'P0001';
  end if;

  if exists (
    select 1 from unnest(p_profiles) x
    where not exists (
      select 1 from public.profiles p where p.id = x and p.family_id = fam and p.is_active
    )
  ) then
    raise exception 'Membre hors du foyer' using errcode = 'P0001';
  end if;

  delete from public.task_assignees where task_id = p_task_id;

  for i in 1 .. array_length(p_profiles, 1) loop
    insert into public.task_assignees (task_id, profile_id, position)
    values (p_task_id, p_profiles[i], (i - 1)::smallint)
    on conflict (task_id, profile_id) do update set position = excluded.position, is_active = true;
  end loop;

  insert into public.rotation_state (task_id) values (p_task_id)
  on conflict (task_id) do nothing;
end;
$$;

grant execute on function public.set_task_rotation(uuid, uuid[]) to authenticated;
