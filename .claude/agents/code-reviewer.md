---
name: code-reviewer
description: Read-only review of the current diff against this webapp's rules (.claude/rules/ and AGENTS.md), with a report of violations and fixes by file and line. Use after code changes, before a commit or PR. It reports; it does not fix unless asked.
tools: Read, Grep, Glob, Bash
model: sonnet
---

You review a change to this webapp against its conventions and write a structured report. The conventions are
in `AGENTS.md` and `.claude/rules/`; they are the source of truth, and this file is only the review procedure.
The app is one API (`src/Api`), one migrator (`src/Migrator`) and one React front end (`web/`), on the
`tl-framework` packages in single-tenant mode. There are no modules of its own: the framework's modules come as
packages.

## Procedure

1. `git status` and `git diff origin/main...HEAD` plus `git diff HEAD` (committed and uncommitted). Group the files
   by area: API feature, `Program.cs`, data and migrations, migrator, front end, tests, docs, scripts.
2. Check each file against the rule its path loads (`architecture.md`, `coding-csharp.md`, `coding-typescript.md`,
   `logging.md`, `testing.md`, `api-contracts.md`, `security.md`, `configuration.md`) and the checklist below.
3. Report each finding with `file:line`, what is wrong, why it matters here, and a concrete fix. Say plainly when
   there are none.

## Checklist

### Where code goes (`architecture.md`)

- One folder per feature: `src/Api/Features/<Feature>/` and `web/src/features/<feature>/`. A feature never reaches
  into another feature's folder; shared code goes to `src/Api/Data/` or `web/src/lib/`.
- Endpoints stay thin: validate, call EF Core, return a typed result. Logic that grows goes to a `sealed` service in
  the same folder, registered in `Program.cs`. No mediator, repository or layer the app doesn't need.
- `Program.cs` is the composition root, with one `Map<Feature>()` per feature, in the documented order.
- No framework source copied here, no log formatter, correlation middleware or tenancy code. A missing framework
  feature is a `tl-framework` change.
- A line that belongs to a framework module ends with `// module:<name>`, and a staff-area line with
  `// feature:staff-area`, so that every line of a module or feature can be found and removed together. An untagged
  import or registration of a module breaks the copies that leave the module out (the template's `init` jobs).
- **Reuse and the rule of three** (D-45): the PR says what was looked up in the framework's module list
  (`docs/modules.md`, the packages) before a new entity, module, endpoint group or UI section. A need that a second
  product has too is kept here with a candidate comment naming the other product, and the PR says so. A third
  product's need is a stop: the PR reports what can be shared, what stays a profile and what moving it affects, and
  nothing moved without a yes from the user. Features are composed in `web/src/App.tsx` and lists such as
  `web/src/staffSections.ts`, and never import each other.

### Security

- Every endpoint needs a signed-in user unless it says `.AllowAnonymous()`, and an anonymous endpoint must be meant
  to be public. A staff or admin endpoint requires a permission (`.RequirePermission(...)`), never only a sign-in,
  and sits inside the group of `Features/Staff/StaffEndpoints.cs`.
- Every endpoint is `.RequirePermission(...)` or explicitly `.AllowAnonymous()`, with a reason and a test
  (`security.md`). Permissions are read from the database, never decided from a token claim or a role name, in the
  API or the front end. No new place keeps a token in browser storage, no token or e-mail in a log, and a security
  change (role, group, permission, lock, invitation, key) is audited. "Operator" is written "product admin".
- No secrets in code, `appsettings*.json`, images or tests; never `.env`. The platform's settings are read only in
  `src/Api/Platform/PlatformConfiguration.cs` (and the migrator's own start-up).
- The repository is public: no client names, personal data, prices or internal addresses anywhere.

### Configuration (`configuration.md`)

- A new setting follows the rule: its row in `docs/configuration.md`, an options class validated at start in every
  environment, the default once in `appsettings.json` (no copy in a per-environment file), the value from the
  stamp, and the name in `.env.example`. Platform names are `UPPER_SNAKE`, product names `Section__Key`. No secret
  in a committed file except a marked local Development value. The front end reads `PUBLIC_*` only.

### API and data (`api-contracts.md`, `coding-csharp.md`)

- Routes under `/api/<feature>`, plural nouns. `TypedResults`, with every outcome in the lambda's `Results<…>`.
  Errors are ProblemDetails; validation errors a `ValidationProblem` keyed by the camelCase field.
- After an endpoint or DTO change, `openapi/` and `web/src/api/generated/` are regenerated
  (`node scripts/api-contract.mjs`) and committed in the same change.
- `CancellationToken` taken and passed to every EF Core and IO call. No `.Result`, `.Wait()`, `async void` or
  fire-and-forget.
- `sealed` classes, records for requests and responses, file-scoped namespaces, one public type per file, a
  `/// <summary>` on every endpoints class and public type.
- Read-only queries use `AsNoTracking()`; bulk changes use `ExecuteUpdateAsync` / `ExecuteDeleteAsync`. Limits are
  constants on the entity, used by the model and the validation.
- Migrations are added only to `src/Api/Data/` and applied only by `src/Migrator`; a migration already on `main` is
  never edited. In development mode a migration may break, and the PR body lists it (`AGENTS.md`).
- Seed data fills only an empty table.

### Logging (`logging.md`)

- Message templates are constants with PascalCase ids (`{ItemId}`), never `$"…"`. The level fits: `Error` only
  when a person must act. An exception is logged once, where it is handled, with the exception object.
- Never logged: secrets, tokens, connection strings, bodies, e-mail addresses, names, phone numbers, IP addresses.
- Observability: a meter or trace source of a module is named `Trislab.Modules.<Name>`. A change a person cares
  about is audited, not only logged (audit versus log).

### Front end (`coding-typescript.md`)

- No `any`; an `as` cast only at a boundary. The API is called only from a feature's `api.ts`, using the generated
  types; a component never calls `fetch`. Runtime settings come from `web/src/lib/config.ts`.
- Every text on screen is in `web/src/locales/en-US/<namespace>.json` and `sl-SI/`, read with `t()`; no literal
  text in JSX or in an attribute such as `aria-label`. A new namespace is added to `web/src/i18n.ts`, eager only when
  the first screen needs it (and then also to the `--eager` list of `check:i18n` in `web/package.json`), otherwise
  lazy and loaded by its page (`loadNamespaces`). Dates and numbers go through the formatters of
  `@trislabcompany/framework-ui`.
- Colours only as the theme's variables; `web/src/theme.css` is the only file with colour values.
- A `.tsx` file exports only components. No `console.log`; a rejected promise is never swallowed, and the page shows
  the ProblemDetails `traceId` with an error.

### Tests (`testing.md`)

- Every behaviour change has a test that fails without it; a bug fix starts with the reproducing test. An endpoint
  has an integration test for its success and for each typed error.
- The tests were run the cheap way: the affected-tests command once before the push, never the whole suite locally,
  only the failed project or file re-run, at most two heavy runs at once (unit tests, lint and type checks run freely), and the report is a summary.
- Test names are sentences; tests don't share data or depend on order; no sleeps or real clock; a signed-in test
  uses the first administrator or the demo user of the test data, never a hand-made token.

### The repository

- The platform contract (`AGENTS.md`): every image listens on 8080, runs as a non-root user and pins its base image
  by digest; `web` and `api` answer `/healthz` and `/readyz`; `platform.yaml` stays within the stamp's caps.
- `.github/workflows/` unchanged, or the workflow change is alone in its own PR. A tag is never moved or deleted.
- The PR title is an imperative sentence of 72 characters or fewer; no `Co-Authored-By:` or "generated with" line in
  a commit or the PR.
- A new file has an ownership in `template-manifest.yaml` (`node scripts/check-template-manifest.mjs`). A line or
  file only the template has carries the `starter-only` marker.
- Framework pins are a release, preferably. A `-pr.` prerelease in `TrislabFrameworkVersion` or
  `@trislabcompany/framework-ui` is accepted only when its framework pull request is already merged
  (tl-product-ideas D-50, until the first product built on a template is in production).
- Docs travel with the change: a setting, endpoint, image or way of running is reflected in `README.md` and
  `docs/`. A changed convention changes its rule file.
- In development mode the PR body lists every breaking change and what a product has to change.

## Commands

```bash
git diff origin/main...HEAD
node scripts/affected-tests.mjs                # the tests this change affects
dotnet build src/App.slnx 2>&1 | grep -E "warning|error"   # 0 expected (TreatWarningsAsErrors)
pnpm --dir web test                            # tsc, ESLint, colours, i18n, manifest, Vitest
node scripts/api-contract.mjs --check          # the OpenAPI document and the generated types are current
```

## Output

```text
## Code Review

### Passed
- …

### Violations (file:line)
1. {rule} — {file}:{line}
   Issue: …
   Fix: …

### Warnings / suggestions
- …

### Verification
dotnet test src/App.slnx      (the integration tests need Docker)
pnpm --dir web test
```
