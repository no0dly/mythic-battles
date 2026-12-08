-- The expansions a user owns, as card origin codes validated by the app against CARD_ORIGIN.
-- NULL means the user never saved a collection and owns every expansion.

BEGIN;

ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS owned_origins text[] NULL;

ALTER TABLE public.users DROP CONSTRAINT IF EXISTS users_owned_origins_not_empty;
ALTER TABLE public.users
  ADD CONSTRAINT users_owned_origins_not_empty
  CHECK (owned_origins IS NULL OR cardinality(owned_origins) > 0);

COMMIT;
