---
name: init-repo-setup
description: Turn a new copy of this template into a webapp repository with its own identity — choose the framework modules and optional features the product keeps, run scripts/init-repo-setup.mjs with the product's name and one-line description to remove the rest and the template-only files and to write its README and AGENTS.md header, read the generated README and the docs of removed modules, and open the first pull request. Only in a repository that still has template-manifest.yaml. Use when the user asks to initialise, set up or start a product from the webapp template, or to remove a module the product does not need.
disable-model-invocation: true
metadata:
  owner: template-webapp
  ownership: template-only
---

# init-repo-setup

Runs once, in the first pull request of a repository the platform created from this template. It removes; it never adds. A module the product needs later is added by hand with the steps in [docs/modules.md](../../../docs/modules.md#add-a-module).

## Steps

1. **Check the repository:** `template-manifest.yaml` exists (otherwise the product is already initialised: stop). The branch is clean.
2. **Choose** with the team, from the product's `docs/brief.md` or its hand-off plan:
   - the **modules**: `identity` is always kept; `auditing`, `files`, `notifications`, `webhooks`, `parties` and `invoice-documents` only when the brief needs what they do (`invoice-documents` needs `parties`) ([docs/modules.md](../../../docs/modules.md#1-the-modules));
   - the **features**: the ones `node scripts/init-repo-setup.mjs` lists when it runs with no options. `staff-area` (the `/admin` area, [docs/staff-area.md](../../../docs/staff-area.md)) only when the product has a public part and staff pages; it needs Identity, which is always kept.
   - the **name** (such as `Timesheets`) and a **one-line English description** of the product, which become the README title and text and the `AGENTS.md` header;
   - the **slug** (the product's id, such as `timesheets`) and its **port block** (from 2; the hand-off plan names it), for its local ports, database and compose project ([docs/local-ports.md](../../../docs/local-ports.md)).
3. **Look first:** `node scripts/init-repo-setup.mjs --name "<Product name>" --description "<one line>" --modules <list> --features <list> --slug <id> --port-block <n> --dry-run` prints what would be kept, edited and deleted.
4. **Run it** without `--dry-run`. `--name` and `--description` are required. It writes `README.md` and the header and Role block of `AGENTS.md` from `scripts/init/`, renames what carries the template's name (package, storage key, compose project, database, titles), removes the marked lines and the files of every module and feature that is not kept, and the files `template-manifest.yaml` marks `template-only` or `sample`, including itself and its tests. It writes `ports.json` and the block's ports into every file that repeats one (`scripts/ports.mjs`), and the database `trislab_<slug>` and the compose project name into `.env.example`, `docker-compose.yml` and the API's launch profile.
5. **Read what it wrote, and fix what it cannot know:** the generated README and the `docs/` pages of removed modules, the tenant values in `src/Api/appsettings.json` (`TenancyOptions:SingleTenant`: id, name, country, first administrator), and the sizing in `platform.yaml`.
6. **Run the checks:** `dotnet build src/App.slnx`, `dotnet test src/App.slnx` (needs Docker) and `pnpm --dir web test`. Fix every failure.
7. **Open the PR** titled `Initialise the product`. The platform's onboarding writes `.template-version`. A repository that did not come through the onboarding (a copy made by hand) passes `--template-version vX.Y.Z --template-commit <hash>` of the template release it was copied from; without it `update-from-template` takes the repository for the template itself, and the script warns at the end.

## Rules

- Run it once. Never run it in the template repository itself: the template needs every module.
- Never merge or approve the PR.
