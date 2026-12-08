import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { router, protectedProcedure } from "@/server/api/trpc";
import type { UserCollection } from "@/types/database.types";
import { zCardOrigin } from "@/server/api/schemas";

export const collectionsRouter = router({
  // Returns null when the user never saved a collection, which means they own every expansion
  get: protectedProcedure.query(async ({ ctx }) => {
    const { data, error } = await ctx.supabase
      .from("user_collections")
      .select("*")
      .eq("user_id", ctx.session.user.id)
      .maybeSingle();

    if (error) {
      throw new TRPCError({
        code: "INTERNAL_SERVER_ERROR",
        message: "Failed to fetch collection",
        cause: error,
      });
    }

    return (data ?? null) as UserCollection | null;
  }),

  update: protectedProcedure
    .input(
      z.object({
        owned_origins: z.array(zCardOrigin).min(1),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const { data, error } = await ctx.supabase
        .from("user_collections")
        .upsert(
          {
            user_id: ctx.session.user.id,
            owned_origins: [...new Set(input.owned_origins)],
          } as never,
          { onConflict: "user_id" }
        )
        .select()
        .single();

      if (error || !data) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Failed to save collection",
          cause: error,
        });
      }

      return data as UserCollection;
    }),
});
