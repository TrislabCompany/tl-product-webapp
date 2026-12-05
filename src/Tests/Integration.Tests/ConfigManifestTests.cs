extern alias web;

using Api.Platform;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Trislab.Framework.Testing;
using WebPlatformSettings = web::Web.WebPlatformSettings;

namespace Integration.Tests;

/// <summary>
/// The settings manifests of the two hosts (D-47, .claude/rules/configuration.md): <c>src/Api/config-manifest.json</c>
/// and <c>src/Web/config-manifest.json</c> list every setting, and these tests keep them true: every option
/// is in its manifest and validated at start, a stamp's variables give every required value, and no value for a
/// deployed environment sits in a committed file. The migrator reads the API's settings, so its options are the API's.
/// </summary>
public sealed class ConfigManifestTests(ApiFactory api)
{
    // The environments of the manifests: a local run, and the platform's PLATFORM_ENVIRONMENT values.
    private static readonly string[] Environments = ["local", "dev", "test", "prod"];

    // Options classes whose section differs from their type name and that have no SectionName constant.
    // A line that ends with `module:<name>` goes with that module (scripts/init-product.mjs).
    private static readonly Dictionary<Type, string> Sections = new()
    {
        [typeof(Trislab.Modules.Files.FilesOptions)] = "Files", // module:files
        [typeof(Trislab.Modules.Identity.Data.PasswordPolicyOptions)] = "PasswordPolicy", // module:identity
    };

    private static string Folder(string host)
    {
        for (var directory = new DirectoryInfo(AppContext.BaseDirectory); directory is not null; directory = directory.Parent)
        {
            var candidate = Path.Combine(directory.FullName, "src", host);
            if (File.Exists(Path.Combine(candidate, "config-manifest.json")))
            {
                return candidate;
            }
        }

        throw new DirectoryNotFoundException($"src/{host}/config-manifest.json was not found above {AppContext.BaseDirectory}.");
    }

    private static ConfigManifest Manifest(string host) => ConfigManifest.Load(Path.Combine(Folder(host), "config-manifest.json"));

    private IServiceCollection ApiServices() => api.Registrations;

    private static IServiceCollection WebServices()
    {
        IServiceCollection? registered = null;
        using var factory = new WebFactory();
        using var host = factory.WithWebHostBuilder(builder => builder.UseDefaultServiceProvider(o => o.ValidateOnBuild = false).ConfigureTestServices(services => registered = services));
        _ = host.Server;
        return registered!;
    }

    // The API's settings as a stamp gives them: appsettings.json plus the platform's variables, mapped as the host does.
    private static ConfigurationManager ApiStampConfiguration(string environment)
    {
        var configuration = new ConfigurationManager();
        configuration.AddJsonFile(Path.Combine(Folder("Api"), "appsettings.json"), optional: false);
        configuration.AddInMemoryCollection(new Dictionary<string, string?>
        {
            ["DATABASE_URL"] = "postgresql://app:secret@db.example.com:5432/app",
            ["PLATFORM_ENVIRONMENT"] = environment,
            ["PLATFORM_STAMP"] = "shr-con-dev",
            ["PLATFORM_PUBLIC_URLS"] = "{\"web\":[\"https://dev-app.example.com\"]}",
            ["JWT_SIGNING_KEY"] = "a-signing-key-the-stamp-sets-0123456789",
        });
        configuration.AddPlatformSettings();
        return configuration;
    }

    private static ConfigurationManager WebStampConfiguration(string environment)
    {
        var configuration = new ConfigurationManager();
        configuration.AddJsonFile(Path.Combine(Folder("Web"), "appsettings.json"), optional: false);
        configuration.AddInMemoryCollection(new Dictionary<string, string?>
        {
            ["PLATFORM_ENVIRONMENT"] = environment,
            ["PLATFORM_STAMP"] = "shr-con-dev",
        });
        WebPlatformSettings.AddWebPlatformSettings(configuration);
        return configuration;
    }

    [Fact]
    public void Every_option_of_the_api_is_in_its_manifest()
    {
        ConfigManifestChecks.Assert(ConfigManifestChecks.OptionsMatchManifest(Manifest("Api"), ApiServices(), Sections));
    }

    [Fact]
    public void Every_option_of_the_web_app_is_in_its_manifest()
    {
        ConfigManifestChecks.Assert(ConfigManifestChecks.OptionsMatchManifest(Manifest("Web"), WebServices()));
    }

    [Fact]
    public void Every_option_of_the_api_is_validated_at_start()
    {
        ConfigManifestChecks.Assert(ConfigManifestChecks.OptionsNotValidatedOnStart(ApiServices()));
    }

    [Fact]
    public void Every_option_of_the_web_app_is_validated_at_start()
    {
        ConfigManifestChecks.Assert(ConfigManifestChecks.OptionsNotValidatedOnStart(WebServices()));
    }

    [Theory]
    [InlineData("dev")]
    [InlineData("test")]
    [InlineData("prod")]
    public void A_stamp_gives_the_api_every_required_setting(string environment)
    {
        ConfigManifestChecks.Assert(ConfigManifestChecks.MissingRequiredSettings(Manifest("Api"), ApiStampConfiguration(environment), environment));
    }

    [Theory]
    [InlineData("dev")]
    [InlineData("test")]
    [InlineData("prod")]
    public void A_stamp_gives_the_web_app_every_required_setting(string environment)
    {
        ConfigManifestChecks.Assert(ConfigManifestChecks.MissingRequiredSettings(Manifest("Web"), WebStampConfiguration(environment), environment));
    }

    [Theory]
    [InlineData("Api")]
    [InlineData("Web")]
    public void Development_values_stay_in_development(string host)
    {
        ConfigManifestChecks.Assert(ConfigManifestChecks.DevelopmentValuesStayInDevelopment(Manifest(host), Folder(host)));
    }

    [Theory]
    [InlineData("Api")]
    [InlineData("Web")]
    public void A_manifest_names_only_known_environments(string host)
    {
        Assert.All(Manifest(host).Settings, setting => Assert.All(setting.Environments, e => Assert.Contains(e, Environments)));
    }

    // The generated settings tables of docs/configuration.md: edit the manifest, then run with UPDATE_CONFIG_DOCS=1.
    private static string ConfigurationDocs()
    {
        for (var directory = new DirectoryInfo(AppContext.BaseDirectory); directory is not null; directory = directory.Parent)
        {
            var candidate = Path.Combine(directory.FullName, "docs", "configuration.md");
            if (File.Exists(candidate))
            {
                return candidate;
            }
        }

        throw new FileNotFoundException($"docs/configuration.md was not found above {AppContext.BaseDirectory}.");
    }

    [Theory]
    [InlineData("Api", "api")]
    [InlineData("Web", "web")]
    public void The_settings_table_of_the_docs_matches_the_manifest(string host, string name)
    {
        ConfigManifestChecks.Assert(ConfigManifestChecks.DocsTableMatchesManifest(Manifest(host), ConfigurationDocs(), name));
    }

    [Theory]
    [InlineData("Api")]
    [InlineData("Web")]
    public void Every_setting_has_a_description(string host)
    {
        ConfigManifestChecks.Assert(ConfigManifestChecks.SettingsHaveDescriptions(Manifest(host)));
    }

    // The web app in front of nothing: only its registrations are read.
    private sealed class WebFactory : WebApplicationFactory<web::Program>
    {
        protected override void ConfigureWebHost(IWebHostBuilder builder) =>
            builder.UseEnvironment("Production")
                .ConfigureAppConfiguration(configuration => configuration.AddInMemoryCollection(new Dictionary<string, string?>
                {
                    ["Bff:ApiBaseAddress"] = "http://localhost/",
                }));
    }
}
