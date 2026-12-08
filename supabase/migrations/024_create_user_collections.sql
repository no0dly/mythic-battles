-- The expansions each user owns. No row means the user owns every expansion.
-- Values are card origin codes; the app validates them against CARD_ORIGIN.

BEGIN;

CREATE TABLE IF NOT EXISTS public.user_collections (
  user_id uuid NOT NULL,
  owned_origins text[] NOT NULL,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT user_collections_pkey PRIMARY KEY (user_id),
  CONSTRAINT user_collections_user_id_fkey FOREIGN KEY (user_id)
    REFERENCES public.users (id) ON DELETE CASCADE,
  CONSTRAINT user_collections_owned_origins_not_empty CHECK (cardinality(owned_origins) > 0)
);

DROP TRIGGER IF EXISTS update_user_collections_updated_at ON public.user_collections;
CREATE TRIGGER update_user_collections_updated_at
  BEFORE UPDATE ON public.user_collections
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

ALTER TABLE public.user_collections ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.user_collections FROM anon;
GRANT SELECT, INSERT, UPDATE ON public.user_collections TO authenticated;

DROP POLICY IF EXISTS "Users can view their own collection" ON public.user_collections;
CREATE POLICY "Users can view their own collection" ON public.user_collections
  FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can create their own collection" ON public.user_collections;
CREATE POLICY "Users can create their own collection" ON public.user_collections
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can update their own collection" ON public.user_collections;
CREATE POLICY "Users can update their own collection" ON public.user_collections
  FOR UPDATE TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

COMMIT;
