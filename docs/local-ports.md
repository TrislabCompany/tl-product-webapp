# Local ports and a shared Postgres

How many products run on one machine at the same time, without a clash of ports, databases or volumes.

## 1. What each product has of its own

| What | Where it is set | Default value |
| --- | --- | --- |
| The compose project name, so its own containers and volumes | `name:` in `docker-compose.yml` | `tl-product-webapp` |
| The database `trislab_<slug>` | `POSTGRES_DB` and `DATABASE_URL` in `.env`, and `DATABASE_URL` in `src/Api/Properties/launchSettings.json` | `trislab_webapp` |
| A port block: every port it opens on your machine | `ports.json`, and the files in the table below | Block 0 |

A product gets all three from its id and port block when it is set up. Copy `.env.example` to `.env` again after it changes.

## 2. The ports

Block `n` owns the ports `20000 + 100n` to `20099 + 100n` on `127.0.0.1`, and each service has the same position in every block. `ports.json` at the repository root names this repository's block and ports. The templates have their own blocks; a product's hand-off plan names its block, from 2.

| Key in `ports.json` | Service | Port | Position | Set in |
| --- | --- | --- | --- | --- |
| `app` | The app, with Docker Compose | 20000 | 0 | `WEB_PORT` in `.env.example`; the defaults in `docker-compose.yml` |
| `aspire` | Aspire dashboard, with Docker Compose | 20015 | 15 | `ASPIRE_PORT` in `.env.example`; the default in `docker-compose.yml` |
| `postgres` | Postgres, with Docker Compose | 20022 | 22 | `POSTGRES_PORT` in `.env.example`; the default in `docker-compose.yml`; `DATABASE_URL` in `src/Api/Properties/launchSettings.json` |
| `api` | API, `dotnet run` | 20002 | 2 | `src/Api/Properties/launchSettings.json`; `API_UPSTREAM` in `src/Web/Properties/launchSettings.json`; `OriginOptions:OriginUrl` in `src/Api/appsettings.json` and `config-manifest.json` |
| `app_bff` | The web host (BFF), `dotnet run` | 20004 | 4 | `src/Web/Properties/launchSettings.json`; `web/vite.config.ts` reads `ports.json` |
| `app_dev` | Vite dev server, `pnpm dev` | 20006 | 6 | `web/vite.config.ts` reads `ports.json`; `FrontendOptions` in `src/Api/appsettings.Development.json` |
| `app_preview` | Built files, `pnpm preview` and browser tests | 20008 | 8 | `web/vite.config.ts` reads `ports.json` |
| `app_prototype` | The app's UI prototype, `npm run dev` in `clients/web-prototype` | 20026 | 26 | `clients/web-prototype` reads `ports.json`; the folder exists only while a prototype is built ([the tool's guide](https://github.com/TrislabCompany/tl-framework/blob/main/packages/framework-ui-prototype/README.md)) |

Ports inside containers don't change: the apps listen on 8080, Postgres on 5432. The Vite servers fail when their port is taken, they don't move to another one. Tests that start containers take random free ports. Two worktrees of one product share its block, so they can't run the app at the same time.

A change that adds or changes a port or a service updates `ports.json`, the configuration, `scripts/ports.mjs` and this table. `node --test scripts/ports.test.mjs`, part of `pnpm --dir web test` and of the precheck, fails when one disagrees, or when a file has a fixed port outside the block.

## 3. Its own Postgres or a shared one

`COMPOSE_PROFILES` in `.env` chooses:

| `COMPOSE_PROFILES` | Postgres | `DATABASE_URL` |
| --- | --- | --- |
| `own-db` (the default) | This product's own container, with its own volume, on `POSTGRES_PORT` | `postgresql://app:app@postgres:5432/trislab_<slug>` |
| Empty, or without `own-db` | One that already runs on your machine, shared by many products, on port 5432 | `postgresql://<user>:<password>@host.docker.internal:5432/trislab_<slug>` |

With a shared Postgres, the migrator creates the product's database when it is missing, through the server's `postgres` database, so the user in `DATABASE_URL` needs the right to create a database (`CREATEDB`). Each product keeps its own database, so products never see each other's data. In a stamp the platform creates the database, and the migrator never does.

## 4. Logs, traces and metrics: the Aspire dashboard

Add `dashboard` to the profiles in `.env` and send the telemetry to it:

```sh
COMPOSE_PROFILES=own-db,dashboard
OTEL_EXPORTER_OTLP_ENDPOINT=http://aspire-dashboard:18889
```

Then open `http://localhost:<ASPIRE_PORT>`. `api`, `web` and `migrator` send their logs, traces and metrics by OTLP (the front end's errors are among the logs of `web`; a request through the BFF is one trace across `web` and `api`); the modules' meters `Trislab.Modules.<Name>` are in the dashboard's metrics of `api`; the framework turns the export on when `OTEL_EXPORTER_OTLP_ENDPOINT` is set. The dashboard is bound to `127.0.0.1` and has no sign-in, so it is for your machine only. With `OTEL_EXPORTER_OTLP_ENDPOINT` empty nothing is exported, and the logs are in `docker compose logs`.
