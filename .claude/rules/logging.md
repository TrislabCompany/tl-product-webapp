---
paths:
  - "src/**/*.cs"
---

# Logging and observability

Checked by: `CA2254` (the message template must be a constant) through `AnalysisLevel=latest`; the levels and the never-logged list are review only. The logs are what support reads during an incident: write each line for the person who has only the logs and a trace id.

The platform collects stdout into Azure Monitor and keeps it for 30 days.

## Structured messages only

```csharp
// good
logger.LogInformation("Item {ItemId} renamed", item.Id);
// never: interpolation loses the field
logger.LogInformation($"Item {item.Id} renamed");
```

Put the ids in the template, PascalCase (`{ItemId}`). Inject `ILogger<T>` into the class or the endpoint lambda.

## Levels

| Level | Use |
|---|---|
| `Critical` | The app can't serve at all |
| `Error` | A person must act: an operation failed and won't be retried, a dependency is broken |
| `Warning` | Degraded but handled: a retry, a fallback, input rejected at a boundary |
| `Information` | A lifecycle or business event, once per meaningful step, never once per item in a loop |
| `Debug`, `Trace` | Detail for a developer; off outside `local` |

- Log an exception once, where it is handled, with the exception object first: `logger.LogError(ex, "Import {ImportId} failed", id)`. Unhandled exceptions are logged by the exception handler; don't log and rethrow.
- Health probes write no `Information` line.

## Never logged

Secrets, tokens, keys, connection strings (`DATABASE_URL`), passwords; request and response bodies; e-mail addresses, names, phone numbers, IP addresses. Log the id instead. When in doubt, leave it out.

## Correlation

The trace id is the correlation id. It comes from the W3C `traceparent` header when the caller sends one.

## Format

The platform's log contract (JSON lines, `X-Correlation-ID`, ProblemDetails `traceId`; ADR 0062, the Logs section of tl-platform's `stamps/aca-app/README.md`) comes from the tl-framework packages, not from code in this template. Don't write a log formatter or correlation middleware here.

What this repository does: `AddTrislabPlatform` in the API's `Program.cs` and `AddTrislabLogging` in the web app's start the framework's Serilog logging, and `AddTrislabOpenTelemetry` in the web app's start gives it traces and metrics (its HTTP server and its calls to the API; the context flows to the API, so a request is one trace; the probes `/healthz` and `/readyz` are filtered by the framework; it has no module meters), with the request enrichment, the trace id and the `traceId` and `X-Correlation-ID` of the framework's error handler. The framework owns the console: JSON lines when `PLATFORM_ENVIRONMENT` is set (every deployed Environment), readable text otherwise. `src/Api/appsettings.json` has no `Console` sink and no `Serilog.Sinks.Console` in `Using`: one there writes every line twice. Never add a console sink or formatter here. Where the framework's output differs from the contract (field names, `stamp`, `tenant`), the fix is a change in `tl-framework`, then a framework upgrade here; do not patch it in this repository.

## Log contract in deployed environments

Every line is JSON, with the environment and stamp, the tenant, the user id and the trace id (decision D-48, tl-product-ideas). **Never the e-mail, name or phone**, in a message or in an enricher; a value that could hold personal data goes through a redaction policy. The framework redacts personal data in properties, messages and exception text, but redaction is the last defence: log the id, never the e-mail, name or address. This app has no enricher or log line of its own that writes any.

## Meters and trace sources

Every module has a meter and a trace source named `Trislab.Modules.<Name>`, with a few standard counters for what it does, registered by the module loader, and listened to by the framework's OpenTelemetry setup, so they reach the Aspire dashboard (docs/local-ports.md) with no setting. `OpenTelemetryOptions:Metrics:MeterNames` stays only for a meter this app creates itself; it has none, so it is not set. A module you add needs no entry.

## Audit versus log

- **Audit** is who changed what, for the customer: readable in the app, kept as the product's retention says, and always including security events ([security.md](security.md)).
- **Log** is for running the system. It is **never the only record of a change**: a change that matters to a person is audited, and its log line is extra.

## Front-end errors

The front end reports its errors to the web app's BFF (`POST /bff/client-errors`: the window's errors, unhandled rejections and render errors, once each, at most ten per page load; the BFF rate limits it, redacts it and writes one log line). `web/src/main.tsx` installs framework-ui's reporter (`src/lib/clientErrors.ts`) and wraps the app in its `ClientErrorBoundary`. Don't call the endpoint yourself, and don't add another boundary without `reportRenderError`. Follow `coding-typescript.md` for the rest.
