-- Kynn 0019 — tâches planifiées.
--
-- Seuls les jobs entièrement côté base sont planifiés ici. L'envoi des
-- notifications push et la suppression physique des objets Storage dépendent
-- d'Edge Functions qui n'existent pas encore : ils seront ajoutés au lot 7.
--
-- Down : select cron.unschedule('kynn-generate-occurrences'); etc.

create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

-- Génération des occurrences sur un horizon glissant de 21 jours.
select cron.schedule(
  'kynn-generate-occurrences',
  '15 3 * * *',
  $$ select app.generate_all(21); $$
);

-- Passage en 'expired' des occurrences dont l'échéance et le délai de grâce
-- sont dépassés.
select cron.schedule(
  'kynn-expire-overdue',
  '25 3 * * *',
  $$ select app.expire_overdue(); $$
);

-- Détachement des photos de preuve arrivées à échéance (minimisation RGPD).
-- La suppression de l'objet Storage suivra via Edge Function.
select cron.schedule(
  'kynn-purge-photos',
  '35 3 * * *',
  $$ select count(*) from app.purge_expired_photos(); $$
);

-- Expiration des propositions d'échange restées sans réponse.
select cron.schedule(
  'kynn-expire-swaps',
  '45 3 * * *',
  $$ update public.swap_requests set status = 'expired'
      where status = 'pending' and expires_at < now(); $$
);
