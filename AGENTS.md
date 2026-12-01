# Mythic Battles

Draft helper for the Mythic Battles card game. Next.js App Router, React 19, tRPC, Supabase, Zustand, Tailwind with shadcn/ui, i18next.

## Commands

The package manager is pnpm. Run everything from the repository root.

| Purpose | Command |
| --- | --- |
| Lint | `pnpm run lint` |
| Type check | `pnpm exec tsc --noEmit` |
| Unit tests | `pnpm exec vitest run` (plain `pnpm test` starts watch mode and never exits) |
| Build | `pnpm run build` |
| All of the above | `node scripts/factory.mjs check` |

CI runs lint and build on every pull request, and checks the pull request title.

## Layout

- `src/app/<route>/` holds pages. Components used by one route live in `src/app/<route>/components/`.
- `src/components/<Name>/<Name>.tsx` holds shared components, re-exported from `index.ts`. `src/components/ui/` is shadcn/ui; extend it with variants instead of editing behavior in place.
- `src/server/api/routers/` holds tRPC routers, registered in `src/server/api/root.ts`. Input schemas use zod.
- `src/hooks/`, `src/stores/` (Zustand), `src/utils/<domain>/`, `src/types/`.
- `supabase/migrations/NNN_description.sql` are applied by hand. A new migration takes the next number and ships with a matching `NNN_description_down.sql`. Update `src/types/database.types.ts` to match.
- Tests sit in a `__tests__/` folder next to the code: `*.test.ts` or `*.test.tsx`, Vitest with Testing Library and jsdom.

## Conventions

- Match the file you are editing. Styling is Tailwind classes combined with `cn()` from `@/lib/utils`.
- Every user-facing string goes through `useTranslation()` and `t("key")`. Add each key to both `src/i18n/locales/en/translation.ts` and `src/i18n/locales/ru/translation.ts`, with a real Russian translation.
- Shared constants belong in `src/types/constants.ts` or the domain's `constants.ts`, not as literals in components.
- Never commit `.env*` files or secrets. Never apply migrations to a live database.

## Git

- Branch names are `<issue number>-<kebab-case title>`, for example `149-add-filter-by-origin-on-wiki`.
- Commits and pull request titles follow Conventional Commits with a lowercase subject and no trailing period: `feat: add filter by origin on wiki page`, `fix(drafts): keep pool order after reset`. Allowed types are feat, fix, docs, style, refactor, perf, test, chore, ci, build and revert.
- Pull requests target `main`. Never push to `main` directly, and never merge a pull request. The owner merges.

## Work queue

Tickets live on the GitHub project board https://github.com/users/no0dly/projects/1, with the columns Todo, Ready, In Progress and Done. Tickets in Ready are fully specified and can be picked up. The `/factory` command (`.cursor/commands/factory.md`) runs one ticket from Ready to an open pull request, using `scripts/factory.mjs` for board and branch operations.
