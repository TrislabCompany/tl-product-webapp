# Getting started

How to run the app on your machine, and how to run the tests.

## 1. What you need

| Tool | Version | For |
| --- | --- | --- |
| Docker, with Compose | Any current version | The whole app with `docker compose`, and the integration tests' Postgres |
| .NET SDK | The version in `global.json` | The API, the migrator and their tests |
| Node.js | 26 | The front end |
| pnpm | From `packageManager` in `web/package.json`: run `npm install --global pnpm@<that version>` once | The front end |

Docker is enough to run the app. The SDK, Node and pnpm are needed to work on the code and to run the tests.

**A token for the framework's packages.** The API and the front end are built on the packages of `tl-framework`, which are on GitHub Packages, and GitHub Packages asks for a token even to read one. Create a personal access token (classic) with `read:packages`; your account must be allowed to read the organisation's packages. Then:

| For | Do |
| --- | --- |
| `dotnet`, and `docker compose` | `export PACKAGES_TOKEN=<token>` in your shell. `nuget.config` reads it; Compose passes it to the image builds as a build secret |
| `pnpm` | Add the line `//npm.pkg.github.com/:_authToken=<token>` to `~/.npmrc`. pnpm trusts a token only there, not in the repository's `web/.npmrc`, which names only the registry |

Never put the token in a file of the repository.

## 2. Run the whole app with Docker Compose

This is the everyday local run. It builds the three images from their Dockerfiles, as the pipeline does, and starts them with a Postgres 17 container:

```sh
cp .env.example .env
docker compose up --build
```

Open <http://localhost:20000> (`WEB_PORT`). You see the sample: a list of items you can add, rename, tick and delete. Switch the language in the header between English and Slovenian.

`.env.example` turns on the test data, so the app has three users, all with the public password `123qweASD1qasw2#ED`: the first administrator, `admin@trislab.com` (the password is `SEED_ADMIN_PASSWORD` of your `.env`), a demo user, `user@trislab.com`, and with the staff area a staff member, `staff@trislab.com`. Sign in through the API: `POST /api/v1/identity/token/issue` with `{"email": "…", "password": "…"}`.

The services are named like the apps in `platform.yaml` and the stamp's database:

| Service | What it is | Port on your machine |
| --- | --- | --- |
| `postgres` | Postgres 17, the same image as a dev stamp, with the profile `own-db` | `20022` (`POSTGRES_PORT`) |
| `migrator` | Applies the migrations, the first administrator and the test data, then exits. `api` starts only once it has finished | None |
| `api` | The .NET API, at `http://api:8080` inside Compose | None: reach it through `web` |
| `web` | The web app: the front end, and its BFF passing `/api` to `api`. Open `http://localhost:20000`: the session cookie is Secure, which browsers allow on `http://localhost` only | `20000` (`WEB_PORT`) |
| `aspire-dashboard` | Logs, traces and metrics, with the profile `dashboard` | `20015` (`ASPIRE_PORT`) |

To run several products side by side, or on a Postgres that already runs, each product has its own port block, database and compose project: [local-ports.md](local-ports.md).

The API answers `GET /api/health/info` without sign-in. Call it through `web`, to see that the `/api` proxy reaches the API:

```sh
curl http://localhost:20000/api/health/info
# {"name":"api","version":"1.0.0","environment":"local"}
```

The API's OpenAPI document is at <http://localhost:20000/api/openapi/v1.json>.

Stop the app with `docker compose down`. Add `-v` to delete the database too; the migrator creates it again on the next start. With a shared Postgres, `-v` deletes nothing there: drop the database `trislab_webapp` yourself.

## 3. Run the API and the front end separately

To change code and see it at once, run the database in Compose and the rest on your machine:

```sh
docker compose up -d postgres migrator
dotnet run --project src/Api          # http://localhost:20002
dotnet run --project src/Web          # http://localhost:20004, the BFF
pnpm --dir web install
pnpm --dir web dev                    # http://localhost:20006
```

`dotnet run` takes `DATABASE_URL` from `src/Api/Properties/launchSettings.json`, which points at the Compose Postgres, and the signing key, the first administrator's password and the front end's address from `src/Api/appsettings.Development.json`. The Vite dev server reloads the page on every change, and sends `/api`, `/bff` and `/config.json` to the web app at `http://localhost:20004` (`WEB_UPSTREAM` for another address), whose BFF passes `/api` to the API at `http://localhost:20002` (`API_UPSTREAM` in `src/Web/Properties/launchSettings.json`).

## 4. Run the tests

```sh
node scripts/affected-tests.mjs             # the tests this branch affects, compared with origin/main
node scripts/affected-tests.mjs --dry-run   # only which parts, and why
node scripts/affected-tests.mjs --all       # everything
```

The script has three parts: `api` runs `dotnet test src/App.slnx`, `web` runs `pnpm --dir web install` and `pnpm --dir web test`, `sample-module` runs `node scripts/sample-module-check.mjs` (the add-module script on a copy of the sources, then its tests; [modules.md](modules.md#the-products-own-modules)), and `contract` runs `node scripts/api-contract.mjs --check`, which fails when the committed OpenAPI document (`openapi/Api.json`) or the front end's generated types (`web/src/api/generated/`) differ from what the API builds today; it builds the API, so it needs `PACKAGES_TOKEN`, and on a fresh checkout it installs `web/node_modules` itself. Each changed path picks its parts by the rules at the top of the script: `src/` the API and the contract, `web/`, `scripts/` and the manifest the front end, `openapi/` and the generated types the contract, documentation nothing. A path no rule knows runs every part, so a new folder is tested until it gets its rule; a product adds its own folders there.

`ci / ci` runs the same script. On a PR it runs the parts the PR affects, and a PR that changes only documentation runs no test, only the Markdown lint and the template manifest check. A push to `main`, the merge, runs everything, and a failure there opens the issue "main is failing: ci / ci".

The tests of each part:

| Tests | Where | What they check |
| --- | --- | --- |
| Module boundaries | `src/Tests/Architecture.Tests` | Modules use each other only through their Contracts and own their schemas ([modules.md](modules.md#the-products-own-modules)) |
| Unit tests | `src/Tests/Api.Tests` | Code without a database, such as the mapping of the platform's settings |
| Integration tests | `src/Tests/Integration.Tests` | The API's endpoints, after the real migrator, against a real Postgres 17: sign-in in single-tenant mode, the protected and the public endpoints. The tests start a throw-away container themselves, so Docker must run |
| Front end | `web/src/**/*.test.ts(x)`, with `pnpm --dir web test` | The type check, the linter, the template manifest check, the components and the English and Slovenian texts with Vitest, and the tests of the scripts |

### A change that needs the framework's pull request

Every `tl-framework` pull request that changes a package publishes a prerelease of all of them: the next MINOR after the newest release, then the pull request and the run, such as `0.7.0-pr.56.1` ([the framework's packages page](https://github.com/TrislabCompany/tl-framework/blob/main/docs/packages.md#3-using-the-packages-in-a-product), item 5). The framework's Renovate preset skips `-pr.` versions, so nothing here takes one by itself. When this repository needs the change, its pull request opens at the same time as the framework's:

1. **Pin the prerelease** that the framework run's summary names: `TrislabFrameworkVersion` in `src/Directory.Packages.props`, and `pnpm --dir web add @trislabcompany/framework-ui@<version> --save-exact`, which updates the lockfile.
2. **Say `Depends on TrislabCompany/tl-framework#<number>`** in the description. Each push to the framework pull request publishes a new run: pin the newest.
3. **Prefer the release when merging.** Once the framework pull request is merged and released, set both pins to the release in the same pull request and push. Until the first product built on the template goes to production (the platform's pre-release rule, ADR-023), a template pull request may merge while it pins the prerelease of a framework pull request that is already merged; a release that contains the change is still preferred when one exists. A prerelease of an unmerged framework pull request never merges.

### The images

`ci / ci` also builds the three images, scans them with Trivy and checks `platform.yaml`. To build one image yourself, as the pipeline does:

```sh
docker build -f src/Api/Dockerfile .
docker build -f src/Web/Dockerfile .
```

## 5. Vulnerable dependencies

Every restore audits every NuGet package, direct and transitive, against the known advisories (`NuGetAuditMode` `all` in `src/Directory.Build.props`). A finding stays a warning, so an advisory published today doesn't fail a PR that changes something else. The daily `audit` workflow checks the NuGet and pnpm packages, and fails on an advisory of moderate severity or higher. A failure opens the issue "main is failing: audit". Fix it in its own PR, or accept the advisory in `.audit-accepted` with a reason and an expiry date.
