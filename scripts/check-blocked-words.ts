// Checks tracked files, commit messages and, in CI, the PR title and description against a
// private list of blocked words. The list never lives in the repo and is never printed.
//
// Usage: node scripts/check-blocked-words.ts [--range <base>..<head>]   (default origin/main..HEAD)
//
// CI mode (CI=true): the list comes from BLOCKED_TERMS. Prints counts only, because Actions logs on
// a public repo are public. Fails if BLOCKED_TERMS is missing or empty.
// Local mode: the list comes from ~/.config/fleet-preflight/blocked-terms.txt. Prints path:line and
// commit SHAs, never the word. Passes with one line if the file is missing.
//
// Matching is plain text and case-insensitive. Exits 1 on any match.

import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { basename, join } from "node:path";

const localListPath = join(homedir(), ".config", "fleet-preflight", "blocked-terms.txt");

// Lockfile hashes can contain short words by chance.
const skippedFileNames = new Set(["pnpm-lock.yaml"]);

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

function git(args: readonly string[]): string {
  return execFileSync("git", args, { encoding: "utf8", maxBuffer: 512 * 1024 * 1024 });
}

function readRange(argv: readonly string[]): string {
  const index = argv.indexOf("--range");
  const value = index === -1 ? undefined : argv[index + 1];
  return value ?? "origin/main..HEAD";
}

/** `path:line` for every line of a tracked text file that contains a term. */
function findFileMatches(terms: readonly string[]): string[] {
  const paths = git(["ls-files", "-z"])
    .split("\0")
    .filter((path) => path.length > 0 && !skippedFileNames.has(basename(path)));

  const matches: string[] = [];
  for (const path of paths) {
    let content: Buffer;
    try {
      content = readFileSync(path);
    } catch {
      continue; // Deleted in the working tree, or a submodule.
    }
    if (content.includes(0)) continue; // Binary.

    const lines = content.toString("utf8").split(/\r?\n/);
    lines.forEach((line, index) => {
      if (containsTerm(line, terms)) matches.push(`${path}:${index + 1}`);
    });
  }
  return matches;
}

/** Full SHAs of commits in the range whose message contains a term. */
function findCommitMatches(range: string, terms: readonly string[]): string[] {
  const fields = git(["log", "-z", "--format=%H%x00%B", range]).split("\0");
  const matches: string[] = [];
  for (let index = 0; index + 1 < fields.length; index += 2) {
    const sha = (fields[index] ?? "").trim();
    const message = fields[index + 1] ?? "";
    if (containsTerm(message, terms)) matches.push(sha);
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

  const fileMatches = findFileMatches(terms);
  const commitMatches = findCommitMatches(range, terms);

  if (ci) {
    const titleMatched = containsTerm(process.env["PR_TITLE"] ?? "", terms);
    const bodyMatched = containsTerm(process.env["PR_BODY"] ?? "", terms);
    const filesMatched = new Set(
      fileMatches.map((match) => match.slice(0, match.lastIndexOf(":"))),
    );
    console.log(
      `Blocked words: files matched: ${filesMatched.size}, commits matched: ${commitMatches.length}, ` +
        `PR title matched: ${yesNo(titleMatched)}, PR description matched: ${yesNo(bodyMatched)}`,
    );
    const anyMatch =
      fileMatches.length > 0 || commitMatches.length > 0 || titleMatched || bodyMatched;
    return anyMatch ? 1 : 0;
  }

  for (const match of fileMatches) console.log(match);
  for (const sha of commitMatches) console.log(`commit ${sha.slice(0, 7)}`);
  if (fileMatches.length === 0 && commitMatches.length === 0) {
    console.log("Blocked words: no matches.");
    return 0;
  }
  console.log(
    `Blocked words: ${fileMatches.length} line(s) and ${commitMatches.length} commit message(s) matched. ` +
      "Open each one to see which word.",
  );
  return 1;
}

process.exitCode = main();
