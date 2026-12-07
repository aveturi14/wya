-- The public image buckets take images up to 5 MB (#87), like album and receipts already do.
-- The app re-encodes to JPEG before uploading; png and webp are allowed for older builds.
--
-- Safe to re-run.

update storage.buckets set file_size_limit = 5242880, allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp']
where id in ('avatars', 'event-images');
