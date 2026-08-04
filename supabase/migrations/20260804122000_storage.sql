-- Kynn 0020 — buckets Storage et policies associées.
--
-- Deux buckets privés. Convention de chemin : <family_id>/<fichier>.
-- Le premier segment doit correspondre à la famille de l'appelant : un membre
-- ne peut ni lire ni écrire dans le dossier d'une autre famille.
-- Accès uniquement par URL signée courte, jamais de CDN public.
--
-- Down : delete from storage.buckets where id in ('proofs','rewards'); drop policy ...

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('proofs',  'proofs',  false, 5242880,  array['image/jpeg','image/png','image/webp']),
  ('rewards', 'rewards', false, 2097152,  array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

-- Preuves de tâche : lecture par toute la famille (le parent doit vérifier),
-- écriture par le membre qui déclare, suppression réservée aux parents.
create policy "kynn_proofs_select" on storage.objects
  for select to authenticated
  using (bucket_id = 'proofs' and (storage.foldername(name))[1] = app.current_family_id()::text);

create policy "kynn_proofs_insert" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'proofs' and (storage.foldername(name))[1] = app.current_family_id()::text);

create policy "kynn_proofs_delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'proofs' and (storage.foldername(name))[1] = app.current_family_id()::text
         and app.is_parent());

-- Visuels de récompense : lecture par la famille, gestion par les parents.
create policy "kynn_rewards_select" on storage.objects
  for select to authenticated
  using (bucket_id = 'rewards' and (storage.foldername(name))[1] = app.current_family_id()::text);

create policy "kynn_rewards_write" on storage.objects
  for all to authenticated
  using (bucket_id = 'rewards' and (storage.foldername(name))[1] = app.current_family_id()::text
         and app.is_parent())
  with check (bucket_id = 'rewards' and (storage.foldername(name))[1] = app.current_family_id()::text
         and app.is_parent());
