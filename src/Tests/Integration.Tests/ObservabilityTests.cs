using System.Diagnostics.Metrics;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Trislab.Framework.Web.Modules;

namespace Integration.Tests;

/// <summary>
/// The API's telemetry on the platform's log contract (.claude/rules/logging.md): the module loader gives every module of
/// the host its meter <c>Trislab.Modules.&lt;Name&gt;</c>, the framework's OpenTelemetry setup listens to exactly those
/// names (so they reach the Aspire dashboard), and the app lists none of them by hand.
/// </summary>
public class ObservabilityTests(ApiFactory factory)
{
    [Fact]
    public void Every_module_of_the_host_has_a_registered_meter_that_reports_it_up()
    {
        var registry = factory.Services.GetRequiredService<ModuleTelemetryRegistry>();
        var up = new Dictionary<string, int>(StringComparer.Ordinal);

        using var listener = new MeterListener();
        listener.InstrumentPublished = (instrument, l) =>
        {
            if (instrument.Name == "tl.module.up")
            {
                l.EnableMeasurementEvents(instrument);
            }
        };
        listener.SetMeasurementEventCallback<int>((instrument, value, _, _) => up[instrument.Meter.Name] = value);
        listener.Start();
        listener.RecordObservableInstruments();

        Assert.NotEmpty(registry.Names);
        foreach (var name in registry.Names)
        {
            Assert.StartsWith(ModuleTelemetry.Prefix, name, StringComparison.Ordinal);
            Assert.True(up.TryGetValue(name, out var value), name);
            Assert.Equal(1, value);
        }
    }

    [Fact]
    public void The_app_does_not_list_the_module_meters_by_hand()
    {
        var names = factory.Services.GetRequiredService<IConfiguration>()
            .GetSection("OpenTelemetryOptions:Metrics:MeterNames").Get<string[]>() ?? [];

        Assert.DoesNotContain(names, n => n.StartsWith(ModuleTelemetry.Prefix, StringComparison.Ordinal));
    }
}
