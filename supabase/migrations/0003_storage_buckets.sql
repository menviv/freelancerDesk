-- =============================================================================
-- 0003_storage_buckets.sql
-- Single private bucket `documents` with per-user folder prefix.
-- Direct downloads are blocked; the app issues short-lived signed URLs
-- (≤ 60s) from server route handlers.
-- =============================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
    'documents',
    'documents',
    false,
    26214400,                                            -- 25 MiB
    array[
        'image/jpeg',
        'image/png',
        'image/webp',
        'image/heic',
        'image/heif',
        'application/pdf'
    ]
)
on conflict (id) do update
    set public = excluded.public,
        file_size_limit = excluded.file_size_limit,
        allowed_mime_types = excluded.allowed_mime_types;

-- ----- Storage RLS -------------------------------------------------------
-- The first folder segment must equal auth.uid()::text. This is also
-- enforced at the documents.storage_path CHECK constraint.

create policy "documents_select_own_prefix"
    on storage.objects for select
    using (
        bucket_id = 'documents'
        and (storage.foldername(name))[1] = (select auth.uid())::text
    );

create policy "documents_insert_own_prefix"
    on storage.objects for insert
    with check (
        bucket_id = 'documents'
        and (storage.foldername(name))[1] = (select auth.uid())::text
    );

create policy "documents_update_own_prefix"
    on storage.objects for update
    using (
        bucket_id = 'documents'
        and (storage.foldername(name))[1] = (select auth.uid())::text
    );

create policy "documents_delete_own_prefix"
    on storage.objects for delete
    using (
        bucket_id = 'documents'
        and (storage.foldername(name))[1] = (select auth.uid())::text
    );
