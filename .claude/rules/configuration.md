---
paths:
  - "src/Api/**"
  - "src/Migrator/**"
  - "web/src/lib/**"
  - "src/Web/**"
  - "docs/configuration.md"
  - ".env.example"
  - "platform.yaml"
---

# Configuration and secrets

Checked by: `Api.Tests` for `PlatformConfiguration` and the web app's settings, and `Integration.Tests/ConfigManifestTests.cs` for the manifests (the framework's `Trislab.Framework.Testing` checks). This is the configuration decision of the Trislab platform (ADR-016). The settings, their keys and what happens when one is unset are in [docs/configuration.md](../../docs/configuration.md); the platform's names are read only in `src/Api/Platform/PlatformConfiguration.cs`, and in the web app in `src/Web/WebPlatformSettings.cs`.

## Add a setting or a secret

1. **Manifest first.** `src/Api/config-manifest.json` and `src/Web/config-manifest.json` list every setting of a host: key, environment variable, type, default, whether it is required and secret, who sets it (`platform`, `stamp` or `product`), in which environments (`local`, `dev`, `test`, `prod`), and a description. `ConfigManifestTests` fails on an options property with no entry, an entry with no property (a setting read outside an options class is marked `external`), an option not validated at start, a required value a stamp does not give, and a value in a committed file that the manifest forbids. Add the entry first, with a description of its own. The settings tables of `docs/configuration.md` are generated from the manifests: run `UPDATE_CONFIG_DOCS=1 dotnet test src/Tests/Integration.Tests --filter ConfigManifestTests` to rewrite them, never edit them by hand; the tests also fail on a setting with no description.
2. **Options class** for the section, bound from configuration, with validation that runs **at start in every environment**, not only in `Production` (the framework validates every options class on start). A missing required value stops the app and names the key. A host registers only the options it uses: the migrator sets `EnableFrontendOrigins = false`, so it needs no `FrontendOptions:DefaultOrigin`.
3. **Default** in `src/Api/appsettings.json`, once. There is no `appsettings.Production.json` or other per-environment file for a deployed environment; `ConfigManifestTests` fails on one. A required setting or a secret has no value in `appsettings.json`.
4. **Environment value** from the stamp: a plain `apps[].env` value or a Key Vault secret. The app never signs in to the Key Vault. A platform setting is mapped in `PlatformConfiguration.cs`; everything else reads configuration keys.
5. **Docs**: the platform's variables and the prose in `docs/configuration.md` (the settings tables are generated), and the name in `.env.example` for a local run.

## Names

- A platform setting is `UPPER_SNAKE` (`DATABASE_URL`, `PLATFORM_STAMP`, `SEED_ADMIN_PASSWORD`); a product setting is `Section__Key` (`StaffArea__Enabled`).
- Test data is switched on by `SEED_TEST_DATA` here; the SaaS template calls it `SEED_DEMO`, and step 38c gives both one name. Don't add a third.

## Secrets and values

- **No secret in a committed file**, except a local value in `appsettings.Development.json` or `.env.example` that is marked as local; `ConfigManifestTests` refuses such a value outside Development. In Azure a secret is a Key Vault reference through the app's managed identity. A new secret (an SSO client secret, an API-key pepper, a signing key) takes the same path. Never read `.env`.
- Environments differ only through environment variables set by the stamp. Never branch on the environment's name in code to pick a value.
- **Front-end runtime configuration is `PUBLIC_*` only**, answered at `/config.json` by the web app (`src/Web/StaticSite.cs`). A secret never gets that name, and the API's address is never in it.
