# Factory

Take one ticket from the project board to a merged pull request, then report with screenshots and video. Read `AGENTS.md` first; it holds the repository's conventions. Board and branch operations go through `node scripts/factory.mjs`, which prints JSON. Never edit board fields by hand with raw IDs.

## Arguments

- No argument: take the first ticket in Ready.
- `#151` or `151`: take that ticket. It may be in Todo or Ready. Refuse if it is closed or already Done.
- `queue`: run `node scripts/factory.mjs queue`, show Ready and In Progress as a short list, and stop.
- Add `--worktree` to work in a separate git worktree, so other chats can run tickets at the same time.

## 1. Preflight

1. Run `gh auth status`. The token needs the `project` scope. If it is missing, tell the user to run `gh auth refresh -s project` and stop.
2. Run `node scripts/factory.mjs queue`. If `freeSlots` is 0, list what is In Progress and stop. If no ticket was named and Ready is empty, say so and stop.

## 2. Understand the ticket

1. Run `node scripts/factory.mjs show <issue>` and read the body and comments.
2. Read the code the ticket touches before deciding anything.
3. Write down acceptance criteria: observable outcomes a reviewer can check.
4. Check the ticket against the definition of ready in `AGENTS.md`. Small gaps you can close from the code are fine, such as missing technical notes. If a product decision is missing, meaning two reasonable readings would produce materially different features, stop. Post the open questions on the issue with `gh issue comment <issue> --body-file <file>`, run `node scripts/factory.mjs move <issue> Todo`, and suggest `/ticket #<issue>` to the user. Do not guess at product decisions.

## 3. Start

Run `node scripts/factory.mjs start <issue>`, adding `--worktree` if it was requested. This fetches `main`, creates or reuses the `<issue>-<slug>` branch, and moves the ticket to In Progress.

The output has `workdir`. With `--worktree`, every edit and command from here on happens in that directory, not in the main checkout. If `start` fails because the working tree is dirty, report that and stop; never stash or discard the user's changes.

Tell the user in two or three sentences which ticket you took, the branch, and the plan.

## 4. Implement

- Stay inside the ticket. Note unrelated problems you find as follow-ups for the pull request body; do not fix them.
- Follow `CODING_STANDARDS.md`, and read the best-practice skills its last table lists for the files you are changing before writing them. Build UI from shadcn/ui and style with Tailwind.
- Add or update Vitest tests for new logic (utils, hooks, stores, routers) and for component behavior the ticket changes.
- A schema change means a new numbered migration, its `_down` file, and updated `database.types.ts`. Writing those files is fine. Applying them to any Supabase project, or writing any data, follows "Database changes" in `AGENTS.md`: send the full database change request, stop, and wait for the owner's explicit approval for that project. If the e2e tests need the change on the test project and approval hasn't come yet, finish everything else, open the PR as a draft with `--draft`, and list the pending request in its body.

## 5. Quality gates

Run the five gates in order. A gate passes before the next one starts, and any code change made in gates 2 to 5 sends you back through gate 1. Commit after gate 1 passes, and again after each round of fixes, so reviewers always read committed work.

Each gate gets at most three rounds of fixes. If one still fails after that, stop and work out why. If the cause is in the ticket's code, comment on the issue with what is failing and the error, leave the ticket In Progress, push the branch, open the pull request as a draft with `--draft`, and report to the user.

### Gate 1: automated checks

Run `node scripts/factory.mjs check` from the working directory. It runs eslint, the TypeScript type check, unit tests and the build, and stops at the first failure. Fix the cause and rerun until all four pass.

### Gate 2: code quality

Follow `.agents/skills/code-review/SKILL.md` in the main checkout, using these inputs so it needs nothing else:

- **Fixed point:** `origin/main`.
- **Spec:** the issue from `node scripts/factory.mjs show <issue>` plus your acceptance criteria. The tracker is GitHub Issues, reached through that script, so `/setup-matt-pocock-skills` isn't needed.
- **Standards sources:** `CODING_STANDARDS.md`, the "Database changes" and "E2E tests" sections of `AGENTS.md`, and every best-practice skill from the table at the end of `CODING_STANDARDS.md` that matches the files in the diff. Give the Standards sub-agent the absolute paths, because `.agents/skills` exists only in the main checkout.

Fix every hard violation and every missing or wrong requirement. For each judgement call, either fix it or write one line in the pull request on why it stays. Remove scope creep instead of justifying it.

### Gate 3: UI quality

Follow `.agents/skills/ui-review/SKILL.md` in the main checkout. Fixed point `origin/main`. Spec from the same issue as gate 2.

This gate checks **usable coverage**: every user-facing capability the ticket ships must be easy to find, understand, and finish. It is not a visual redesign pass. Skip with `no UI change` when the diff has no user-visible surface.

Fix every hard fail from the checklist. For each judgement call, either fix it or write one line in the pull request on why it stays. Record a short UI table (or `no UI change`) under Testing in the pull request.

### Gate 4: council

Follow `.agents/skills/council/SKILL.md`. The delegates are Claude Opus (`claude-opus-5-5-high`), GPT Sol (`gpt-5.6-sol-high`) and Gemini (`gemini-4-neon-high`). If one is unavailable, say so to the user; don't substitute another model. Each delegate is read-only and gets the issue, the acceptance criteria, `git diff origin/main...HEAD`, `CODING_STANDARDS.md`, the gate 2 findings with how each was resolved, and the gate 3 UI findings (or `no UI change`). Ask each one for a score out of 10 and its blocking findings.

The gate passes when every delegate scores 8 or higher and reports no blocking finding. Check each finding against the code yourself. Fix the ones that are right and within the ticket, decline the rest with a reason, then request a fresh round. Keep the scope of the ticket; the council doesn't add requirements. Record every round in the "Council review" table of the pull request.

### Gate 5: e2e

Run `node scripts/factory.mjs e2e`. It runs against production, so read "E2E tests" in `AGENTS.md` first, and follow it in any e2e test you add or change.

- If the ticket changes a user-facing flow, add or update the e2e test for that flow.
- Tests covering the code you changed must pass.
- The suite has failures that predate this factory. Don't fix failures in specs unrelated to the ticket. List them in the pull request under Testing as pre-existing.
- If `.env.test` has no e2e account credentials, the signed-in tests skip. Say so in the pull request rather than signing in some other way.

### Capture the UI

Skip this when the diff changes nothing a user sees. Otherwise write `e2e/media/<issue>-<slug>.spec.ts` and commit it with the pull request:

- One test walks the feature from start to end, so its video shows the whole flow. Sign in with `signInAs` when the feature needs it, and follow "E2E tests" in `AGENTS.md`, including undoing what the script creates.
- Save a screenshot of every screen the ticket changed, in English (`?lng=en`) and Russian (`?lng=ru`), at the desktop size and at a mobile size (`page.setViewportSize({ width: 390, height: 844 })`). Use `page.screenshot({ path: test.info().outputPath("<nn>-<screen>-<lang>-<desktop|mobile>.png"), fullPage: true })`, so files sort in flow order.
- Before each screenshot, assert on content that only appears once the screen's data has loaded, such as a non-zero card count or a specific row. A visible frame alone isn't enough, because data arrives after it.
- Open every screenshot you report and check it shows the feature, not a loading or empty state.

Run `node scripts/factory.mjs media <issue>`. It saves the screenshots and a `.webm` video per test outside the repository and prints their paths. If it fails, fix the script, unless it exposed a real bug in the ticket's code. If the e2e accounts are missing and a signed-in screen can't be captured, capture what you can and say so in the report.

## 6. Commit and open the pull request

1. Commit with a Conventional Commit message: lowercase subject, no trailing period, `feat` or `fix` as appropriate. The commit-msg hook runs commitlint, so fix the message if it rejects it.
2. Run `git push -u origin <branch>`.
3. Open the pull request:

```bash
gh pr create --base main --head <branch> --assignee @me --title "<type>: <subject>" --body-file <file>
```

The title follows the same Conventional Commit rules, because CI checks it. The body contains:

```markdown
<what changed and why, in a few sentences a reviewer can follow>

Closes #<issue>

## Acceptance criteria
- [x] <criterion>

## Testing
- Checks: lint, typecheck, unit tests, build
- Code review: <findings per axis and how each was resolved>
- UI review: <hard fails fixed / judgement calls kept, or "no UI change">
- E2E: <specs that passed, specs skipped and why, pre-existing failures>
- Media: <number of screenshots and videos captured, or "no UI change">

## Council review

Rounds: <n>

| Delegate    | Round 1 | Round 2 |
| ----------- | ------- | ------- |
| Claude Opus | <score> | <score> |
| GPT Sol     | <score> | <score> |
| Gemini      | <score> | <score> |

## Database changes
<applied changes with project, time and verification result; pending requests; or "None">

## Follow-ups
<out-of-scope problems noticed, or "None">
```

## 7. Merge

Wait for the pull request's checks with `gh pr checks <pr> --watch`. Merge without asking only when all of these hold:

- Every quality gate passed, and the pull request is not a draft.
- Every check passes. The one exception is "Playwright Tests" while #155 is open, and only if it fails the same way on `main`.
- The pull request needs no database change, or the owner approved it and it was applied to production with its verification passing, as recorded under "Database changes".

Then run `gh pr merge <pr> --merge`. The repository uses merge commits. Run `node scripts/factory.mjs show <issue>` to confirm the issue closed and the ticket reached Done, and `node scripts/factory.mjs move <issue> Done` if it didn't. Switch the main checkout back to `main` and pull. With `--worktree`, run `node scripts/factory.mjs clean <issue>` from the main checkout; the branch stays.

If any condition fails, don't merge. Leave the pull request open and the ticket In Progress, and give the reason in the report.

## 8. Report

Report in the chat:

- The pull request link, and whether it was merged or why not.
- The ticket number and title, and two or three sentences on what changed for users.
- The result of each gate, including the final council scores.
- Every screenshot, shown inline as a Markdown image with its absolute path, for example `![profile, en, desktop](C:/projects/mythic-battles-media/158/.../01-profile-en-desktop.png)`, grouped by screen.
- A link to each video file.
- Follow-ups and open questions.
