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

- Match the file you are editing.

### UI and styling

- **Build UI from shadcn/ui first.** Use the component from `@/components/ui` (button, input, textarea, select, checkbox, form, dialog, drawer, popover, dropdown-menu, tooltip, tabs, card, badge, alert, skeleton, separator, command, combobox, multi-select, sonner toasts, and so on) instead of a raw `<button>`, `<input>`, `<select>`, `<dialog>` or a hand-built equivalent.
- **Add missing components with the shadcn CLI**, not by hand: `pnpm dlx shadcn@latest add <component>`. `components.json` configures the new-york style and the `@magicui` registry. Change how a shared component looks by adding a `cva` variant in `src/components/ui`, as `badge` does with `cardOrigin`. Don't fork it inside a feature folder.
- **Style layout and spacing with Tailwind classes**: flex, grid, gap, padding, sizing, responsive prefixes (`sm:`, `md:`, `lg:`) and `dark:`. Combine conditional classes with `cn()` from `@/lib/utils`. Use the theme tokens (`bg-background`, `text-muted-foreground`, `border`) instead of raw colors where a token exists.
- **No new CSS modules and no inline styles.** An inline `style` is allowed only for values computed at runtime that a class cannot express, such as virtual-list offsets or a dynamic image URL. The existing `*.module.css` files and raw HTML controls are older code to leave alone or migrate when a ticket touches them, not patterns to copy.
- Icons come from `lucide-react`.
- Every user-facing string goes through `useTranslation()` and `t("key")`. Add each key to both `src/i18n/locales/en/translation.ts` and `src/i18n/locales/ru/translation.ts`, with a real Russian translation.
- Shared constants belong in `src/types/constants.ts` or the domain's `constants.ts`, not as literals in components.
- Never commit `.env*` files or secrets. Never change a Supabase project without the owner's approval; see "Database changes".

## Database changes

Writing a migration file in the repository is ordinary code work. Changing a Supabase project is not. That covers applying a migration, running any SQL that writes, inserting or deleting rows (including seed and test data), and changing policies, functions, triggers, auth users, storage or project settings. It applies to the test project as well as production.

### Ask first, every time

Before any change, send the owner a database change request with every section below, then stop and wait. Only an explicit "approved" for that request and that project counts. Approval for the test project never covers production. If the SQL changes after approval, ask again. Never ask the owner to paste a database password or service key into chat.

```markdown
## Database change request

**Project:** test or production (project ref)
**Ticket:** #<issue>

### What
<Migration files to apply, and the full SQL.>

### Why
<What the ticket needs, and what breaks or stays missing without this change.>

### Impact
- Objects touched: <tables, columns, indexes, policies, functions, triggers>
- Rows affected: <count from a read-only SELECT, or "schema only">
- Locking or downtime: <which statements lock which tables, and for roughly how long>
- Compatibility: <whether the currently deployed app keeps working once this is applied, and whether the new code works before it is applied>

### Verification
<The queries or checks that prove it worked, with the expected results.>

### Fallback
- Backup: <what is copied before applying and how: a schema dump plus a copy of every affected table's rows>
- Rollback: <the `_down.sql` file, and confirmation it ran cleanly on the test project>
- Data the rollback cannot restore: <for example dropped columns, and how the backup restores them, or "none">
- Roll back if: <the verification fails, the SQL errors, or the app logs new errors>
```

### Rules for the change itself

1. Every migration ships with a `_down.sql` file that undoes it.
2. Run the migration on the test project first, in this order: up, verify, down, up again. This proves both directions work. Production comes only after that succeeds, and only when the owner says, usually around the deploy of the matching code.
3. Wrap the SQL in a transaction (`BEGIN` … `COMMIT`) unless a statement cannot run inside one, such as `CREATE INDEX CONCURRENTLY`. Call out any such statement in the request.
4. Take the backup in the Fallback section before applying. Supabase's own backups depend on the plan, so don't count on them.
5. After applying, run the verification and report the results. If it fails, run the approved rollback straight away and tell the owner. The approved fallback needs no second approval, but anything outside it does.
6. Record every applied change, with its project, time and verification result, in the pull request under "Database changes".

## E2E tests

Playwright tests in `e2e/` run against the **production** Supabase project, because there is no separate test project. `playwright.config.ts` runs them on its own dev server (port 3100, never reused), refuses to start without `E2E_ALLOW_PRODUCTION=true`, and refuses if any admin database credential is in the environment. Against production, tests run one at a time.

Configuration lives in `.env.test`, which is gitignored: the public Supabase URL and publishable key, `E2E_ALLOW_PRODUCTION=true`, and `E2E_USER_A_EMAIL`, `E2E_USER_A_PASSWORD`, `E2E_USER_B_EMAIL`, `E2E_USER_B_PASSWORD`. Run the suite with `node scripts/factory.mjs e2e`.

Real players share this database, so every test follows these rules:

1. **Sign in only as the e2e accounts**, through `signInAs(page, "a" | "b")` from `e2e/support/accounts.ts`. Never use any other account, an admin key, or SQL. Every write then goes through row-level security as a test account, so a test can change no more than a real player could.
2. **Touch only e2e data.** Friend requests, game invitations, drafts and sessions go between account A and account B only. Never click, invite, request or message a real user, even one that shows up in search or on the leaderboard.
3. **Undo what you create.** Clean up through the app in `afterEach` or `afterAll`: cancel invitations, remove friendships, unpublish shared drafts, cancel reset requests. Write each test so it still passes when an earlier run left data behind.
4. **Avoid what the app can't undo.** Finishing games, changing statistics, and anything that puts the e2e accounts on the public leaderboard needs the ticket to ask for it explicitly. Prefer asserting on the state just before the irreversible step.
5. **Read-only tests stay read-only.** Public-page tests (wiki, share, home, language) must not sign in or write.
6. **Name what you create.** Any free text a test writes, such as a display name or a slug, starts with `e2e-`, so it can be found and cleaned up later.

If a test leaves data it can't clean up through the app, report what and where. Removing it is a database change and needs a database change request.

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
