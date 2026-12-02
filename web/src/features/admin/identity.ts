import { useTranslation } from "react-i18next";

/** Where the staff area is, and so the user management's pages: /admin/users, /admin/security. */
export const STAFF_PATH = "/admin";

/** The texts of the providers' names; another provider shows its configured name. */
const PROVIDER_NAMES = { entra: "ssoProviderEntra", google: "ssoProviderGoogle" } as const;

/** A single sign-on provider's name as the buttons show it. */
export function useProviderName() {
  const { t } = useTranslation("admin");
  return (provider: string) => (provider in PROVIDER_NAMES ? t(PROVIDER_NAMES[provider as keyof typeof PROVIDER_NAMES]) : provider);
}
