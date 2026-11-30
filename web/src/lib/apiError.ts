// The error every feature's api.ts throws for a failed call, so a page can tell a refusal from an outage and show
// the trace id support quotes (.claude/rules/coding-typescript.md).

/** A failed call: the status, and the trace id of the ProblemDetails answer, which support quotes. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly traceId: string | undefined,
    message: string,
  ) {
    super(message);
  }
}

/** The ApiError of a response that isn't ok: its status, and the trace id when the body is ProblemDetails. */
export async function apiErrorFrom(method: string, path: string, response: Response): Promise<ApiError> {
  let traceId: string | undefined;
  try {
    traceId = ((await response.json()) as { traceId?: string }).traceId;
  } catch {
    // An answer without a JSON body has no trace id.
  }
  return new ApiError(response.status, traceId, `${method} ${path}: ${response.status}`);
}

/** Any rejection as an ApiError, so a page has one error type to show. */
export function asApiError(e: unknown): ApiError {
  return e instanceof ApiError ? e : new ApiError(0, undefined, String(e));
}
