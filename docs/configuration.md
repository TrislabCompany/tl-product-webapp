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
| `StaffArea__Enabled` | `api` | `apps[].env` of `api`: `true` maps the staff area under `/api/admin`; default `false` ([staff-area.md](staff-area.md)) | `true` <!-- feature:staff-area --> |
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
| `COMPOSE_PROFILES`, `WEB_PORT`, `POSTGRES_PORT`, `ASPIRE_PORT` | `docker compose` only | Never | The profile `own-db` and the product's port block ([local-ports.md](local-ports.md)) |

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

The values in the template (`app`, `Sample organisation`, `admin@trislab.com`) are placeholders: a product sets its own. They are checked when the app starts. In this mode there is no tenant catalog, sign-up, plan or quota, and sign-in takes no `tenant` header.

## 2b. The settings manifest

Every setting of a host is listed in its manifest: `src/Api/config-manifest.json` for the API (the migrator reads the same settings) and `src/Web/config-manifest.json` for the web app. An entry has its `key`, the `env` variable that sets it, its `type`, a `default`, whether it is `required` or a `secret`, who sets it (`setBy`: `platform`, `stamp` or `product`), the `environments` it applies to (`local`, `dev`, `test`, `prod`), and a `description`. A required setting or a secret has no default. A setting read outside an options class, such as a logging level, is `external`. The files allow comments: a line that ends with `// module:<name>` goes when `init-repo-setup` removes that module.

`src/Tests/Integration.Tests/ConfigManifestTests.cs` runs the framework's checks (`Trislab.Framework.Testing`):

| Check | What fails |
| --- | --- |
| `OptionsMatchManifest` | An option with no entry, or an entry no option has |
| `OptionsNotValidatedOnStart` | An options class that is not validated when the app starts |
| `MissingRequiredSettings` | A required setting that a stamp's variables do not give, in `dev`, `test` or `prod` |
| `DevelopmentValuesStayInDevelopment` | An `appsettings.<Environment>.json` for a deployed environment (only `Development` may exist), and a value in `appsettings.json` for a secret, a required setting, or one that differs from its manifest default |
| `DocsTableMatchesManifest` | A settings table below that differs from its manifest: edit the manifest, then run with `UPDATE_CONFIG_DOCS=1` |
| `SettingsHaveDescriptions` | A setting with no description |

Every options class is validated when the app starts, in every environment: a missing or wrong required value stops the app and names the key. The API needs `DATABASE_URL`, `JWT_SIGNING_KEY` and the web app's public address (`PLATFORM_PUBLIC_URLS`, or `FrontendOptions__DefaultOrigin`); the web app needs its API's address (`API_UPSTREAM`, or the stamp). The migrator builds no links, so it sets `EnableFrontendOrigins = false` and needs no address.

There is no `appsettings.Production.json`. A default is written once in `appsettings.json`, a local-only value in `appsettings.Development.json`, and every other value comes from the stamp's variables. In a stamp (`PLATFORM_STAMP` is set) the console writes JSON lines; a local run keeps the readable console.

### The API's settings

Generated from `src/Api/config-manifest.json`; never edit it by hand. Change the manifest, then run `UPDATE_CONFIG_DOCS=1 dotnet test src/Tests/Integration.Tests --filter ConfigManifestTests` ([.claude/rules/configuration.md](../.claude/rules/configuration.md)). `ConfigManifestTests` fails when the table and the manifest differ.

<!-- config-manifest:start api -->
| Key | Variable | Type | Default | Set by | Environments | Description |
| --- | --- | --- | --- | --- | --- | --- |
| `TenancyOptions:Mode` | `TenancyOptions__Mode` | string | `SingleTenant` | product | local, dev, test, prod | Tenancy mode; a webapp is always SingleTenant. |
| `TenancyOptions:SingleTenant:Id` | `TenancyOptions__SingleTenant__Id` | string | `app` | product | local, dev, test, prod | The one tenant's id: 1 to 64 lower-case letters, digits or hyphens, not root. |
| `TenancyOptions:SingleTenant:Name` | `TenancyOptions__SingleTenant__Name` | string | `Sample organisation` | product | local, dev, test, prod | The organisation's name. |
| `TenancyOptions:SingleTenant:Country` | `TenancyOptions__SingleTenant__Country` | string | `SI` | product | local, dev, test, prod | ISO 3166-1 alpha-2 country code; selects the country rule pack. |
| `TenancyOptions:SingleTenant:AdminEmail` | `TenancyOptions__SingleTenant__AdminEmail` | string | `admin@trislab.com` | product | local, dev, test, prod | E-mail of the first administrator, seeded by the migrator. |
| `OpenTelemetryOptions:Enabled` | `OpenTelemetryOptions__Enabled` | bool | `true` | product | local, dev, test, prod | Master switch for traces and metrics of the API. |
| `OpenTelemetryOptions:Tracing:Enabled` | `OpenTelemetryOptions__Tracing__Enabled` | bool | `true` | product | local, dev, test, prod | Traces of HTTP requests, the database and outgoing calls. |
| `OpenTelemetryOptions:Metrics:Enabled` | `OpenTelemetryOptions__Metrics__Enabled` | bool | `true` | product | local, dev, test, prod | Metrics of the HTTP server, the runtime and the modules. |
| `OpenTelemetryOptions:Metrics:MeterNames` | `OpenTelemetryOptions__Metrics__MeterNames` | string[] | - | product | local, dev, test, prod | Extra meters to export, besides the framework's and the modules'. |
| `OpenTelemetryOptions:Exporter:Otlp:Enabled` | `OpenTelemetryOptions__Exporter__Otlp__Enabled` | bool | `false` | product | local, dev, test, prod | Export by OTLP; OTEL_EXPORTER_OTLP_ENDPOINT turns it on without this. |
| `OpenTelemetryOptions:Exporter:Otlp:Endpoint` | `OpenTelemetryOptions__Exporter__Otlp__Endpoint` | url | `http://localhost:4317` | product | local, dev, test, prod | OTLP endpoint, when OTEL_EXPORTER_OTLP_ENDPOINT is not set. |
| `OpenTelemetryOptions:Exporter:Otlp:Protocol` | `OpenTelemetryOptions__Exporter__Otlp__Protocol` | string | `grpc` | product | local, dev, test, prod | OTLP protocol, grpc or http/protobuf. |
| `OpenTelemetryOptions:Jobs:Enabled` | `OpenTelemetryOptions__Jobs__Enabled` | bool | `true` | product | local, dev, test, prod | Spans of background jobs. |
| `OpenTelemetryOptions:Mediator:Enabled` | `OpenTelemetryOptions__Mediator__Enabled` | bool | `true` | product | local, dev, test, prod | Spans of Mediator commands, queries and events. |
| `OpenTelemetryOptions:Http:Histograms:Enabled` | `OpenTelemetryOptions__Http__Histograms__Enabled` | bool | `true` | product | local, dev, test, prod | Custom buckets for the HTTP server duration. |
| `OpenTelemetryOptions:Http:Histograms:BucketBoundaries` | `OpenTelemetryOptions__Http__Histograms__BucketBoundaries` | double[] | - | product | local, dev, test, prod | Bucket boundaries in seconds; the framework's default when empty. |
| `OpenTelemetryOptions:Data:FilterEfStatements` | `OpenTelemetryOptions__Data__FilterEfStatements` | bool | `true` | product | local, dev, test, prod | Hides the SQL text of EF Core commands in spans. |
| `OpenTelemetryOptions:Data:FilterRedisCommands` | `OpenTelemetryOptions__Data__FilterRedisCommands` | bool | `true` | product | local, dev, test, prod | Hides Redis command text in spans. |
| `DatabaseOptions:Provider` | `DatabaseOptions__Provider` | string | `POSTGRESQL` | platform | local, dev, test, prod | Database provider for the framework's modules; always POSTGRESQL. |
| `DatabaseOptions:ConnectionString` | `DATABASE_URL` | string (secret) | required | platform | local, dev, test, prod | Npgsql connection string for the framework's modules; DATABASE_URL sets it. |
| `RateLimitingOptions:Enabled` | `RateLimitingOptions__Enabled` | bool | `true` | product | local, dev, test, prod | Master switch for rate limiting; never turn it off. |
| `RateLimitingOptions:Tenant:PermitLimit` | `RateLimitingOptions__Tenant__PermitLimit` | int | `1000` | product | local, dev, test, prod | Rate limit per tenant: requests allowed. |
| `RateLimitingOptions:Tenant:WindowSeconds` | `RateLimitingOptions__Tenant__WindowSeconds` | int | `60` | product | local, dev, test, prod | Rate limit per tenant: length of the window in seconds. |
| `RateLimitingOptions:Tenant:QueueLimit` | `RateLimitingOptions__Tenant__QueueLimit` | int | `0` | product | local, dev, test, prod | Rate limit per tenant: requests queued over the limit (0: rejected at once). |
| `RateLimitingOptions:User:PermitLimit` | `RateLimitingOptions__User__PermitLimit` | int | `200` | product | local, dev, test, prod | Rate limit per signed-in user: requests allowed. |
| `RateLimitingOptions:User:WindowSeconds` | `RateLimitingOptions__User__WindowSeconds` | int | `60` | product | local, dev, test, prod | Rate limit per signed-in user: length of the window in seconds. |
| `RateLimitingOptions:User:QueueLimit` | `RateLimitingOptions__User__QueueLimit` | int | `0` | product | local, dev, test, prod | Rate limit per signed-in user: requests queued over the limit (0: rejected at once). |
| `RateLimitingOptions:Ip:PermitLimit` | `RateLimitingOptions__Ip__PermitLimit` | int | `300` | product | local, dev, test, prod | Rate limit per client address: requests allowed. |
| `RateLimitingOptions:Ip:WindowSeconds` | `RateLimitingOptions__Ip__WindowSeconds` | int | `60` | product | local, dev, test, prod | Rate limit per client address: length of the window in seconds. |
| `RateLimitingOptions:Ip:QueueLimit` | `RateLimitingOptions__Ip__QueueLimit` | int | `0` | product | local, dev, test, prod | Rate limit per client address: requests queued over the limit (0: rejected at once). |
| `RateLimitingOptions:Auth:PermitLimit` | `RateLimitingOptions__Auth__PermitLimit` | int | `10` | product | local, dev, test, prod | Rate limit per address on the sign-in endpoints: requests allowed. |
| `RateLimitingOptions:Auth:WindowSeconds` | `RateLimitingOptions__Auth__WindowSeconds` | int | `60` | product | local, dev, test, prod | Rate limit per address on the sign-in endpoints: length of the window in seconds. |
| `RateLimitingOptions:Auth:QueueLimit` | `RateLimitingOptions__Auth__QueueLimit` | int | `0` | product | local, dev, test, prod | Rate limit per address on the sign-in endpoints: requests queued over the limit (0: rejected at once). |
| `HangfireOptions:UserName` | `HangfireOptions__UserName` | string | `admin` | product | local, dev, test, prod | User name of the jobs dashboard. |
| `HangfireOptions:Password` | `HANGFIRE_PASSWORD` | string (secret) | - | stamp | local, dev, test, prod | Password of the jobs dashboard; without it there is no dashboard and the jobs still run. |
| `HangfireOptions:Route` | `HangfireOptions__Route` | string | `/jobs` | product | local, dev, test, prod | Path of the jobs dashboard. |
| `MailOptions:UseSendGrid` | `MailOptions__UseSendGrid` | bool | `false` | product | local, dev, test, prod | Send through SendGrid instead of SMTP. |
| `MailOptions:From` | `MAIL_FROM` | string | `no-reply@example.com` | stamp | local, dev, test, prod | Sender address of the e-mails; on the verified sender domain. |
| `MailOptions:DisplayName` | `MailOptions__DisplayName` | string | `App` | product | local, dev, test, prod | Sender name shown in the e-mails. |
| `MailOptions:Smtp:Host` | `SMTP_HOST` | string | - | stamp | local, dev, test, prod | SMTP server; smtp.azurecomm.net for Azure Communication Services. |
| `MailOptions:Smtp:Port` | `MailOptions__Smtp__Port` | string | - | product | local, dev, test, prod | SMTP port; 587 for STARTTLS. |
| `MailOptions:Smtp:UserName` | `SMTP_USERNAME` | string | - | stamp | local, dev, test, prod | SMTP user name; SMTP_USERNAME sets it. |
| `MailOptions:Smtp:Password` | `SMTP_PASSWORD` | string (secret) | - | stamp | local, dev, test, prod | SMTP password; SMTP_PASSWORD sets it. Without it mail is off and each mail is logged. |
| `MailOptions:Smtp:Security` | `MailOptions__Smtp__Security` | string | `StartTls` | product | local, dev, test, prod | SMTP transport security, such as StartTls. |
| `MailOptions:SendGrid:ApiKey` | `MailOptions__SendGrid__ApiKey` | string (secret) | - | product | local, dev, test, prod | SendGrid API key, when UseSendGrid is true. |
| `MailOptions:SendGrid:From` | `MailOptions__SendGrid__From` | string | `no-reply@example.com` | product | local, dev, test, prod | Sender address when sending through SendGrid. |
| `MailOptions:SendGrid:DisplayName` | `MailOptions__SendGrid__DisplayName` | string | `App` | product | local, dev, test, prod | Sender name when sending through SendGrid. |
| `CachingOptions:Redis` | `REDIS_URL` | string (secret) | - | stamp | local, dev, test, prod | Redis connection; REDIS_URL sets it. Unset: an in-memory cache in each replica. |
| `CachingOptions:KeyPrefix` | `CachingOptions__KeyPrefix` | string | - | product | local, dev, test, prod | Prefix of every cache key; keep it apart from the web app's when they share a Redis. |
| `CachingOptions:EnableSsl` | `CachingOptions__EnableSsl` | bool | - | product | local, dev, test, prod | Use TLS for the Redis connection. |
| `CachingOptions:DefaultExpiration` | `CachingOptions__DefaultExpiration` | timespan | `01:00:00` | product | local, dev, test, prod | How long an entry lives when the caller sets none. |
| `CachingOptions:DefaultLocalCacheExpiration` | `CachingOptions__DefaultLocalCacheExpiration` | timespan | `00:02:00` | product | local, dev, test, prod | How long an entry stays in the in-process layer in front of Redis. |
| `CachingOptions:MaximumKeyLength` | `CachingOptions__MaximumKeyLength` | int | `1024` | product | local, dev, test, prod | Longest cache key, in characters. |
| `CachingOptions:MaximumPayloadBytes` | `CachingOptions__MaximumPayloadBytes` | int | `1048576` | product | local, dev, test, prod | Largest cached value, in bytes. |
| `IdempotencyOptions:HeaderName` | `IdempotencyOptions__HeaderName` | string | `Idempotency-Key` | product | local, dev, test, prod | Request header that carries the idempotency key of a write. |
| `IdempotencyOptions:DefaultTtl` | `IdempotencyOptions__DefaultTtl` | timespan | `24:00:00` | product | local, dev, test, prod | How long a stored response is replayed for the same key. |
| `IdempotencyOptions:ReservationTtl` | `IdempotencyOptions__ReservationTtl` | timespan | `00:01:00` | product | local, dev, test, prod | How long a request in progress holds its key before another may take it. |
| `IdempotencyOptions:MaxKeyLength` | `IdempotencyOptions__MaxKeyLength` | int | `128` | product | local, dev, test, prod | Longest idempotency key, in characters. |
| `TurnstileOptions:SecretKey` | `TurnstileOptions__SecretKey` | string (secret) | - | product | local, dev, test, prod | Cloudflare Turnstile secret; unused by a webapp. |
| `TurnstileOptions:HeaderName` | `TurnstileOptions__HeaderName` | string | `X-Turnstile-Token` | product | local, dev, test, prod | Request header that carries the Turnstile token; unused by a webapp. |
| `TurnstileOptions:VerifyUrl` | `TurnstileOptions__VerifyUrl` | url | `https://challenges.cloudflare.com/turnstile/v0/siteverify` | product | local, dev, test, prod | Cloudflare's token verification address; unused by a webapp. |
| `TurnstileOptions:Timeout` | `TurnstileOptions__Timeout` | timespan | `00:00:10` | product | local, dev, test, prod | Time allowed for the verification call; unused by a webapp. |
| `QuotaOptions:Enabled` | `QuotaOptions__Enabled` | bool | `true` | product | local, dev, test, prod | Usage quotas; a webapp has none (single tenant). |
| `QuotaOptions:Redis` | `QuotaOptions__Redis` | string (secret) | - | product | local, dev, test, prod | Redis for quota counters; unused by a webapp. |
| `QuotaOptions:KeyPrefix` | `QuotaOptions__KeyPrefix` | string | - | product | local, dev, test, prod | Prefix of the quota keys; unused by a webapp. |
| `QuotaOptions:DefaultPlan` | `QuotaOptions__DefaultPlan` | string | `free` | product | local, dev, test, prod | Plan of a tenant with none; unused by a webapp. |
| `QuotaOptions:Plans` | `QuotaOptions__Plans` | object | - | product | local, dev, test, prod | Quota limits per plan; a webapp has no plans. |
| `QuotaOptions:ExemptRootTenant` | `QuotaOptions__ExemptRootTenant` | bool | `true` | product | local, dev, test, prod | The root tenant has no quota; unused by a webapp. |
| `OriginOptions:OriginUrl` | `OriginOptions__OriginUrl` | url | `http://localhost:20002` | product | local, dev, test, prod | The API's own public address, for absolute links it builds. |
| `SecurityHeadersOptions:Enabled` | `SecurityHeadersOptions__Enabled` | bool | `true` | product | local, dev, test, prod | Add the security headers to responses. |
| `SecurityHeadersOptions:ExcludedPaths` | `SecurityHeadersOptions__ExcludedPaths` | string[] | - | product | local, dev, test, prod | Paths that get no security headers; appsettings.json lists the API documentation, /scalar and /openapi. |
| `SecurityHeadersOptions:AllowInlineStyles` | `SecurityHeadersOptions__AllowInlineStyles` | bool | `true` | product | local, dev, test, prod | Allow inline styles in the content security policy. |
| `SecurityHeadersOptions:ScriptSources` | `SecurityHeadersOptions__ScriptSources` | string[] | - | product | local, dev, test, prod | Extra script sources in the content security policy. |
| `SecurityHeadersOptions:StyleSources` | `SecurityHeadersOptions__StyleSources` | string[] | - | product | local, dev, test, prod | Extra style sources in the content security policy. |
| `FrontendOptions:AllowedOrigins` | `FrontendOptions__AllowedOrigins` | string[] | - | product | local, dev, test, prod | Web origins the API trusts, besides the default one. |
| `FrontendOptions:DefaultOrigin` | `PLATFORM_PUBLIC_URLS` | url | required | stamp | local, dev, test, prod | The web app's public address, for the links in e-mails; required, an absolute https address. |
| `EventingOptions:Provider` | `EventingOptions__Provider` | string | `InMemory` | product | local, dev, test, prod | Where integration events travel: InMemory in one process. |
| `EventingOptions:OutboxBatchSize` | `EventingOptions__OutboxBatchSize` | int | `100` | product | local, dev, test, prod | Events the outbox dispatches in one round. |
| `EventingOptions:OutboxMaxRetries` | `EventingOptions__OutboxMaxRetries` | int | `5` | product | local, dev, test, prod | Attempts before an outbox event is parked as failed. |
| `EventingOptions:OutboxRetryBaseDelaySeconds` | `EventingOptions__OutboxRetryBaseDelaySeconds` | int | `30` | product | local, dev, test, prod | First delay before an outbox retry, in seconds; it grows with each attempt. |
| `EventingOptions:OutboxRetryMaxDelaySeconds` | `EventingOptions__OutboxRetryMaxDelaySeconds` | int | `3600` | product | local, dev, test, prod | Longest delay between outbox retries, in seconds. |
| `EventingOptions:OutboxClaimLeaseSeconds` | `EventingOptions__OutboxClaimLeaseSeconds` | int | `300` | product | local, dev, test, prod | How long a dispatcher holds its claim on an event, in seconds. |
| `EventingOptions:EnableInbox` | `EventingOptions__EnableInbox` | bool | `true` | product | local, dev, test, prod | Record handled events so a repeated one is skipped. |
| `EventingOptions:OutboxDispatchIntervalSeconds` | `EventingOptions__OutboxDispatchIntervalSeconds` | int | `10` | product | local, dev, test, prod | Seconds between outbox dispatch rounds. |
| `EventingOptions:UseHostedServiceDispatcher` | `EventingOptions__UseHostedServiceDispatcher` | bool | `true` | product | local, dev, test, prod | Dispatch the outbox from a hosted service in the API. |
| `PermissionSyncOptions:RemoveRevoked` | `PermissionSyncOptions__RemoveRevoked` | bool | `true` | product | local, dev, test, prod | Remove a permission from the database when the code no longer declares it. |
| `SsoOptions:Providers` | `SsoOptions__Providers` | object (secret) | - | stamp | local, dev, test, prod | Single sign-on providers the API trusts, each with its Authority and ClientId. |
| `SsoOptions:MaxTokenAge` | `SsoOptions__MaxTokenAge` | timespan | `00:10:00` | product | local, dev, test, prod | Oldest identity token from a provider the API accepts. |
| `Identity:Invitations:LifetimeHours` | `Identity__Invitations__LifetimeHours` | string | - | product | local, dev, test, prod | Hours an invitation stays valid. |
| `Identity:SelfRegistration:MinimumResponseTime` | `Identity__SelfRegistration__MinimumResponseTime` | string | - | product | local, dev, test, prod | Least time a self-registration takes to answer, so a response does not reveal whether an address exists. |
| `PasswordPolicy:PasswordHistoryCount` | `PasswordPolicy__PasswordHistoryCount` | int | `5` | product | local, dev, test, prod | Previous passwords a new one must differ from. |
| `PasswordPolicy:PasswordExpiryDays` | `PasswordPolicy__PasswordExpiryDays` | int | `90` | product | local, dev, test, prod | Days a password stays valid. |
| `PasswordPolicy:PasswordExpiryWarningDays` | `PasswordPolicy__PasswordExpiryWarningDays` | int | `14` | product | local, dev, test, prod | Days before expiry that the user is warned. |
| `PasswordPolicy:EnforcePasswordExpiry` | `PasswordPolicy__EnforcePasswordExpiry` | bool | `true` | product | local, dev, test, prod | Force a new password after PasswordExpiryDays. |
| `Billing:GracePeriodDays` | `Billing__GracePeriodDays` | int | `7` | product | local, dev, test, prod | Days after the tenant's valid-until date during which requests and sign-ins still work; unused by a webapp. |
| `TwoFactorOptions:Issuer` | `TwoFactorOptions__Issuer` | string | `Trislab` | product | local, dev, test, prod | Name an authenticator app shows for the account. |
| `JwtOptions:Issuer` | `JwtOptions__Issuer` | string | `tl.local` | product | local, dev, test, prod | The `iss` claim of the sign-in tokens. |
| `JwtOptions:Audience` | `JwtOptions__Audience` | string | `tl.clients` | product | local, dev, test, prod | The `aud` claim of the sign-in tokens. |
| `JwtOptions:SigningKey` | `JWT_SIGNING_KEY` | string (secret) | required | stamp | local, dev, test, prod | Key that signs the sign-in tokens; JWT_SIGNING_KEY sets it. Required in every environment. |
| `JwtOptions:Algorithm` | `JwtOptions__Algorithm` | string | `HS256` | product | local, dev, test, prod | Signing algorithm of the tokens. |
| `JwtOptions:KeyId` | `JwtOptions__KeyId` | string | - | product | local, dev, test, prod | Id of the signing key, written in the token header. |
| `JwtOptions:PreviousKeys` | `JwtOptions__PreviousKeys` | object[] (secret) | - | product | local, dev, test, prod | Retired signing keys still accepted, so a key can be rotated. |
| `JwtOptions:AccessTokenMinutes` | `JwtOptions__AccessTokenMinutes` | int | `45` | product | local, dev, test, prod | Minutes an access token lives. |
| `JwtOptions:RefreshTokenDays` | `JwtOptions__RefreshTokenDays` | int | `7` | product | local, dev, test, prod | Days a refresh token lives. |
| `Files:UploadUrlTtlMinutes` | `Files__UploadUrlTtlMinutes` | int | `15` | product | local, dev, test, prod | Minutes an upload link stays valid. |
| `Files:DownloadUrlTtlMinutes` | `Files__DownloadUrlTtlMinutes` | int | `60` | product | local, dev, test, prod | Minutes a download link stays valid. |
| `Files:OrphanRetentionMinutes` | `Files__OrphanRetentionMinutes` | int | `60` | product | local, dev, test, prod | Minutes an upload never confirmed is kept before cleanup. |
| `Files:SoftDeleteRetentionDays` | `Files__SoftDeleteRetentionDays` | int | `30` | product | local, dev, test, prod | Days a deleted file is kept before it is removed for good. |
| `Files:LegacyKeyMigrationBatchSize` | `Files__LegacyKeyMigrationBatchSize` | int | `100` | product | local, dev, test, prod | Files handled per round when old storage keys are migrated. |
| `Files:Categories` | `Files__Categories` | object | - | product | local, dev, test, prod | File categories, each with its allowed types and size limit. |
| `ConnectionStrings:Database` | `ConnectionStrings__Database` | string (secret) | - | platform | local, dev, test, prod | Npgsql connection string of the app's database; DATABASE_URL sets it. |
| `Platform:Environment` | `PLATFORM_ENVIRONMENT` | string | `local` | platform | local, dev, test, prod | The environment's name; PLATFORM_ENVIRONMENT sets it. |
| `Seed:DefaultAdminPassword` | `SEED_ADMIN_PASSWORD` | string (secret) | - | stamp | local, dev, test, prod | Password of the first administrator, seeded by the migrator; SEED_ADMIN_PASSWORD sets it. |
| `Seed:TestData` | `SEED_TEST_DATA` | bool | `false` | stamp | local, dev, test, prod | Seed test data; only in a sandbox or demo with no real data. |
| `StaffArea:Enabled` | `StaffArea__Enabled` | bool | `false` | product | local, dev, test, prod | Map the staff area under /api/admin. |
| `Storage:Provider` | `Storage__Provider` | string | `local` | product | local, dev, test, prod | Where files are stored: local on disk. |
| `PartiesOptions:MarketingFieldsEnabled` | `PartiesOptions__MarketingFieldsEnabled` | bool | `false` | product | local, dev, test, prod | Shows and accepts a party's source, legal-basis note and marketing status; the marketing endpoint answers 422 while off. |
| `PartiesOptions:AllowPersons` | `PartiesOptions__AllowPersons` | bool | `true` | product | local, dev, test, prod | Natural persons can be created as parties. |
| `PartiesOptions:AllowOrganizations` | `PartiesOptions__AllowOrganizations` | bool | `true` | product | local, dev, test, prod | Legal persons can be created as parties; at least one of the two must be true. |
| `AllowedHosts` | `AllowedHosts` | string | `*` | product | local, dev, test, prod | ASP.NET Core host filtering. |
| `CorsOptions:AllowAll` | `CorsOptions__AllowAll` | bool | `false` | product | local, dev, test, prod | Allow every origin; never in a deployed environment. |
| `CorsOptions:AllowedOrigins` | `CorsOptions__AllowedOrigins` | string[] | - | product | local, dev, test, prod | Origins allowed to call the API from a browser; the web app calls it through its BFF, so none. |
| `CorsOptions:AllowedHeaders` | `CorsOptions__AllowedHeaders` | string[] | - | product | local, dev, test, prod | Request headers a cross-origin call may send. |
| `CorsOptions:AllowedMethods` | `CorsOptions__AllowedMethods` | string[] | - | product | local, dev, test, prod | HTTP methods a cross-origin call may use. |
| `OpenApiOptions:Title` | `OpenApiOptions__Title` | string | `App API` | product | local, dev, test, prod | Title of the API document. |
| `OpenApiOptions:Version` | `OpenApiOptions__Version` | string | `v1` | product | local, dev, test, prod | Version of the API document. |
| `OpenApiOptions:Description` | `OpenApiOptions__Description` | string | `The API of the app, on the tl-framework packages.` | product | local, dev, test, prod | Description in the API document. |
| `TrustedProxyOptions:KnownProxies` | `TrustedProxyOptions__KnownProxies` | string[] | - | product | local, dev, test, prod | Addresses of proxies whose forwarded headers are trusted. |
| `TrustedProxyOptions:KnownNetworks` | `TrustedProxyOptions__KnownNetworks` | string[] | - | product | local, dev, test, prod | Networks whose forwarded headers are trusted, so limits and the audit see the visitor's address. |
| `TrustedProxyOptions:ForwardLimit` | `TrustedProxyOptions__ForwardLimit` | int | `3` | product | local, dev, test, prod | Proxy hops read from the forwarded headers. |
| `Logging:LogLevel:Default` | `Logging__LogLevel__Default` | string | `Information` | product | local, dev, test, prod | Minimum log level. |
| `Logging:LogLevel:Microsoft.AspNetCore` | `Logging__LogLevel__Microsoft.AspNetCore` | string | `Warning` | product | local, dev, test, prod | Log level of ASP.NET Core. |
| `Logging:LogLevel:Hangfire` | `Logging__LogLevel__Hangfire` | string | `Warning` | product | local, dev, test, prod | Log level of the jobs library. |
| `Logging:LogLevel:Microsoft.EntityFrameworkCore` | `Logging__LogLevel__Microsoft.EntityFrameworkCore` | string | `Warning` | product | local, dev, test, prod | Log level of EF Core. |
| `Serilog` | `Serilog` | object | - | product | local, dev, test, prod | Serilog configuration, read by the logging setup. |
<!-- config-manifest:end api -->

### The web app's settings

Generated from `src/Web/config-manifest.json` in the same way.

<!-- config-manifest:start web -->
| Key | Variable | Type | Default | Set by | Environments | Description |
| --- | --- | --- | --- | --- | --- | --- |
| `CachingOptions:Redis` | `REDIS_URL` | string (secret) | - | stamp | local, dev, test, prod | Redis for the BFF's sessions and key ring; REDIS_URL sets it. Unset: the web app's memory, one replica. |
| `CachingOptions:KeyPrefix` | `CachingOptions__KeyPrefix` | string | `web` | product | local, dev, test, prod | Prefix of every cache key; set it apart from the API's when they share a Redis. |
| `CachingOptions:EnableSsl` | `CachingOptions__EnableSsl` | bool | - | product | local, dev, test, prod | Use TLS for the Redis connection. |
| `CachingOptions:DefaultExpiration` | `CachingOptions__DefaultExpiration` | timespan | `01:00:00` | product | local, dev, test, prod | How long an entry lives when the caller sets none. |
| `CachingOptions:DefaultLocalCacheExpiration` | `CachingOptions__DefaultLocalCacheExpiration` | timespan | `00:02:00` | product | local, dev, test, prod | How long an entry stays in the in-process layer in front of Redis. |
| `CachingOptions:MaximumKeyLength` | `CachingOptions__MaximumKeyLength` | int | `1024` | product | local, dev, test, prod | Longest cache key, in characters. |
| `CachingOptions:MaximumPayloadBytes` | `CachingOptions__MaximumPayloadBytes` | int | `1048576` | product | local, dev, test, prod | Largest cached value, in bytes. |
| `Bff:ApiBaseAddress` | `API_UPSTREAM` | url | required | stamp | local, dev, test, prod | Address the BFF passes /api to; API_UPSTREAM sets it. Required. |
| `Bff:App` | `Bff__App` | string | - | product | local, dev, test, prod | Name of the app, used in the session cookie's key ring. |
| `Bff:CookieName` | `Bff__CookieName` | string | `__Host-bff` | product | local, dev, test, prod | Name of the session cookie. |
| `Bff:RefreshBeforeExpiry` | `Bff__RefreshBeforeExpiry` | timespan | `00:01:00` | product | local, dev, test, prod | Refresh the access token this long before it expires. |
| `Bff:TokenRoutes` | `Bff__TokenRoutes` | string[] | - | product | local, dev, test, prod | Extra routes that receive the access token. |
| `Bff:RefreshRoute` | `Bff__RefreshRoute` | string | `/api/v1/identity/token/refresh` | product | local, dev, test, prod | API route the BFF calls to refresh a token. |
| `Bff:RevokeSessionRoute` | `Bff__RevokeSessionRoute` | string | `/api/v1/identity/sessions/{0}` | product | local, dev, test, prod | API route the BFF calls to end a session; {0} is the session id. |
| `Bff:Sso` | `Bff__Sso` | object (secret) | - | stamp | local, dev, test, prod | Single sign-on providers of the BFF, each with Authority, ClientId and ClientSecret. |
| `Bff:SsoRoute` | `Bff__SsoRoute` | string | `/api/v1/identity/token/sso` | product | local, dev, test, prod | API route the BFF calls to exchange a provider's identity token. |
| `Bff:SsoLinkRoute` | `Bff__SsoLinkRoute` | string | `/api/v1/identity/sso-links` | product | local, dev, test, prod | API route the BFF calls to link a provider to an account. |
| `Bff:SsoErrorPath` | `Bff__SsoErrorPath` | string | `/admin` | product | local, dev, test, prod | Page the browser is sent to when single sign-on fails. |
| `Bff:ClientErrors` | `Bff__ClientErrors` | object | - | product | local, dev, test, prod | Limits of POST /bff/client-errors, the front end's error reports: MaxBodyBytes (8192), PerClientPerMinute (10), TotalPerMinute (300). |
| `OpenTelemetryOptions:Enabled` | `OpenTelemetryOptions__Enabled` | bool | `true` | product | local, dev, test, prod | Traces and metrics of the web app. |
| `OpenTelemetryOptions:Tracing:Enabled` | `OpenTelemetryOptions__Tracing__Enabled` | bool | `true` | product | local, dev, test, prod | Traces of the web app's HTTP server and its calls to the API. |
| `OpenTelemetryOptions:Metrics:Enabled` | `OpenTelemetryOptions__Metrics__Enabled` | bool | `true` | product | local, dev, test, prod | Metrics of the web app's HTTP server and its calls to the API. |
| `OpenTelemetryOptions:Metrics:MeterNames` | `OpenTelemetryOptions__Metrics__MeterNames` | string[] | - | product | local, dev, test, prod | Extra meters to export; the web app has no modules, so none. |
| `OpenTelemetryOptions:Exporter:Otlp:Enabled` | `OpenTelemetryOptions__Exporter__Otlp__Enabled` | bool | `false` | product | local, dev, test, prod | Export by OTLP; OTEL_EXPORTER_OTLP_ENDPOINT turns it on without this. |
| `OpenTelemetryOptions:Exporter:Otlp:Endpoint` | `OpenTelemetryOptions__Exporter__Otlp__Endpoint` | url | `http://localhost:4317` | product | local, dev, test, prod | OTLP endpoint, when OTEL_EXPORTER_OTLP_ENDPOINT is not set. |
| `OpenTelemetryOptions:Exporter:Otlp:Protocol` | `OpenTelemetryOptions__Exporter__Otlp__Protocol` | string | `grpc` | product | local, dev, test, prod | OTLP protocol, grpc or http/protobuf. |
| `OpenTelemetryOptions:Jobs:Enabled` | `OpenTelemetryOptions__Jobs__Enabled` | bool | `false` | product | local, dev, test, prod | Job spans; the web app has no jobs, so off. |
| `OpenTelemetryOptions:Mediator:Enabled` | `OpenTelemetryOptions__Mediator__Enabled` | bool | `false` | product | local, dev, test, prod | Mediator spans; the web app has no Mediator, so off. |
| `OpenTelemetryOptions:Http:Histograms:Enabled` | `OpenTelemetryOptions__Http__Histograms__Enabled` | bool | `true` | product | local, dev, test, prod | Custom buckets for the HTTP server duration. |
| `OpenTelemetryOptions:Http:Histograms:BucketBoundaries` | `OpenTelemetryOptions__Http__Histograms__BucketBoundaries` | double[] | - | product | local, dev, test, prod | Bucket boundaries in seconds; the framework's default when empty. |
| `OpenTelemetryOptions:Data:FilterEfStatements` | `OpenTelemetryOptions__Data__FilterEfStatements` | bool | `true` | product | local, dev, test, prod | No effect in the web app (no database). |
| `OpenTelemetryOptions:Data:FilterRedisCommands` | `OpenTelemetryOptions__Data__FilterRedisCommands` | bool | `true` | product | local, dev, test, prod | Hides Redis command text in spans (the BFF's session cache). |
| `Platform:Environment` | `PLATFORM_ENVIRONMENT` | string | `local` | platform | local, dev, test, prod | The environment's name; PLATFORM_ENVIRONMENT sets it. |
| `AllowedHosts` | `AllowedHosts` | string | `*` | product | local, dev, test, prod | ASP.NET Core host filtering. |
| `Logging:LogLevel:Default` | `Logging__LogLevel__Default` | string | `Information` | product | local, dev, test, prod | Minimum log level. |
| `Logging:LogLevel:Microsoft.AspNetCore` | `Logging__LogLevel__Microsoft.AspNetCore` | string | `Warning` | product | local, dev, test, prod | Log level of ASP.NET Core. |
| `Logging:LogLevel:Yarp` | `Logging__LogLevel__Yarp` | string | `Warning` | product | local, dev, test, prod | Log level of the reverse proxy. |
<!-- config-manifest:end web -->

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

The path is passed on unchanged, so the API serves its routes under `/api` (`src/Web/WebPlatformSettings.cs`). In `pnpm dev`, `web/vite.config.ts` proxies `/api`, `/bff` and `/config.json` to the web app, at `WEB_UPSTREAM` or `http://localhost:20004`.

## 5. Add a setting or a secret

Every new setting also gets an entry in the host's `config-manifest.json` ([section 2b](#2b-the-settings-manifest)) and, for an options class, validation at start; `ConfigManifestTests` fails without them. Then regenerate the settings tables of section 2b with `UPDATE_CONFIG_DOCS=1` (see there).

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
