#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  readdirSync,
  readFileSync,
  rmSync,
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

const USAGE = `Usage: node scripts/factory.mjs <command>

  queue                     Ready tickets in board order, plus free slots
  show <issue>              Issue body, comments and board status
  start <issue> [--worktree] Branch from ${CONFIG.baseBranch}, move ticket to In Progress
  move <issue> <status>     Set board status (${Object.keys(CONFIG.project.statuses).join(", ")})
  check                     Run lint, typecheck, test and build; stop at first failure
  clean <issue>             Delete the ticket's worktree after its pull request is open`;

function run(command, args, { cwd = ROOT, allowFailure = false, inherit = false } = {}) {
  // pnpm is a .cmd shim on Windows, which only a shell can launch.
  const useShell = IS_WINDOWS && command !== "gh" && command !== "git";
  const options = {
    cwd,
    encoding: "utf8",
    shell: useShell,
    stdio: inherit ? "inherit" : "pipe",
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

function setStatus(issueNumber, statusName) {
  const optionId = CONFIG.project.statuses[statusName];
  if (!optionId) {
    throw new Error(
      `Unknown status "${statusName}". Use one of: ${Object.keys(CONFIG.project.statuses).join(", ")}`,
    );
  }
  const issue = getIssue(issueNumber);
  const itemId = ensureBoardItem(issue);
  graphql(
    `mutation($projectId: ID!, $itemId: ID!, $fieldId: ID!, $optionId: String!) {
      updateProjectV2ItemFieldValue(input: {
        projectId: $projectId
        itemId: $itemId
        fieldId: $fieldId
        value: { singleSelectOptionId: $optionId }
      }) { projectV2Item { id } }
    }`,
    {
      projectId: CONFIG.project.id,
      itemId,
      fieldId: CONFIG.project.statusFieldId,
      optionId,
    },
  );
  return { number: issueNumber, from: issue.status, to: statusName };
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

function check() {
  const results = [];
  for (const { name, command } of CONFIG.checks) {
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
    case "clean":
      output = clean(parseIssueNumber(args[0]));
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
