// Calls the staff area of the API through the web app's BFF: the sign-in of the framework's Identity module, and the
// staff endpoints under /api/admin. The BFF keeps the tokens of the sign-in's answer in its session and gives the
// page the answer without them; single-tenant mode takes no `tenant` header.
import type { components } from "../../api/generated/schema";
import { api, appApi } from "../../lib/api";

/** From the API's OpenAPI document (src/api/generated/schema.d.ts, scripts/api-contract.mjs). */
export type StaffSummary = components["schemas"]["StaffSummary"];

/** The staff area's permission (src/Api/Features/Staff/StaffPermissions.cs); the API checks it on every staff call. */
export const STAFF_ACCESS = "Permissions.Staff.Access";

/** The answer of a sign-in after the BFF took its tokens: for an account in several tenants, the choice. */
interface SignInAnswer {
  tenantSelectionRequired?: boolean;
  selectionToken?: string | null;
  tenants?: { id: string; name: string; isDefault: boolean }[] | null;
}

/**
 * Signs in with e-mail and password, and the authenticator code when the account has one (the API answers
 * `Identity.TwoFactorRequired` without it). The BFF then holds the session; the page reads who signed in from it.
 */
export async function signIn(email: string, password: string, twoFactorCode?: string): Promise<void> {
  const answer = await api.post<SignInAnswer>("/identity/token/issue", { email, password, twoFactorCode });
  // Single-tenant mode has one tenant, so the server opens it. If it ever asks for a choice, the only membership the
  // account can have here is this app's tenant: choose it.
  if (answer?.tenantSelectionRequired && answer.selectionToken && answer.tenants?.length === 1) {
    await api.post("/identity/token/select", { selectionToken: answer.selectionToken, tenant: answer.tenants[0].id });
  }
}

export const getSummary = () => appApi.get<StaffSummary>("/admin/summary");
