---
paths:
  - "src/Api/**"
  - "src/Migrator/**"
  - "web/src/**"
---

# Architecture

Checked by: review only. How the parts fit is in [docs/architecture.md](../../docs/architecture.md); this file is the rules for where code goes.

- **One folder per feature**, on both sides: `src/Api/Features/<Feature>/` holds its endpoints, entity and request types; `web/src/features/<feature>/` holds its page, its `api.ts` and its tests. A feature never reaches into another feature's folder; what two features share goes to `src/Api/Data/` (the entity set) or `web/src/lib/`.
- **Endpoints stay thin.** An endpoint validates the request, calls EF Core and returns a typed result. When a feature's logic grows past what fits on a screen, move it to a `sealed` service class in the same feature folder, registered in `Program.cs`. Don't add a mediator, repository or layer the app doesn't need yet.
- **`Program.cs` is the composition root**: services, middleware and one `Map<Feature>()` call per feature. Order: exception handler, status code pages, the `/api` group, the health checks.
- **The framework is used through its packages.** `Program.cs` calls its host extensions; a feature uses a module's `Contracts` and the mediator, never copies framework code. A line that belongs to a module ends with `module:<name>` so `init-repo-setup` can remove it (`docs/modules.md`).
- **A distinct domain with its own data is a module, not a feature.** `node scripts/add-module.mjs <Name>` (the `add-module` skill) creates `src/Modules/<Name>` with its own schema, migrations, `Contracts` and a `module.json`; `python3 scripts/generate-modules.py` writes the lists that register it (`Modules.g.cs`, `Modules.g.props`, `App.slnx`; never edited by hand). Another module or the app uses it only through its `Contracts` project, and no module reads another's tables; `Architecture.Tests` fails otherwise.
- **Every endpoint needs a signed-in user unless it opts out.** The framework protects all of them; a public endpoint says `.AllowAnonymous()`, and a staff or admin endpoint requires a permission (`.RequirePermission(...)`), never just a sign-in.
- **Platform settings are read only in `src/Api/Platform/PlatformConfiguration.cs`** (the platform contract in `AGENTS.md`); everything else reads configuration keys or options.
- **The database is migrated only by `src/Migrator`**, never at API startup. A feature of the app adds its migrations to `src/Api/Data/` (`AppDbContext`); a module's migrations come in its package.
- **The front end talks to the API only at `/api`**, through each feature's `api.ts`; components never call `fetch` themselves. Runtime settings come from `web/src/lib/config.ts` (`/config.json`).

## Reuse and the rule of three

The rule of three sets how code is shared; the framework's modules are the shared code.

- **Reuse first.** Before you write a new entity, module, endpoint group or UI section, look in the framework's module list (`docs/modules.md` here, `docs/modules.md` in `tl-framework`, and the packages) and use what exists.
- **Two products need it.** Keep it in this app, mark it as a candidate with a short comment that names the other product, and say so in the PR.
- **A third product needs it.** Stop and report to the user: what can be shared, what stays per product as a profile, and what moving it affects (products and their migrations, `.Contracts` and the package API, breaking changes and the version, demo data, translations, the template's init choices). Nothing moves without a yes; a change to the framework is proposed to the Trislab platform team.
- **Module boundaries.** On the server, a module is a runtime (internal, its own migrations) and a `.Contracts` package; only `.Contracts` crosses a module line. In the browser, a module's client package (`@trislabcompany/module-<name>`) exports only its index: pages, sections, an API client typed like the `.Contracts`, its i18n namespace, and routes or sections as values. It calls the relative `/api` (through the BFF), never handles a token, gates by the user's permissions, and imports only `framework-ui` and the public index of another module whose server side it depends on. The first is `@trislabcompany/module-identity`, whose pages the staff area mounts (`web/src/staffPages.ts`); import only its index. Step 42 adds the lint (`no-restricted-imports` on deep paths), and until then review enforces this.
- **The product composes.** `web/src/App.tsx` composes the routes, and lists such as `web/src/staffSections.ts` and `web/src/staffPages.ts` compose what modules add to the staff area. A feature of the product never imports another feature: it goes through one of these, or the shared code goes to `src/Api/Data/` or `web/src/lib/`.
- **Shared people and organizations** will live in one party module (it does not exist yet). Other modules keep a `PartyId` and read through its `.Contracts`; what is specific to a product or module is a 1:1 profile table keyed by `PartyId` in its own module, with no inheritance and no extra columns in the core; an issued document keeps its own copy; the party's changes are `PartyUpdated` and `PartyDeleted` events. The same pattern applies to any other shared core.
