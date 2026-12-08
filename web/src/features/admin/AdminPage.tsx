import {
  ApiError,
  asApiError,
  readSsoError,
  ssoLoginUrl,
  submitSsoTwoFactor,
  useSession,
} from "@trislabcompany/framework-ui";
import { Suspense, useEffect, useState, type ComponentType, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { NavLink, Outlet, Route, Routes, useLocation } from "react-router";
import { getSummary, signIn, STAFF_ACCESS, type StaffSummary } from "./api";
import { STAFF_PATH, useProviderName } from "./identity";
import { IdentityPages } from "./IdentityPages";

// The staff area at /admin: a sign-in, then what only staff may see. The sign-in goes through the web app's BFF, which
// keeps the tokens; the browser holds only its session cookie (docs/staff-area.md). The API refuses every staff
// request without the staff permission, so this page only shows what the API allows. Replace the summary with the
// product's own staff pages.
//
// Below the sign-in, the staff area has a menu: the summary, and the framework's user management, which comes in as
// `pages` (web/src/staffPages.ts), each page shown to a user with its permission.
//
// What the framework's modules add below the summary comes in as `sections` (web/src/staffSections.ts, passed by
// App.tsx), so the staff area never imports another feature.

/** A section a module adds to the staff area, shown once the summary has loaded. */
export type StaffSection = ComponentType;

/** The staff menu's texts of the pages a module adds. */
export type StaffMenuText =
  | "menuUsers"
  | "menuRoles"
  | "menuGroups"
  | "menuSessions"
  | "menuAudits"
  | "menuParties" // module:parties
  | "menuSignInPolicy"
  | "menuSecurity";

/** A page a module adds to the staff area, at /admin/<path>; the menu lists it when it has a text. */
export interface StaffPage {
  id: string;
  path: string;
  /** None: any signed-in user (the account's own security). */
  permission?: string;
  menu?: StaffMenuText;
  Page: ComponentType;
}

export default function AdminPage({
  sections = [],
  pages = [],
  ssoProviders = [],
}: {
  sections?: readonly StaffSection[];
  /** The user management's pages (web/src/staffPages.ts). */
  pages?: readonly StaffPage[];
  /** The single sign-on providers the BFF offers (PUBLIC_SSO_PROVIDERS of /config.json), by name. */
  ssoProviders?: readonly string[];
}) {
  const { t } = useTranslation("admin");
  const session = useSession();

  return (
    <>
      <h1>{t("title")}</h1>
      {session.status === "loading" && <p>{t("loading")}</p>}
      {session.status === "error" && <p role="alert">{t("unavailable")}</p>}
      {session.status === "signedOut" && <SignIn ssoProviders={ssoProviders} onSignedIn={session.refresh} />}
      {session.status === "pending" && <SsoTwoFactor onSignedIn={session.refresh} />}
      {session.status === "signedIn" && <StaffArea sections={sections} pages={pages} ssoProviders={ssoProviders} />}
    </>
  );
}

/** What a signed-in user sees: the menu of the pages their permissions open, and the page of the address. */
function StaffArea({
  sections,
  pages,
  ssoProviders,
}: {
  sections: readonly StaffSection[];
  pages: readonly StaffPage[];
  ssoProviders: readonly string[];
}) {
  const { t } = useTranslation("admin");
  const { can, signOut } = useSession();
  const staff = can(STAFF_ACCESS);

  return (
    <>
      <nav aria-label={t("menu")} className="staff-menu">
        {staff && (
          <NavLink to={STAFF_PATH} end>
            {t("menuSummary")}
          </NavLink>
        )}
        {pages.filter((page) => page.menu && (!page.permission || can(page.permission))).map((page) => (
          <NavLink key={page.id} to={`${STAFF_PATH}/${page.path}`}>
            {t(page.menu!)}
          </NavLink>
        ))}
        <button type="button" onClick={() => void signOut()}>
          {t("signOut")}
        </button>
      </nav>
      <Routes>
        <Route index element={staff ? <Summary sections={sections} /> : <p role="alert">{t("forbidden")}</p>} />
        <Route
          element={
            <IdentityPages ssoProviders={ssoProviders}>
              <Suspense fallback={<p>{t("loading")}</p>}>
                <Outlet />
              </Suspense>
            </IdentityPages>
          }
        >
          {pages.map(({ id, path, permission, Page }) => (
            <Route
              key={id}
              path={path}
              element={permission && !can(permission) ? <p role="alert">{t("pageForbidden")}</p> : <Page />}
            />
          ))}
        </Route>
        <Route path="*" element={<p role="alert">{t("pageNotFound")}</p>} />
      </Routes>
    </>
  );
}

function SignIn({ ssoProviders, onSignedIn }: { ssoProviders: readonly string[]; onSignedIn: () => Promise<void> }) {
  const { t } = useTranslation("admin");
  const location = useLocation();
  const providerName = useProviderName();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState<string>();
  const [error, setError] = useState<string | undefined>(() => (readSsoError(location.search) ? t("ssoFailed") : undefined));

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError(undefined);
    try {
      await signIn(email.trim(), password, code);
      await onSignedIn();
    } catch (e) {
      const failure = asApiError(e);
      if (failure.code === "Identity.TwoFactorRequired") {
        setCode("");
      } else if (failure.code === "Identity.TwoFactorInvalid") {
        setError(t("codeInvalid"));
      } else {
        setError(failure instanceof ApiError && failure.status > 0 && failure.status < 500 ? t("signInFailed") : t("unavailable"));
      }
    }
  };

  return (
    <form onSubmit={submit} aria-labelledby="staff-sign-in">
      <h2 id="staff-sign-in">{t("signIn")}</h2>
      {error && <p role="alert">{error}</p>}
      <label htmlFor="staff-email">{t("email")}</label>
      <input id="staff-email" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required />
      <label htmlFor="staff-password">{t("password")}</label>
      <input
        id="staff-password"
        type="password"
        autoComplete="current-password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        required
      />
      {code !== undefined && <CodeField value={code} onChange={setCode} />}
      <button type="submit">{t("signInButton")}</button>
      {ssoProviders.map((provider) => (
        <p key={provider}>
          <a href={ssoLoginUrl(provider, { returnUrl: location.pathname })}>{t("ssoSignIn", { provider: providerName(provider) })}</a>
        </p>
      ))}
    </form>
  );
}

/** After a single sign-on, an account with an authenticator app gives its code: the provider never replaces it. */
function SsoTwoFactor({ onSignedIn }: { onSignedIn: () => Promise<void> }) {
  const { t } = useTranslation("admin");
  const [code, setCode] = useState("");
  const [error, setError] = useState<string>();

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError(undefined);
    try {
      await submitSsoTwoFactor(code.trim());
      await onSignedIn();
    } catch (e) {
      setError(asApiError(e).code === "Identity.TwoFactorInvalid" ? t("codeInvalid") : t("ssoFailed"));
    }
  };

  return (
    <form onSubmit={submit} aria-labelledby="staff-two-factor">
      <h2 id="staff-two-factor">{t("twoFactorTitle")}</h2>
      {error && <p role="alert">{error}</p>}
      <CodeField value={code} onChange={setCode} />
      <button type="submit">{t("signInButton")}</button>
    </form>
  );
}

function CodeField({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const { t } = useTranslation("admin");

  return (
    <>
      <label htmlFor="staff-code">{t("code")}</label>
      <input
        id="staff-code"
        inputMode="numeric"
        autoComplete="one-time-code"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        required
      />
    </>
  );
}

function Summary({ sections }: { sections: readonly StaffSection[] }) {
  const { t } = useTranslation("admin");
  const { refresh } = useSession();
  const [summary, setSummary] = useState<StaffSummary>();
  const [error, setError] = useState<ApiError>();

  useEffect(() => {
    getSummary().then(setSummary, (e: unknown) => {
      const failure = asApiError(e);
      if (failure.status === 401) {
        void refresh(); // the session ended (expired, revoked): the BFF says so, and the sign-in shows
      } else {
        setError(failure);
      }
    });
  }, [refresh]);

  return (
    <>
      {error && (
        <p role="alert">
          {error.status === 403 ? t("forbidden") : error.status === 404 ? t("notEnabled") : t("unavailable")}
          {error.traceId && ` ${t("traceId", { id: error.traceId })}`}
        </p>
      )}
      {summary === undefined ? (
        !error && <p>{t("loading")}</p>
      ) : (
        <dl>
          <dt>{t("items")}</dt>
          <dd>{summary.items}</dd>
          <dt>{t("doneItems")}</dt>
          <dd>{summary.doneItems}</dd>
        </dl>
      )}
      {summary !== undefined && (
        <Suspense fallback={null}>
          {sections.map((Section, i) => (
            <Section key={i} />
          ))}
        </Suspense>
      )}
    </>
  );
}
