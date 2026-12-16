// Checks the repo against a private list of blocked words. The list never lives in the repo and
// is never printed.
//
// Usage: node scripts/check-blocked-words.ts [--range <base>..<head>]   (default origin/main..HEAD)
//
// What it checks:
// - the tree of the commit you're on (HEAD): every file path, and every line of every text file;
// - every commit in the range: its message, the lines it adds, and the paths it adds or renames to,
//   so a word that is added and later removed is still caught;
// - in CI, the PR title and description.
// pnpm-lock.yaml contents are skipped, because its hashes can contain short words by chance.
//
// CI mode (CI=true): the list comes from BLOCKED_TERMS. Prints counts only, because Actions logs on
// a public repo are public. Fails if BLOCKED_TERMS is missing or empty.
// Local mode: the list comes from ~/.config/fleet-preflight/blocked-terms.txt. Prints path:line and
// short commit SHAs, never the word, and never a path that contains a word. Passes with one line if
// the file is missing.
//
// Matching is plain text, case-insensitive, one line at a time, after trimming each list entry.
// Exits 1 on any match.

import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { basename, join } from "node:path";

const localListPath = join(homedir(), ".config", "fleet-preflight", "blocked-terms.txt");
const defaultRange = "origin/main..HEAD";

// Lockfile hashes can contain short words by chance.
const skippedFileName = "pnpm-lock.yaml";
const skippedFilePathspec = `:(exclude,glob)**/${skippedFileName}`;

const maxBuffer = 512 * 1024 * 1024;

function parseTerms(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim().toLowerCase())
    .filter((line) => line.length > 0);
}

function containsTerm(text: string, terms: readonly string[]): boolean {
  const lower = text.toLowerCase();
  return terms.some((term) => lower.includes(term));
}

function git(args: readonly string[], input?: string): Buffer {
  return execFileSync("git", args, {
    maxBuffer,
    stdio: ["pipe", "pipe", "pipe"],
    ...(input === undefined ? {} : { input }),
  });
}

function gitText(args: readonly string[]): string {
  return git(args).toString("utf8");
}

function readRange(argv: readonly string[]): string {
  for (const [index, arg] of argv.entries()) {
    if (arg.startsWith("--range=")) return arg.slice("--range=".length);
    if (arg === "--range" && argv[index + 1] !== undefined) return argv[index + 1] ?? defaultRange;
  }
  return defaultRange;
}

function rangeIsReadable(range: string): boolean {
  try {
    git(["rev-list", "--max-count=1", range]);
    return true;
  } catch {
    return false;
  }
}

interface TreeFile {
  path: string;
  sha: string;
}

function listTree(): TreeFile[] {
  const files: TreeFile[] = [];
  for (const entry of gitText(["ls-tree", "-r", "-z", "--full-tree", "HEAD"]).split("\0")) {
    const tab = entry.indexOf("\t");
    if (tab === -1) continue;
    const [, type, sha] = entry.slice(0, tab).split(" ");
    if (type === "blob" && sha !== undefined) files.push({ path: entry.slice(tab + 1), sha });
  }
  return files;
}

/** Blob contents, in the same order as `shas`, read in one `git cat-file --batch` call. */
function readBlobs(shas: readonly string[]): Buffer[] {
  if (shas.length === 0) return [];
  const output = git(["cat-file", "--batch"], `${shas.join("\n")}\n`);
  const blobs: Buffer[] = [];
  let offset = 0;
  for (let count = 0; count < shas.length; count += 1) {
    const headerEnd = output.indexOf(0x0a, offset);
    const size = Number(output.toString("utf8", offset, headerEnd).split(" ")[2]);
    const start = headerEnd + 1;
    blobs.push(output.subarray(start, start + size));
    offset = start + size + 1;
  }
  return blobs;
}

interface TreeMatches {
  /** Files that matched by name or contents. */
  files: number;
  /** Files whose path contains a word. Their paths are never printed. */
  namedFiles: number;
  /** `path:line` for content matches in files whose path is clean. */
  lines: string[];
}

function scanTree(terms: readonly string[]): TreeMatches {
  const files = listTree();
  const blobs = readBlobs(files.map((file) => file.sha));
  const result: TreeMatches = { files: 0, namedFiles: 0, lines: [] };

  files.forEach((file, index) => {
    const content = blobs[index];
    const nameMatched = containsTerm(file.path, terms);
    const lineNumbers: number[] = [];
    // Skip the lockfile and binary files (any NUL byte).
    if (content !== undefined && basename(file.path) !== skippedFileName && !content.includes(0)) {
      content
        .toString("utf8")
        .split(/\r?\n/)
        .forEach((line, lineIndex) => {
          if (containsTerm(line, terms)) lineNumbers.push(lineIndex + 1);
        });
    }

    if (!nameMatched && lineNumbers.length === 0) return;
    result.files += 1;
    if (nameMatched) {
      result.namedFiles += 1;
    } else {
      for (const lineNumber of lineNumbers) result.lines.push(`${file.path}:${lineNumber}`);
    }
  });
  return result;
}

type CommitReason = "message" | "added line" | "file name";

/** For each commit in the range that matched, why it matched. */
function scanRange(range: string, terms: readonly string[]): Map<string, Set<CommitReason>> {
  const matches = new Map<string, Set<CommitReason>>();
  const add = (sha: string, reason: CommitReason): void => {
    const reasons = matches.get(sha) ?? new Set<CommitReason>();
    reasons.add(reason);
    matches.set(sha, reasons);
  };

  // Messages: "<sha>\0<message>" per commit, NUL-separated.
  const messageFields = gitText(["log", "-z", "--format=%H%x00%B", range]).split("\0");
  for (let index = 0; index + 1 < messageFields.length; index += 2) {
    const sha = (messageFields[index] ?? "").trim();
    if (containsTerm(messageFields[index + 1] ?? "", terms)) add(sha, "message");
  }

  // Added lines. Each commit starts with a line "\x01<sha>". Inside a hunk, "+" lines are added.
  const patch = gitText([
    "log",
    "-p",
    "-U0",
    "--no-color",
    "--no-ext-diff",
    "--format=%x01%H",
    range,
    "--",
    ".",
    skippedFilePathspec,
  ]);
  let sha = "";
  let inHunk = false;
  for (const line of patch.split("\n")) {
    if (line.startsWith("\x01")) {
      sha = line.slice(1).trim();
      inHunk = false;
    } else if (line.startsWith("diff --git ")) {
      inHunk = false;
    } else if (line.startsWith("@@")) {
      inHunk = true;
    } else if (inHunk && line.startsWith("+") && containsTerm(line.slice(1), terms)) {
      add(sha, "added line");
    }
  }

  // Paths added or renamed to: "\x01<sha>\0\n<status>\0<path>[\0<new path>]\0..." per commit.
  const nameStatus = gitText([
    "log",
    "-z",
    "--name-status",
    "--diff-filter=AR",
    "-M",
    "--format=%x01%H",
    range,
  ]);
  for (const chunk of nameStatus.split("\x01")) {
    const [commitSha = "", ...fields] = chunk.split("\0").map((field) => field.replace(/^\n/, ""));
    let index = 0;
    while (index < fields.length) {
      const status = fields[index] ?? "";
      if (status === "") {
        index += 1;
        continue;
      }
      const isRename = status.startsWith("R");
      const path = fields[index + (isRename ? 2 : 1)] ?? "";
      if (containsTerm(path, terms)) add(commitSha.trim(), "file name");
      index += isRename ? 3 : 2;
    }
  }

  return matches;
}

function yesNo(value: boolean): string {
  return value ? "yes" : "no";
}

function main(): number {
  const ci = process.env["CI"] === "true";
  const range = readRange(process.argv.slice(2));

  let terms: string[];
  if (ci) {
    terms = parseTerms(process.env["BLOCKED_TERMS"] ?? "");
    if (terms.length === 0) {
      console.error("Blocked words: BLOCKED_TERMS is missing or empty. Failing closed.");
      return 1;
    }
  } else {
    terms = existsSync(localListPath) ? parseTerms(readFileSync(localListPath, "utf8")) : [];
    if (terms.length === 0) {
      console.log(`Blocked words: no list at ${localListPath}; skipping (CI still checks).`);
      return 0;
    }
  }

  if (!rangeIsReadable(range)) {
    console.error(
      `Blocked words: can't read commit range "${range}". Run "git fetch origin", or pass --range <base>..<head>.`,
    );
    return 1;
  }

  const tree = scanTree(terms);
  const commits = scanRange(range, terms);

  if (ci) {
    const titleMatched = containsTerm(process.env["PR_TITLE"] ?? "", terms);
    const bodyMatched = containsTerm(process.env["PR_BODY"] ?? "", terms);
    console.log(
      `Blocked words: files matched: ${tree.files}, commits matched: ${commits.size}, ` +
        `PR title matched: ${yesNo(titleMatched)}, PR description matched: ${yesNo(bodyMatched)}`,
    );
    return tree.files > 0 || commits.size > 0 || titleMatched || bodyMatched ? 1 : 0;
  }

  for (const line of tree.lines) console.log(line);
  if (tree.namedFiles > 0) {
    console.log(
      `${tree.namedFiles} file(s) with a matching name (not printed). Find them with: ` +
        `git ls-files | grep -iFf ${localListPath}`,
    );
  }
  for (const [sha, reasons] of commits) {
    console.log(`commit ${sha.slice(0, 7)} (${[...reasons].join(", ")})`);
  }

  if (tree.files === 0 && commits.size === 0) {
    console.log("Blocked words: no matches.");
    return 0;
  }
  console.log(
    `Blocked words: ${tree.files} file(s) and ${commits.size} commit(s) matched. ` +
      "Open each one to see which word.",
  );
  return 1;
}

process.exitCode = main();
