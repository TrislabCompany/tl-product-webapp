using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Api.Features.Health;
using Api.Features.Items;
using Microsoft.AspNetCore.Builder;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;
using Trislab.Framework.Web.RateLimiting;

namespace Integration.Tests;

public class ApiTests(ApiFactory factory)
{
    private readonly HttpClient _client = factory.CreateClient();

    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    [Theory]
    [InlineData("/healthz")]
    [InlineData("/readyz")]
    public async Task Is_alive_and_ready(string path)
    {
        var response = await _client.GetAsync(new Uri(path, UriKind.Relative), Ct);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }

    [Fact]
    public async Task Answers_health_info_with_the_environment()
    {
        var info = await _client.GetFromJsonAsync<HealthInfoEndpoints.HealthInfo>("/api/health/info", Ct);

        Assert.Equal("api", info!.Name);
        Assert.Equal("test", info.Environment);
    }

    [Fact]
    public async Task Lists_the_seed_data()
    {
        var items = await _client.GetFromJsonAsync<List<Item>>("/api/items", Ct);

        Assert.Contains(items!, i => i.Name == "Read the README");
    }

    [Fact]
    public async Task Adds_changes_and_deletes_an_item()
    {
        var client = await SignedInAsync(ApiFactory.AdminEmail, ApiFactory.AdminPassword);

        var created = await client.PostAsJsonAsync("/api/items", new { name = "  Write a test  " }, Ct);
        Assert.Equal(HttpStatusCode.Created, created.StatusCode);
        var item = (await created.Content.ReadFromJsonAsync<Item>(Ct))!;
        Assert.Equal("Write a test", item.Name);

        var changed = await client.PutAsJsonAsync($"/api/items/{item.Id}", new { name = "Write two tests", done = true }, Ct);
        Assert.Equal(HttpStatusCode.OK, changed.StatusCode);
        Assert.True((await changed.Content.ReadFromJsonAsync<Item>(Ct))!.Done);

        Assert.Equal(HttpStatusCode.NoContent, (await client.DeleteAsync(new Uri($"/api/items/{item.Id}", UriKind.Relative), Ct)).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await client.DeleteAsync(new Uri($"/api/items/{item.Id}", UriKind.Relative), Ct)).StatusCode);
    }

    [Fact]
    public async Task Refuses_item_writes_without_a_sign_in()
    {
        Assert.Equal(HttpStatusCode.Unauthorized, (await _client.PostAsJsonAsync("/api/items", new { name = "Anonymous" }, Ct)).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await _client.PutAsJsonAsync("/api/items/1", new { name = "Anonymous" }, Ct)).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await _client.DeleteAsync(new Uri("/api/items/1", UriKind.Relative), Ct)).StatusCode);
    }

    [Fact]
    public async Task Refuses_item_writes_to_a_user_without_the_permission()
    {
        var user = await SignedInAsync("user@trislab.com", "123qweASD1qasw2#ED");

        Assert.Equal(HttpStatusCode.Forbidden, (await user.PostAsJsonAsync("/api/items", new { name = "Not mine" }, Ct)).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await user.PutAsJsonAsync("/api/items/1", new { name = "Not mine" }, Ct)).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await user.DeleteAsync(new Uri("/api/items/1", UriKind.Relative), Ct)).StatusCode);
    }

    [Fact]
    public void Runs_with_rate_limiting_on_as_appsettings_ships_it()
    {
        // The test host runs as Production and doesn't set Enabled: the value is appsettings.json's.
        var options = factory.Services.GetRequiredService<IOptions<RateLimitingOptions>>().Value;

        Assert.True(options.Enabled);
    }

    [Fact]
    public void Takes_the_client_address_from_the_private_proxies_in_front_of_it()
    {
        // In a stamp the API has internal ingress only, behind the web app's ingress, the web app's BFF and its own ingress: without
        // trusting those hops every visitor would share the proxy's address, and one sign-in limit of 10 a minute.
        var forwarded = factory.Services.GetRequiredService<IOptions<ForwardedHeadersOptions>>().Value;

        Assert.Contains(forwarded.KnownIPNetworks, n => n.ToString() == "10.0.0.0/8");
        Assert.Contains(forwarded.KnownIPNetworks, n => n.ToString() == "172.16.0.0/12");
        Assert.Equal(3, forwarded.ForwardLimit);
    }

    [Fact]
    public async Task Refuses_a_request_without_sign_in_unless_the_endpoint_is_public()
    {
        // The framework protects every endpoint by default: the list of items and the health info opt out.
        var response = await _client.GetAsync(new Uri("/api/v1/identity/users", UriKind.Relative), Ct);

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Fact]
    public async Task Signs_the_first_administrator_in_without_a_tenant_header()
    {
        // Single-tenant mode: the server resolves the one tenant, so sign-in takes no `tenant` header.
        var response = await _client.PostAsJsonAsync(
            "/api/v1/identity/token/issue", new { email = ApiFactory.AdminEmail, password = ApiFactory.AdminPassword }, Ct);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var token = await response.Content.ReadFromJsonAsync<System.Text.Json.JsonElement>(Ct);
        Assert.False(string.IsNullOrEmpty(token.GetProperty("accessToken").GetString()));
    }

    [Fact]
    public async Task Signs_the_demo_user_in_with_the_test_data()
    {
        var response = await _client.PostAsJsonAsync(
            "/api/v1/identity/token/issue", new { email = "user@trislab.com", password = "123qweASD1qasw2#ED" }, Ct);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }

    [Fact]
    public async Task Rejects_an_item_without_a_name()
    {
        var client = await SignedInAsync(ApiFactory.AdminEmail, ApiFactory.AdminPassword);

        var response = await client.PostAsJsonAsync("/api/items", new { name = " " }, Ct);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    private async Task<HttpClient> SignedInAsync(string email, string password)
    {
        var client = factory.CreateClient();
        var response = await client.PostAsJsonAsync("/api/v1/identity/token/issue", new { email, password }, Ct);
        response.EnsureSuccessStatusCode();
        var token = (await response.Content.ReadFromJsonAsync<JsonElement>(Ct)).GetProperty("accessToken").GetString();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token);
        return client;
    }
}
