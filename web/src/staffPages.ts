// The framework's user management in the staff area: the pages of @trislabcompany/module-identity, mounted under
// /admin (docs/staff-area.md). The staff area and the module never import each other; this file joins them, and
// App.tsx passes the list to the staff page. A page's code and its texts load together, when it first opens.
//
// The pages call the API through the web app's BFF with the app's client, never hold a token, and hide what the
// user's permissions don't allow; the API checks every call again. init-product removes this file with the staff
// area (scripts/init/choices.json).
import { IDENTITY_ROUTES, type IdentityRoute, type IdentityRouteId } from "@trislabcompany/module-identity";
import { PARTIES_ROUTES } from "@trislabcompany/module-parties"; // module:parties
import { lazy } from "react";
import type { StaffMenuText, StaffPage } from "./features/admin/AdminPage";
import { partiesPage } from "./features/parties/partiesPage"; // module:parties
import { loadNamespaces } from "./i18n";

/** The module's pages the staff area offers, in the menu's order. A page of a module the product removed goes with its line. */
const OFFERED: readonly IdentityRouteId[] = [
  "users",
  "user",
  "roles",
  "role",
  "groups",
  "group",
  "sessions",
  "audits", // module:auditing
  "signInPolicy",
  "security",
];

/** The staff menu's text of each page it lists; the detail pages open from their lists. */
const MENU_TEXTS: Partial<Record<IdentityRouteId, StaffMenuText>> = {
  users: "menuUsers",
  roles: "menuRoles",
  groups: "menuGroups",
  sessions: "menuSessions",
  audits: "menuAudits",
  signInPolicy: "menuSignInPolicy",
  security: "menuSecurity",
};

const route = (id: IdentityRouteId) => IDENTITY_ROUTES.find((r) => r.id === id)!;

const lazyPage = (r: IdentityRoute) => lazy(() => Promise.all([r.load(), loadNamespaces(r.namespaces)]).then(([page]) => page));

const identityPages: StaffPage[] = OFFERED.map(route).map((r) => ({
  id: r.id,
  path: r.path,
  permission: r.permission,
  menu: MENU_TEXTS[r.id],
  Page: lazyPage(r),
}));

/** The Parties module's pages (the list at /admin/parties, a party at /admin/parties/:partyId); the list is in the menu. */ // module:parties
const parties: StaffPage[] = PARTIES_ROUTES.map((r) => ({ // module:parties
  id: `parties-${r.id}`, // module:parties
  path: `parties${r.path && `/${r.path}`}`, // module:parties
  permission: r.permission, // module:parties
  menu: r.id === "parties" ? "menuParties" : undefined, // module:parties
  Page: partiesPage(r), // module:parties
})); // module:parties

export const staffPages: StaffPage[] = [
  ...identityPages,
  ...parties, // module:parties
];

/** The invitation link's page (/accept-invitation): it opens signed out, outside the staff area's sign-in. */
export const acceptInvitationPage = lazyPage(route("acceptInvitation"));
