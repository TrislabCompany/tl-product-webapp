import { cleanup, fireEvent, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { json, renderWithSession } from "../../testing/session";
import { MANAGE_ITEMS } from "./api";
import ItemsPage from "./ItemsPage";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const firstItem = { "GET /api/items": json([{ id: 1, name: "First item", done: false }]) };

test("shows the items read-only to a visitor who isn't signed in", async () => {
  const { fetch } = renderWithSession(<ItemsPage />, { routes: firstItem });

  expect(await screen.findByText("First item")).toBeTruthy();
  expect(screen.getByText("Only signed-in staff can change the items.")).toBeTruthy();
  expect(screen.queryByLabelText("New item")).toBeNull();
  expect(screen.queryByLabelText("Name of First item")).toBeNull();
  expect(fetch).toHaveBeenCalledWith("/api/items", expect.anything());
});

test("keeps the items read-only for a signed-in user without the permission", async () => {
  renderWithSession(<ItemsPage />, { permissions: [], routes: firstItem });

  expect(await screen.findByText("First item")).toBeTruthy();
  expect(screen.queryByLabelText("New item")).toBeNull();
});

test("lets a user who may manage items change them", async () => {
  renderWithSession(<ItemsPage />, { permissions: [MANAGE_ITEMS], routes: firstItem });

  expect(await screen.findByLabelText("Name of First item")).toHaveProperty("value", "First item");
});

test("adds an item through the BFF with the CSRF header and no token", async () => {
  const { fetch } = renderWithSession(<ItemsPage />, {
    permissions: [MANAGE_ITEMS],
    routes: {
      "GET /api/items": json([]),
      "POST /api/items": json({ id: 2, name: "Second item", done: false }, 201),
    },
  });

  fireEvent.change(await screen.findByLabelText("New item"), { target: { value: "Second item" } });
  fireEvent.click(screen.getByRole("button", { name: "Add" }));

  expect(await screen.findByLabelText("Name of Second item")).toBeTruthy();
  const [, init] = fetch.mock.calls.find(([url, i]) => url === "/api/items" && i?.method === "POST")!;
  const headers = new Headers(init?.headers);
  expect(headers.get("X-CSRF")).toBeTruthy();
  expect(headers.get("Authorization")).toBeNull();
  expect(init?.credentials).toBe("same-origin");
});

test("shows an error when the API fails", async () => {
  renderWithSession(<ItemsPage />, { routes: { "GET /api/items": new Response(null, { status: 503 }) } });

  expect((await screen.findByRole("alert")).textContent).toContain("503");
});
