extern alias web;

using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Trislab.Framework.Bff;

namespace Integration.Tests;

/// <summary>
/// The web app in front of the API, as the browser meets it (D-46 of tl-product-ideas, docs/architecture.md): it serves
/// the front end with nginx's headers, and its BFF signs in through the API, keeps the tokens and gives the browser
/// only an httpOnly cookie.
/// </summary>
public sealed class WebAppTests(ApiFactory api) : IAsyncLifetime
{
    private const string CookieName = "__Host-bff";

    private readonly string _webRoot = Directory.CreateTempSubdirectory("webapp-wwwroot-").FullName;
    private WebFactory _web = default!;

    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    public ValueTask InitializeAsync()
    {
        File.WriteAllText(Path.Combine(_webRoot, "index.html"), "<!doctype html><title>index</title>");
        Directory.CreateDirectory(Path.Combine(_webRoot, "assets"));
        File.WriteAllText(Path.Combine(_webRoot, "assets", "app-0123.js"), "console.log(1);");
        _web = new WebFactory(api, _webRoot);
        return ValueTask.CompletedTask;
    }

    public async ValueTask DisposeAsync()
    {
        await _web.DisposeAsync();
        Directory.Delete(_webRoot, recursive: true);
    }

    [Fact]
    public async Task Takes_the_front_ends_error_reports_at_the_BFF_and_only_with_the_CSRF_header()
    {
        using var browser = Browser();
        var report = () => new HttpRequestMessage(HttpMethod.Post, new Uri("/bff/client-errors", UriKind.Relative))
        {
            Content = JsonContent.Create(new { message = "Render failed", source = "error-boundary", route = "/items" }),
        };

        using var withoutHeader = await browser.SendAsync(report(), Ct);
        var request = report();
        request.Headers.Add(BffDefaults.CsrfHeader, "1");
        using var withHeader = await browser.SendAsync(request, Ct);

        Assert.Equal(HttpStatusCode.Forbidden, withoutHeader.StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, withHeader.StatusCode);
    }

    [Fact]
    public async Task Serves_the_app_on_every_route_with_the_security_headers()
    {
        using var browser = Browser();

        foreach (var path in new[] { "/", "/admin", "/no/such/page" })
        {
            using var response = await browser.GetAsync(new Uri(path, UriKind.Relative), Ct);

            Assert.Equal(HttpStatusCode.OK, response.StatusCode);
            Assert.Contains("<title>index</title>", await response.Content.ReadAsStringAsync(Ct), StringComparison.Ordinal);
            Assert.Equal("no-cache", response.Headers.CacheControl?.ToString());
            Assert.Equal("DENY", response.Headers.GetValues("X-Frame-Options").Single());
            Assert.Equal("nosniff", response.Headers.GetValues("X-Content-Type-Options").Single());
            var csp = response.Headers.GetValues("Content-Security-Policy").Single();
            Assert.Contains("default-src 'self'", csp, StringComparison.Ordinal);
            Assert.Contains("frame-ancestors 'none'", csp, StringComparison.Ordinal);
        }
    }

    [Fact]
    public async Task Keeps_hashed_assets_for_a_year_and_answers_404_for_a_missing_file_or_bff_route()
    {
        using var browser = Browser();

        using var asset = await browser.GetAsync(new Uri("/assets/app-0123.js", UriKind.Relative), Ct);
        Assert.Equal(HttpStatusCode.OK, asset.StatusCode);
        Assert.Equal("public, max-age=31536000, immutable", asset.Headers.CacheControl?.ToString());

        foreach (var path in new[] { "/assets/app-gone.js", "/bff/no-such-route" })
        {
            using var response = await browser.GetAsync(new Uri(path, UriKind.Relative), Ct);
            Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
        }
    }

    [Fact]
    public async Task Config_json_holds_only_platform_and_public_settings_and_the_sso_providers()
    {
        using var browser = Browser();

        using var response = await browser.GetAsync(new Uri("/config.json", UriKind.Relative), Ct);

        Assert.Equal("no-store", response.Headers.CacheControl?.ToString());
        var config = await response.Content.ReadFromJsonAsync<Dictionary<string, string>>(Ct);
        Assert.NotNull(config);
        Assert.Equal("sl-SI", config["PUBLIC_DEFAULT_LANGUAGE"]);
        Assert.Equal("entra", config["PUBLIC_SSO_PROVIDERS"]);
        Assert.All(config.Keys, k => Assert.Matches("^(PLATFORM|PUBLIC)_", k));
        Assert.DoesNotContain(config.Values, v => v.Contains("test-client-secret", StringComparison.Ordinal));

        // A posted form that leads to the provider (linking it, an invitation) is allowed to go there.
        var csp = response.Headers.GetValues("Content-Security-Policy").Single();
        Assert.Contains("form-action 'self' https://login.example.test", csp, StringComparison.Ordinal);
    }

    [Fact]
    public async Task Answers_the_health_probes()
    {
        using var browser = Browser();

        foreach (var path in new[] { "/healthz", "/readyz" })
        {
            using var response = await browser.GetAsync(new Uri(path, UriKind.Relative), Ct);
            Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        }
    }

    [Fact]
    public async Task Signs_in_through_the_bff_with_an_httponly_cookie_and_no_token_in_the_answer()
    {
        using var browser = Browser();

        using var signIn = await SignInAsync(browser);

        Assert.Equal(HttpStatusCode.OK, signIn.StatusCode);
        var body = await signIn.Content.ReadAsStringAsync(Ct);
        Assert.DoesNotContain("accessToken", body, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("refreshToken", body, StringComparison.OrdinalIgnoreCase);
        var cookie = signIn.Headers.GetValues("Set-Cookie").Single(c => c.StartsWith(CookieName + "=", StringComparison.Ordinal));
        Assert.Contains("httponly", cookie, StringComparison.OrdinalIgnoreCase);
        Assert.Contains("secure", cookie, StringComparison.OrdinalIgnoreCase);
        Assert.Contains("samesite=strict", cookie, StringComparison.OrdinalIgnoreCase);

        // The cookie alone opens the staff area: the BFF adds the token.
        using var summary = await browser.GetAsync(new Uri("/api/admin/summary", UriKind.Relative), Ct);
        Assert.Equal(HttpStatusCode.OK, summary.StatusCode);

        using var session = await browser.GetFromJsonAsync<JsonDocument>(new Uri("/bff/session", UriKind.Relative), Ct);
        Assert.True(session!.RootElement.GetProperty("isSignedIn").GetBoolean());
    }

    [Fact]
    public async Task Refuses_an_unsafe_call_without_the_csrf_header()
    {
        using var browser = Browser();
        using var signIn = await SignInAsync(browser);
        Assert.Equal(HttpStatusCode.OK, signIn.StatusCode);

        using var response = await browser.PostAsJsonAsync(new Uri("/api/items", UriKind.Relative), new { name = "forged" }, Ct);

        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
    }

    [Fact]
    public async Task Refuses_an_item_write_without_a_sign_in()
    {
        using var browser = Browser();

        using var request = new HttpRequestMessage(HttpMethod.Post, new Uri("/api/items", UriKind.Relative))
        {
            Content = JsonContent.Create(new { name = "anonymous" }),
        };
        request.Headers.Add(BffDefaults.CsrfHeader, "1");
        using var response = await browser.SendAsync(request, Ct);

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Fact]
    public async Task Sign_out_revokes_the_session_in_the_api()
    {
        using var browser = Browser();
        using var signIn = await SignInAsync(browser);
        var cookie = signIn.Headers.GetValues("Set-Cookie").Single(c => c.StartsWith(CookieName + "=", StringComparison.Ordinal));
        var value = cookie[(CookieName.Length + 1)..cookie.IndexOf(';', StringComparison.Ordinal)];

        using var logout = new HttpRequestMessage(HttpMethod.Post, new Uri("/bff/logout", UriKind.Relative));
        logout.Headers.Add(BffDefaults.CsrfHeader, "1");
        using var loggedOut = await browser.SendAsync(logout, Ct);
        Assert.True(loggedOut.IsSuccessStatusCode, $"sign-out answered {(int)loggedOut.StatusCode}");

        // The old cookie, replayed by another client, no longer opens anything.
        using var replay = Browser(handleCookies: false);
        using var request = new HttpRequestMessage(HttpMethod.Get, new Uri("/api/admin/summary", UriKind.Relative));
        request.Headers.Add("Cookie", $"{CookieName}={value}");
        using var response = await replay.SendAsync(request, Ct);
        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    private HttpClient Browser(bool handleCookies = true) => _web.CreateClient(new WebApplicationFactoryClientOptions
    {
        // The session cookie is Secure: the browser sends it over https only.
        BaseAddress = new Uri("https://localhost"),
        HandleCookies = handleCookies,
        AllowAutoRedirect = false,
    });

    private static Task<HttpResponseMessage> SignInAsync(HttpClient browser)
    {
        var request = new HttpRequestMessage(HttpMethod.Post, new Uri("/api/v1/identity/token/issue", UriKind.Relative))
        {
            Content = JsonContent.Create(new { email = ApiFactory.AdminEmail, password = ApiFactory.AdminPassword }),
        };
        request.Headers.Add(BffDefaults.CsrfHeader, "1");
        return browser.SendAsync(request, Ct);
    }

    /// <summary>The web app with its BFF calling the test API in memory, a single sign-on provider and test files.</summary>
    private sealed class WebFactory(ApiFactory api, string webRoot) : WebApplicationFactory<web::Program>
    {
        protected override void ConfigureWebHost(IWebHostBuilder builder) =>
            builder.UseEnvironment("Production")
                .UseWebRoot(webRoot)
                .ConfigureAppConfiguration(configuration => configuration.AddInMemoryCollection(new Dictionary<string, string?>
                {
                    ["Bff:ApiBaseAddress"] = "http://localhost/",
                    ["Bff:Sso:entra:Authority"] = "https://login.example.test/tenant/v2.0",
                    ["Bff:Sso:entra:ClientId"] = "test-client",
                    ["Bff:Sso:entra:ClientSecret"] = "test-client-secret",
                    ["PUBLIC_DEFAULT_LANGUAGE"] = "sl-SI",
                    ["JWT_SIGNING_KEY"] = "never-in-config-json",
                }))
                .ConfigureServices(services =>
                    services.AddSingleton(new BffApiChannel(api.Server.CreateHandler(), new Uri("http://localhost/"))));
    }
}
