# Factory

Take one ticket from the project board to an open pull request. Read `AGENTS.md` first; it holds the repository's conventions. Board and branch operations go through `node scripts/factory.mjs`, which prints JSON. Never edit board fields by hand with raw IDs.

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
- Follow `AGENTS.md`: translations in both `en` and `ru`, constants instead of literals, Tailwind with `cn()`, components in the folder of the route that uses them.
- Add or update Vitest tests for new logic (utils, hooks, stores, routers) and for component behavior the ticket changes.
- A schema change means a new numbered migration, its `_down` file, and updated `database.types.ts`. Writing those files is fine. Applying them to any Supabase project, or writing any data, follows "Database changes" in `AGENTS.md`: send the full database change request, stop, and wait for the owner's explicit approval for that project. If the e2e tests need the change on the test project and approval hasn't come yet, finish everything else, open the PR as a draft with `--draft`, and list the pending request in its body.

## 5. Verify

Run `node scripts/factory.mjs check` from the working directory. It runs lint, type check, unit tests and build, and stops at the first failure. Fix the cause and rerun until it passes.

If it still fails after three rounds of fixes, stop. Comment on the issue with the failing check and the error, leave the ticket In Progress, and report to the user.

## 6. Review

Launch a read-only reviewer subagent. Give it the issue title and body, the acceptance criteria, the output of `git diff origin/main...HEAD` plus uncommitted changes, and the text of `AGENTS.md`. Ask it to report only real problems: bugs, unmet acceptance criteria, missing translations, missing tests, convention breaks, and anything outside the ticket's scope. Each finding should name the file and line.

Fix every finding you agree with, then run `check` again. If you disagree with a finding, give the reason in the pull request body.

## 7. Commit and open the pull request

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
<the checks that passed, and anything verified by hand>

## Follow-ups
<out-of-scope problems noticed, or "None">
```

Do not merge. Leave the ticket In Progress. It moves to Done when the owner merges and the issue closes.

With `--worktree`, once the pull request is open and pushed, run `node scripts/factory.mjs clean <issue>` from the main checkout to delete the worktree folder. The branch stays.

## 8. Report

End with the pull request link, the ticket number and title, which checks passed, and any follow-ups or questions. Keep it short.
