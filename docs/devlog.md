# Devlog

Newest first. What happened, what surprised me, what I'd do differently.

## 2026-12-15: P0-1 scaffold

- Set up the pnpm workspace (`apps/web`, `packages/domain`, `packages/sim`) with exact pins, Node 26,
  Oxlint (type-aware), Prettier, knip, Lefthook and Claude Code hooks.
- React Compiler uses the Babel path of `@vitejs/plugin-react` 6.3. The native path needs
  `oxc-transform-react >=0.152 <0.157`, but the current release is 0.163 and it is marked experimental.
  `@rolldown/plugin-babel` needs a non-optional `rolldown` peer, and `babel-plugin-react-compiler`
  depends on `@babel/types` 7, so `@babel/core` stays on 7.
- pnpm 12 holds back packages published less than a day ago. `vite@8.4.4` and `@babel/core@7.29.20`
  came out today, and pnpm quietly added 11 release-age exemptions to `pnpm-workspace.yaml`. I removed
  them all and used the newest versions that pass: `vite@8.4.3` and `@babel/core@7.29.19`. No exemptions
  are left.
- Pinned `rolldown@1.4.0` to match `vite@8.4.3`'s own `rolldown ~1.4.0`, so the lockfile has one copy.
  Upgrade `vite` and `rolldown` together.
- Build scripts: pnpm blocked only `lefthook`'s postinstall, which just runs `lefthook install`. The root
  `prepare` script does the same, so it is denied by name (`allowBuilds: lefthook: false`).
- Oxlint 1.98 runs the React Compiler lint rules natively, so `eslint-plugin-react-hooks` isn't needed.
  The gaps are recorded in ADR 0001. `rules-of-hooks` sits in Oxlint's `pedantic` category, so it is
  enabled by name.
- Packages export their TypeScript source directly (`"exports": { ".": "./src/index.ts" }`) with no build
  step; Vite and Vitest consume it. Revisit this when the simulator needs to run directly under Node.
- The Claude Stop hook skips the suite when a fingerprint (HEAD, diff, untracked files) stored in
  `.git/` after the last passing run hasn't changed. Diffing against `main` would have re-run the suite
  on every reply once a branch had commits.
- TypeScript targets `es2025` with the `esnext.temporal` lib. Node 26 runs Temporal natively; browsers
  will need a polyfill (see AGENTS.md Gotchas).
- ADR 0001 accepted.

## 2026-12-15

- Created the repo and a Supabase Free project (East US, us-east-1).
- Supabase settings: Data API on; automatic API access for new tables **off**, so every table
  opens only through a reviewed migration; RLS on new tables **on** as a safety net.
- Chose standard Postgres over the OrioleDB beta so storm-night measurements stay comparable
  to what most production systems run, and so local and hosted databases match.
- Found that `typescript-eslint` doesn't support TypeScript 7 yet; drafted ADR 0001 (Oxlint).
- Node 26 no longer ships Corepack; installed it with npm to get pnpm.
