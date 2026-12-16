import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";

// Every word here is made up. The tests run the real script in a throwaway git repo.

const script = fileURLToPath(new URL("./check-blocked-words.ts", import.meta.url));
const range = "HEAD~1..HEAD";

const tempDirs: string[] = [];

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), "blocked-words-"));
  tempDirs.push(dir);
  return dir;
}

interface Repo {
  dir: string;
  home: string;
}

// HOME is a temp folder and CI has no git identity, so pass one on every call.
function git(repo: Repo, ...args: string[]): string {
  return execFileSync(
    "git",
    ["-c", "user.name=test", "-c", "user.email=test@example.com", ...args],
    {
      cwd: repo.dir,
      encoding: "utf8",
      env: { PATH: process.env["PATH"] ?? "", HOME: repo.home, GIT_CONFIG_NOSYSTEM: "1" },
    },
  );
}

/** A repo with an empty base commit, then one commit holding `files`. */
function makeRepo(files: Record<string, string>, message = "chore: add files"): Repo {
  const repo = { dir: tempDir(), home: tempDir() };
  git(repo, "init", "-q", "-b", "main");
  git(repo, "commit", "-q", "--allow-empty", "-m", "chore: base");
  for (const [path, content] of Object.entries(files)) {
    const full = join(repo.dir, path);
    mkdirSync(dirname(full), { recursive: true });
    writeFileSync(full, content);
  }
  git(repo, "add", "-A");
  git(repo, "commit", "-q", "--allow-empty", "-m", message);
  return repo;
}

function writeLocalList(repo: Repo, content: string): void {
  const dir = join(repo.home, ".config", "fleet-preflight");
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "blocked-terms.txt"), content);
}

interface RunOptions {
  ci: boolean;
  terms?: string;
  title?: string;
  body?: string;
}

// The environment is built from scratch: vitest itself runs with CI=true on GitHub.
function run(repo: Repo, options: RunOptions): { status: number | null; output: string } {
  const env: Record<string, string> = {
    PATH: process.env["PATH"] ?? "",
    HOME: repo.home,
    GIT_CONFIG_NOSYSTEM: "1",
  };
  if (options.ci) env["CI"] = "true";
  if (options.terms !== undefined) env["BLOCKED_TERMS"] = options.terms;
  if (options.title !== undefined) env["PR_TITLE"] = options.title;
  if (options.body !== undefined) env["PR_BODY"] = options.body;

  const result = spawnSync(process.execPath, [script, "--range", range], {
    cwd: repo.dir,
    env,
    encoding: "utf8",
  });
  return { status: result.status, output: result.stdout + result.stderr };
}

describe("local mode", () => {
  it("reports a file match by path and line, without the word", () => {
    const repo = makeRepo({ "notes.md": "first line\na zebra crossing\n" });
    writeLocalList(repo, "zebra\n");

    const { status, output } = run(repo, { ci: false });

    expect(status).toBe(1);
    expect(output).toContain("notes.md:2");
    expect(output.toLowerCase()).not.toContain("zebra");
  });

  it("reports a commit message match by short SHA, without the word", () => {
    const repo = makeRepo({ "readme.md": "hello\n" }, "feat: add walrus support");
    writeLocalList(repo, "walrus\n");
    const sha = git(repo, "rev-parse", "HEAD").trim();

    const { status, output } = run(repo, { ci: false });

    expect(status).toBe(1);
    expect(output).toContain(`commit ${sha.slice(0, 7)}`);
    expect(output.toLowerCase()).not.toContain("walrus");
  });

  it("matches case-insensitively", () => {
    const repo = makeRepo({ "notes.md": "ZEBRA\n" });
    writeLocalList(repo, "zebra\n");

    expect(run(repo, { ci: false }).status).toBe(1);
  });

  it("matches plain text, not a regular expression", () => {
    const repo = makeRepo({ "notes.md": "abc\n" });
    writeLocalList(repo, "a.c\n");

    expect(run(repo, { ci: false }).status).toBe(0);
  });

  it("skips pnpm-lock.yaml", () => {
    const repo = makeRepo({ "pnpm-lock.yaml": "integrity: sha512-zebra\n" });
    writeLocalList(repo, "zebra\n");

    expect(run(repo, { ci: false }).status).toBe(0);
  });

  it("passes with one line when the list file is missing", () => {
    const repo = makeRepo({ "notes.md": "a zebra crossing\n" });

    const { status, output } = run(repo, { ci: false });

    expect(status).toBe(0);
    expect(output.trim().split("\n")).toHaveLength(1);
  });

  it("passes on a clean repo", () => {
    const repo = makeRepo({ "notes.md": "nothing to see\n" });
    writeLocalList(repo, "zebra\n");

    expect(run(repo, { ci: false }).status).toBe(0);
  });
});

describe("CI mode", () => {
  it("prints counts only: no word, path, line or SHA", () => {
    const repo = makeRepo({ "notes.md": "a zebra crossing\n" }, "feat: zebra stripes");
    const sha = git(repo, "rev-parse", "--short", "HEAD").trim();

    const { status, output } = run(repo, { ci: true, terms: "zebra\n" });

    expect(status).toBe(1);
    expect(output).toContain("files matched: 1");
    expect(output).toContain("commits matched: 1");
    expect(output.toLowerCase()).not.toContain("zebra");
    expect(output).not.toContain("notes.md");
    expect(output).not.toContain("crossing");
    expect(output).not.toContain(sha);
  });

  it("checks the PR title and description without printing them", () => {
    const repo = makeRepo({ "notes.md": "nothing to see\n" });

    const { status, output } = run(repo, {
      ci: true,
      terms: "zebra\nwalrus\n",
      title: "Add Zebra mode",
      body: "Explains the walrus.",
    });

    expect(status).toBe(1);
    expect(output).toContain("PR title matched: yes");
    expect(output).toContain("PR description matched: yes");
    expect(output.toLowerCase()).not.toContain("zebra");
    expect(output.toLowerCase()).not.toContain("walrus");
  });

  it.each([
    ["missing", undefined],
    ["empty", ""],
    ["blank lines only", "  \n\n \n"],
  ])("fails closed when BLOCKED_TERMS is %s", (_label, terms) => {
    const repo = makeRepo({ "notes.md": "nothing to see\n" });

    const { status, output } = run(repo, terms === undefined ? { ci: true } : { ci: true, terms });

    expect(status).toBe(1);
    expect(output).toContain("BLOCKED_TERMS is missing or empty");
  });

  it("passes on a clean repo", () => {
    const repo = makeRepo({ "notes.md": "nothing to see\n" });

    const { status, output } = run(repo, {
      ci: true,
      terms: "zebra\n",
      title: "Tidy notes",
      body: "",
    });

    expect(status).toBe(0);
    expect(output).toContain("files matched: 0");
  });
});
