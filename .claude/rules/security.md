---
paths:
  - "src/Api/**"
  - "src/Migrator/**"
  - "web/src/features/admin/**"
  - "web/src/lib/**"
---

# Security

Checked by: `StaffAreaTests` for the staff group; the rest is review only until step 38b adds a test for every rule. This is decision D-46 (tl-product-ideas) as it applies to this app. Where a rule names a step, the target is written first and the sentence says what holds until then. A gap in security or identity is fixed with a test, never deferred as low risk.

## Authentication and authorization

- **Authentication** says who you are (e-mail and password with optional two-factor today; SSO with Entra ID from step 38b). **Authorization** says what you may do, and is always a permission.
- A permission is declared in a module's `.Contracts` as `Permissions.{Resource}.{Action}` (with its basic or root flag) and registered at start-up, in the API and in the migrator. This app's own is `Permissions.Staff.Access` (`src/Api/Features/Staff/StaffPermissions.cs`).
- **Every endpoint calls `.RequirePermission(...)` or is explicitly anonymous (`.AllowAnonymous()`), with the reason in a comment and a test.** A sign-in alone is never enough for staff or admin data.
- **The server checks permissions from the database** (cached per user), never from claims in the token. A front end that hides a button still has the server check.
- A customer defines roles and groups, from the permissions the product has; only a module defines a permission. The built-in `Admin` role has every non-root permission.
- Every security change (sign-in events, role, group and permission changes, locks, invitations, keys) is audited ([logging.md](logging.md#audit-versus-log)).

## Staff in this app

- **Staff means the permission `Permissions.Staff.Access`.** Every staff endpoint is under `/api/admin`, in the one group of `src/Api/Features/Staff/StaffEndpoints.cs`, which requires it. Never map a staff endpoint outside the group, and never give one `.AllowAnonymous()`: `StaffAreaTests` calls each endpoint with no token, with a user without the permission, and with a staff user.
- The `Staff` role (`src/Migrator/StaffRoleSeeder.cs`) holds only that permission. A staff page that shows a module's data needs that module's permission too; the role does not have those yet (step 38b).
- "Product admin" is the root tenant's users, formerly "operator". This app has one tenant and no root tenant, so it has no product admin; the term matters when a rule is copied from the SaaS starter. Where code still says `Operator`, write "product admin (`…Operator…` in code)".

## The token and the browser

- **Target (step 38b):** the access token carries only the user id, the tenant, the session, the security stamp and, while impersonating, the actor. Roles, e-mail, name and phone leave it. Clients read roles and permissions from `/identity/me` and `/identity/permissions`, cached. A backend-for-frontend (BFF) holds the tokens, refreshes them and revokes the session on sign-out, and the browser holds only an httpOnly, Secure, SameSite=Strict cookie. **No token in browser storage.**
- **Until step 38b:** the token is the framework's large one, and the staff area keeps it in `sessionStorage`, with no refresh and no revoke on sign-out (`web/src/features/admin/session.ts`). Don't add a second place that stores a token, and never log one.
- SSO is OpenID Connect (authorization code with PKCE, through the BFF) with Entra ID, next to e-mail and password (step 38b). Machine access is a service account with an API key: shown once, stored hashed, with an expiry, revocable and audited, exchanged for a short token (step 38b).

## Known gaps (fixed in step 38b)

Write new code to the rules above; don't copy these.

- The Items sample's writes are anonymous (`src/Api/Features/Items/ItemEndpoints.cs`: the whole group says `.AllowAnonymous()`). A product replaces the sample or gives it a permission.
- Rate limiting is off (`RateLimitingOptions:Enabled` is `false` in `src/Api/appsettings.json`). The target is every endpoint rate limited.
- The `Staff` role lacks the permissions of the module sections it shows.
- The token is in `sessionStorage`, with no refresh (see above).
- There is no user management in the staff area until `module-identity` (step 38b).
- OpenAPI and its reference page are enabled in `appsettings.json` and off in `appsettings.Production.json`. The target is Development only, and a permission wherever it is on.
- Role, group and permission changes are not audited by the framework yet.

## Always

- The API is reached only through the front end's own origin; no CORS for other origins.
- No secrets in code, files, images or logs ([configuration.md](configuration.md)).
