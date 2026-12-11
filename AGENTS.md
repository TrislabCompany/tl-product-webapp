# This repository

> An interactive web app on the Trislab platform, for one organisation: a React front end on `framework-ui`, served by the web app, its backend-for-frontend (BFF), a .NET 11 API built on the `tl-framework` packages in single-tenant mode, and a migrator, over Postgres. Start with [README.md](README.md); the detail is in [docs/](docs/).

This file is the guide for every AI coding tool (Claude Code, Cursor, Codex, …). `CLAUDE.md` only imports it: edit the conventions here.

## Role

The same block starts the `AGENTS.md` of every Trislab repository, so an agent in any of them knows where a change belongs.

- **For:** one webapp for one organisation made from `tl-product-webapp`, or the starter itself, which every webapp is copied from. The starter is deployed in the sandbox at `webapp.trislab.com` and is the second release gate of the framework.
- **Contains:**
  - the API host and the migrator, on the `tl-framework` packages in single-tenant mode, with every module that supports that mode registered, and the web app, the front end's backend-for-frontend;
  - a React app on `@trislabcompany/framework-ui`, with its texts in English and Slovenian;
  - the optional staff area under `/admin`, guarded by the framework's Identity ([docs/staff-area.md](docs/staff-area.md));
  - the test-data seeder, and in the starter `scripts/init-product.mjs`, which keeps only the modules a product chooses;
  - the Dockerfiles, `platform.yaml` and the workflows that call the platform's.
- **Never contains:**
  - framework source (only package references), and the framework's modules or building blocks;
  - its own copies of platform glue or logging;
  - tenancy and quotas: a webapp has one tenant and no plans;
  - a client's name, contract, price or personal data (the repository is public).
- **A change goes elsewhere when it is:**
  - a reusable module or building block, or a fix to the log contract: `tl-framework`, then a release and a framework upgrade here;
  - a hostname, DNS, Access, a stamp or a new repository: `tl-cloud-infrastructure`;
  - a reusable workflow or stamp template: `tl-platform`;
  - a change every webapp needs: this starter, then a template release and an `update-from-template` PR in each webapp;
  - a product's plan, brief or analysis: `tl-product-ideas` (private), which writes `docs/brief.md`.
- **Released as:** a webapp: a tag `vX.Y.Z`, made by the `release` skill. The starter itself never takes a `v*` tag: it is released only with its `release-template` skill, which a product does not have.
- **Skills:** `.agents/skills/`, listed under [Skills](#skills).
- **Scripts:** `node scripts/check-template-manifest.mjs`, `node scripts/update-from-template.mjs` (the routine part of a template update), the commands of the [build and test](#build-and-test) section, and in the starter `node scripts/init-product.mjs` (once, in a new copy). Add a script when the same kind of work comes back; print a summary and the errors, not a dump.

## Working in c:\tl

How agent sessions and subagents work across the Trislab repositories (D-49, `c:\tl\tl-product-ideas\docs\decisions\d-49-agent-work-across-repositories.md`, explained in `c:\tl\tl-product-ideas\docs\v1\agents.md#working-in-ctl`). This repository's own rules below still say how to write its code.

**Before you change a file** (every agent, in every session and worktree):

1. Read this `AGENTS.md`.
2. Read each file in `.claude/rules/` whose `paths:` front matter matches a file you will change, and each rule without `paths:`.
3. When the task matches a skill in `.agents/skills/`, read its `SKILL.md` and follow it.
4. Read them from your worktree, not from memory or another repository: each repository has its own.
5. A rule or skill that no longer matches the code is fixed in the same pull request. If another repository has the same rule, say so in the pull request.

**Before you open a pull request,** and before you push to one that is open, run this repository's own precheck in your worktree: `node scripts/precheck.mjs`. It runs what this repository's CI runs on your changes without building or testing them, Markdown lint included. Fix every failure, also an older one in a file you touched, because CI checks the whole file. Then run this repository's tests. Anything it reports as not run, run another way or name in the pull request. When CI gains or changes a check of this kind, change the precheck in the same pull request.

| Topic | Rule |
| --- | --- |
| Sessions | One orchestrator session per roadmap step, started in `tl-product-ideas` and ended when the step's pull requests are merged. The next step starts a fresh session; its state is in `tl-product-ideas` `docs/v1/factory-handoff.yaml`, set with `handoff-set`. |
| Orchestrator | Plans, starts workers, reviews and records. It never builds code itself, so it stays small. It offers one plan per step, with all of its pull requests, after the open questions are answered in the chat. |
| Workers | One `builder` per pull request, in its own worktree. It reads the target repository's rules and skills as above, uses that repository's scripts, runs the affected tests, pushes and opens the pull request. |
| Reviews | One `reviewer` per pull request, read-only. It applies the target repository's `.claude/agents/code-reviewer.md` and `architecture-guard.md`. |
| Models | Sonnet for builders and reviewers, Haiku for searches, Opus only for the orchestrator and hard design questions. Never a `fork` subagent. |
| Machine budget | At most two heavy runs at once: .NET integration tests, Playwright suites, image builds, `docker compose up --build`. Unit tests, lint and type checks run freely. Never repeat a run without an edit in between. |
| Docker | [.claude/rules/docker.md](.claude/rules/docker.md). Worktrees share one Docker, so one AppHost runs at a time. Testcontainers in tests; a one-off image is `tl-tmp-<topic>` and is removed at the end. |
| Worktrees | One per session and pull request: `c:\tl\<repo>-<topic>` on branch `<topic>`, named for its step or feature and locked while in use: `git worktree add --lock --reason "<topic>: session working" -b <topic> ../<repo>-<topic> origin/main`. The main clone stays on `main`, so parallel waves never switch each other's files. An existing branch or folder belongs to another session: pick another topic, never force it. |
| Cleanup | As soon as the pull request is merged, without being asked: `python c:/tl/tl-product-ideas/scripts/product.py worktrees --remove <your worktree folders>` removes the worktree and its local and GitHub branches and updates `main`. It keeps unmerged commits, changes and other sessions' locked worktrees: report them. Never `rm -rf` a worktree. |
| Status | `python c:/tl/tl-product-ideas/scripts/product.py prs` before every summary and every "status?" answer: the live state of every open pull request, in one table. |
| Waiting | Wait for CI with `gh pr checks <n> --watch` in the background or a monitor, never with `sleep`. |

The user-level agents `builder` and `reviewer` live in `~/.claude/agents/` on each developer machine, so they load from any folder. `~/.claude/settings.json` blocks `fork`.

## Repository map

| Path | What |
| --- | --- |
| `web/src/` | The front end: `main.tsx` loads `/config.json` and starts i18n, `App.tsx` holds the routes, one folder per feature in `features/`, `i18n.ts` and `locales/<language>/<namespace>.json`, `lib/config.ts` |
| `src/Web/` | The web app: serves the front end's build, `/config.json` and the health paths, and is its BFF (`Trislab.Framework.Bff`): the session cookie, sign-in and single sign-on, `/api` passed to the API with the session's token |
| `src/Api/` | The API: `Program.cs` (the framework host), `Features/<feature>/`, `Data/` with the app's EF Core context and `Migrations/`, `Platform/PlatformConfiguration.cs`, `appsettings*.json` |
| `src/Modules/` | The product's own modules, one folder each with its runtime and `.Contracts` projects, added by `node scripts/add-module.mjs <Name>` ([docs/modules.md](docs/modules.md#the-products-own-modules)); none in the starter |
| `src/Migrator/` | The init container of the API: applies every module's migrations and the app's, seeds the first administrator, and with `SEED_TEST_DATA` the test data (`TestDataSeeder.cs`), then exits |
| `src/Tests/` | `Api.Tests` (unit), `Architecture.Tests` (the module boundary rules, D-45) and `Integration.Tests` (the API after the real migrator, against Postgres in Testcontainers, needs Docker) |
| `nuget.config`, `web/.npmrc` | The GitHub Packages feeds of the framework's NuGet and npm packages |
| `ports.json` | The local ports, one block per product ([docs/local-ports.md](docs/local-ports.md)) |
| `platform.yaml` | The images and each app's sizing, within the stamp's caps ([docs/deployment.md](docs/deployment.md#5-platformyaml-and-the-caps)) |
| `.github/workflows/` | `ci.yml` (the check `ci / ci`), `deploy.yml`, `release.yml`, `audit.yml`: they call the platform's reusable workflows. `template-update.yml` opens the next template update every day |
| `template-manifest.yaml` | The ownership of every path, for `update-from-template` ([docs/template-releases.md](docs/template-releases.md)); starter only <!-- starter-only --> |
| `scripts/` | The affected tests, the manifest check, the template update (`update-from-template.mjs`), and in the starter `init-product.mjs` and its choices |
| `.claude/rules/` | The coding rules, loaded by path (index below) |
| `.claude/agents/` | The read-only reviewers run before a PR: `code-reviewer` (the diff against the rules) and `architecture-guard` (the structure, with the build and tests) |
| `.agents/skills/` | The skills below; the only place skills are written |
| `.claude/skills/` | One pointer per skill, with the same front matter, so that Claude Code lists it |

## Build and test

```bash
export PACKAGES_TOKEN=<a personal token with read:packages>   # docs/getting-started.md
cp .env.example .env && docker compose up --build    # the whole app on http://localhost:20000
node scripts/affected-tests.mjs                      # the tests this branch affects (--all for everything)
dotnet test src/App.slnx                             # API tests; the integration tests need Docker
pnpm --dir web install && pnpm --dir web test        # tsc, ESLint, Vitest and the template checks
node scripts/api-contract.mjs                        # after an API change: the OpenAPI document and the front end's types
```

Run `node scripts/affected-tests.mjs` **once** before every push: `ci / ci` runs the same parts, builds the three images, scans them with Trivy and checks `platform.yaml`. A push to `main` runs everything. Before starting work, check the open issues labelled `ci-main`: a red `main` is fixed by the next PR. How the parts are picked: [docs/getting-started.md](docs/getting-started.md#4-run-the-tests).

How an agent runs tests (they cost time and tokens):

- Never run the whole suite locally (`--all`, or every test project): CI runs it on `main`.
- After a failure, re-run only the failed test project or file, then the affected-tests command once more before the push.
- A passing run is final. Never run the same tests again without an edit in between (not to confirm, not in the background), and never a wider run after the affected tests passed: push, and let CI run the rest. The test-cost report of step 38a counted about 300 such re-runs, five to six hours of waiting.
- Machine budget: at most two heavy runs at once on the machine, across all agents and worktrees: .NET integration tests, Playwright suites, image builds, `docker compose up --build`. Unit tests, lint and type checks run freely. Heavy runs share ports, containers and build output; if yours fail in bulk while other heavy runs are going, wait for them to end and run yours once more, not repeatedly.
- Report a summary (counts and the failures), never the output.

## Development mode: breaking changes are allowed

The starter and the products built from it are still in development. No product runs in production, and there is no real data to keep. Until Trislab ends this mode here, it overrides every compatibility rule in this repository (the migration rule below, `api-contracts.md`, `docs/deployment.md` section 3, `docs/architecture.md`):

- **Change in place.** Rename or remove an endpoint, a field, a route or a setting when that gives the better design. No endpoint kept next to the old one, no "drop in a later release".
- **Migrations may break.** A migration may drop, rename or reshape columns and tables, in one step and with no data migration. Add a new migration; never edit one that is already on `main`.
- **Say what breaks.** The PR body lists every breaking change, with what a product has to change. A template release still marks itself breaking by `docs/template-releases.md`, so `update-from-template` shows the products what to do.
- **What doesn't change:** tests for every behaviour, the security rules, and the rest of the platform contract below (ports, the non-root user, `/healthz` and `/readyz`, the names in `platform.yaml`).

The mode ends when the first product built from this starter goes to production. Then this section is removed and the compatibility rules apply again.

## Platform contract (do not break)

- Every image listens on **8080**, runs as a **non-root** user, and pins its base image by digest.
- `web` and `api` answer `/healthz` and `/readyz`; the API is ready only while Postgres answers.
- The API reads the platform's settings (`DATABASE_URL`, `PLATFORM_*`, the secrets) **only** in `src/Api/Platform/PlatformConfiguration.cs`; everything else reads configuration keys ([docs/configuration.md](docs/configuration.md)).
- The front end calls the API at the relative path `/api`, through the web app's BFF, which adds the session's token: the browser holds no token. `/config.json` holds only `PLATFORM_*` and `PUBLIC_*` keys.
- **Migrations are backward compatible:** the previous API revision keeps serving on the migrated database, and a rollback never reverses one. Add first, drop in a later release; never edit a migration that has run ([docs/deployment.md](docs/deployment.md#3-migrations)). Not yet: in development mode breaking changes are allowed (`AGENTS.md`, "Development mode").
- **Observability comes from the framework.** The framework's logging writes them; this repository has no formatter or correlation code, and the platform mapping in `src/Api/Platform/PlatformConfiguration.cs` only switches the console to JSON in a stamp ([.claude/rules/logging.md](.claude/rules/logging.md), which also covers meters, trace sources and audit versus log).
- `platform.yaml` stays within the stamp's caps.

## Coding rules

The rules for writing code are in `.claude/rules/`. Each has `paths:` front matter, so Claude Code loads it when you touch a matching file; other tools: read the rule before working in that area. Each rule says which tool checks it; the prose is what review has to catch.

| Working on… | Read |
| --- | --- |
| Where code goes: features, `Program.cs`, platform settings, the front end's API calls | `architecture.md` |
| C# style, naming, async, errors | `coding-csharp.md` |
| TypeScript and React style, errors, naming, texts in both languages, colours | `coding-typescript.md` |
| Log messages, levels, data never logged, the trace id, audit versus log, meters and trace sources | `logging.md` (observability) |
| Permissions, endpoint access, tokens, the staff area, service accounts | `security.md` |
| Adding a setting or a secret, environment values, `PUBLIC_*` | `configuration.md` |
| Unit, integration and front-end tests | `testing.md` |
| Routes, errors, JSON, compatibility, migrations | `api-contracts.md` |
| Docker: building images, the compose project, volumes, cleaning up | `docker.md` |

## Git and review

- Branch from `main` with a short kebab-case topic (`item-due-dates`). One change per PR; a workflow change goes in its own PR.
- **Worktrees and cleanup** follow [Working in c:\tl](#working-in-ctl): one locked worktree per pull request, removed with its branches as soon as it is merged.
- The PR title is an imperative plain sentence of 72 characters or fewer; it becomes the squash commit. Answer the PR template's checklist.
- A PR merges with `ci / ci` green and one code owner's approval, never your own. The author resolves the threads.
- Before opening a PR, run the two agents in `.claude/agents/`, `code-reviewer` and `architecture-guard` (another tool: read the file and follow it), and fix what they find.
- A review checks: correctness and edge cases, a test for each behaviour change, logs per `logging.md`, contracts per `api-contracts.md`, docs updated, no secrets.

## Docs and tooling

- The build runs with `TreatWarningsAsErrors`: a warning fails it. Fix it; a suppression needs a `Justification`.
- Tools are pinned: the SDK in `global.json`, pnpm in `web/package.json` (`packageManager`), the framework in `src/Directory.Packages.props` (`TrislabFrameworkVersion`: in the starter Renovate raises it to each published version, in a webapp only a template update does ([docs/upgrading/README.md](docs/upgrading/README.md#the-framework-version)); take every MINOR in order).
- `README.md` says what the app is and how to run it; `docs/` how it works on the platform; `.claude/rules/` how code is written here. Change the rule when you change the convention.
- **Read narrowly: output costs tokens.** Every line a command prints stays in the context and is read again on every later turn; in the test-cost report of step 38a, whole-file reads and full git output were over 70% of that cost, tests under 3%. Find first, then read only the lines you need: `grep -n` (or the Grep tool), then `sed -n 'a,bp'` (or Read with an offset and a limit). Never print a whole file longer than about 150 lines, nor a generated one (lock files, migration snapshots, OpenAPI documents, build output). Git: `git diff --stat` before a diff, then one file's diff; `git log --oneline -n 20`; `git show <ref>:<path> | sed -n 'a,bp'`. GitHub: `gh … --json <fields>`; a failed CI job with `gh run view <id> --log-failed | tail -n 80`, never the whole log. Cut long command output with `tail`, `head` or `grep`.

## Rules

- **Release, deploy and promote only with the workflows** ([docs/deployment.md](docs/deployment.md#7-steps-for-developers)). A webapp releases a tag `vX.Y.Z`, made by the `release` skill; a tag is never moved or deleted, and a wrong release is replaced by the next version. The starter itself never takes a `v*` tag: it is released only with its `release-template` skill, which a product does not have.
- **Don't change the workflows** in `.github/workflows/`: they only call the platform's reusable workflows. Ask the platform team.
- **No framework source here.** Use the packages. A missing feature or a bug in a module is a change in `tl-framework`; do not copy the code, and do not write a log formatter, correlation middleware or tenancy code.
- **Every endpoint needs a permission or is explicitly anonymous, with a reason and a test** ([.claude/rules/security.md](.claude/rules/security.md), D-46 of tl-product-ideas). The framework requires a sign-in for all of them; a public endpoint says `.AllowAnonymous()` (`/api/health/info` and the sample's list of items do; changing an item needs `Permissions.Items.Manage`). A staff or admin endpoint requires a permission, never just a sign-in: staff endpoints go inside the group of `Features/Staff/StaffEndpoints.cs`, which `StaffAreaTests` checks. The server reads permissions from the database, never from the token.
- **Reuse before you write, and the rule of three** (D-45 of tl-product-ideas; [.claude/rules/architecture.md](.claude/rules/architecture.md#reuse-and-the-rule-of-three)). Before a new entity, module, endpoint group or UI section, look in the framework's module list (`docs/modules.md`, `tl-framework` `docs/modules.md`, the packages) and reuse. Features are composed in `web/src/App.tsx` (and lists such as `web/src/staffSections.ts`) and never import each other. When a third product needs it, stop and report to the user; nothing moves to the framework without a yes.
- **A setting follows the configuration rule** ([.claude/rules/configuration.md](.claude/rules/configuration.md), D-47): options class validated at start, default once in `appsettings.json`, value from the stamp, docs.
- **Colours only in `web/src/theme.css`.** Everything else uses the theme's variables; `pnpm --dir web test` fails on a raw colour ([docs/theme.md](docs/theme.md)).
- **Every text on screen is in both languages.** A text goes in `web/src/locales/en-US/<namespace>.json` and `sl-SI/`, and is read with `t()`; the test `i18n.test.ts` fails on a key one language lacks.
- **No secrets** in the repository, the images or `appsettings.json`. They reach the app as environment variables from the stamp's Key Vault. Never read `.env`; `.env.example` lists the names. A token for GitHub Packages is `PACKAGES_TOKEN`, never in a file.
- **Local ports come from the port block** ([docs/local-ports.md](docs/local-ports.md)). A pull request which adds or changes a port or a service updates `ports.json` (and its position in `scripts/ports.mjs`), the configuration and `docs/local-ports.md`; `scripts/ports.test.mjs` fails on any other fixed port.
- **Docs travel with the change.** A change to a setting, an endpoint, an image or the way the app runs isn't done until `README.md` and `docs/` match it.
- **The repository is public.** No personal data, client contracts, prices or internal addresses in code, docs, PRs or commits.
- **No AI attribution.** No `Co-Authored-By:` trailer and no "generated with" line in a commit, PR or comment. Commit with your Trislab account.

## Skills

Skills live in `.agents/skills/<name>/SKILL.md`, each with a pointer in `.claude/skills/<name>/SKILL.md`. When a task matches a skill, read that file and follow it. The block between the markers lists the template's skills and is rewritten by every `update-from-template`; a product's own skills go in the table after it.

<!-- template-skills:start -->
| Skill | Use when |
| --- | --- |
| [`add-module`](.agents/skills/add-module/SKILL.md) | Adding a product module: its own schema, migrations, `Contracts`, and the lines that register it |
| [`release`](.agents/skills/release/SKILL.md) | Deploying, releasing, promoting or rolling back, or asking which version runs where |
| [`update-from-template`](.agents/skills/update-from-template/SKILL.md) | Taking the next release of the template into this repository, as one PR |
<!-- template-skills:end -->

In the starter only (never copied to a product): [`release-template`](.agents/skills/release-template/SKILL.md) prepares a template release, and [`init-product`](.agents/skills/init-product/SKILL.md) turns a new copy into a product. <!-- starter-only -->

### Project skills

None yet.
