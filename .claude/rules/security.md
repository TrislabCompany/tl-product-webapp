---
paths:
  - "src/Api/**"
  - "src/Migrator/**"
  - "web/src/features/admin/**"
  - "web/src/lib/**"
---

# Security

Checked by: `StaffAreaTests` for the staff group and the Staff role, `ApiTests` for the sample's public list, its permission and rate limiting, `WebAppTests` and `WebSettingsTests` for the web app and its BFF; the rest is review. This is the platform's security decision (ADR-015) as it applies to this app. Where a rule names a step, the target is written first and the sentence says what holds until then. A gap in security or identity is fixed with a test, never deferred as low risk.

## Authentication and authorization

- **Authentication** says who you are: e-mail and password with optional two-factor, or single sign-on with Entra ID (through the BFF, once configured). **Authorization** says what you may do, and is always a permission.
- A permission is declared in a module's `.Contracts` as `Permissions.{Resource}.{Action}` (with its basic or root flag) and registered at start-up, in the API and in the migrator. This app's own is `Permissions.Staff.Access` (`src/Api/Features/Staff/StaffPermissions.cs`).
- **Every endpoint calls `.RequirePermission(...)` or is explicitly anonymous (`.AllowAnonymous()`), with the reason in a comment and a test.** A sign-in alone is never enough for staff or admin data.
- **The server checks permissions from the database** (cached per user), never from claims in the token. A front end that hides a button still has the server check.
- A customer defines roles and groups, from the permissions the product has; only a module defines a permission. The built-in `Admin` role has every non-root permission.
- Every security change (sign-in events, role, group and permission changes, locks, invitations, keys) is audited ([logging.md](logging.md#audit-versus-log)).

## Staff in this app

- **Staff means the permission `Permissions.Staff.Access`.** Every staff endpoint is under `/api/admin`, in the one group of `src/Api/Features/Staff/StaffEndpoints.cs`, which requires it. Never map a staff endpoint outside the group, and never give one `.AllowAnonymous()`: `StaffAreaTests` calls each endpoint with no token, with a user without the permission, and with a staff user.
- The `Staff` role (`src/Migrator/StaffRoleSeeder.cs`) holds that permission and the permissions of what the staff area shows and does: the sample's `Permissions.Items.Manage` and the invoice section's. A section added to the staff area adds the permissions its page calls with to `StaffRoleSeeder.Permissions`, on its module's line, and its read paths to `StaffAreaTests`. User management (the identity pages under `/admin`) is not the role's: it stays with `Admin`, and each page is shown only with its own permission.
- "Product admin" is the root tenant's users, formerly "operator". This app has one tenant and no root tenant, so it has no product admin; the term matters when a rule is copied from the SaaS template. Where code still says `Operator`, write "product admin (`…Operator…` in code)".

## The token and the browser

- The access token carries only the user id, the tenant, the session, the security stamp and, while impersonating, the actor. Clients read the user and the permissions from `/identity/me` and `/identity/permissions` (framework-ui's `SessionProvider`).
- **No token in the browser.** The web app (`src/Web`) is the front end's backend-for-frontend (BFF): it signs in through the API, keeps the tokens in its session, refreshes them and revokes the session at sign-out; the browser holds only the cookie `__Host-bff` (httpOnly, Secure, SameSite=Strict). Every call goes through `web/src/lib/api.ts` (framework-ui's client: own origin, `X-CSRF` on unsafe calls); never call `fetch` on `/api` yourself, never store a token in the browser, and never log one. A file the browser opens (a PDF) is an `/api` address the BFF serves with the session.
- The web app keeps the security headers nginx sent (`StaticSite.cs`: the CSP, HSTS, `X-Frame-Options: DENY`, …). Its CSP's `form-action` lists the SSO providers' origins, because a posted form that leads to a provider is checked on the redirect too.
- SSO is OpenID Connect (authorization code with PKCE, between the BFF and the provider) with Entra ID, next to e-mail and password ([docs/configuration.md](../../docs/configuration.md#4-single-sign-on)). It never creates an account, and an account's authenticator code is still asked. Machine access is a service account with an API key: shown once, stored hashed, with an expiry, revocable and audited, exchanged for a short token.

## Known gaps

Write new code to the rules above; don't copy these.

- The BFF's sessions are in the web app's memory until the stamp has a cache, so `web` runs one replica and a new revision signs everyone out.
- Role, group and permission changes are not audited by the framework yet.

## Always

- Rate limiting is on (`RateLimitingOptions:Enabled` in `src/Api/appsettings.json`), in every environment: per tenant, user and address, and a stricter limit on sign-in. Never turn it off in a stamp; raise a limit instead. The integration tests raise only the sign-in and tenant limits, because the test server has no client address (`ApiFactory`); `ApiTests` checks it stays on. The limits are per client address only because `TrustedProxyOptions` trusts the private networks (the API is reachable only inside the stamp) and three proxy hops; never empty that list, or every visitor shares the proxy's address.

- The API is reached only through the front end's own origin; no CORS for other origins.
- No secrets in code, files, images or logs ([configuration.md](configuration.md)).
