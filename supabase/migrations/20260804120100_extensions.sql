-- Kynn 0001 — schémas, extensions et utilitaires transverses.
--
-- Organisation des schémas :
--   public   tables métier, exposées à PostgREST, protégées par RLS
--   app      fonctions d'aide et RPC internes, non exposées à PostgREST
--   private  fonctions techniques réservées aux jobs et aux Edge Functions
--
-- Down : drop schema app cascade; drop schema private cascade;

create schema if not exists app;
create schema if not exists private;

create extension if not exists pgcrypto with schema extensions;

grant usage on schema app to anon, authenticated, service_role;
revoke all on schema private from public;
grant usage on schema private to service_role;

-- Trigger générique de mise à jour d'horodatage.
create or replace function app.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- Code d'appairage court, lisible, sans caractères ambigus (ni 0/O ni 1/I).
create or replace function app.generate_join_code()
returns text
language plpgsql
volatile
set search_path = ''
as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  result text := '';
  i int;
begin
  for i in 1..8 loop
    result := result || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
  end loop;
  return result;
end;
$$;
