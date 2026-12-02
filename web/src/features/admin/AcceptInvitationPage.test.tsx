import { cleanup, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, expect, test, vi } from "vitest";
import { renderWithSession } from "../../testing/session";
import { acceptInvitationPage } from "../../staffPages";
import AcceptInvitationPage from "./AcceptInvitationPage";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

test("opens the invitation link signed out, with the BFF's single sign-on providers", async () => {
  const { fetch } = renderWithSession(
    <MemoryRouter initialEntries={["/accept-invitation?token=t1&new=1"]}>
      <AcceptInvitationPage page={acceptInvitationPage} ssoProviders={["entra"]} />
    </MemoryRouter>,
  );

  expect(await screen.findByRole("button", { name: "Accept invitation" })).toBeTruthy();
  expect(screen.getByText(/Microsoft/)).toBeTruthy();
  expect(fetch.mock.calls.every(([, init]) => new Headers(init?.headers).get("Authorization") === null)).toBe(true);
});
