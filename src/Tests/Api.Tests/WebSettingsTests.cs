extern alias web;

using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Configuration;
using Trislab.Framework.Bff;
using web::Web;

namespace Api.Tests;

/// <summary>The web app's platform settings, its caching and its content security policy.</summary>
public class WebSettingsTests
{
    [Fact]
    public void Sends_api_to_API_UPSTREAM_before_the_stamps_api_app()
    {
        var configuration = Build(("API_UPSTREAM", "http://api:8080"), ("PLATFORM_STAMP", "shr-con-dev"));

        Assert.Equal("http://api:8080/", configuration["Bff:ApiBaseAddress"]);
    }

    [Fact]
    public void Sends_api_to_the_stamps_api_app()
    {
        var configuration = Build(("PLATFORM_STAMP", "shr-con-dev"), ("PLATFORM_ENVIRONMENT", "dev"), ("REDIS_URL", "redis://cache:6379"));

        Assert.Equal("http://ca-shr-con-dev-api/", configuration["Bff:ApiBaseAddress"]);
        Assert.Equal("dev", configuration["Platform:Environment"]);
        Assert.Equal("redis://cache:6379", configuration["CachingOptions:Redis"]);
    }

    [Fact]
    public void Writes_json_logs_in_a_stamp_and_the_readable_console_locally()
    {
        Assert.Equal("json", Build(("PLATFORM_STAMP", "shr-con-dev"))["Logging:Console:FormatterName"]);
        Assert.Null(Build()["Logging:Console:FormatterName"]);
    }

    [Fact]
    public void Leaves_the_api_address_unset_without_either_setting()
    {
        var configuration = Build();

        Assert.Null(configuration["Bff:ApiBaseAddress"]);
        Assert.Equal("local", configuration["Platform:Environment"]);
    }

    [Theory]
    [InlineData("api:8080")]
    [InlineData("http://api:8080/api")]
    [InlineData("ftp://api")]
    public void Refuses_an_upstream_that_is_not_a_scheme_host_and_port(string upstream)
    {
        Assert.Throws<InvalidOperationException>(() => Build(("API_UPSTREAM", upstream)));
    }

    [Theory]
    [InlineData("/assets/app-1.js", "public, max-age=31536000, immutable")]
    [InlineData("/config.json", "no-store")]
    [InlineData("/bff/session", "no-store")]
    [InlineData("/", "no-cache")]
    [InlineData("/admin", "no-cache")]
    [InlineData("/api/items", null)]
    public void Caches_each_kind_of_answer_as_nginx_did(string path, string? expected)
    {
        Assert.Equal(expected, StaticSite.CacheControl(new PathString(path)));
    }

    [Fact]
    public void Allows_forms_to_post_to_the_sso_providers_only()
    {
        var bff = new BffOptions();
        bff.Sso["entra"] = new BffSsoProvider { Authority = new Uri("https://login.microsoftonline.com/tenant-id/v2.0") };

        var csp = StaticSite.ContentSecurityPolicy(bff);

        Assert.Contains("form-action 'self' https://login.microsoftonline.com;", csp, StringComparison.Ordinal);
        Assert.Contains("form-action 'self';", StaticSite.ContentSecurityPolicy(new BffOptions()), StringComparison.Ordinal);
    }

    [Fact]
    public void Public_config_has_only_platform_and_public_settings()
    {
        var configuration = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?>
        {
            ["PLATFORM_ENVIRONMENT"] = "dev",
            ["PUBLIC_STAFF_AREA"] = "true",
            ["JWT_SIGNING_KEY"] = "secret",
            ["Bff:Sso:entra:ClientSecret"] = "secret",
            ["PUBLIC_lower-case"] = "no",
        }).Build();

        var config = StaticSite.PublicConfig(configuration, new BffOptions());

        Assert.Equal(["PLATFORM_ENVIRONMENT", "PUBLIC_SSO_PROVIDERS", "PUBLIC_STAFF_AREA"], config.Keys.Order(StringComparer.Ordinal));
        Assert.Equal("", config["PUBLIC_SSO_PROVIDERS"]);
    }

    private static IConfiguration Build(params (string Name, string Value)[] settings)
    {
        var manager = new ConfigurationManager();
        manager.AddInMemoryCollection(settings.ToDictionary(s => s.Name, s => (string?)s.Value));
        manager.AddWebPlatformSettings();
        return manager;
    }
}
