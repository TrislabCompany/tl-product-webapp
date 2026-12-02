import { Toaster } from "@trislabcompany/framework-ui";
import { IdentityProvider } from "@trislabcompany/module-identity";
import type { ReactNode } from "react";
import { api } from "../../lib/api";
import { STAFF_PATH, useProviderName } from "./identity";

/**
 * Wraps the module's pages once: the API client, where they are mounted, the sign-in page and the providers the
 * BFF offers, and the toasts they show. The class `kit` keeps the app's own styles off the pages, which are built
 * with Tailwind and framework-ui's kit (styles.css).
 */
export function IdentityPages({ ssoProviders, children }: { ssoProviders: readonly string[]; children: ReactNode }) {
  const providerName = useProviderName();

  return (
    <div className="kit">
      <IdentityProvider
        client={api}
        basePath={STAFF_PATH}
        signInPath={STAFF_PATH}
        ssoProviders={ssoProviders.map((name) => ({ name, label: providerName(name) }))}
      >
        {children}
      </IdentityProvider>
      <Toaster />
    </div>
  );
}
