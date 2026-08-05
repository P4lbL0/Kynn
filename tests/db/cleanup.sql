-- Supprime tous les jeux de données de test.
--   node scripts/sql.mjs --file tests/db/cleanup.sql

delete from public.families
 where id in (
   'f0000000-0000-4000-8000-000000000001',
   'f0000000-0000-4000-8000-000000000002',
   'f0000000-0000-4000-8000-000000000003'
 );

delete from auth.users where email like 'test-kynn-%';

select
  (select count(*) from public.families)          as familles_restantes,
  (select count(*) from public.profiles)          as profils_restants,
  (select count(*) from public.task_occurrences)  as occurrences_restantes,
  (select count(*) from public.point_transactions) as ecritures_restantes,
  (select count(*) from auth.users)               as comptes_restants;
