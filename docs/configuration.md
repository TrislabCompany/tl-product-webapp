# Configuration

The settings and secrets the app reads, and how to add one. The same image runs in every Environment; only these settings differ.

## 1. What the platform sets

The platform sets environment variables on each app. Locally, `.env` sets the same names for `docker compose` (copy it from `.env.example`).

| Setting | Apps | Set by | Locally |
| --- | --- | --- | --- |
| `PLATFORM_ENVIRONMENT` | `web`, `api`, `migrator` | The stamp: the Environment's name, such as `dev` | `local` |
| `PLATFORM_STAMP` | `web`, `api`, `migrator` | The stamp: its name, such as `shr-con-dev` | Not set |
| `PLATFORM_PUBLIC_URLS` | `web`, `api`, `migrator` | The stamp (aca-app v1.3.0 and later): each external app's public addresses as JSON, the primary first, such as `{"web":["https://dev-x.trislab.com"]}` | Not set |
| `DATABASE_URL` | `api`, `migrator` | The stamp's Postgres, as a URL such as `postgresql://user:password@host:5432/db?sslmode=require`, from the Key Vault | `postgresql://app:app@postgres:5432/trislab_webapp`, or a shared Postgres ([local-ports.md](local-ports.md)) |
| `JWT_SIGNING_KEY` | `api`, `migrator` | The secret `jwt-signing-key`: signs the sign-in tokens | A local key in `.env` |
| `SEED_ADMIN_PASSWORD` | `migrator` | The secret `seed-admin-password`: the first administrator's password | A local password in `.env` |
| `HANGFIRE_PASSWORD` | `api` | The secret `hangfire-password`; without it there is no jobs dashboard at `/jobs` and the jobs still run | Not set |
| `SEED_TEST_DATA` | `migrator` | `apps[].env` of `migrator`, only in a sandbox or demo with no real data | `true` |
| `SMTP_USERNAME`, `MAIL_FROM` | `api` | `apps[].env` of `api`: the ACS SMTP user name and the verified sender address ([section 6](#6-mail-through-azure-communication-services)) | Not set |
| `SMTP_PASSWORD` | `api` | The secret `smtp-password`: the password of the ACS Email resource | Not set |
| `SMTP_HOST` | `api` | Only to use another SMTP server than ACS | Not set |
| `REDIS_URL` | `api`, `migrator` | The stamp's `cache`, when it has one | Not set |
| `StaffArea__Enabled` | `api` | `apps[].env` of `api`: `true` maps the staff area under `/api/admin`; default `false` ([staff-area.md](staff-area.md)) | `true` |
| `TenancyOptions__SingleTenant__*` | `api`, `migrator` | `apps[].env`, the same values for both ([section 2a](#2a-tenancy-mode)) | `src/Api/appsettings.json` |
| `RateLimitingOptions__*` | `api` | `apps[].env` of `api`, only to raise a limit: on by default, per tenant (1000), user (200) and address (300) a minute, and 10 sign-ins a minute per address. Never `Enabled` false | `src/Api/appsettings.json` |
| `TrustedProxyOptions__*` | `api` | Not set: `appsettings.json` trusts the private networks and three hops (the web app's ingress, the web app, the API's ingress), so the limits and the audit see the visitor's address | `src/Api/appsettings.json` |
| `PUBLIC_*` | `web` | `apps[].env` of `web` in `stamp.yaml` | `PUBLIC_DEFAULT_LANGUAGE`, `PUBLIC_STAFF_AREA` |
| `API_UPSTREAM` | `web` | Never in a stamp | `http://api:8080`, in `docker-compose.yml` |
| `REDIS_URL` | `web` | The stamp's `cache`, when it has one: the BFF's sessions and key ring, shared by every replica. Set `CachingOptions__KeyPrefix` of `web` apart from the API's | Not set: in the web app's memory, one replica |
| `Bff__Sso__entra__Authority`, `Bff__Sso__entra__ClientId` | `web` | `apps[].env` of `web`: the Entra ID tenant's issuer, `https://login.microsoftonline.com/<tenant id>/v2.0`, and the app registration's client id ([section 4](#4-single-sign-on)) | Not set: no single sign-on |
| `Bff__Sso__entra__ClientSecret` | `web` | The secret `sso-entra-client-secret`: the app registration's client secret | Not set |
| `SsoOptions__Providers__entra__Authority`, `SsoOptions__Providers__entra__ClientId` | `api` | `apps[].env` of `api`: the same two values, which the API trusts | Not set |
| `OTEL_EXPORTER_OTLP_ENDPOINT` | `web`, `api`, `migrator` | Not set: traces and metrics are not exported (the stamp still collects the logs from the console) | Empty, or the Aspire dashboard ([local-ports.md](local-ports.md#4-logs-traces-and-metrics-the-aspire-dashboard)) |
| `COMPOSE_PROFILES`, `WEB_PORT`, `POSTGRES_PORT`, `ASPIRE_PORT` | `docker compose` only | Never | The profile `own-db` and port block 0 ([local-ports.md](local-ports.md)) |

The front end's errors (`POST /bff/client-errors`) are limited by `Bff__ClientErrors__MaxBodyBytes` (8192), `Bff__ClientErrors__PerClientPerMinute` (10) and `Bff__ClientErrors__TotalPerMinute` (300) of `web`; the defaults are the framework's, and the manifest lists them.

Secrets arrive as ordinary environment variables too: the platform reads them from the Key Vault. The app never signs in to the Key Vault, and no secret is ever in the repository, the image or `appsettings.json`.

## 2. How the API reads them

`src/Api/Platform/PlatformConfiguration.cs` is the one place that knows the platform's setting names. It turns them into configuration keys; everything else reads those keys, never an environment variable:

| Setting | Configuration key | When unset |
| --- | --- | --- |
| `DATABASE_URL` | `ConnectionStrings:Database`, read by the EF Core context in the API and the migrator | Neither starts: Postgres is required |
| `PLATFORM_ENVIRONMENT` | `Platform:Environment`, in the logs and in `GET /api/health/info` | `local` |
| `PLATFORM_PUBLIC_URLS` | `FrontendOptions:DefaultOrigin`: the `web` app's primary address, for the links in the e-mails. A `FrontendOptions__DefaultOrigin` set by hand wins | The API does not start: the origin is required, an absolute `https` address (`http` only for `localhost`) with no path |
| `DATABASE_URL` | Also `DatabaseOptions:ConnectionString`, which the framework's modules read | As above |
| `JWT_SIGNING_KEY` | `JwtOptions:SigningKey` | The API does not start, in any environment: it is required |
| `HANGFIRE_PASSWORD` | `HangfireOptions:Password` | No jobs dashboard |
| `SEED_ADMIN_PASSWORD` | `Seed:DefaultAdminPassword` | The migrator seeds no first administrator |
| `SEED_TEST_DATA` | `Seed:TestData` | No test data |
| `REDIS_URL` | `CachingOptions:Redis` | An in-memory cache in each replica |
| `SMTP_USERNAME`, `SMTP_PASSWORD`, `SMTP_HOST`, `MAIL_FROM` | `MailOptions:Smtp:UserName`, `…:Password`, `…:Host`, `MailOptions:From` | Mail is off: each mail is logged, not sent |

`DATABASE_URL` is a URL; the mapping turns it into an Npgsql connection string, with `sslmode` and `channel_binding` as Npgsql's `SSL Mode` and `Channel Binding`.

## 2a. Tenancy mode

A webapp has one tenant, fixed in configuration. `Program.cs` chooses single-tenant mode in code (`AddTrislabTenancy(t => t.UseSingleTenant())`), and the values come from the options `TenancyOptions:SingleTenant` in `src/Api/appsettings.json`, or the environment variables `TenancyOptions__SingleTenant__Id` and so on. Set the same values for `api` and `migrator`:

| Option | Values | Meaning |
| --- | --- | --- |
| `Id` | 1 to 64 lower-case letters, digits or hyphens; not `root` | The tenant id, stamped on every row and carried in the token's `tenant` claim |
| `Name` | Text | The organisation's name |
| `Country` | ISO 3166-1 alpha-2, such as `SI` | Selects the country rule pack |
| `AdminEmail` | An e-mail address | The first administrator, seeded by the migrator with `SEED_ADMIN_PASSWORD` |

The values in the template (`app`, `Sample organisation`, `admin@example.com`) are placeholders: a product sets its own. They are checked when the app starts. In this mode there is no tenant catalog, sign-up, plan or quota, and sign-in takes no `tenant` header.

## 2b. The settings manifest

Every setting of a host is listed in its manifest: `src/Api/config-manifest.json` for the API (the migrator reads the same settings) and `src/Web/config-manifest.json` for the web app. An entry has its `key`, the `env` variable that sets it, its `type`, a `default`, whether it is `required` or a `secret`, who sets it (`setBy`: `platform`, `stamp` or `product`), the `environments` it applies to (`local`, `dev`, `test`, `prod`), and a `description`. A required setting or a secret has no default. A setting read outside an options class, such as a logging level, is `external`. The files allow comments: a line that ends with `// module:<name>` goes when `init-product` removes that module.

`src/Tests/Integration.Tests/ConfigManifestTests.cs` runs the framework's checks (`Trislab.Framework.Testing`):

| Check | What fails |
| --- | --- |
| `OptionsMatchManifest` | An option with no entry, or an entry no option has |
| `OptionsNotValidatedOnStart` | An options class that is not validated when the app starts |
| `MissingRequiredSettings` | A required setting that a stamp's variables do not give, in `dev`, `test` or `prod` |
| `DevelopmentValuesStayInDevelopment` | An `appsettings.<Environment>.json` for a deployed environment (only `Development` may exist), and a value in `appsettings.json` for a secret, a required setting, or one that differs from its manifest default |

Every options class is validated when the app starts, in every environment: a missing or wrong required value stops the app and names the key. The API needs `DATABASE_URL`, `JWT_SIGNING_KEY` and the web app's public address (`PLATFORM_PUBLIC_URLS`, or `FrontendOptions__DefaultOrigin`); the web app needs its API's address (`API_UPSTREAM`, or the stamp). The migrator builds no links, so it sets `EnableFrontendOrigins = false` and needs no address.

There is no `appsettings.Production.json`. A default is written once in `appsettings.json`, a local-only value in `appsettings.Development.json`, and every other value comes from the stamp's variables. In a stamp (`PLATFORM_STAMP` is set) the console writes JSON lines; a local run keeps the readable console.

## 3. `/config.json`

The browser can't read environment variables, so the web app answers `/config.json` (`src/Web/StaticSite.cs`) with every `PLATFORM_*` setting and every setting whose name starts with `PUBLIC_`, and nothing else, plus `PUBLIC_SSO_PROVIDERS`, the names of the single sign-on providers its BFF offers:

```json
{"PLATFORM_ENVIRONMENT":"dev","PLATFORM_STAMP":"shr-con-dev","PUBLIC_DEFAULT_LANGUAGE":"sl-SI","PUBLIC_SSO_PROVIDERS":"entra"}
```

`web/src/main.tsx` loads it once, before the app renders; `web/src/lib/config.ts` reads it. `PUBLIC_DEFAULT_LANGUAGE` (`en-US` or `sl-SI`, empty for the browser's language) is the language the app opens in until a person chooses one. Anything in it is public: never give a secret a `PUBLIC_` name.

The API's address isn't in `/config.json`. The app always calls the API at the relative path `/api`.

## 4. Single sign-on

Staff sign in with Trislab's Entra ID (or the product's own) next to e-mail and password once both apps have its settings ([section 1](#1-what-the-platform-sets)). The provider is named `entra`; the staff sign-in shows "Sign in with Microsoft".

1. In the Entra admin center, register an app (single tenant) with the redirect URI `https://<the app's hostname>/bff/sso/entra/callback` (Web platform), and create a client secret. The ID token needs the `email` claim; add the optional claim `xms_edov` so the API knows the address is verified.
2. Put the client secret into the stamp's Key Vault as `sso-entra-client-secret`, and the authority and client id into `apps[].env` of `web` and `api` (`tl-cloud-infrastructure`).
3. A user signs in with the provider only when an account with that verified address already exists: single sign-on never creates an account. An account with an authenticator app still gives its code.

Without the settings there is no provider: `/config.json` lists none and the sign-in shows none. Locally, put the same names in a `docker-compose.override.yml` for `web` and `api`; an empty value counts as a provider with no settings and stops the app.

## 4a. The `/api` upstream

The web app's BFF passes `/api` to the API, at this address:

| When | Upstream |
| --- | --- |
| `API_UPSTREAM` is set, as `docker-compose.yml` sets it | `API_UPSTREAM`, such as `http://api:8080` |
| Otherwise, in a stamp | `http://ca-${PLATFORM_STAMP}-api`, the `api` app of the same stamp |
| Neither is set | The web app stops at start: `Bff:ApiBaseAddress` is required |

The path is passed on unchanged, so the API serves its routes under `/api` (`src/Web/WebPlatformSettings.cs`). In `pnpm dev`, `web/vite.config.ts` proxies `/api`, `/bff` and `/config.json` to the web app, at `WEB_UPSTREAM` or `http://localhost:5090`.

## 5. Add a setting or a secret

Every new setting also gets an entry in the host's `config-manifest.json` ([section 2b](#2b-the-settings-manifest)) and, for an options class, validation at start; `ConfigManifestTests` fails without them.

**A setting for the API**, such as `FEATURE_X`:

1. Add it to `apps[].env` of `api` in the stamp's `stamp.yaml`, in `tl-cloud-infrastructure` ([deployment.md](deployment.md)).
2. Add a mapping to `PlatformConfiguration.cs`, from `FEATURE_X` to a configuration key, and read that key, or options bound to it, where it is used.
3. Add it with a local value to `.env.example`, and to the `api` service in `docker-compose.yml`.

**A secret for the API**, such as a key for an outside service:

1. Add its name to `apps[].secrets` of `api` in `stamp.yaml`, such as `mail-api-key`. The app gets it as `MAIL_API_KEY`. An engineer sets the value in the Key Vault through PIM; the platform team tells you when.
2. Map `MAIL_API_KEY` in `PlatformConfiguration.cs`, as above. If the app can't work without it, throw there when it is unset, as for `DATABASE_URL`.
3. Add it to `.env.example` with a harmless local value, never the real one.

**A backing service**, such as a cache: the stamp adds it under `data`, and the app gets its setting, such as `REDIS_URL`. Map it in `PlatformConfiguration.cs` as above.

**A value for the browser:** name it `PUBLIC_…`, add it to `apps[].env` of `web` in `stamp.yaml` and to `.env.example`, and read it from the config in `web/src/lib/config.ts`. No change to the image is needed.

## 6. Mail through Azure Communication Services

The app sends e-mail through Azure Communication Services (ACS) Email in the EU, over SMTP, with the framework's Mailing sender. The platform gives each product an ACS Email resource with a verified sender domain; the stamp passes its SMTP credentials:

- `SMTP_USERNAME` and `MAIL_FROM` in `apps[].env` of `api`: the resource's SMTP user name, and an address on the verified sender domain, such as `DoNotReply@<domain>`;
- `SMTP_PASSWORD` as the secret `smtp-password`.

`appsettings.json` already points at ACS: host `smtp.azurecomm.net`, port 587, STARTTLS. Without `SMTP_PASSWORD`, mail is off and each mail is only logged, which is how Docker Compose runs. To test real sending locally, set the three settings as environment variables of your own run, never in a committed file. Password-reset, confirmation and invitation links (the staff area's `/accept-invitation`) are built from `FrontendOptions:DefaultOrigin`, the app's public address. In a stamp it comes from `PLATFORM_PUBLIC_URLS`; set `FrontendOptions__DefaultOrigin` only to use another address, or on a stamp older than aca-app v1.3.0. Without either, the API does not start and names the key.
