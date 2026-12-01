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

Tickets live on the GitHub project board https://github.com/users/no0dly/projects/1, with the columns Todo, Ready, In Progress and Done, and an Epic field (Initial setup, Frontend, Backend, DB, data exchanging, Deployment). `scripts/factory.mjs` does every board, issue and branch operation.

| Command | Purpose |
| --- | --- |
| `/ticket` (`.cursor/commands/ticket.md`) | Turn a rough idea into a well-specified issue, or refine an existing one |
| `/scout` (`.cursor/commands/scout.md`) | Find real problems in the code and file the ones the owner approves |
| `/factory` (`.cursor/commands/factory.md`) | Take one Ready ticket to an open pull request |

## Issues

### Title

Lowercase, imperative, at most 60 characters, no trailing period. The title becomes the branch name, so name the change and not the symptom: `add filter by origin on wiki`, `fix draft pool order after reset`.

### Body

```markdown
## Problem
<Who is affected and what happens today. For a bug: steps to reproduce, expected result, actual result.>

## Proposed change
<What should happen instead, described as behavior a user or caller can observe.>

## Acceptance criteria
- [ ] <one observable, checkable outcome per line>

## Out of scope
- <related work this ticket deliberately does not do, or "Nothing noted">

## Technical notes
<Files, routes, routers, tables and translation keys involved, found by reading the code. Whether a migration is needed. Constraints and risks.>

## Open questions
- <decisions the owner still has to make, or "None">
```

### Definition of ready

A ticket may move to Ready only when all of these hold:

1. The title and body follow the format above.
2. Every acceptance criterion can be checked by a test or by using the app, with no judgement calls.
3. Open questions says "None". Product decisions belong to the owner; agents never invent them.
4. Technical notes name the real code involved, confirmed by reading it.
5. It fits in one pull request. Anything bigger is split into separate tickets, each ready on its own.
6. The Epic is set, and no open issue already covers the same work.

Only the owner moves tickets to Ready, either on the board or by saying so in a `/ticket` or `/scout` session.
