# Devlog

Newest first. What happened, what surprised me, what I'd do differently.

## 2026-12-15

- Created the repo and a Supabase Free project (East US, us-east-1).
- Supabase settings: Data API on; automatic API access for new tables **off**, so every table
  opens only through a reviewed migration; RLS on new tables **on** as a safety net.
- Chose standard Postgres over the OrioleDB beta so storm-night measurements stay comparable
  to what most production systems run, and so local and hosted databases match.
- Found that `typescript-eslint` doesn't support TypeScript 7 yet; drafted ADR 0001 (Oxlint).
- Node 26 no longer ships Corepack; installed it with npm to get pnpm.
