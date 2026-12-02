import { cleanup, fireEvent, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, expect, test, vi } from "vitest";
import { json, renderWithSession, type FakeSession } from "../../testing/session";
import { staffPages } from "../../staffPages";
import AdminPage, { type StaffSection } from "./AdminPage";
import { STAFF_ACCESS } from "./api";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const summary = { "GET /api/admin/summary": json({ items: 3, doneItems: 1 }) };

const show = (session: FakeSession, props: { sections?: StaffSection[]; ssoProviders?: string[] } = {}, url = "/admin") =>
  renderWithSession(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route path="/admin/*" element={<AdminPage pages={staffPages} {...props} />} />
      </Routes>
    </MemoryRouter>,
    session,
  );

const fillIn = async () => {
  fireEvent.change(await screen.findByLabelText("E-mail"), { target: { value: "staff@example.com" } });
  fireEvent.change(screen.getByLabelText("Password"), { target: { value: "secret" } });
  fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
};

const bodyOf = (fetch: ReturnType<typeof show>["fetch"], method: string, url: string) => {
  const call = fetch.mock.calls.find(([u, i]) => u === url && (i?.method ?? "GET") === method);
  return call ? (JSON.parse(String(call[1]?.body)) as Record<string, unknown>) : undefined;
};

test("asks a visitor to sign in, and never calls a staff endpoint", async () => {
  const { fetch } = show({});

  expect(await screen.findByLabelText("E-mail")).toBeTruthy();
  expect(fetch.mock.calls.map(([url]) => url)).toEqual(["/bff/session"]);
});

test("signs in through the BFF without a token or a tenant header, then shows the summary", async () => {
  let signedIn = false;
  const session: FakeSession = {
    routes: {
      ...summary,
      "POST /api/v1/identity/token/issue": () => {
        signedIn = true;
        return json({ tenantSelectionRequired: false });
      },
      "GET /bff/session": () => json({ isSignedIn: signedIn, tenantSelection: null, twoFactorRequired: false }),
      "GET /api/v1/identity/permissions": () => json(signedIn ? [STAFF_ACCESS] : []),
    },
  };
  const { fetch } = show(session);

  await fillIn();

  expect(await screen.findByText("Items done")).toBeTruthy();
  const [, init] = fetch.mock.calls.find(([url]) => url === "/api/v1/identity/token/issue")!;
  const headers = new Headers(init?.headers);
  expect(headers.get("X-CSRF")).toBeTruthy();
  expect(headers.get("tenant")).toBeNull();
  expect(headers.get("Authorization")).toBeNull();
  expect(bodyOf(fetch, "POST", "/api/v1/identity/token/issue")).toEqual({ email: "staff@example.com", password: "secret" });
});

test("picks the app's one tenant when the server asks for a tenant choice", async () => {
  const { fetch } = show({
    routes: {
      "POST /api/v1/identity/token/issue": json({
        tenantSelectionRequired: true,
        selectionToken: "sel-1",
        tenants: [{ id: "app", name: "App", isDefault: true }],
      }),
      "POST /api/v1/identity/token/select": json({}),
    },
  });

  await fillIn();

  await vi.waitFor(() => expect(bodyOf(fetch, "POST", "/api/v1/identity/token/select")).toEqual({ selectionToken: "sel-1", tenant: "app" }));
});

test("asks for the authenticator code when the account has one, and sends it with the password", async () => {
  const { fetch } = show({
    routes: {
      "POST /api/v1/identity/token/issue": (init) =>
        JSON.parse(String(init?.body)).twoFactorCode
          ? json({ code: "Identity.TwoFactorInvalid", title: "Invalid" }, 401)
          : json({ code: "Identity.TwoFactorRequired", title: "Code required" }, 401),
    },
  });

  await fillIn();
  fireEvent.change(await screen.findByLabelText("Authenticator code"), { target: { value: "123456" } });
  fireEvent.click(screen.getByRole("button", { name: "Sign in" }));

  expect((await screen.findByRole("alert")).textContent).toContain("code is wrong");
  expect(fetch.mock.calls.filter(([url]) => url === "/api/v1/identity/token/issue").at(-1)?.[1]?.body).toContain("123456");
});

test("says so when the e-mail or the password is wrong", async () => {
  show({ routes: { "POST /api/v1/identity/token/issue": json({ title: "Unauthorized" }, 401) } });

  await fillIn();

  expect((await screen.findByRole("alert")).textContent).toContain("wrong");
});

test("offers the BFF's single sign-on providers, and says when one failed", async () => {
  show({}, { ssoProviders: ["entra"] }, "/admin?ssoError=Identity.SsoFailed");

  const link = await screen.findByRole("link", { name: "Sign in with Microsoft" });
  expect(link.getAttribute("href")).toBe("/bff/sso/entra/login?returnUrl=%2Fadmin");
  expect(screen.getByRole("alert").textContent).toContain("single sign-on did not work");
});

test("asks for the authenticator code after a single sign-on", async () => {
  const { fetch } = show({
    bff: { twoFactorRequired: true },
    routes: { "POST /bff/sso/two-factor": json({ isSignedIn: true }) },
  });

  fireEvent.change(await screen.findByLabelText("Authenticator code"), { target: { value: "654321" } });
  fireEvent.click(screen.getByRole("button", { name: "Sign in" }));

  await vi.waitFor(() => expect(bodyOf(fetch, "POST", "/bff/sso/two-factor")).toMatchObject({ code: "654321" }));
});

test("shows the modules' sections below the summary to staff", async () => {
  const Section = () => <p>a module's section</p>;
  show({ permissions: [STAFF_ACCESS], routes: summary }, { sections: [Section] });

  expect(await screen.findByText("a module's section")).toBeTruthy();
  expect(screen.getByText("Items done")).toBeTruthy();
});

test("shows no section before the summary has loaded", async () => {
  const Section = () => <p>a module's section</p>;
  show({ permissions: [STAFF_ACCESS], routes: { "GET /api/admin/summary": json({ title: "Gone", traceId: "abc123" }, 503) } }, { sections: [Section] });

  expect((await screen.findByRole("alert")).textContent).toContain("abc123");
  expect(screen.queryByText("a module's section")).toBeNull();
});

test("tells a signed-in user who is not staff, without calling the staff area", async () => {
  const { fetch } = show({ permissions: [], routes: summary });

  expect((await screen.findByRole("alert")).textContent).toContain("not staff");
  expect(fetch.mock.calls.some(([url]) => url === "/api/admin/summary")).toBe(false);
});

test("signs out through the BFF", async () => {
  const { fetch } = show({ permissions: [STAFF_ACCESS], routes: summary });

  fireEvent.click(await screen.findByRole("button", { name: "Sign out" }));

  await vi.waitFor(() => expect(fetch.mock.calls.some(([url, i]) => url === "/bff/logout" && i?.method === "POST")).toBe(true));
});

test("goes back to the sign-in when the session has ended", async () => {
  let ended = false;
  show({
    permissions: [STAFF_ACCESS],
    routes: {
      "GET /api/admin/summary": () => {
        ended = true;
        return json({ title: "Unauthorized" }, 401);
      },
      "GET /bff/session": () => json({ isSignedIn: !ended, tenantSelection: null, twoFactorRequired: false }),
    },
  });

  expect(await screen.findByLabelText("E-mail")).toBeTruthy();
});

const USERS_VIEW = "Permissions.Users.View";

const menuOf = async () => {
  const menu = await screen.findByRole("navigation", { name: "Staff menu" });
  return [...menu.querySelectorAll("a")].map((link) => [link.textContent, link.getAttribute("href")]);
};

test("lists in the staff menu only the pages the user's permissions open", async () => {
  show({ permissions: [STAFF_ACCESS, USERS_VIEW], routes: summary });

  expect(await menuOf()).toEqual([
    ["Summary", "/admin"],
    ["Users", "/admin/users"],
    ["My account's security", "/admin/security"],
  ]);
});

test("gives an administrator the whole user management", async () => {
  show({
    permissions: [
      STAFF_ACCESS,
      USERS_VIEW,
      "Permissions.Roles.Update",
      "Permissions.Groups.Update",
      "Permissions.Sessions.ViewAll",
      "Permissions.AuditTrails.View",
      "Permissions.SignInPolicy.View",
    ],
    routes: summary,
  });

  expect((await menuOf()).map(([text]) => text)).toEqual([
    "Summary",
    "Users",
    "Roles",
    "Groups",
    "Sessions",
    "Audit log",
    "Sign-in policy",
    "My account's security",
  ]);
});

test("opens the users page under /admin through the BFF, with no token", async () => {
  const { fetch } = show({ permissions: [STAFF_ACCESS, USERS_VIEW], routes: { "GET /api/v1/identity/users/search": json({ items: [], totalCount: 0, pageNumber: 1, pageSize: 20 }) } }, {}, "/admin/users");

  expect(await screen.findByRole("heading", { name: "Users" })).toBeTruthy();
  const call = fetch.mock.calls.find(([url]) => String(url).startsWith("/api/v1/identity/users/search"));
  expect(call).toBeTruthy();
  expect(new Headers(call![1]?.headers).get("Authorization")).toBeNull();
  expect(fetch.mock.calls.some(([url]) => url === "/api/admin/summary")).toBe(false);
});

test("refuses a page of the user management without its permission, and names no unknown page", async () => {
  show({ permissions: [STAFF_ACCESS] }, {}, "/admin/roles");
  expect((await screen.findByRole("alert")).textContent).toContain("You may not open this page");
  cleanup();

  show({ permissions: [STAFF_ACCESS] }, {}, "/admin/nothing-here");
  expect((await screen.findByRole("alert")).textContent).toContain("no such page");
});

test("lets a signed-in user who is not staff reach their own account's security only", async () => {
  show({ permissions: [] });

  expect(await menuOf()).toEqual([["My account's security", "/admin/security"]]);
});
