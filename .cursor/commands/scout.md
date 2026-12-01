# Scout

Find real problems in the repository and file the ones the owner approves as issues that follow `AGENTS.md`. Read `AGENTS.md` first. Issue and board operations go through `node scripts/factory.mjs`.

You find and report problems here; you do not fix them. Do not edit the repository, and never run SQL that writes against any Supabase project. Database checks read the migration files and the code only.

## Arguments

- No argument: a broad sweep across every source below.
- An area, which narrows the sweep: a path (`src/app/draft`), a route (`wiki`), or a theme (`ci`, `i18n`, `security`, `tests`, `db`, `performance`, `accessibility`).

## 1. Gather evidence

Every finding needs evidence a reviewer can check: a file and line, command output, or reproduction steps. Run independent sources in parallel, and use explore subagents for the code reading, one per area.

| Source | How |
| --- | --- |
| Checks | `node scripts/factory.mjs check`. Report failures, and also warnings in the lint output. |
| CI | `gh run list --repo no0dly/mythic-battles --limit 30` to find workflows that keep failing, then `gh run view <id> --log-failed` for the cause. |
| Translations | Compare the keys in `src/i18n/locales/en/translation.ts` and `ru/translation.ts`. Look for user-facing text in JSX that bypasses `t()`, and for keys nothing uses. |
| Server | In `src/server/api/routers/`, look for procedures that read or change another user's data without an ownership check, inputs without zod validation, and errors that are swallowed. |
| Database | In `supabase/migrations/`, look for tables without RLS policies, migrations missing a `_down` file, and drift from `src/types/database.types.ts`. |
| Tests | Logic in `src/utils`, `src/stores`, `src/hooks` and routers that has no test in a `__tests__` folder, weighted by how much depends on it. |
| Markers | `TODO`, `FIXME`, `HACK` and `XXX` comments, judged by what they say rather than counted. |
| Dependencies | `pnpm audit --prod`. Report only high and critical advisories that the app actually reaches. |
| Code reading | In the chosen area: logic bugs, race conditions in realtime and draft flows, unhandled loading and error states, and broken mobile layouts. |

## 2. Filter

Keep a finding only if it is real and worth a ticket:

- Drop style preferences, speculative refactors, and anything the linter or formatter would settle on its own.
- Mark each one **confirmed** (reproduced, or the evidence is unambiguous) or **likely** (strong reasoning, not reproduced). Drop anything weaker.
- Rate severity: **high** (data loss, security, broken core flow), **medium** (wrong behavior with a workaround, failing CI), or **low** (polish, missing tests, debt).
- Check every finding for duplicates with `node scripts/factory.mjs search <key words>`. Drop the ones an open issue already covers, and mention the issue instead.
- Group findings that share one root cause into a single finding.

Keep at most ten findings, highest severity first.

## 3. Report and ask

Show a numbered list. Each finding gets one line with its title (in the `AGENTS.md` title format), severity, confidence and Epic, then one line of evidence with the file and line. List duplicates that you skipped separately, with their issue links.

Ask which to file, for example "1, 3, 4", "all high" or "none". File nothing without that answer.

## 4. File the approved findings

For each approved finding, write the full body in the `AGENTS.md` format. Put the evidence under Problem and the suspected cause under Technical notes. Use the `bug` label for defects and `enhancement` for improvements and missing tests. If fixing it needs a product decision, list the decision under Open questions.

Write each body to a file in the system temp directory (`$env:TEMP` on Windows), never inside the repository, then run:

```bash
node scripts/factory.mjs create --title "<title>" --body-file <file> --epic "<epic>" --label <label> --status Todo
```

Use `--status Ready` only for findings that meet the definition of ready and that the owner said to mark Ready.

## 5. Report

List the created issues with their links and statuses. Name the ones that still need decisions and suggest `/ticket #<issue>` for each. Keep it short.
