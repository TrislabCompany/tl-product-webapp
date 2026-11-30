import { describe, expect, it } from "vitest";
import { ApiError, apiErrorFrom, asApiError } from "./apiError";

describe("apiErrorFrom", () => {
  it("keeps the status and the trace id of a ProblemDetails answer", async () => {
    const response = new Response(JSON.stringify({ status: 403, traceId: "00-abc-01" }), { status: 403 });

    const error = await apiErrorFrom("GET", "/api/admin/summary", response);

    expect(error).toBeInstanceOf(ApiError);
    expect(error.status).toBe(403);
    expect(error.traceId).toBe("00-abc-01");
    expect(error.message).toBe("GET /api/admin/summary: 403");
  });

  it("has no trace id when the answer has no JSON body", async () => {
    const error = await apiErrorFrom("POST", "/api/items", new Response("Bad gateway", { status: 502 }));

    expect(error.status).toBe(502);
    expect(error.traceId).toBeUndefined();
  });
});

describe("asApiError", () => {
  it("keeps an ApiError and wraps anything else with status 0", () => {
    const apiError = new ApiError(404, "t", "GET /x: 404");
    expect(asApiError(apiError)).toBe(apiError);

    const wrapped = asApiError(new TypeError("Failed to fetch"));
    expect(wrapped.status).toBe(0);
    expect(wrapped.message).toBe("TypeError: Failed to fetch");
  });
});
