-- Drops every saved collection. Restore rows from the pre-apply backup if needed.

BEGIN;

DROP TABLE IF EXISTS public.user_collections;

COMMIT;
