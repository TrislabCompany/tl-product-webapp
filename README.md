# tl-product-webapp

The starter for interactive web apps on the Trislab platform. Read this first; the detail is in [`docs/`](docs/).

What it lets people do, without the technical detail: [docs/product/](docs/product/README.md).

## What it is

A React front end built on the framework's UI package and served by the web app, a small .NET host that is also its backend-for-frontend (BFF: the browser holds a session cookie, never a token), a .NET 11 API built on the `tl-framework` packages in single-tenant mode, and a migrator that builds the Postgres schema before the API starts. The framework brings sign-in, users and roles, the audit trail, files, notifications, webhooks, mail through Azure Communication Services, background jobs and the log contract; this repository brings the host, the migrator, the app and the setup around them. The sample app keeps a list of items: you add an item, rename it, tick it as done or delete it, and the API stores the list in Postgres.

The starter can be deployed to the Trislab sandbox, with demo data only, for demos and to check the deploy process. The gate for an upgrade of the framework or the platform is `ci / ci` here: each one passes it before any product takes it.

## When to use it

Use it for an app where people work with data, such as forms, lists or a workflow, for one organisation, with its own API and database but no tenants.

| Your product… | Choose |
| --- | --- |
| Shows content, with no backend of its own | `tl-template-website` |
| Lets people work with data for one organisation, with its own API and database | `tl-product-webapp`, this starter |
| Serves many customers from one deployment, each a tenant with its own users, plans and data | `tl-product-saas` |

## How to use it

You don't create a repository from this starter yourself. The platform creates it when your product is onboarded: the onboarding PR in `tl-cloud-infrastructure` adds the repository to `catalog/products.yaml`, named `<customer>-webapp-<product>` (for example `trislab-webapp-timesheets`), and the pipeline creates it from this starter with its team and rules. Its `dev` Environment (the stamp) comes later, in a separate onboarding PR, once the product passes locally and Trislab says go; until then `ci / ci` passes without it and `deploy.yml` builds nothing. Don't use GitHub's "Use this template" button.

In its first pull request, the new repository runs `init-repo-setup` with the product's name, a one-line description, its id and port block: it keeps only the framework modules the product needs, writes the product's own `README.md` and the header of `AGENTS.md`, renames what carries the starter's name, and deletes what is only for the starter ([docs/modules.md](docs/modules.md)). From then on the code, this README and `docs/` are your team's. Scaffolding improvements reach the repository as `update-from-template` pull requests, one starter release at a time ([docs/upgrading/README.md](docs/upgrading/README.md)); the framework reaches it through the version in `src/Directory.Packages.props`, raised by Renovate.

## Features included

What works on the first deploy, with no change:

- The sample feature, a list of items with forms, ready to replace with your own features.
- **The framework in single-tenant mode:** one fixed tenant set in configuration, no tenant catalog, sign-up, plans or quotas. Sign-in, users, roles and sessions (Identity), the audit trail (Auditing), files, in-app notifications, webhooks, parties (the people and companies) and invoice documents are registered; `init-repo-setup` removes the ones a product does not need ([docs/modules.md](docs/modules.md)).
- **An optional staff area under `/admin`,** for an app with a public part: staff sign in through the framework's Identity, and every `/api/admin` endpoint answers only to a user with the staff permission; a test fails if one answers without a sign-in. Administrators manage users, invitations, roles, groups and sessions there with the framework's identity pages ([docs/staff-area.md](docs/staff-area.md)). `init-repo-setup` removes it unless the product keeps it.
- **Every endpoint protected by default:** the framework requires a signed-in user unless the endpoint says `.AllowAnonymous()`. The sample's list of items and the health info are public on purpose; changing an item needs a staff sign-in. Rate limiting is on.
- **A front end on `@trislabcompany/framework-ui`,** with every text in English and Slovenian, a language switch, and a test that fails when one language lacks a key.
- **Mail** through Azure Communication Services, with the framework's SMTP sender; off until the stamp passes its credentials.
- **Logs, meters and front-end errors from the framework,** as JSON lines in every deployed Environment, each module's meter in the Aspire dashboard, and the browser's errors reported to the BFF; this repository has no logging code of its own.
- **Test data** for the sandbox and local runs (`SEED_TEST_DATA`): a demo user and the sample items, seeded by the migrator's own seeder, because the framework's `seed-demo` is for multi-tenant apps.
- `/api` on the app's own hostname: the BFF in `web` passes it to the API with the session's token, so the API needs no hostname and no CORS settings, and the browser no token.
- Sign-in through the BFF, with e-mail and password and the framework's two-factor sign-in, and single sign-on with Entra ID once its settings are there.
- The migrator: before each revision of the API starts, it takes a Postgres lock, applies the migrations of every module and of the app, seeds the first administrator, and exits.
- `/healthz` and `/readyz` on both apps. The API is ready only while Postgres answers.
- `/config.json`, answered by `web` from the `PLATFORM_*` and `PUBLIC_*` settings, so one image runs in every Environment.
- Security headers on every answer, including a strict Content-Security-Policy, and long caching of hashed assets.
- The check `ci / ci` on every PR and every push to `main`: it builds the three images, runs the .NET and front end tests, scans the images with Trivy, and checks `platform.yaml`.
- Images that run as a non-root user, with every base image pinned by digest.

Sandbox hostnames are behind the platform's Zero Trust sign-in; production hostnames are public, so decide which endpoints stay anonymous before the first production Environment.

## Technologies

| Technology | Version |
| --- | --- |
| tl-framework packages | 0.22.0 (`TrislabFrameworkVersion`), from GitHub Packages |
| `@trislabcompany/framework-ui` | 0.22.0, with i18next 26.7.2 and react-i18next 17.1.12 |
| React | 19.3.1, with React Router 8.5.1 |
| Vite | 8.3.7 |
| TypeScript | 5.9.3 |
| Node.js | 26.15.1, LTS (`node:26.15.1-alpine`, build stage of `web` only) |
| pnpm | 10.34.9 |
| ESLint and Vitest | ESLint 10.15.0 with `typescript-eslint` 8.74.0; Vitest 5.0.5 |
| .NET | SDK 11.0.101 (`global.json`), runtime 11.0.1 (`aspnet:11.0.1-resolute-chiseled`) |
| ASP.NET Core | 11.0.1 |
| EF Core | 11.0.1, with Npgsql's provider 11.0.0 |
| Postgres | 17.11 (`postgres:17.11-alpine`, in `docker-compose.yml` and the integration tests) |
| xUnit and Testcontainers | xUnit v3 4.0.2; Testcontainers 4.16.0 |
| Trivy | 0.74.0, in `ci / ci` |

Every base image is pinned by digest. Renovate will keep the versions current; until it runs, the platform team bumps them.

## Repository layout

| Path | Holds |
| --- | --- |
| `web/` | The front end: `src/` (with `features/`, `i18n.ts`, `locales/`, `lib/api.ts` and `lib/config.ts`) |
| `src/Web/` | The web app: the front end's files, `/config.json`, and its BFF; the `web` image's Dockerfile |
| `src/Api/` | The API: `Program.cs`, `Features/`, `Data/` with the app's migrations, `Platform/PlatformConfiguration.cs` and `appsettings*.json` |
| `src/Migrator/` | The migrator, the init container of the API, and the test-data seeder |
| `src/Tests/` | `Api.Tests` (unit tests), `Architecture.Tests` (the module boundary rules) and `Integration.Tests` (API tests after the real migrator, against Postgres) |
| `nuget.config`, `web/.npmrc` | The GitHub Packages feeds of the framework's packages |
| `docker-compose.yml`, `.env.example` | The whole app locally |
| `ports.json` | The local ports, all from the product's port block ([local-ports.md](docs/local-ports.md)) |
| `platform.yaml` | The images and the sizing of each app, within the stamp's caps |
| `template-manifest.yaml`, `scripts/` | The ownership of every path, `init-repo-setup` and the manifest check; in the starter only |
| `.github/` | The workflows, the PR template and the code owners |
| `.agents/skills/`, `.claude/` | The skills, and the coding rules |
| `docs/` | The detail behind this README |

## First steps

1. **Get a token for the framework's packages** ([getting-started.md](docs/getting-started.md#1-what-you-need)), then **run it locally:** `cp .env.example .env`, then `docker compose up --build`, and open <http://localhost:20000>. Several products side by side, or on a Postgres that already runs: [local-ports.md](docs/local-ports.md). Before you push, run `node scripts/affected-tests.mjs`, the tests your branch affects. [getting-started.md](docs/getting-started.md) also runs the API and the front end separately.
2. **Open your first PR:** run `init-repo-setup` to choose the modules and set the name, then change something in `web/src/` or `src/Api/`, push a branch and open a PR. `ci / ci` must pass and a code owner must approve.
3. **Deploy, release and promote:** a merge to `main` deploys to `dev`, a tag `vX.Y.Z` releases to the `release` tier, and a promotion moves a release to production. `deploy.yml` and `release.yml` do the first two, and the platform adds `promote.yml` before the first production Environment; [deployment.md](docs/deployment.md) explains how they work, and [its section 7](docs/deployment.md#7-steps-for-developers) lists your steps. The `release` skill runs them.
4. **Add a migration:** change the model in `src/Api/Data/`, then `dotnet ef migrations add <Name>`. Keep it backward compatible once the product is in production; in development mode it may break ([AGENTS.md](AGENTS.md)). A module's migrations come in its package.
5. **Add a setting or a secret:** add it to the stamp, then map it in `src/Api/Platform/PlatformConfiguration.cs`, and list it in `src/Api/config-manifest.json` ([configuration.md](docs/configuration.md#5-add-a-setting-or-a-secret)).
6. **Set the tenant:** the organisation's id, name, country and first administrator, in `TenancyOptions:SingleTenant` ([configuration.md](docs/configuration.md#2a-tenancy-mode)).

## More

- [Getting started](docs/getting-started.md): the token, running the app with Docker Compose or piece by piece, the services, and the tests.
- [Local ports](docs/local-ports.md): every local port and the port blocks, the database and compose project of each product, a shared Postgres, and the Aspire dashboard.
- [Architecture](docs/architecture.md): the images, the apps, the migrator, where data lives, the request path, the front end and the framework.
- [Modules](docs/modules.md): the framework modules registered here, `init-repo-setup`, adding a module, and the test data.
- [The look of the app](docs/theme.md): the Trislab theme, the one file that restyles a product, and the colour check.
- [Staff area](docs/staff-area.md): the optional `/admin` area, its permission and role, its user management, how to switch it on, and how to add a staff page.
- [Configuration](docs/configuration.md): the settings, `PlatformConfiguration.cs`, the tenancy options, `/config.json`, the `/api` upstream, mail, and how to add a setting or a secret.
- [Deployment](docs/deployment.md): Environments, deploy, release and promote, migrations, `platform.yaml` and the caps, access to the framework's packages, and how to ask for more. Section 7: the steps for developers.
- [Template releases](docs/template-releases.md) and [updates from the template](docs/upgrading/README.md): how this starter is released and how a product takes a release.

## Licence

Proprietary: [LICENSE](LICENSE). The code is public to read, but it belongs to Trislab d.o.o., and only Trislab, and the clients of the applications Trislab delivers under a written agreement, may use it. Cloning or forking it for use, copying, redistribution and training AI models on it are not allowed. Material of others, such as the dependencies and a client's texts, logos and photos, keeps its owner's rights and its own licence.
