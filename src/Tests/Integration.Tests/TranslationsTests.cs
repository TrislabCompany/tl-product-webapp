using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;

namespace Integration.Tests;

/// <summary>
/// The framework's Translations module in this app: the migrator creates its table, the front end reads the
/// overrides of a namespace without signing in and revalidates them with the ETag, and in this single-tenant
/// app the administrator manages them.
/// </summary>
public class TranslationsTests(ApiFactory factory)
{
    private const string Overrides = "/api/v1/translations/overrides";

    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    [Fact]
    public async Task The_front_end_reads_a_namespace_without_signing_in_and_revalidates_it()
    {
        var client = factory.CreateClient();
        var url = new Uri($"{Overrides}?lng=sl-SI&ns=web.test-{Guid.NewGuid():N}", UriKind.Relative);

        var first = await client.GetAsync(url, Ct);
        Assert.Equal(HttpStatusCode.OK, first.StatusCode);
        Assert.Equal("{}", await first.Content.ReadAsStringAsync(Ct));
        Assert.NotNull(first.Headers.ETag);
        Assert.True(first.Headers.CacheControl?.NoCache);

        using var again = new HttpRequestMessage(HttpMethod.Get, url);
        again.Headers.IfNoneMatch.Add(first.Headers.ETag);
        Assert.Equal(HttpStatusCode.NotModified, (await client.SendAsync(again, Ct)).StatusCode);
    }

    [Fact]
    public async Task The_administrator_changes_a_text_and_the_front_end_sees_it()
    {
        var admin = await SignedInAsync(ApiFactory.AdminEmail, ApiFactory.AdminPassword);
        var ns = $"web.test-{Guid.NewGuid():N}";

        var set = await admin.PutAsJsonAsync(Overrides, new { culture = "sl-SI", @namespace = ns, key = "brand", value = "Moja aplikacija" }, Ct);
        Assert.Equal(HttpStatusCode.OK, set.StatusCode);

        var texts = await factory.CreateClient().GetFromJsonAsync<Dictionary<string, string>>($"{Overrides}?lng=sl-SI&ns={ns}", Ct);
        Assert.Equal("Moja aplikacija", texts!["brand"]);

        var id = (await set.Content.ReadFromJsonAsync<JsonElement>(Ct)).GetProperty("id").GetGuid();
        Assert.Equal(HttpStatusCode.NoContent, (await admin.DeleteAsync(new Uri($"{Overrides}/{id}", UriKind.Relative), Ct)).StatusCode);
    }

    [Fact]
    public async Task Changing_a_text_needs_a_sign_in()
    {
        var set = await factory.CreateClient().PutAsJsonAsync(Overrides, new { culture = "sl-SI", @namespace = "web.common", key = "brand", value = "x" }, Ct);

        Assert.Equal(HttpStatusCode.Unauthorized, set.StatusCode);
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
