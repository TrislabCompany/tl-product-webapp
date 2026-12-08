using System.Diagnostics;
using Npgsql;
using Testcontainers.PostgreSql;

namespace Integration.Tests;

/// <summary>
/// The migrator's demo data on a database that already holds a party of its own (the Parties demo data seeds only an
/// empty register), and run twice. Its own Postgres, so the shared test database stays as the other tests expect it.
/// </summary>
public sealed class DemoDataSeedingTests : IAsyncLifetime
{
    private readonly PostgreSqlContainer _postgres = new PostgreSqlBuilder(
        "postgres:17.11-alpine@sha256:266d3c257594e195b309ae9d1805e54c788f1d7b375f56bf6c367aac6c917e7b").Build();

    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    public async ValueTask InitializeAsync() => await _postgres.StartAsync(Ct);

    public async ValueTask DisposeAsync() => await _postgres.DisposeAsync();

    [Fact]
    public async Task Seeds_the_demo_invoices_next_to_a_party_that_was_there_and_adds_nothing_the_second_time()
    {
        var b = new NpgsqlConnectionStringBuilder(_postgres.GetConnectionString());
        var url = $"postgresql://{b.Username}:{b.Password}@{b.Host}:{b.Port}/trislab_seed_test";

        await RunMigratorAsync(url, testData: false);
        await InsertPartyAsync("Existing Person");

        await RunMigratorAsync(url, testData: true);
        var first = await CountsAsync();

        await RunMigratorAsync(url, testData: true);
        var second = await CountsAsync();

        // The party that was there stays, and the invoice demo data made the two it needs; the five demo parties were skipped.
        Assert.Equal(3, first.Parties);
        Assert.Equal(2, first.Customers);
        Assert.Equal(first, second);
    }

    private async Task<(long Parties, long Customers)> CountsAsync()
    {
        await using var connection = await OpenAsync();
        return (await ScalarAsync(connection, "select count(*) from parties.\"Parties\""),
            await ScalarAsync(connection, "select count(*) from invoicedocuments.\"CustomerProfiles\""));
    }

    private static async Task<long> ScalarAsync(NpgsqlConnection connection, string sql)
    {
        await using var command = new NpgsqlCommand(sql, connection);
        return (long)(await command.ExecuteScalarAsync(Ct))!;
    }

    private async Task<NpgsqlConnection> OpenAsync()
    {
        var b = new NpgsqlConnectionStringBuilder(_postgres.GetConnectionString()) { Database = "trislab_seed_test" };
        var connection = new NpgsqlConnection(b.ConnectionString);
        await connection.OpenAsync(Ct);
        return connection;
    }

    private async Task InsertPartyAsync(string name)
    {
        await using var connection = await OpenAsync();
        await using var command = new NpgsqlCommand(
            "insert into parties.\"Parties\" (\"Id\", \"Kind\", \"Name\", \"MarketingStatus\", \"DoNotContact\", \"CreatedAtUtc\", \"IsDeleted\", \"TenantId\") " +
            "values (@id, 'Person', @name, 'Unknown', false, now(), false, 'app')",
            connection);
        command.Parameters.AddWithValue("id", Guid.NewGuid());
        command.Parameters.AddWithValue("name", name);
        await command.ExecuteNonQueryAsync(Ct);
    }

    // As ApiFactory runs it: the migrator as in its image, with the platform's settings from the environment.
    private static async Task RunMigratorAsync(string databaseUrl, bool testData)
    {
        var start = new ProcessStartInfo("dotnet", $"\"{Path.Combine(AppContext.BaseDirectory, "Migrator.dll")}\"")
        {
            RedirectStandardOutput = true,
            RedirectStandardError = true,
        };
        start.Environment["DATABASE_URL"] = databaseUrl;
        start.Environment["PLATFORM_ENVIRONMENT"] = "test";
        start.Environment["JWT_SIGNING_KEY"] = "integration-test-signing-key-integration-test-signing-key";
        start.Environment["FrontendOptions__DefaultOrigin"] = "http://localhost:8080";
        start.Environment["SEED_ADMIN_PASSWORD"] = ApiFactory.AdminPassword;
        start.Environment["SEED_TEST_DATA"] = testData ? "true" : "false";
        using var process = Process.Start(start)!;
        var output = process.StandardOutput.ReadToEndAsync(Ct);
        var error = process.StandardError.ReadToEndAsync(Ct);
        await process.WaitForExitAsync(Ct);
        if (process.ExitCode != 0)
        {
            throw new InvalidOperationException($"The migrator failed ({process.ExitCode}): {await output}{await error}");
        }
    }
}
