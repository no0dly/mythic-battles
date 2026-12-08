-- Drops every saved ban list. Restore the column from the pre-apply backup if needed.

BEGIN;

ALTER TABLE public.users DROP COLUMN IF EXISTS excluded_card_ids;

COMMIT;
