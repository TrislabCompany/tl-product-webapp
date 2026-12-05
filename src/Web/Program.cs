using Microsoft.AspNetCore.Diagnostics.HealthChecks;
using Microsoft.AspNetCore.HttpOverrides;
using Trislab.Framework.Bff;
using Trislab.Framework.Caching;
using Trislab.Framework.Web.Observability.Logging.Serilog;
using Trislab.Framework.Web.Observability.OpenTelemetry;
using Web;

// The web app: it serves the front end's build and is its backend-for-frontend (BFF, D-46 of tl-product-ideas). The
// browser talks only to this app, on one origin: the files, /config.json, the BFF's /bff routes and /api, which the
// BFF forwards to the API with the session's token. The browser holds only the session cookie, never a token
// (docs/architecture.md, .claude/rules/security.md).
var builder = WebApplication.CreateBuilder(args);

// The platform's settings (PLATFORM_*, API_UPSTREAM, REDIS_URL) become the options below, and only here.
builder.Configuration.AddWebPlatformSettings();

// The stamp's ingress ends TLS and sends the visitor's address and scheme in X-Forwarded-*. Only the private networks
// are trusted with them, as in the API: the BFF builds the single sign-on callback's https address from them.
builder.Services.Configure<ForwardedHeadersOptions>(options =>
{
    options.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto;
    options.ForwardLimit = 1;
    options.KnownProxies.Clear();
    options.KnownIPNetworks.Clear();
    foreach (var network in new[] { "10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16", "127.0.0.0/8" })
    {
        options.KnownIPNetworks.Add(System.Net.IPNetwork.Parse(network));
    }
});

// The framework's logging, as in the API (D-48): JSON lines in a stamp, the trace id on every line, personal data redacted.
// The BFF writes the front end's errors (POST /bff/client-errors) through it, so a report is one line with the trace id.
// The request enricher reads the user and the trace from the current request.
builder.Services.AddHttpContextAccessor();
builder.AddTrislabLogging();

// Traces and metrics, as in the API (D-48): the web app's HTTP server and its HttpClient, the BFF's sign-in, refresh and
// proxy calls to the API, so a request is one trace from the browser's call to the API's work in the Aspire dashboard.
// The framework keeps /healthz, /readyz, /alive and /api/health out of the traces. The web app has no modules, so no
// module meters. Span events and exception recording stay off: the framework's redaction does not cover span events
// (a known gap of D-48).
builder.AddTrislabOpenTelemetry();

// The sessions and the key ring that encrypts them: Redis when the stamp has a cache (REDIS_URL), shared by every
// replica; without it they live in this replica's memory, so platform.yaml runs one replica (docs/deployment.md).
builder.Services.AddTrislabCaching(builder.Configuration);
builder.Services.AddTrislabBff(builder.Configuration);
builder.Services.AddHealthChecks();

var app = builder.Build();

app.UseForwardedHeaders();
app.UseStaticSite();

// Liveness and readiness: the process answers. The files are in the image, and the API has its own probes.
app.MapHealthChecks("/healthz", new HealthCheckOptions { Predicate = _ => false });
app.MapHealthChecks("/readyz", new HealthCheckOptions { Predicate = _ => false });
app.MapConfigJson();
app.MapTrislabBff();
app.MapSpaFallback();

app.Logger.LogInformation("Starting in the environment {Environment}", app.Configuration["Platform:Environment"]);

await app.RunAsync();

/// <summary>The entry point, so the tests can start the web app.</summary>
public partial class Program;
