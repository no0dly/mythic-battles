# Ticket

Turn a rough idea into an issue that meets the definition of ready, or refine an existing one. Read `AGENTS.md` first: the "Issues" section defines the title format, body sections and definition of ready. Issue and board operations go through `node scripts/factory.mjs`.

You write specifications here, not code. Do not edit the repository.

## Arguments

- Free text, for example `/ticket players should see who is still picking`: create a new ticket from it.
- `#151` or `151`: refine that existing issue.
- No argument: ask what the ticket is about, in one question.

## 1. Understand the request

1. Restate the request in one or two sentences, so a misunderstanding surfaces early.
2. Search for duplicates with `node scripts/factory.mjs search <key words>`, trying two or three phrasings. If an open issue already covers it, show it and offer to refine that issue instead of creating a new one.
3. When refining, run `node scripts/factory.mjs show <issue>` and treat the existing body and comments as the owner's intent.

## 2. Investigate the code

Read the code the request touches before asking anything, so the questions are about decisions and not about facts you could look up.

- Find the route, components, hooks, stores, tRPC routers and tables involved, and how they behave today.
- For a bug, trace the likely cause and note the file and line. Running the unit tests is fine. Do not change code to prove a theory.
- Note anything that makes the change risky or larger than it looks: a migration, realtime subscriptions, shared components, translations.
- If it needs a database change, say so under Technical notes: which tables, whether existing rows change, and whether the rollback would lose data. The change itself will need the owner's approval under "Database changes" in `AGENTS.md`.

## 3. Interview the owner

Ask only what the code cannot answer: product behavior, edge cases, priorities and scope. Rules:

- At most five questions per round. Offer concrete options with your recommended answer first, so the owner can reply with a letter or "yes".
- Keep going until no open questions remain, or until the owner says to leave one open. Then it goes under "Open questions" and the ticket stays in Todo.
- Never fill a product gap with your own guess. Technical choices that don't change behavior are yours to make; record them in Technical notes.

## 4. Size it

If the work will not fit in one reviewable pull request, propose a split into tickets that each deliver something usable on their own and each meet the definition of ready. Show the split and let the owner approve it before writing anything.

## 5. Draft and confirm

Show the owner the complete ticket in chat: title, body in the `AGENTS.md` format, Epic, label (`bug`, `enhancement` or `documentation`), and proposed status. Say whether it meets the definition of ready, and if not, which point fails.

Ask for approval or edits. Never create or change an issue without the owner's explicit go-ahead. Propose Ready only when every point of the definition holds, and use it only if the owner agrees; otherwise use Todo.

## 6. Write it to GitHub

Write the body to a file in the system temp directory (`$env:TEMP` on Windows), never inside the repository.

- New ticket:

```bash
node scripts/factory.mjs create --title "<title>" --body-file <file> --epic "<epic>" --label <label> --status <Todo|Ready>
```

- Existing ticket: run `gh issue edit <issue> --repo no0dly/mythic-battles --title "<title>" --body-file <file>`, then `node scripts/factory.mjs epic <issue> "<epic>"` and `node scripts/factory.mjs move <issue> <status>`. If the old body had content, keep it at the end of the new body inside `<details><summary>Original description</summary>` so nothing the owner wrote is lost.

For a split, create each ticket separately and mention the related ticket numbers in each one's Technical notes.

## 7. Report

Give the issue link, status and Epic. If it is in Ready, say that `/factory #<issue>` will pick it up. Keep it short.
