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

Checked by: `Api.Tests` for `PlatformConfiguration`; the rest is review only until step 38c adds the manifest tests. This is decision D-47 (tl-product-ideas). The settings, their keys and what happens when one is unset are in [docs/configuration.md](../../docs/configuration.md); the platform's names are read only in `src/Api/Platform/PlatformConfiguration.cs`, and in the web app in `src/Web/WebPlatformSettings.cs`.

## Add a setting or a secret

1. **Manifest (step 38c).** The target is one settings manifest per app that lists each setting's name, type, default, whether it is required and secret, who sets it and in which environments, and from which `docs/configuration.md` is generated. Until step 38c, `docs/configuration.md` is the list: add the row there first.
2. **Options class** for the section, bound from configuration, with validation that runs **at start in every environment**, not only in `Production`. A missing required value stops the app and names the key. (Today the framework validates only in `Production`; step 38c fixes that. Write the validation anyway.) A host registers only the options it uses, so the migrator needs no placeholder for a setting it doesn't read.
3. **Default** in `src/Api/appsettings.json`, once. No copy of it in `appsettings.Production.json` or another per-environment file for a deployed environment.
4. **Environment value** from the stamp: a plain `apps[].env` value or a Key Vault secret. The app never signs in to the Key Vault. A platform setting is mapped in `PlatformConfiguration.cs`; everything else reads configuration keys.
5. **Docs** in `docs/configuration.md`, and the name in `.env.example` for a local run.

## Names

- A platform setting is `UPPER_SNAKE` (`DATABASE_URL`, `PLATFORM_STAMP`, `SEED_ADMIN_PASSWORD`); a product setting is `Section__Key` (`StaffArea__Enabled`).
- Test data is switched on by `SEED_TEST_DATA` here; the SaaS starter calls it `SEED_DEMO`, and step 38c gives both one name. Don't add a third.

## Secrets and values

- **No secret in a committed file**, except a local value in `appsettings.Development.json` or `.env.example` that is marked as local; step 38c adds a test that refuses such a value outside Development. In Azure a secret is a Key Vault reference through the app's managed identity. A new secret (an SSO client secret, an API-key pepper, a signing key) takes the same path. Never read `.env`.
- Environments differ only through environment variables set by the stamp. Never branch on the environment's name in code to pick a value.
- **Front-end runtime configuration is `PUBLIC_*` only**, answered at `/config.json` by the web app (`src/Web/StaticSite.cs`). A secret never gets that name, and the API's address is never in it.
