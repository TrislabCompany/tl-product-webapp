# Modules

The framework modules this app registers, what each does, and how to choose, add or remove one. The modules come from `tl-framework` as NuGet packages (`Trislab.Modules.<Name>` and `Trislab.Modules.<Name>.Contracts`); this repository holds no module code. How the framework packs and versions them: `docs/packages.md` in `tl-framework`.

## 1. The modules

Every module declares which tenancy modes it supports. A webapp runs in single-tenant mode, so the template registers every module that supports it. `Multitenancy` and `SubscriptionsUsage` need a tenant catalog and are never registered here: `ModuleLoader.SelectSupported` would drop them, and a module listed by hand that the mode does not support stops the start-up with a message that names it.

| Module | What it does | Keep it? |
| --- | --- | --- |
| Identity | Sign-in with JWTs, users, roles, permissions, groups, sessions, two-factor sign-in. Every other module relies on it | Always kept |
| Auditing | An append-only audit trail: entity changes, security events, exceptions and HTTP activity | Recommended |
| Files | Uploads and downloads with presigned URLs, and the users' avatars | While the product stores files |
| Notifications | Each user's in-app inbox. Any module adds to it by publishing `UserNotificationRequestedIntegrationEvent` | Optional |
| Translations | Texts the administrator changes without a release, by language, namespace and key, for the API's messages and the front end alike. Cached by the API and, with an ETag, by the browser. The front end reads them under `web.<namespace>` | Recommended |
| Webhooks | The webhooks a user sets up, signed and retried | Optional |
| Parties | The register of the people and organisations the organisation deals with: a natural or a legal person with contact data, search, duplicate warnings and do-not-contact. Other modules keep a `PartyId` and read the party through its Contracts. In the staff area, `/admin/parties` lists, searches, creates and edits them | When the product deals with people or companies, and always with InvoiceDocuments |
| InvoiceDocuments | The documents the organisation issues to its own customers: customers (a profile on a party) and items, quotes, pro formas, invoices, credit notes and advance invoices, numbering that never changes, a PDF, e-mail, marked paid by hand, an export for the accountant. Registered with its Slovenian rule pack (`Trislab.Modules.InvoiceDocuments.Si`, VAT, numbering and the required content); a product adds the packs of the countries it serves. In the staff area, `/admin` lists the documents, creates a draft, issues it, marks an invoice paid and opens the PDF | When the organisation issues invoices. Needs Parties: `init-repo-setup` refuses `invoice-documents` without `parties` |

Each module keeps its tables in a schema of its own and ships its own migrations in its package, so a product that leaves a module out gets none of its tables. The migrator applies them for the one tenant.

## 2. Choose the modules of a product

A new product is a copy of the template that registers every module above; the repository's first pull request keeps only the modules the product needs.

<!-- starter-only:start -->
`init-repo-setup` does it ([the skill](../.agents/skills/init-repo-setup/SKILL.md)):

```sh
node scripts/init-repo-setup.mjs --name "Timesheets" --description "Hours and absences of our staff." --slug timesheets --port-block 2 --modules files,notifications
node scripts/init-repo-setup.mjs --name "Timesheets" --description "Hours and absences." --slug timesheets --port-block 2 --modules none --dry-run   # only Identity; show what would change
```

It removes, never adds. A line of a source file that ends with `module:<name>` belongs to that module (a `using`, a `typeof(...)` in the mediator's assemblies, the assembly in `moduleAssemblies`, a package reference or a package version); `scripts/init/choices.json` lists the module's own files. The same run deletes the files that `template-manifest.yaml` marks `template-only`, including the script itself. It writes the product's `README.md` and the header and Role block of `AGENTS.md` from `scripts/init/readme.template` and `scripts/init/agents-header.template`, and renames the identifiers that carry the template's name (the package name, the storage key, the compose project, the database). Then read the README once and run `dotnet build src/App.slnx`, `dotnet test src/App.slnx` and `pnpm --dir web test`.

A removed module leaves nothing in an existing database. Run `init-repo-setup` before the first deploy.
<!-- starter-only:end -->

## 3. Add a module

A module that supports single-tenant mode, and that the product removed or the framework adds later:

1. Add its two packages to `src/Directory.Packages.props` (at `$(TrislabFrameworkVersion)`) and to `src/Api/Api.csproj`.
2. Register it: a line of its Contracts type and one of the module type in `src/Api/framework-mediator.txt` (the mediator's assemblies are generated from it, with the product's own modules), and its assembly in `moduleAssemblies` in `src/Api/Program.cs` and in `src/Migrator/Program.cs`. A missing mediator type leaves its handlers undiscovered. Then run `python3 scripts/generate-modules.py`.
3. End each line you add with `module:<name>`, so that `init-repo-setup` and a later `update-from-template` know it.
4. Add the module to `scripts/init/choices.json` in the template, and run the integration tests: they start the API after the real migrator. <!-- starter-only -->

A module the framework does not have yet is built in `tl-framework`, never here. The product's own modules are added by the `add-module` skill, below.

### The product's own modules

A distinct domain of the product, with its own data, that other parts use through a public interface, is a product module. The [`add-module` skill](../.agents/skills/add-module/SKILL.md) adds one with `node scripts/add-module.mjs <Name>`:

- **Two projects** under `src/Modules/<Name>/`: `Modules.<Name>` (assembly `Trislab.Modules.<Name>`, the code, internal to the module) and `Modules.<Name>.Contracts` (the only thing another module may reference: commands, queries, DTOs, events, permissions).
- **A data model** in `src/Modules/<Name>/data-model.md`, agreed before the build (ADR-032; step 0 of the skill; the sections are in `docs/modules.md` of `tl-framework`). The script writes a first one for the sample entity; `ModuleDataModelTests` in `Architecture.Tests` fails a product module without it. There is no allow-list here.
- **Its own schema**, the `const string Schema` of its `DbContext`, and its own migrations in `Migrations/` of the module, applied by the migrator through the module's `IDbInitializer`. No module reads or writes another's tables; the framework's data is read by id only.
- **Load order 1000 and up** (`[assembly: TrislabModule(typeof(<Name>Module), 1000)]`), so a product's module loads after every framework module.
- **Registered by generated files, never by hand.** The script writes `src/Modules/<Name>/module.json` (the module type, and the Contracts marker and the module type for the mediator), and `python3 scripts/generate-modules.py` writes from every `module.json` the lists that name the module: `src/Api/Modules.g.cs` (the mediator's assemblies with the framework's lines of `src/Api/framework-mediator.txt`, and the module's assembly), `src/Api/Modules.g.props` and `src/Tests/Architecture.Tests/Modules.g.props` (the project references, imported by `Api.csproj` and `Architecture.Tests.csproj`), `src/Migrator/Modules.g.cs` (the module's assembly for the migrator) and the `/Modules/` folders of `src/App.slnx` between its `[modules:begin]` and `[modules:end]` comments. The generated files are never edited. Two modules added in two branches edit only their own folders; `.gitattributes` marks the generated files `merge=union`, so a merge keeps both modules' lines, and after any merge of `main` run the generator again. `python3 scripts/generate-modules.py --check` fails when a file is stale, and `scripts/precheck.mjs` and the script tests run it. The mediator's source generator reads its assembly list at compile time, so the types come from `module.json`, not from the module's code. The `api` and `migrator` Dockerfiles copy `src/Modules/` (kept with `src/Modules/.gitkeep`) and `src/Api/Modules.g.props` before the restore, so a module restores in the images; the sample-module check builds both images where Docker runs.
- **One database context per module, none shared.** The webapp has one database; the app's own `AppDbContext` (`src/Api/Data/`, the sample feature) is by design (ADR-011, a modular monolith) the only context of the app's own code, and every product module has its own `DbContext`, schema and `Migrations/` folder in its own project. Two modules never touch one migrations folder or one model snapshot.
- **The staff menu and the texts of a web feature** are generated the same way: a feature that adds a section to the staff area, or a lazy namespace of texts, has `web/src/features/<feature>/module.web.json` (`{ "staffSection": "<file>", "namespaces": ["<namespace>"] }`, both keys optional), and the generator writes `web/src/modules.g.ts`, which `web/src/staffSections.ts` and `web/src/i18n.ts` use. The Slovenian files are found by the glob in `i18n.ts`.
- **Checked** by `src/Tests/Architecture.Tests`: `ModuleBoundaryTests` runs the framework's `ModuleBoundaryChecks` (`Trislab.Framework.Testing`) on every module the app carries: a module uses another only through its Contracts, every module with a `DbContext` declares its schema, no two modules own one, and none queries another's. The test project references the package (never a host) and every module's runtime project. A product with another assembly prefix than `Trislab.Modules.` passes it to `DiscoverModules` and `AssertModulesUseOnlyContracts`. A module's own `<Name>ModuleTests` check its order, schema and permissions, and the integration tests its endpoint.
- **Proved in CI** by `node scripts/sample-module-check.mjs`: it copies the sources, adds a sample module with the script, builds, and runs the architecture tests and, where Docker runs, the sample's integration tests. `affected-tests.mjs` runs it as the part `sample-module` when `src/`, `.config/` or the scripts change.

<!-- starter-only:start -->
`init-repo-setup` never touches `src/Modules/`: the product's modules are its own.
<!-- starter-only:end -->

## 4. The staff area

The optional `/admin` area is a feature of the app, not a module: it uses Identity, which is always kept, and a product keeps it only when it has staff pages.

The Parties pages (`web/src/features/parties/`, mounted at `/admin/parties` through `web/src/staffPages.ts`) belong to both the staff area and the module, the same way. The invoice pages (`web/src/features/invoice-documents/`) belong to both: they go when either the staff area or the module goes. The staff page doesn't import them: `web/src/staffSections.ts` lists what modules add to the staff area, `App.tsx` passes the list to it, and a module's line in that file goes with the module. The documents' API keeps its own permissions, which the Admin role holds; the `Staff` role holds those the section uses (view, create, issue, mark paid, and view customers and items; and, for the Parties pages, view, create and update parties and set their contact preferences), on lines that go with the module. How it works and how to switch it on: [staff-area.md](staff-area.md). <!-- feature:staff-area -->

## 5. Test data

The framework's `seed-demo` is refused in single-tenant mode, because it creates demo tenants. The migrator's own `TestDataSeeder` (`src/Migrator/TestDataSeeder.cs`) seeds demo data for the one tenant, only where `SEED_TEST_DATA` is `true`: a demo user (`user@trislab.com`, the public password `123qweASD1qasw2#ED`) and the sample items, and with Parties five made-up parties (the framework's `PartiesDemoData`), and with InvoiceDocuments a made-up Slovenian issuer, two customers (profiles on two of those parties), three items and one document of each kind and state (`src/Migrator/InvoiceDocumentsDemoData.cs`, made through the module's own commands). Users are global accounts, and a membership gives one access to the tenant, so the seeder gives each demo user an accepted membership before its roles. It is idempotent. Add the demo data of each feature or module of the product to it; it must never run where real people sign in.
