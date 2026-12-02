# The staff area

An optional `/admin` area for staff, in the same app and on the same hostname as the public part. Use it when an app has a public part with no sign-in, such as a wizard anyone may fill in, but also needs a few pages only staff may see: the list of submissions, a re-send button. An app with no public part signs every user in and needs no separate staff area. `init-product` keeps it only when the product asks for it (`--features staff-area`); in the starter it is built in and, at run time, off until it is switched on ([section 2](#2-turn-it-on)).

The staff area is protected by the app itself, through the framework's Identity module in single-tenant mode. There is no second hostname, no second app and no Cloudflare Access in front of production: signing in, not the hostname, protects the endpoints, so a routing mistake cannot expose them. In the sandbox, the platform's Zero Trust sign-in still sits in front of the whole hostname, as it does for every sandbox.

## 1. How it works

- **The API.** Every staff endpoint is under `/api/admin`, in one route group (`src/Api/Features/Staff/StaffEndpoints.cs`) that requires the permission `Permissions.Staff.Access`. A request with no sign-in answers 401, and a signed-in user without the permission answers 403. The group is added only when `StaffArea:Enabled` is `true`; otherwise `/api/admin` answers 404.
- **The permission and the role.** The product registers the permission at start-up (`StaffPermissions`). The built-in `Admin` role gets every non-root permission, so administrators are staff. The migrator also creates a custom role, `Staff` (`src/Migrator/StaffRoleSeeder.cs`), for people who work in the staff area and nothing else: it holds that permission and the permissions of what the staff pages show and do (`StaffRoleSeeder.Permissions`: the sample's items, and the invoice section's while the module is kept). An administrator puts a user in the role through the Identity module's API. The staff area has no screen for users or roles yet: user management in it comes with `module-identity`, in the next step of 38b.
- **The front end.** `/admin` is a route of `web/src/features/admin/`. It shows a sign-in form and calls `POST /api/v1/identity/token/issue` through the web app's BFF (no tenant header in single-tenant mode; should the server ask for a tenant choice, it picks the one tenant through `POST /api/v1/identity/token/select`); an account with an authenticator app gives its code. With single sign-on configured it also offers "Sign in with Microsoft" ([configuration.md](configuration.md#4-single-sign-on)). The BFF keeps the tokens and refreshes them; the browser holds only the session cookie, and "Sign out" revokes the session. The page shows the summary to a user with `Permissions.Staff.Access` and says so to anyone else. The public pages never call a staff endpoint. The route exists only when `PUBLIC_STAFF_AREA` is `true`.
- **The web app's test.** `WebAppTests` runs the web app in front of the API: the cookie and no token in the sign-in's answer, the staff summary with the cookie alone, 403 without `X-CSRF`, sign-out revoking the session, and the headers and files nginx used to serve.
- **The test.** `StaffAreaTests` lists every endpoint under `/api/admin` from the running app and fails when one allows anonymous access or lacks the permission, and calls each one without a token, with a user without the permission, and with a staff user.

## 2. Turn it on

| Setting | Where | Meaning |
| --- | --- | --- |
| `StaffArea__Enabled` | `apps[].env` of `api` | `true` maps `/api/admin`. Default `false` |
| `PUBLIC_STAFF_AREA` | `apps[].env` of `web` | `true` adds the `/admin` route to the front end. Default off |

Members of the staff are users of the app with the role `Staff` or `Admin`. The first administrator is seeded by the migrator ([configuration.md](configuration.md#2a-tenancy-mode)); it adds the others.

## 3. Add a staff page

1. Add the endpoint to `StaffEndpoints.cs`, inside the group: it inherits the permission. Never map a staff endpoint outside the group, and never add `.AllowAnonymous()` to it: the test fails.
2. Add the page under `web/src/features/admin/`, call it through `api.ts`, and give every text in both languages (`web/src/locales/en-US/admin.json` and `sl-SI/`).
3. Add an integration test that calls it as staff and as someone who is not.

## 4. What it does not do

- **Without the staff area, the items sample is read-only.** The items page shows its forms to a signed-in user with `Permissions.Items.Manage`; a product that removes the staff area and keeps the sample has no sign-in page, so it replaces the sample with its own features.
- **User, role and group screens.** The staff area is for the app's own pages; managing users is through the Identity API only, until `module-identity` adds its pages.
- **Replace the platform's sandbox sign-in.** Cloudflare Access stays in front of the sandbox hostnames only.
