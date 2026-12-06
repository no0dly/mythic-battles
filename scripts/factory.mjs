#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
} from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const CONFIG = JSON.parse(
  readFileSync(join(ROOT, ".cursor", "factory.json"), "utf8"),
);
const IS_WINDOWS = process.platform === "win32";
const BRANCH_SLUG_MAX_LENGTH = 50;
const ISSUE_ITEM_LIMIT = 500;
const SEARCH_LIMIT = 15;

const USAGE = `Usage: node scripts/factory.mjs <command>

  queue                     Ready tickets in board order, plus free slots
  show <issue>              Issue body, comments and board status
  start <issue> [--worktree] Branch from ${CONFIG.baseBranch}, move ticket to In Progress
  move <issue> <status>     Set board status (${Object.keys(CONFIG.project.statuses).join(", ")})
  check                     Run lint, typecheck, test and build; stop at first failure
  e2e                       Run the Playwright suite (Chromium) per "E2E tests" in AGENTS.md
  media <issue>             Run e2e/media/<issue>-*.spec.ts, saving screenshots and videos outside the repo
  clean <issue>             Delete the ticket's worktree after its pull request is open
  search <words...>         Open and closed issues mentioning the words, to catch duplicates
  create --title <t> --body-file <f> [--epic <e>] [--status <s>] [--label <l>]...
                            Create an issue assigned to you and place it on the board
  epic <issue> <epic>       Set the board Epic (${Object.keys(CONFIG.project.epics).join(", ")})`;

function run(
  command,
  args,
  { cwd = ROOT, allowFailure = false, inherit = false, env } = {},
) {
  // pnpm is a .cmd shim on Windows, which only a shell can launch.
  const useShell = IS_WINDOWS && command !== "gh" && command !== "git";
  const options = {
    cwd,
    encoding: "utf8",
    shell: useShell,
    stdio: inherit ? "inherit" : "pipe",
    env: env ? { ...process.env, ...env } : process.env,
  };
  const result = useShell
    ? spawnSync([command, ...args].join(" "), options)
    : spawnSync(command, args, options);
  if (result.error) {
    throw result.error;
  }
  if (result.status !== 0 && !allowFailure) {
    const detail = (result.stderr || result.stdout || "").trim();
    throw new Error(`${command} ${args.join(" ")} failed: ${detail}`);
  }
  return result;
}

function gh(args) {
  return run("gh", args).stdout;
}

function graphql(query, variables = {}) {
  const args = ["api", "graphql", "-f", `query=${query}`];
  for (const [key, value] of Object.entries(variables)) {
    args.push(typeof value === "number" ? "-F" : "-f", `${key}=${value}`);
  }
  return JSON.parse(gh(args)).data;
}

function parseIssueNumber(value) {
  const number = Number.parseInt(String(value ?? "").replace(/^#/, ""), 10);
  if (!Number.isInteger(number) || number <= 0) {
    throw new Error(`Expected an issue number, got "${value}"`);
  }
  return number;
}

function slugify(title) {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, BRANCH_SLUG_MAX_LENGTH)
    .replace(/-+$/g, "");
}

function listBoardIssues() {
  const { owner, number } = CONFIG.project;
  const data = JSON.parse(
    gh([
      "project",
      "item-list",
      String(number),
      "--owner",
      owner,
      "--limit",
      String(ISSUE_ITEM_LIMIT),
      "--format",
      "json",
    ]),
  );
  return data.items
    .filter(
      (item) =>
        item.content?.type === "Issue" &&
        String(item.content.repository ?? "").endsWith(CONFIG.repo),
    )
    .map((item) => ({
      itemId: item.id,
      number: item.content.number,
      title: item.content.title,
      url: item.content.url,
      status: item.status ?? null,
    }));
}

function getIssue(issueNumber) {
  const [owner, name] = CONFIG.repo.split("/");
  const data = graphql(
    `query($owner: String!, $name: String!, $number: Int!) {
      repository(owner: $owner, name: $name) {
        issue(number: $number) {
          id number title body url state
          labels(first: 20) { nodes { name } }
          comments(last: 20) { nodes { author { login } body createdAt } }
          projectItems(first: 20) {
            nodes {
              id
              project { id }
              fieldValueByName(name: "Status") {
                ... on ProjectV2ItemFieldSingleSelectValue { name }
              }
            }
          }
        }
      }
    }`,
    { owner, name, number: issueNumber },
  );
  const issue = data.repository.issue;
  if (!issue) {
    throw new Error(`Issue #${issueNumber} not found in ${CONFIG.repo}`);
  }
  const item = issue.projectItems.nodes.find(
    (node) => node.project.id === CONFIG.project.id,
  );
  return {
    ...issue,
    itemId: item?.id ?? null,
    status: item?.fieldValueByName?.name ?? null,
  };
}

function ensureBoardItem(issue) {
  if (issue.itemId) {
    return issue.itemId;
  }
  const data = graphql(
    `mutation($projectId: ID!, $contentId: ID!) {
      addProjectV2ItemById(input: { projectId: $projectId, contentId: $contentId }) {
        item { id }
      }
    }`,
    { projectId: CONFIG.project.id, contentId: issue.id },
  );
  return data.addProjectV2ItemById.item.id;
}

function resolveOption(options, name, label) {
  const optionId = options[name];
  if (!optionId) {
    throw new Error(
      `Unknown ${label} "${name}". Use one of: ${Object.keys(options).join(", ")}`,
    );
  }
  return optionId;
}

function setSingleSelect(itemId, fieldId, optionId) {
  graphql(
    `mutation($projectId: ID!, $itemId: ID!, $fieldId: ID!, $optionId: String!) {
      updateProjectV2ItemFieldValue(input: {
        projectId: $projectId
        itemId: $itemId
        fieldId: $fieldId
        value: { singleSelectOptionId: $optionId }
      }) { projectV2Item { id } }
    }`,
    { projectId: CONFIG.project.id, itemId, fieldId, optionId },
  );
}

function setStatus(issueNumber, statusName) {
  const optionId = resolveOption(CONFIG.project.statuses, statusName, "status");
  const issue = getIssue(issueNumber);
  setSingleSelect(ensureBoardItem(issue), CONFIG.project.statusFieldId, optionId);
  return { number: issueNumber, from: issue.status, to: statusName };
}

function setEpic(issueNumber, epicName) {
  const optionId = resolveOption(CONFIG.project.epics, epicName, "epic");
  const issue = getIssue(issueNumber);
  setSingleSelect(ensureBoardItem(issue), CONFIG.project.epicFieldId, optionId);
  return { number: issueNumber, epic: epicName };
}

function parseFlags(args) {
  const flags = { label: [] };
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (!arg.startsWith("--")) {
      continue;
    }
    const key = arg.slice(2);
    const value = args[index + 1];
    if (value === undefined || value.startsWith("--")) {
      throw new Error(`Missing value for ${arg}`);
    }
    index += 1;
    if (key === "label") {
      flags.label.push(value);
    } else {
      flags[key] = value;
    }
  }
  return flags;
}

function create(args) {
  const { title, "body-file": bodyFile, epic, status = "Todo", label } =
    parseFlags(args);
  if (!title || !bodyFile) {
    throw new Error("create needs --title and --body-file");
  }
  if (!existsSync(bodyFile)) {
    throw new Error(`Body file not found: ${bodyFile}`);
  }
  // Validate before creating, so a typo can't leave an issue half on the board.
  resolveOption(CONFIG.project.statuses, status, "status");
  if (epic) {
    resolveOption(CONFIG.project.epics, epic, "epic");
  }
  for (const name of label) {
    if (!CONFIG.issueLabels.includes(name)) {
      throw new Error(
        `Unknown label "${name}". Use one of: ${CONFIG.issueLabels.join(", ")}`,
      );
    }
  }

  const createArgs = [
    "issue",
    "create",
    "--repo",
    CONFIG.repo,
    "--title",
    title,
    "--body-file",
    bodyFile,
    "--assignee",
    "@me",
  ];
  for (const name of label) {
    createArgs.push("--label", name);
  }
  const url = gh(createArgs).trim().split("\n").pop();
  const number = parseIssueNumber(url.split("/").pop());

  setStatus(number, status);
  if (epic) {
    setEpic(number, epic);
  }
  return { number, title, url, status, epic: epic ?? null, labels: label };
}

function search(terms) {
  const query = terms.join(" ").trim();
  if (!query) {
    throw new Error("search needs words to look for");
  }
  const results = JSON.parse(
    gh([
      "issue",
      "list",
      "--repo",
      CONFIG.repo,
      "--state",
      "all",
      "--search",
      `${query} in:title,body`,
      "--limit",
      String(SEARCH_LIMIT),
      "--json",
      "number,title,state,url",
    ]),
  );
  return { query, results };
}

function queue() {
  const issues = listBoardIssues();
  const inProgress = issues.filter((issue) => issue.status === "In Progress");
  const ready = issues.filter((issue) => issue.status === "Ready");
  return {
    maxInProgress: CONFIG.maxInProgress,
    freeSlots: Math.max(0, CONFIG.maxInProgress - inProgress.length),
    inProgress: inProgress.map(({ number, title }) => ({ number, title })),
    ready: ready.map(({ number, title, url }) => ({ number, title, url })),
  };
}

function show(issueNumber) {
  const issue = getIssue(issueNumber);
  return {
    number: issue.number,
    title: issue.title,
    url: issue.url,
    state: issue.state,
    status: issue.status,
    labels: issue.labels.nodes.map((label) => label.name),
    body: issue.body,
    comments: issue.comments.nodes.map((comment) => ({
      author: comment.author?.login ?? null,
      createdAt: comment.createdAt,
      body: comment.body,
    })),
  };
}

function isRegisteredWorktree(dir) {
  const target = resolve(dir).toLowerCase();
  return run("git", ["worktree", "list", "--porcelain"])
    .stdout.split("\n")
    .filter((line) => line.startsWith("worktree "))
    .some((line) => resolve(line.slice("worktree ".length).trim()).toLowerCase() === target);
}

// Env files are gitignored, so a fresh worktree has none and the build check fails without them.
function copyEnvFiles(targetDir) {
  for (const name of readdirSync(ROOT)) {
    if (name.startsWith(".env") && !existsSync(join(targetDir, name))) {
      copyFileSync(join(ROOT, name), join(targetDir, name));
    }
  }
}

function start(issueNumber, useWorktree) {
  const issue = getIssue(issueNumber);
  if (issue.state !== "OPEN") {
    throw new Error(`Issue #${issueNumber} is ${issue.state}, not OPEN`);
  }
  const branch = `${issueNumber}-${slugify(issue.title)}`;
  const base = `origin/${CONFIG.baseBranch}`;

  run("git", ["fetch", "origin", CONFIG.baseBranch]);

  const existingBranch = run(
    "git",
    ["rev-parse", "--verify", "--quiet", `refs/heads/${branch}`],
    { allowFailure: true },
  );
  const branchExists = existingBranch.status === 0;

  let cwd = ROOT;
  if (useWorktree) {
    cwd = resolve(ROOT, CONFIG.worktreeRoot, branch);
    if (existsSync(cwd) && !isRegisteredWorktree(cwd)) {
      throw new Error(
        `${cwd} exists but is not a git worktree. Remove it and rerun.`,
      );
    }
    if (!existsSync(cwd)) {
      run(
        "git",
        branchExists
          ? ["worktree", "add", cwd, branch]
          : ["worktree", "add", "-b", branch, cwd, base],
      );
      copyEnvFiles(cwd);
      run("pnpm", ["install", "--frozen-lockfile"], { cwd, inherit: true });
    }
  } else {
    const dirty = run("git", ["status", "--porcelain"]).stdout.trim();
    if (dirty) {
      throw new Error(
        "Working tree has uncommitted changes. Commit or stash them, or rerun with --worktree.",
      );
    }
    run("git", branchExists ? ["switch", branch] : ["switch", "-c", branch, base]);
  }

  const moved = setStatus(issueNumber, "In Progress");
  return {
    number: issueNumber,
    title: issue.title,
    url: issue.url,
    branch,
    reusedBranch: branchExists,
    workdir: cwd,
    status: moved.to,
  };
}

function clean(issueNumber) {
  const prefix = `${issueNumber}-`;
  const removed = [];
  const worktreeDir = resolve(ROOT, CONFIG.worktreeRoot);
  if (!existsSync(worktreeDir)) {
    return { number: issueNumber, removed };
  }
  for (const name of readdirSync(worktreeDir)) {
    if (!name.startsWith(prefix)) {
      continue;
    }
    const dir = join(worktreeDir, name);
    // git refuses to remove a worktree whose node_modules Windows still has open, so delete the folder first.
    rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
    removed.push(dir);
  }
  run("git", ["worktree", "prune"]);
  return { number: issueNumber, removed };
}

function check(steps = CONFIG.checks) {
  const results = [];
  for (const { name, command } of steps) {
    process.stderr.write(`\n=== ${name}: ${command}\n`);
    const [executable, ...args] = command.split(" ");
    const result = run(executable, args, {
      cwd: process.cwd(),
      allowFailure: true,
      inherit: true,
    });
    const passed = result.status === 0;
    results.push({ name, command, passed });
    if (!passed) {
      return { passed: false, failedAt: name, results };
    }
  }
  return { passed: true, results };
}

function listFiles(dir) {
  return readdirSync(dir, { recursive: true })
    .map((name) => join(dir, String(name)))
    .filter((path) => statSync(path).isFile());
}

function media(issueNumber) {
  const specDir = join(ROOT, "e2e", "media");
  const specs = existsSync(specDir)
    ? readdirSync(specDir).filter(
        (name) => name.startsWith(`${issueNumber}-`) && name.endsWith(".spec.ts"),
      )
    : [];
  if (specs.length === 0) {
    throw new Error(`No capture script found: add e2e/media/${issueNumber}-<name>.spec.ts`);
  }

  const dir = resolve(ROOT, CONFIG.mediaRoot, String(issueNumber));
  rmSync(dir, { recursive: true, force: true });
  const result = run(
    "pnpm",
    [
      "exec",
      "playwright",
      "test",
      "--project=media",
      "--reporter=line",
      ...specs.map((name) => `e2e/media/${name}`),
    ],
    { allowFailure: true, inherit: true, env: { MEDIA_DIR: dir } },
  );

  const files = existsSync(dir) ? listFiles(dir) : [];
  return {
    passed: result.status === 0,
    dir,
    screenshots: files.filter((path) => path.endsWith(".png")),
    videos: files.filter((path) => path.endsWith(".webm")),
  };
}

function main() {
  const [command, ...args] = process.argv.slice(2);
  let output;
  switch (command) {
    case "queue":
      output = queue();
      break;
    case "show":
      output = show(parseIssueNumber(args[0]));
      break;
    case "start":
      output = start(parseIssueNumber(args[0]), args.includes("--worktree"));
      break;
    case "move":
      output = setStatus(parseIssueNumber(args[0]), args.slice(1).join(" "));
      break;
    case "check":
      output = check();
      break;
    case "e2e":
      output = check([CONFIG.e2e]);
      break;
    case "media":
      output = media(parseIssueNumber(args[0]));
      break;
    case "clean":
      output = clean(parseIssueNumber(args[0]));
      break;
    case "search":
      output = search(args);
      break;
    case "create":
      output = create(args);
      break;
    case "epic":
      output = setEpic(parseIssueNumber(args[0]), args.slice(1).join(" "));
      break;
    default:
      process.stdout.write(`${USAGE}\n`);
      process.exit(command ? 1 : 0);
  }
  process.stdout.write(`${JSON.stringify(output, null, 2)}\n`);
  if (output?.passed === false) {
    process.exit(1);
  }
}

try {
  main();
} catch (error) {
  process.stderr.write(`factory: ${error.message}\n`);
  process.exit(1);
}
