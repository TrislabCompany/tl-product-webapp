---
name: add-module
description: Add a product module to this app — a runtime project and its Contracts project under src/Modules/<Name>, with its own database schema, its own migrations, a load order of 1000 or more, a permission, a first endpoint, its tests, and the lines that register it; the boundary tests then check that modules talk only through Contracts. Use when the user asks for a new module, a new bounded context, or a part of the product that other parts must use through a public interface.
metadata:
  owner: template-webapp
  ownership: shared
---

# add-module

A product module is the unit that keeps the product's own code apart: it owns its data (a schema), it shows other modules only its `Contracts` project, and it loads after the framework's modules. The script does the mechanics; this skill says when to use it and what to do by hand afterwards.

## Is it a module?

- A **feature** (an endpoint group, a page, a table of the app) stays in `src/Api/Features/<feature>/` and `AppDbContext`. Use a module only for a distinct domain with its own data that other parts of the product use through a public interface, or that may become reusable.
- Reuse first: the framework's modules (`docs/modules.md`, and `docs/modules.md` in `tl-framework`) already cover identity, files, notifications, invoices and more. A module the framework should have is built in `tl-framework`, not here. A third product that needs yours is a report to the user, never a move.

## Step 0: the data model, before any code (ADR-032)

Draft `src/Modules/<Name>/data-model.md` in business terms first (the sections are in `docs/modules.md` of `tl-framework`, "The data model file"): `## Entities`, one `###` per entity with a table of its fields (shared name, kind of value, meaning, required or not), and `## Demo data`. Use the shared field names in `docs/field-names.md` of `tl-framework`, and reuse a name that exists. Ask the person only what is unclear, show the draft, and build after a yes. `Architecture.Tests` fails a product module without the file. There is no allow-list in this repository: every module has its file.

## Steps

1. Pick a PascalCase name (`Timesheets`), after step 0. Run `node scripts/add-module.mjs Timesheets` (`--dry-run` first lists the files). It needs `PACKAGES_TOKEN` (docs/getting-started.md) and Postgres is not needed.
   - Creates `src/Modules/Timesheets/Modules.Timesheets` (assembly `Trislab.Modules.Timesheets`: `DbContext` with `const string Schema = "timesheets"`, entity, permission registration, a list query and endpoint, the migration initializer) and `Modules.Timesheets.Contracts` (the marker, the permissions, the query and its DTO), the first migration `Baseline`, and two test files.
   - Writes `src/Modules/Timesheets/module.json` and runs `python3 scripts/generate-modules.py`, which registers the module in the generated lists: `src/Api/Modules.g.cs` (the mediator's two types and the module's assembly), `src/Api/Modules.g.props` and `src/Tests/Architecture.Tests/Modules.g.props` (the project references), `src/Migrator/Modules.g.cs` and the `/Modules/` folders of `src/App.slnx`. These files are generated: never edit them, and no shared file is edited, so two modules added in two branches do not conflict (a merge keeps both lines; run the generator again after merging `main`).
   - The order is 1000, then 10 more for each next module (`--order` to choose). A product module loads after every framework module.
2. Replace the sample entity `TimesheetsEntry` and its query with the module's own: change the entity, then `dotnet ef migrations add <Name> --project src/Modules/Timesheets/Modules.Timesheets --startup-project src/Api --context TimesheetsDbContext --output-dir Migrations` (set `DATABASE_URL` to any value, no connection is made; `dotnet tool restore` first). Never edit a migration that is on `main`.
3. Add what the module needs, in its own project: entities in `Domain/`, a feature in `Features/v1/<Feature>/` (endpoint, handler, validator), its permissions in `Contracts/Authorization/`, and its messages. Every endpoint needs a permission or an explicit, tested `AllowAnonymous` ([security.md](../../../.claude/rules/security.md)).
4. Another module, or the app's `Api`, uses it only through `Trislab.Modules.Timesheets.Contracts`: commands, queries, DTOs, events. It never references the runtime project, its `DbContext` or its tables. Read the framework's data by id only.
5. `dotnet build src/App.slnx`, then `node scripts/api-contract.mjs` (the API gained endpoints), then `dotnet test src/Tests/Architecture.Tests` and the module's integration tests.
6. A web feature of the module that adds a section to the staff area, or texts in a namespace of their own, gets `web/src/features/<feature>/module.web.json` (`{ "staffSection": "<file>", "namespaces": ["<namespace>"] }`), then run `python3 scripts/generate-modules.py` again: it writes `web/src/modules.g.ts`, which the staff area and `i18n.ts` read. Never edit `staffSections.ts` or `i18n.ts` for it.
7. `python3 scripts/generate-modules.py --check` must pass (`scripts/precheck.mjs` runs it).

## What the tests check

- `src/Tests/Architecture.Tests/ModuleBoundaryTests.cs` runs `ModuleBoundaryChecks` of `Trislab.Framework.Testing` on every module this app carries, the framework's and the product's: a module uses another only through that module's Contracts, no two modules own one schema, and no module's SQL names another module's schema. It reads the compiled assemblies of its own output folder, so the project references every module's runtime project (the script adds the line). Another prefix than `Trislab.Modules.` is passed to `DiscoverModules` and `AssertModulesUseOnlyContracts`.
- `ModuleDataModelTests` in `Architecture.Tests` runs `ModuleDataModelChecks.AssertModulesHaveDataModel` on the product's own modules only (the framework's modules are not checked here): each needs its `data-model.md` next to its two projects.
- `<Name>ModuleTests` in `Architecture.Tests` (order, schema, permissions) and in `Integration.Tests` (the endpoint's permission and the 401 without a sign-in, after the real migrator; needs Docker).
- `node scripts/sample-module-check.mjs` adds a sample module to a copy of the sources with this script and runs those tests; `ci / ci` runs it when `src/` or the script changes.

## Done when

`dotnet build` has no warning, the boundary tests pass, the integration tests pass, `docs/` and the README name the module, and the PR body says what the module owns.
