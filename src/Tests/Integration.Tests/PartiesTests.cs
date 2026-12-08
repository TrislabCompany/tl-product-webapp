using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;

namespace Integration.Tests;

/// <summary>
/// Parties, registered in single-tenant mode before InvoiceDocuments, after the real migrator and its demo data
/// (the framework's PartiesDemoData). The module's own rules are tested in tl-framework; this checks that the
/// starter wires it: the routes answer, the demo parties are there, and a
/// user without the permissions gets nothing.
/// </summary>
public class PartiesTests(ApiFactory factory)
{
    private const string Parties = "/api/v1/parties";

    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    [Fact]
    public async Task The_administrator_sees_the_demo_parties()
    {
        var client = await SignedInAsync(ApiFactory.AdminEmail, ApiFactory.AdminPassword);

        var page = await client.GetFromJsonAsync<JsonElement>($"{Parties}?pageSize=50", Ct);
        var names = page.GetProperty("items").EnumerateArray().Select(p => p.GetProperty("name").GetString()).ToList();

        Assert.Contains("Example Builders Ltd", names);
        Assert.Contains("Marko Sample", names);
        Assert.True(names.Count >= 5);
    }

    [Fact]
    public async Task The_staff_role_may_not_delete_a_party()
    {
        var admin = await SignedInAsync(ApiFactory.AdminEmail, ApiFactory.AdminPassword);
        var page = await admin.GetFromJsonAsync<JsonElement>($"{Parties}?pageSize=1", Ct);
        var id = page.GetProperty("items")[0].GetProperty("id").GetGuid();
        var staff = await SignedInAsync("staff@trislab.com", "123qweASD1qasw2#ED");

        var response = await staff.DeleteAsync(new Uri($"{Parties}/{id}", UriKind.Relative), Ct);

        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
    }

    [Fact]
    public async Task A_user_without_the_permissions_gets_403_and_no_one_signed_out_gets_in()
    {
        var user = await SignedInAsync("user@trislab.com", "123qweASD1qasw2#ED");
        var anonymous = factory.CreateClient();

        var forbidden = await user.GetAsync(new Uri(Parties, UriKind.Relative), Ct);
        var unauthorized = await anonymous.GetAsync(new Uri(Parties, UriKind.Relative), Ct);

        Assert.Equal(HttpStatusCode.Forbidden, forbidden.StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, unauthorized.StatusCode);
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
