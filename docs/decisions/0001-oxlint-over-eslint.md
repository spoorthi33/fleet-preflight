# 0001: Oxlint with type-aware rules, not ESLint

- **Status:** Proposed (accept when P0-1 merges)
- **Date:** 2026-12-15

## Context

The project uses TypeScript 7.0, the current release on npm (7.0.2 as of 2026-12-15).
Type-aware lint rules matter here: the code is full of async database and network calls,
and an unhandled promise is a silent bug.

`typescript-eslint` 8.76 declares a peer dependency of `typescript >=4.8.4 <6.1.0`,
so it does not support TypeScript 7.

## Options considered

1. **ESLint + typescript-eslint, with TypeScript pinned to 6.0.** The most familiar setup,
   but it holds the whole project back a major version for the linter's sake.
2. **Biome.** One fast tool for lint and format, with no TypeScript-version coupling.
   Its type-aware rule coverage is still limited compared with typescript-eslint.
3. **Oxlint + `oxlint-tsgolint` 7.0.2, with Prettier for formatting.** tsgolint is built on
   TypeScript 7, reached a stable v7 in July 2026, and covers 59 of typescript-eslint's
   61 type-aware rules.

## Decision

Option 3: Oxlint with type-aware linting, and Prettier for formatting.

## Consequences

- Two tools instead of one (Oxlint and Prettier).
- `oxlint-tsgolint` versions track TypeScript versions, so upgrade them together.
- If a rule we need is missing, revisit this decision.

## Sources

- [InfoQ: tsgolint reaches stable v7](https://infoq.com/news/2026/09/tsgolint-oxlint-typescript)
- [Oxc: type-aware linting stable](https://oxc.rs/blog/2026-07-22-type-aware-linting-stable)
