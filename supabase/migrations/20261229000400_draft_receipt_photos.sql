-- A receipt photo is the payer's alone until the bill is sent (#473). Safe to re-run.
--
-- Others may read it only while a bill that uses it is claiming or locked. The
-- receipts table's own policy applies inside the subquery, so that still means
-- people on the event's bills. A cancelled bill doesn't say whether it was ever
-- sent, so its photo goes back to the payer (the app shows no photo for it).
create index if not exists receipts_image_path_idx on public.receipts (image_path);

drop policy if exists "Receipts: uploader and people going can read" on storage.objects;
create policy "Receipts: uploader and people going can read" on storage.objects for select to authenticated
  using (
    bucket_id = 'receipts'
    and (split_part(name, '/', 2) = (select auth.uid())::text
         or exists (select 1 from public.receipts r
                    where r.image_path = storage.objects.name and r.status in ('claiming', 'locked')))
  );
