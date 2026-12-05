extern alias web;

using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;
using OpenTelemetry.Instrumentation.AspNetCore;
using OpenTelemetry.Metrics;
using OpenTelemetry.Trace;

namespace Integration.Tests;

/// <summary>
/// The web app's telemetry on D-48 of tl-product-ideas (.claude/rules/logging.md): its HTTP server and its HttpClient
/// (the BFF's calls to the API) produce traces and metrics, as the API's do, so a request is one trace in the Aspire
/// dashboard, and the probes stay out of the traces.
/// </summary>
public sealed class WebObservabilityTests
{
    [Fact]
    public void The_web_app_registers_traces_and_metrics_when_telemetry_is_enabled()
    {
        using var factory = new WebFactory();
        _ = factory.Server;

        Assert.NotNull(factory.Services.GetService<TracerProvider>());
        Assert.NotNull(factory.Services.GetService<MeterProvider>());
    }

    [Theory]
    [InlineData("/healthz", false)]
    [InlineData("/readyz", false)]
    [InlineData("/alive", false)]
    [InlineData("/bff/login", true)]
    [InlineData("/api/v1/identity/token/refresh", true)]
    public void The_probes_are_kept_out_of_the_web_apps_traces(string path, bool traced)
    {
        using var factory = new WebFactory();
        _ = factory.Server;
        var options = factory.Services.GetRequiredService<IOptionsMonitor<AspNetCoreTraceInstrumentationOptions>>().Get(null);

        var context = new DefaultHttpContext();
        context.Request.Path = path;

        Assert.NotNull(options.Filter);
        Assert.Equal(traced, options.Filter!(context));
    }

    private sealed class WebFactory : WebApplicationFactory<web::Program>
    {
        protected override void ConfigureWebHost(IWebHostBuilder builder) =>
            builder.UseEnvironment("Production")
                .ConfigureAppConfiguration(configuration => configuration.AddInMemoryCollection(new Dictionary<string, string?>
                {
                    ["Bff:ApiBaseAddress"] = "http://localhost/",
                    ["OpenTelemetryOptions:Enabled"] = "true",
                }));
    }
}
