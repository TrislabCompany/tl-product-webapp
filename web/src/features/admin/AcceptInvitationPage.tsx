import { Suspense, type ComponentType } from "react";
import { useTranslation } from "react-i18next";
import { IdentityPages } from "./IdentityPages";

// The invitation link (/accept-invitation): the Identity module's e-mail points at the app's address with this path
// (FrontendOptions:DefaultOrigin). The invited person sets a password or signs in with single sign-on, and joins.
// It opens signed out, so it is outside the staff area's sign-in. The module's page comes in as `page`
// (web/src/staffPages.ts, passed by App.tsx).
export default function AcceptInvitationPage({
  page: Page,
  ssoProviders = [],
}: {
  page: ComponentType;
  ssoProviders?: readonly string[];
}) {
  const { t } = useTranslation("admin");

  return (
    <IdentityPages ssoProviders={ssoProviders}>
      <Suspense fallback={<p>{t("loading")}</p>}>
        <Page />
      </Suspense>
    </IdentityPages>
  );
}
