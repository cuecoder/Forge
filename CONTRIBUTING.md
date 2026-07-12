# Contributing to Forge

Thanks for helping build Forge. This guide covers local setup, repo
conventions, and the PR flow.

## Prerequisites

- Docker + Docker Compose
- Node 22+
- pnpm 10+

## Setup

```bash
git clone <your-fork-url> forge && cd forge
pnpm install                 # links the workspace incl. backend/libs/contracts
cp .env.example .env         # set at least one LLM key (or use the fake provider)
docker compose up --build    # full stack in containers → http://localhost:8080
```

For day-to-day development run the apps on the host with watch/HMR and only
the databases in Docker — see "Working outside Docker" in
[docs/getting-started.md](./docs/getting-started.md).

## Repo conventions

Read [docs/architecture.md](./docs/architecture.md) first. Key rules:

- **Backend is a NestJS native monorepo** under `backend/`. Generate apps/libs
  with the Nest CLI from inside `backend/`:

  ```bash
  cd backend
  pnpm nest g lib <name>     # → libs/<name>, import as @app/<name>
  pnpm nest g app <name>     # → apps/<name>
  ```

  Backend-only code goes in `backend/libs/*`. There is **no** `packages/`
  folder in this repo.

- **Contracts first.** New/changed API request/response shapes go in
  `backend/libs/contracts` (`@forge/contracts`) as zod schemas; types are
  inferred (`z.infer`). The backend validates with them; the frontends import
  the types. The package builds with `tsc` — run
  `pnpm --dir backend/libs/contracts build` after changing it so `web`/
  `widget` pick up the compiled output.

- **The contracts package is the FE↔BE seam only.** Add something there
  **only** if it is used by both the backend and a frontend. Frontend-only
  code lives in `web/`.

- **Multi-tenant by default.** Tenant data lives in tenant DBs. Anything
  touching tenant data must resolve the tenant (request tenant context, the
  public token, or job `tenantId`) and use the tenant Drizzle client — never
  the control DB. See [docs/tenancy.md](./docs/tenancy.md).

- **Secrets** (tenant conn strings, tool/provider creds) are encrypted at rest
  and only decrypted at use time. Never log them; never send them to the LLM.

## Code style

- TypeScript everywhere. Match the style of surrounding code.
- Lint + format before committing (`pnpm lint` in the package you touched;
  `pnpm format` in `web/`).
- Validate inputs with zod at boundaries.

## Tests

```bash
cd backend && pnpm test         # jest — unit + integration (fake LLM provider)
cd web && pnpm test             # vitest
```

Also useful: `pnpm typecheck` (backend, web, widget, contracts) and
`pnpm --dir widget size` (widget bundle budget).

Add tests for new behavior, especially around tenant isolation, provisioning,
RAG ingestion/retrieval, tool execution, and the public widget surface.

## Workflow: issue → branch → PR → merge

Every unit of work follows the same loop: create an issue, branch from it,
commit, open a PR that `Closes #N`, and merge (which closes the issue). The
full flow with `gh` commands is in [docs/WORKFLOW.md](./docs/WORKFLOW.md).

Two rules from that flow are absolute:

- **Never commit to `main`.** Always branch. Keep `main` releasable.
- **Authorship** Never add AI tools (Claude, Copilot, etc.) as a commit
  `Co-Authored-By` or Contributed by, PR author, reviewer, or repository
  collaborator. No AI-attribution trailers in commit messages or PR bodies.

## Commits & PRs

- Conventional Commits (`feat:`, `fix:`, `docs:`, `refactor:`, `chore:` …).
- Branch naming: `<type>/<issue-number>-<slug>`.
- PR body must contain `Closes #<issue>`.
- Keep PRs focused. Describe what changed and why; note any new env vars or
  migrations.
- For schema changes, include the generated migration
  (`pnpm --dir backend db:generate:control` / `db:generate:tenant`) and
  mention impact on existing tenants.

## Questions

Open an issue or a discussion. Architecture-level proposals: reference
[docs/architecture.md](./docs/architecture.md) and the relevant doc under
`docs/`.
