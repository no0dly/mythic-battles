-- Drops every saved collection. Restore the column from the pre-apply backup if needed.

BEGIN;

ALTER TABLE public.users DROP CONSTRAINT IF EXISTS users_owned_origins_not_empty;
ALTER TABLE public.users DROP COLUMN IF EXISTS owned_origins;

COMMIT;
