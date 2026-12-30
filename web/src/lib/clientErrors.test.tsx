import { ClientErrorBoundary } from "@trislabcompany/framework-ui";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ErrorFallback } from "../ErrorFallback";
import { startClientErrorReporting } from "./clientErrors";

// The front end's errors reach the web app's BFF (ADR-017): the reporter is switched off under a test runner, so each test
// turns it on with a fake fetch and a window of its own.
const answer = () => vi.fn(async () => new Response(null, { status: 204 }));

describe("client error reporting", () => {
  it("is installed on the window and posts an error to /bff/client-errors", () => {
    const fetch = answer();
    const target = new EventTarget();
    startClientErrorReporting({ enabled: true, fetch, target });

    target.dispatchEvent(Object.assign(new Event("error"), { message: "boom", error: new Error("boom") }));

    expect(fetch).toHaveBeenCalledTimes(1);
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("/bff/client-errors");
    expect(init.method).toBe("POST");
  });

  it("reports a render error from the boundary and shows the fallback in the page's language", () => {
    const fetch = answer();
    const reporter = startClientErrorReporting({ enabled: true, fetch, target: new EventTarget() });
    const Broken = () => {
      throw new Error("render failed");
    };
    vi.spyOn(console, "error").mockImplementation(() => {});

    render(
      <ClientErrorBoundary reporter={reporter} fallback={<ErrorFallback />}>
        <Broken />
      </ClientErrorBoundary>,
    );

    expect(screen.getByRole("alert").textContent).toContain("Something went wrong");
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});
