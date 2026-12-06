// Renders a page inside framework-ui's SessionProvider with a fake BFF and API: `fetch` answers /bff/session,
// /api/v1/identity/me and /identity/permissions for the given user, and every other call from `routes`. The page's own
// calls are then checked on the returned mock.
import { SessionProvider } from "@trislabcompany/framework-ui";
import { render } from "@testing-library/react";
import type { ReactElement } from "react";
import { vi } from "vitest";
import { api } from "../lib/api";

export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

/** A route's answer: a response, or a function of the request that returns one. */
export type Answer = Response | ((init: RequestInit | undefined) => Response | Promise<Response>);

export interface FakeSession {
  /** The user's permissions; null for a visitor who isn't signed in. */
  permissions?: string[] | null;
  /** What the BFF's session says besides isSignedIn, such as twoFactorRequired. */
  bff?: { twoFactorRequired?: boolean };
  /** Answers by "METHOD /path" (the path without its query), each used for every matching call. */
  routes?: Record<string, Answer>;
}

export function fakeFetch({ permissions = null, bff = {}, routes = {} }: FakeSession) {
  const signedIn = permissions !== null;
  return vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input), "http://localhost");
    const key = `${init?.method ?? "GET"} ${url.pathname}`;
    const answer = routes[key];
    if (answer) {
      return typeof answer === "function" ? answer(init) : answer.clone();
    }
    switch (key) {
      case "GET /bff/session":
        return json({ isSignedIn: signedIn, tenantSelection: null, twoFactorRequired: bff.twoFactorRequired ?? false });
      case "GET /api/v1/identity/me":
        return json({ id: "u1", tenantId: "app", email: "staff@trislab.com", displayName: "Staff Member", roles: ["Staff"] });
      case "GET /api/v1/identity/permissions":
        return json(permissions ?? []);
      case "POST /bff/logout":
        return new Response(null, { status: 204 });
      default:
        return json({ title: `no fake for ${key}` }, 404);
    }
  });
}

/** Stubs fetch with the fake and renders the page signed in (or not) as `session` says. */
export function renderWithSession(page: ReactElement, session: FakeSession = {}) {
  const fetch = fakeFetch(session);
  vi.stubGlobal("fetch", fetch);
  const view = render(<SessionProvider client={api}>{page}</SessionProvider>);
  return { fetch, ...view };
}
