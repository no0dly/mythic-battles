# Coding standards

How code in this repository is written. Reviewers, human or agent, check every diff against this file and against the best-practice skills listed at the end.

**Must** rules are hard: a diff that breaks one needs a fix or a stated reason. **Prefer** rules are judgement calls. When existing code disagrees with this file, follow this file for new code, and don't rewrite untouched code just to match it. "Known inconsistencies" lists patterns that exist today and must not be copied.

Tooling enforces formatting, lint and types (`pnpm run lint`, `pnpm exec tsc --noEmit`). Reviewers don't repeat what those already catch.

## Components

- **Must** put a shared component in `src/components/<Name>/<Name>.tsx` with an `index.ts` barrel, and a route-only component in `src/app/<route>/components/<Name>/`. Components used by several routes under `src/app` go in `src/app/components/`.
- **Must** name the props type `<Name>Props`. Put it in the component file, or in a sibling `types.ts` when other files share it.
- **Must** start a component with `"use client"` only when it uses state, effects, event handlers or browser APIs. Pages and layouts stay server components unless they need one of those.
- **Prefer** splitting a feature that grows into a folder with `components/`, `hooks/`, `constants.ts`, `types.ts` and `__tests__/`, as `src/app/wiki/components/CardGalleryFilter/` does.
- **Prefer** `export function <Name>() {}` with a named export for new components. Follow the barrel style already used in the folder you touch.

## UI and styling

- **Must** build UI from shadcn/ui in `@/components/ui` (button, input, textarea, select, checkbox, form, dialog, drawer, popover, dropdown-menu, tooltip, tabs, card, badge, alert, skeleton, separator, command, combobox, multi-select, sonner). Never use a raw `<button>`, `<input>`, `<select>`, `<textarea>` or `<dialog>`, or hand-build an equivalent.
- **Must** add a missing shadcn component with `pnpm dlx shadcn@latest add <component>`, not by hand. `components.json` sets the new-york style and the `@magicui` registry.
- **Must** change how a shared component looks by adding a `cva` variant in `src/components/ui`, as `badge` does with `cardOrigin`. Never fork it inside a feature folder.
- **Must** style layout, spacing and responsive behavior with Tailwind classes, combining conditional classes with `cn()` from `@/lib/utils`. Use `sm:`, `md:` and `lg:` for breakpoints and `dark:` for dark mode.
- **Must not** add CSS modules or inline `style` props. The only exception is a value computed at runtime that no class can express, such as a virtual-list offset or a dynamic image URL.
- **Prefer** theme tokens (`bg-background`, `text-muted-foreground`, `border-border`) over raw palette colors.
- **Must** use `lucide-react` for icons and `next/image` for images.
- **Must** give icon-only buttons an accessible name: an `aria-label` that goes through `t()`.

## Translations

- **Must** send every user-facing string, including `aria-label`, `placeholder`, `title` and toast text, through `useTranslation()` and `t("key")`.
- **Must** add each new key to both `src/i18n/locales/en/translation.ts` and `src/i18n/locales/ru/translation.ts`, with a real Russian translation. Both files have exactly the same keys today, and they must stay that way.
- **Must** use flat camelCase keys, prefixed by the feature when a generic name could clash (`friendsPageSubtitle`, `shareDraftPublished`). Nested objects are only for families of domain copy, such as `talentTitles`.
- **Must** build zod error messages that users see through `t()`. Pass `t` into a `getXSchema(t)` factory, as `DraftSettings` does.

## Data fetching

- **Must** call the API through `api` from `@/trpc/client`: `api.<router>.<procedure>.useQuery()` and `.useMutation()`. Never call `fetch` or the Supabase client directly from a component for data the API serves.
- **Must** refresh data after a mutation with `const utils = api.useUtils()` and `utils.<router>.<procedure>.invalidate()`, invalidating only what the mutation changed. An optimistic `setData` must still invalidate in `onSettled`.
- **Must** report a mutation's outcome with `sonner`: `toast.success(t(...))` on success, and `toast.error(error.message || t(...))` on error.
- **Must** give every query a loading state (a skeleton from `src/components/skeletons` or a route skeleton, or `Loader`), an empty state, and an error state.
- **Prefer** wrapping a query or mutation that several components share in a hook, as `useUserProfile` does.

## Server

- **Must** add procedures to a router in `src/server/api/routers/` and register new routers in `src/server/api/root.ts`.
- **Must** use `protectedProcedure` for anything that reads private data or writes. Use `publicProcedure` only for data any visitor may see.
- **Must** check ownership inside every procedure that acts on a specific row, comparing against `ctx.session.user.id` or using a helper like `isDraftParticipant`. Signing in alone doesn't grant access to another player's data.
- **Must** validate every input with zod. Reuse `zUuid` and the other helpers in `src/server/api/schemas.ts`, and put a schema shared by several procedures there.
- **Must** fail with `TRPCError` and the right code: `UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND`, `BAD_REQUEST` or `INTERNAL_SERVER_ERROR`. Never swallow a Supabase error; check `error` on every call.
- **Must** use the Supabase client from the tRPC context on the server (`@/lib/supabase/server`), and `@/lib/supabase/client` only in the browser. Never use a service-role key in app code.
- **Prefer** keeping message strings that the client matches on in constants, not repeated literals.

## Database

- **Must** write schema changes as `supabase/migrations/NNN_description.sql` with a matching `NNN_description_down.sql`, and update `src/types/database.types.ts`.
- **Must** enable row-level security on every new table, with policies for each operation the app performs.
- **Must** make migrations safe to re-run: `IF NOT EXISTS`, `DROP ... IF EXISTS` before re-creating.
- Applying a migration to any project follows "Database changes" in `AGENTS.md`.

## State

- **Must** keep state local by default: `useState`, react-hook-form for forms, and the React Query cache for server data. Only cross-component client state that isn't server data goes in a Zustand store.
- **Must** read a Zustand store through selectors, using `useShallow` for multiple values, as `src/stores/cardFilters.ts` does.

## Forms

- **Must** use react-hook-form with `zodResolver` and the shadcn `Form`, `FormField`, `FormItem`, `FormLabel`, `FormControl` and `FormMessage`.
- **Must** keep the schema in the feature's `constants.ts`, translated via `t` as described under Translations.

## Types and constants

- **Must not** use `any` in app or server code. Tests may use it with an `eslint-disable` comment and a reason.
- **Must** model domain values as `as const` objects in `src/types/constants.ts` (or the feature's `constants.ts`), with union types from `ValueOf<typeof X>`. Don't use TypeScript `enum`.
- **Must not** leave magic numbers or strings in components and procedures. A value used once at the top of a file is fine as a named `const`. A value shared across files goes in `constants.ts`.
- **Must** take database row types from `src/types/database.types.ts` rather than redeclaring them.

## Hooks

- **Must** name hooks `useX`. Put shared hooks in `src/hooks/` and export them from `src/hooks/index.ts`, and feature hooks in the feature's `hooks/` folder.
- **Must** return an object, not a tuple, from hooks that return more than one value.

## Tests

- **Must** add or update Vitest tests in a `__tests__/` folder next to the code for new logic in utils, hooks, stores and routers, and for component behavior a ticket changes.
- **Must** query by role or label first (`getByRole`, `getByLabelText`), and `getByTestId` only when nothing better exists.
- **Prefer** Testing Library matchers (`toBeInTheDocument`, `toHaveTextContent`) over `toBeTruthy()`.
- E2E tests follow "E2E tests" in `AGENTS.md`.

## Imports and comments

- **Must** import app code with the `@/` alias, and only siblings in the same folder with `./`.
- **Prefer** this order: the `"use client"` directive, then React and libraries, then `@/` modules, then local `./` files.
- **Must** keep comments for constraints the code can't show. No comments that narrate what the next line does.

## Known inconsistencies

These exist today. Don't copy them into new code, and don't fix them outside a ticket that asks for it.

- Default and named exports are mixed, and so are `export const X = () =>` and `export function X()`.
- Four CSS modules and about a dozen inline styles remain from earlier work.
- The auth pages (`src/app/auth/*`) and some `aria-label`s use hard-coded English.
- `CARD_ORIGIN_FULL_NAME` and similar display maps hold English text instead of translation keys.
- Flat files sit in `src/components/` (`LanguageSwitcher.tsx`, `AuthStatus.tsx`, `Hello.tsx`), and some folder names are cased inconsistently (`MultiSelectForOrigin`, `MultiselectForMapType`).
- Some zod inputs are large inline blocks in routers instead of using `schemas.ts`.
- There are no `error.tsx`, `loading.tsx` or `not-found.tsx` files yet. New routes should add them where the Next.js skill calls for them.

## Best-practice skills

The skills live in `.agents/skills/` in the main checkout. They are gitignored, so they don't exist inside a worktree. A reviewer reads the skills that match the files a diff touches:

| Diff touches | Skill |
| --- | --- |
| Pages, layouts, routes, `"use client"`, metadata, images, route handlers, `src/middleware.ts` | `.agents/skills/next-best-practices/SKILL.md`, then the topic files it links to that match the diff |
| Any React component or hook | `.agents/skills/vercel-react-best-practices/SKILL.md`, then the rule files in `rules/` for the categories involved (waterfalls, bundle size, re-renders) |
| User-visible UI in a review or `/factory` Gate 3 | `.agents/skills/ui-review/SKILL.md` (usable coverage of the feature, not visual redesign) |
| Migrations, RLS policies, SQL, indexes | `.agents/skills/supabase-postgres-best-practices/SKILL.md` and the matching `references/` files |
| Supabase auth, clients, realtime, storage | `.agents/skills/supabase/SKILL.md` |

Where a skill and this file disagree, this file wins for this repository. For example, the React skill warns against barrel imports, but this repo uses `index.ts` barrels for components on purpose.
