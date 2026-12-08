-- Card IDs the user bans from drafts they create. Kept when an expansion is un-owned.

BEGIN;

ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS excluded_card_ids uuid[] NOT NULL DEFAULT '{}';

COMMIT;
