namespace Web;

/// <summary>
/// The web app's one place that knows the platform's setting names, as <c>src/Api/Platform/PlatformConfiguration.cs</c>
/// is the API's (docs/configuration.md). It turns them into the options the BFF and the cache read.
/// </summary>
public static class WebPlatformSettings
{
    /// <summary>
    /// Adds the options mapped from the platform's settings. Configuration added after it, such as a test host's, still
    /// wins. The API's address is <c>API_UPSTREAM</c> when set (docker-compose.yml), else the stamp's api app,
    /// <c>http://ca-{PLATFORM_STAMP}-api</c>; without either, <c>Bff:ApiBaseAddress</c> stays as configured, and the
    /// BFF's validation stops the app when it is empty.
    /// </summary>
    public static void AddWebPlatformSettings(this IConfigurationManager configuration)
    {
        ArgumentNullException.ThrowIfNull(configuration);

        var settings = new Dictionary<string, string?>
        {
            ["Platform:Environment"] = Value(configuration, "PLATFORM_ENVIRONMENT") ?? "local",
        };

        if (ApiAddress(configuration) is { } api)
        {
            settings["Bff:ApiBaseAddress"] = api;
        }

        if (Value(configuration, "REDIS_URL") is { } redis)
        {
            settings["CachingOptions:Redis"] = redis;
        }

        configuration.AddInMemoryCollection(settings);
    }

    /// <summary>The API's base address from the platform's settings, or null when neither is set.</summary>
    internal static string? ApiAddress(IConfiguration configuration)
    {
        if (Value(configuration, "API_UPSTREAM") is { } upstream)
        {
            if (!Uri.TryCreate(upstream, UriKind.Absolute, out var uri) || uri.Scheme is not ("http" or "https")
                || uri.AbsolutePath != "/" || !string.IsNullOrEmpty(uri.Query))
            {
                throw new InvalidOperationException($"API_UPSTREAM '{upstream}' isn't http(s)://<host>[:<port>].");
            }

            return uri.GetLeftPart(UriPartial.Authority) + "/";
        }

        return Value(configuration, "PLATFORM_STAMP") is { } stamp ? $"http://ca-{stamp}-api/" : null;
    }

    private static string? Value(IConfiguration configuration, string name) =>
        configuration[name] is { Length: > 0 } value ? value : null;
}
