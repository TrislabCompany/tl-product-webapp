import { LanguageSwitch } from "@trislabcompany/framework-ui";
import { lazy, Suspense } from "react"; // feature:staff-area
import { useTranslation } from "react-i18next";
import { Link, Route, Routes } from "react-router";
import ItemsPage from "./features/items/ItemsPage";
import { changeLanguage } from "./i18n";
import { loadNamespaces } from "./i18n"; // feature:staff-area
import type { AppConfig } from "./lib/config";
import { acceptInvitationPage, staffPages } from "./staffPages"; // feature:staff-area
import { staffSections } from "./staffSections"; // feature:staff-area

// The staff area is a page few users open: its code and its texts load together, when it opens.
const AdminPage = lazy(() => Promise.all([import("./features/admin/AdminPage"), loadNamespaces(["admin"])]).then(([page]) => page)); // feature:staff-area
const AcceptInvitationPage = lazy(() => Promise.all([import("./features/admin/AcceptInvitationPage"), loadNamespaces(["admin"])]).then(([page]) => page)); // feature:staff-area

export default function App({ config }: { config: AppConfig }) {
  const { t } = useTranslation();

  return (
    <>
      <header>
        <Link to="/" className="brand">
          {t("brand")}
        </Link>
        <span className="header-end">
          <LanguageSwitch changeLanguage={changeLanguage} />
          <span className="environment">{config.PLATFORM_ENVIRONMENT ?? "local"}</span>
        </span>
      </header>
      <main>
        <Routes>
          <Route path="/" element={<ItemsPage />} />
          {config.PUBLIC_STAFF_AREA === "true" && <Route path="/admin/*" element={<Suspense fallback={null}><AdminPage sections={staffSections} pages={staffPages} ssoProviders={ssoProviders(config)} /></Suspense>} />} {/* feature:staff-area */}
          {config.PUBLIC_STAFF_AREA === "true" && <Route path="/accept-invitation" element={<Suspense fallback={null}><AcceptInvitationPage page={acceptInvitationPage} ssoProviders={ssoProviders(config)} /></Suspense>} />} {/* feature:staff-area */}
          <Route path="*" element={<NotFound />} />
        </Routes>
      </main>
    </>
  );
}

/** The single sign-on providers the web app's BFF offers, by name: PUBLIC_SSO_PROVIDERS, which it writes itself. */
function ssoProviders(config: AppConfig): string[] { // feature:staff-area
  return (config.PUBLIC_SSO_PROVIDERS ?? "").split(",").filter(Boolean); // feature:staff-area
} // feature:staff-area

function NotFound() {
  const { t } = useTranslation();

  return (
    <>
      <h1>{t("notFound")}</h1>
      <p>
        <Link to="/">{t("backToItems")}</Link>
      </p>
    </>
  );
}
