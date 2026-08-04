-- Kynn 0027 — suppression réelle des fichiers de Storage.
--
-- Jusqu'ici, app.purge_expired_photos() vidait la référence en base et rendait
-- les chemins, mais le job cron les jetait : le fichier restait dans le bucket
-- indéfiniment. Une politique de confidentialité qui annonce trente jours ne
-- peut pas reposer là-dessus.
--
-- Le principe retenu : la base ne sait pas parler à Storage, donc elle tient une
-- file d'attente, et un appelant à privilèges élevés la vide. Ici c'est la route
-- /api/cron/purge-photos de l'application, déclenchée par Vercel Cron — pas une
-- Edge Function, qui aurait demandé un déploiement séparé pour le même travail.
--
-- L'alimentation de la file passe par un trigger et non par la fonction de
-- purge, pour couvrir les trois cas d'un coup : expiration à trente jours,
-- remplacement d'une photo par une autre, et suppression en cascade d'un foyer.
--
-- Down :
--   drop trigger task_occurrences_orphan_photo on public.task_occurrences;
--   drop function app.enqueue_orphan_photo(), public.claim_storage_purge(int),
--        public.ack_storage_purge(bigint[]), public.fail_storage_purge(bigint[], text);
--   drop table public.storage_purge_queue;

create table public.storage_purge_queue (
  id           bigint generated always as identity primary key,
  bucket       text not null check (length(bucket) between 1 and 60),
  path         text not null check (length(path) between 1 and 400),
  requested_at timestamptz not null default now(),
  attempts     smallint not null default 0 check (attempts >= 0),
  last_error   text check (length(last_error) <= 400),
  deleted_at   timestamptz,
  unique (bucket, path)
);

comment on table public.storage_purge_queue is
  'Fichiers Storage à supprimer. Alimentée par trigger, vidée par /api/cron/purge-photos.';

-- Seule la file d'attente en souffrance est parcourue : l'index ne porte que sur elle.
create index storage_purge_queue_pending
  on public.storage_purge_queue (requested_at)
  where deleted_at is null;

alter table public.storage_purge_queue enable row level security;
-- Aucune policy : la file n'est visible que des fonctions SECURITY DEFINER et
-- du rôle de service. Un client authentifié n'a rien à y lire.
revoke all on public.storage_purge_queue from anon, authenticated;


-- -----------------------------------------------------------------------------
-- Mise en file de toute photo qui cesse d'être référencée.
-- -----------------------------------------------------------------------------
create or replace function app.enqueue_orphan_photo()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  orphan text;
begin
  if tg_op = 'DELETE' then
    orphan := old.photo_path;
  elsif old.photo_path is distinct from new.photo_path then
    orphan := old.photo_path;
  end if;

  if orphan is not null then
    -- Le chemin est réutilisable après un nouvel envoi sur la même occurrence :
    -- une ligne déjà traitée doit donc être réarmée, pas ignorée.
    insert into public.storage_purge_queue (bucket, path)
    values ('proofs', orphan)
    on conflict (bucket, path) do update
      set requested_at = now(), attempts = 0, last_error = null, deleted_at = null;
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

create trigger task_occurrences_orphan_photo
  after update or delete on public.task_occurrences
  for each row execute function app.enqueue_orphan_photo();


-- -----------------------------------------------------------------------------
-- Réservation d'un lot à supprimer. Incrémente le compteur de tentatives dans la
-- même requête : un fichier que Storage refuse indéfiniment finit par sortir du
-- lot au lieu de bloquer la file derrière lui.
-- -----------------------------------------------------------------------------
create or replace function public.claim_storage_purge(p_limit int default 200)
returns table (id bigint, bucket text, path text)
language sql
security definer
set search_path = ''
as $$
  update public.storage_purge_queue q
     set attempts = q.attempts + 1
   where q.id in (
     select c.id
       from public.storage_purge_queue c
      where c.deleted_at is null
        and c.attempts < 5
      order by c.requested_at
      limit greatest(1, least(coalesce(p_limit, 200), 500))
      for update skip locked
   )
  returning q.id, q.bucket, q.path;
$$;

create or replace function public.ack_storage_purge(p_ids bigint[])
returns int
language sql
security definer
set search_path = ''
as $$
  with done as (
    update public.storage_purge_queue
       set deleted_at = now(), last_error = null
     where id = any(p_ids) and deleted_at is null
    returning 1
  )
  select count(*)::int from done;
$$;

create or replace function public.fail_storage_purge(p_ids bigint[], p_error text)
returns int
language sql
security definer
set search_path = ''
as $$
  with done as (
    update public.storage_purge_queue
       set last_error = left(coalesce(p_error, 'erreur inconnue'), 400)
     where id = any(p_ids) and deleted_at is null
    returning 1
  )
  select count(*)::int from done;
$$;

revoke all on function public.claim_storage_purge(int)             from public, anon, authenticated;
revoke all on function public.ack_storage_purge(bigint[])          from public, anon, authenticated;
revoke all on function public.fail_storage_purge(bigint[], text)   from public, anon, authenticated;

grant execute on function public.claim_storage_purge(int)           to service_role;
grant execute on function public.ack_storage_purge(bigint[])        to service_role;
grant execute on function public.fail_storage_purge(bigint[], text) to service_role;
