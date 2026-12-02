// The browser's only way to the API: framework-ui's client, through the web app's BFF on the page's own origin. The
// BFF holds the session's tokens and adds them; the browser holds only the session cookie, and every unsafe call
// carries the X-CSRF header the BFF requires (.claude/rules/security.md). Never call fetch on /api yourself.
import { createApiClient } from "@trislabcompany/framework-ui";

/** The framework's modules, under /api/v1: Identity (the session, sign-in), InvoiceDocuments and the others. */
export const api = createApiClient();

/** The app's own routes, under /api: the sample's items and the staff area. */
export const appApi = createApiClient({ baseUrl: "/api" });
