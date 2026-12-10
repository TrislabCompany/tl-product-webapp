#!/usr/bin/env node
// Adds a product module: a runtime project and its Contracts project under src/Modules/<Name>/, with its own schema,
// a first migration, one permission, one query and endpoint, its tests, and the lines that register it. The skill
// `add-module` (.agents/skills/add-module/SKILL.md) explains when a module is the right unit; this is the mechanics.
//
//   node scripts/add-module.mjs <Name>                # Name is PascalCase, e.g. Timesheets
//   node scripts/add-module.mjs <Name> --order 1010   # the load order; default is 1000, or 10 after the last product module
//   node scripts/add-module.mjs <Name> --dry-run      # print what would be written, change nothing
//   node scripts/add-module.mjs <Name> --no-migration # skip `dotnet ef migrations add Baseline`
//   node scripts/add-module.mjs <Name> --root <dir>   # work in another copy of the repository (the sample-module test)
//
// The registration lines are inserted before the `add-module:` markers in src/Api/Api.csproj, src/Api/Program.cs,
// src/Migrator/Program.cs, src/App.slnx and src/Tests/Architecture.Tests/Architecture.Tests.csproj.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const FIRST_ORDER = 1000; // a product's own modules load after the framework's (docs/modules.md)
export const PREFIX = 'Trislab.Modules';

// Names the framework's modules and building blocks use (a module of the same name would clash in its packages and schemas).
export const FRAMEWORK_MODULES = ['identity', 'auditing', 'files', 'notifications', 'translations', 'webhooks', 'invoicedocuments', 'multitenancy', 'subscriptionsusage', 'catalog', 'tickets', 'chat', 'public', 'tenant', 'tenants', 'web', 'shared', 'persistence', 'eventing', 'tenancy', 'caching', 'bff', 'testing', 'core', 'jobs', 'mailing'];

export const NAME_PATTERN = /^[A-Z][A-Za-z0-9]{1,40}$/;

/** The files of a module, path (relative to the repository root) -> text. */
export function moduleFiles(name, order) {
  const lower = name.toLowerCase();
  const ns = `${PREFIX}.${name}`;
  const rt = `src/Modules/${name}/Modules.${name}`;
  const ct = `${rt}.Contracts`;
  return {
    [`${ct}/Modules.${name}.Contracts.csproj`]: `<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup>
    <RootNamespace>${ns}.Contracts</RootNamespace>
    <AssemblyName>${ns}.Contracts</AssemblyName>
  </PropertyGroup>
  <!-- The public face of the module: what another module may use. It references no module's runtime project. -->
  <ItemGroup>
    <PackageReference Include="Mediator.Abstractions" />
    <PackageReference Include="Trislab.Framework.Shared" />
  </ItemGroup>
</Project>
`,
    [`${ct}/${name}ContractsMarker.cs`]: `namespace ${ns}.Contracts;

/// <summary>Marks this assembly for the mediator's assembly list (src/Api/Program.cs).</summary>
public sealed class ${name}ContractsMarker
{
}
`,
    [`${ct}/Authorization/${name}Permissions.cs`]: `using Trislab.Framework.Shared.Constants;

namespace ${ns}.Contracts.Authorization;

public static class ${name}Permissions
{
    public static class Entries
    {
        public const string Resource = "${name}";
        public const string View = $"Permissions.{Resource}.View";
    }

    public static IReadOnlyList<TrislabPermission> All { get; } =
    [
        new("View ${name}", ActionConstants.View, Entries.Resource),
    ];
}
`,
    [`${ct}/v1/ListEntries/List${name}EntriesQuery.cs`]: `using Mediator;

namespace ${ns}.Contracts.v1.ListEntries;

public sealed record List${name}EntriesQuery : IQuery<IReadOnlyList<${name}EntryDto>>;

public sealed record ${name}EntryDto(Guid Id, string Name, DateTime CreatedAtUtc);
`,
    [`${rt}/Modules.${name}.csproj`]: `<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup>
    <RootNamespace>${ns}</RootNamespace>
    <AssemblyName>${ns}</AssemblyName>
  </PropertyGroup>
  <!-- The module's code: internal to the module. Another module references only ${ns}.Contracts. -->
  <ItemGroup>
    <PackageReference Include="Mediator.Abstractions" />
    <PackageReference Include="Trislab.Framework.Persistence" />
    <PackageReference Include="Trislab.Framework.Shared" />
    <PackageReference Include="Trislab.Framework.Web" />
    <PackageReference Include="Npgsql.EntityFrameworkCore.PostgreSQL" />
  </ItemGroup>
  <ItemGroup>
    <FrameworkReference Include="Microsoft.AspNetCore.App" />
    <Using Include="Microsoft.AspNetCore.Builder" />
    <Using Include="Microsoft.AspNetCore.Http" />
    <Using Include="Microsoft.AspNetCore.Routing" />
    <Using Include="Microsoft.Extensions.DependencyInjection" />
    <Using Include="Microsoft.Extensions.Hosting" />
  </ItemGroup>
  <ItemGroup>
    <ProjectReference Include="..\\Modules.${name}.Contracts\\Modules.${name}.Contracts.csproj" />
  </ItemGroup>
</Project>
`,
    [`${rt}/${name}Module.cs`]: `using Asp.Versioning;
using Trislab.Framework.Persistence;
using Trislab.Framework.Shared.Constants;
using Trislab.Framework.Shared.Multitenancy;
using Trislab.Framework.Web.Modules;
using ${ns}.Contracts.Authorization;
using ${ns}.Data;
using ${ns}.Features.v1.ListEntries;

// The order says when the module loads: a product's own modules come after the framework's (1000 and up).
[assembly: TrislabModule(typeof(${ns}.${name}Module), ${order})]

namespace ${ns};

public sealed class ${name}Module : IModule
{
    /// <summary>Works with and without a tenant catalog; a webapp runs in single-tenant mode.</summary>
    public TenancyModes SupportedTenancyModes => TenancyModes.All;

    public void ConfigureServices(IHostApplicationBuilder builder)
    {
        ArgumentNullException.ThrowIfNull(builder);

        PermissionConstants.Register(${name}Permissions.All);

        builder.Services.AddTrislabDbContext<${name}DbContext>(${name}DbContext.Schema);
        builder.Services.AddScoped<IDbInitializer, ${name}DbInitializer>();
        builder.Services.AddHealthChecks().AddDbContextCheck<${name}DbContext>(name: "db:${lower}");
    }

    public void ConfigureMiddleware(IApplicationBuilder app)
    {
    }

    public void MapEndpoints(IEndpointRouteBuilder endpoints)
    {
        ArgumentNullException.ThrowIfNull(endpoints);

        var versionSet = endpoints.NewApiVersionSet().HasApiVersion(new ApiVersion(1)).ReportApiVersions().Build();
        var group = endpoints
            .MapGroup("api/v{version:apiVersion}/${lower}")
            .WithTags("${name}")
            .WithApiVersionSet(versionSet)
            .RequireAuthorization();

        group.MapList${name}EntriesEndpoint();
    }
}
`,
    [`${rt}/Domain/${name}Entry.cs`]: `using Trislab.Framework.Core.Domain;

namespace ${ns}.Domain;

/// <summary>The module's sample entity: replace it with the module's own.</summary>
public sealed class ${name}Entry : BaseEntity<Guid>
{
    public const int NameMaxLength = 200;

    public string Name { get; private set; } = default!;

    public DateTime CreatedAtUtc { get; private set; }

    private ${name}Entry()
    {
    }

    public static ${name}Entry Create(string name)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(name);

        return new ${name}Entry { Id = Guid.CreateVersion7(), Name = name.Trim(), CreatedAtUtc = TimeProvider.System.GetUtcNow().UtcDateTime };
    }
}
`,
    [`${rt}/Data/${name}DbContext.cs`]: `using Finbuckle.MultiTenant.Abstractions;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Options;
using Trislab.Framework.Persistence.Context;
using Trislab.Framework.Shared.Multitenancy;
using Trislab.Framework.Shared.Persistence;
using ${ns}.Domain;

namespace ${ns}.Data;

public sealed class ${name}DbContext : BaseDbContext
{
    /// <summary>The module's own schema. No other module reads or writes it, and this module touches no other schema.</summary>
    public const string Schema = "${lower}";

    public ${name}DbContext(
        ITenantAccessor multiTenantContextAccessor,
        DbContextOptions<${name}DbContext> options,
        IOptions<DatabaseOptions> settings,
        IHostEnvironment environment) : base(multiTenantContextAccessor, options, settings, environment)
    {
    }

    public DbSet<${name}Entry> Entries => Set<${name}Entry>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        ArgumentNullException.ThrowIfNull(modelBuilder);
        modelBuilder.HasDefaultSchema(Schema);
        modelBuilder.ApplyConfigurationsFromAssembly(typeof(${name}DbContext).Assembly);
        // The base runs last: it applies the tenant and soft-delete filters to the finished model.
        base.OnModelCreating(modelBuilder);
    }
}
`,
    [`${rt}/Data/${name}EntryConfiguration.cs`]: `using Finbuckle.MultiTenant.EntityFrameworkCore.Extensions;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using ${ns}.Domain;

namespace ${ns}.Data;

public sealed class ${name}EntryConfiguration : IEntityTypeConfiguration<${name}Entry>
{
    public void Configure(EntityTypeBuilder<${name}Entry> builder)
    {
        ArgumentNullException.ThrowIfNull(builder);
        builder.ToTable("Entries", ${name}DbContext.Schema);
        builder.IsMultiTenant<string>();
        builder.HasKey(x => x.Id);
        builder.Property(x => x.Name).IsRequired().HasMaxLength(${name}Entry.NameMaxLength);
        builder.Ignore(x => x.DomainEvents);
    }
}
`,
    [`${rt}/Data/${name}DbInitializer.cs`]: `using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Trislab.Framework.Persistence;

namespace ${ns}.Data;

public sealed class ${name}DbInitializer(${name}DbContext dbContext, ILogger<${name}DbInitializer> logger) : IDbInitializer
{
    public async Task MigrateAsync(CancellationToken cancellationToken)
    {
        if ((await dbContext.Database.GetPendingMigrationsAsync(cancellationToken).ConfigureAwait(false)).Any())
        {
            await dbContext.Database.MigrateAsync(cancellationToken).ConfigureAwait(false);
            logger.LogInformation("[${name}] applied migrations");
        }
    }

    public Task SeedAsync(CancellationToken cancellationToken) => Task.CompletedTask;
}
`,
    [`${rt}/Features/v1/ListEntries/List${name}EntriesEndpoint.cs`]: `using Trislab.Framework.Shared.Identity.Authorization;
using Mediator;
using ${ns}.Contracts.Authorization;
using ${ns}.Contracts.v1.ListEntries;

namespace ${ns}.Features.v1.ListEntries;

public static class List${name}EntriesEndpoint
{
    internal static RouteHandlerBuilder MapList${name}EntriesEndpoint(this IEndpointRouteBuilder endpoints)
    {
        return endpoints.MapGet("/entries", async (IMediator mediator, CancellationToken ct) =>
                TypedResults.Ok(await mediator.Send(new List${name}EntriesQuery(), ct)))
            .WithName("List${name}Entries")
            .WithSummary("List the entries of ${name}")
            .RequirePermission(${name}Permissions.Entries.View);
    }
}
`,
    [`${rt}/Features/v1/ListEntries/List${name}EntriesQueryHandler.cs`]: `using Mediator;
using Microsoft.EntityFrameworkCore;
using ${ns}.Contracts.v1.ListEntries;
using ${ns}.Data;

namespace ${ns}.Features.v1.ListEntries;

public sealed class List${name}EntriesQueryHandler(${name}DbContext dbContext)
    : IQueryHandler<List${name}EntriesQuery, IReadOnlyList<${name}EntryDto>>
{
    public async ValueTask<IReadOnlyList<${name}EntryDto>> Handle(List${name}EntriesQuery query, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(query);

        return await dbContext.Entries
            .AsNoTracking()
            .OrderBy(e => e.CreatedAtUtc)
            .Select(e => new ${name}EntryDto(e.Id, e.Name, e.CreatedAtUtc))
            .ToListAsync(cancellationToken)
            .ConfigureAwait(false);
    }
}
`,
    // The data model (D-51): the sample entity, in business terms; the person replaces it with the agreed one (add-module, step 0).
    [`src/Modules/${name}/data-model.md`]: `# ${name} data model

## Entities

### ${name}Entry

The sample entity of the scaffold. Replace it with the module's own entities.

| Field | Kind | Meaning | Required |
| --- | --- | --- | --- |
| \`Name\` | text | What a person calls the entry; at most 200 characters | yes |
| \`CreatedOnUtc\` | date and time | When the entry was created, in UTC | yes |

## Demo data

None yet.
`,
    // The module's own tests: structure (no Docker) and, in Integration.Tests, the endpoint after the real migrator.
    [`src/Tests/Architecture.Tests/${name}ModuleTests.cs`]: `using System.Reflection;
using Trislab.Framework.Testing;
using Trislab.Framework.Web.Modules;
using ${ns};
using ${ns}.Contracts.Authorization;
using ${ns}.Data;

namespace Architecture.Tests;

public sealed class ${name}ModuleTests
{
    [Fact]
    public void Loads_after_the_framework_modules()
    {
        var attribute = typeof(${name}Module).Assembly.GetCustomAttributes<TrislabModuleAttribute>().Single();

        Assert.Equal(typeof(${name}Module), attribute.ModuleType);
        Assert.True(attribute.Order >= ${FIRST_ORDER}, "a product module's order is 1000 or more");
    }

    [Fact]
    public void Is_found_by_the_boundary_checks()
    {
        Assert.Contains(typeof(${name}Module).Assembly, ModuleBoundaryChecks.DiscoverModules());
    }

    [Fact]
    public void Owns_the_schema_named_for_it()
    {
        Assert.Equal("${lower}", ${name}DbContext.Schema);
    }

    [Fact]
    public void Its_permissions_are_in_its_contracts_and_named_for_it()
    {
        Assert.All(${name}Permissions.All, p => Assert.Equal("${name}", p.Resource));
    }
}
`,
    [`src/Tests/Integration.Tests/${name}ModuleTests.cs`]: `using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.DependencyInjection;
using Trislab.Framework.Shared.Identity.Authorization;
using ${ns}.Contracts.Authorization;

namespace Integration.Tests;

/// <summary>The ${name} module's endpoint, on the API that started after the real migrator (so after its Baseline migration).</summary>
public class ${name}ModuleTests(ApiFactory factory)
{
    private const string EntriesPath = "/api/v1/${lower}/entries";

    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    [Fact]
    public void The_entries_endpoint_requires_the_view_permission_and_is_not_anonymous()
    {
        var endpoint = factory.Services.GetRequiredService<EndpointDataSource>().Endpoints
            .OfType<RouteEndpoint>()
            .Single(e => e.RoutePattern.RawText == "api/v{version:apiVersion}/${lower}/entries");

        Assert.Null(endpoint.Metadata.GetMetadata<IAllowAnonymous>());
        var permissions = endpoint.Metadata.GetOrderedMetadata<IRequiredPermissionMetadata>().SelectMany(m => m.RequiredPermissions);
        Assert.Contains(${name}Permissions.Entries.View, permissions);
    }

    [Fact]
    public async Task Answers_401_without_a_sign_in()
    {
        var response = await factory.CreateClient().GetAsync(new Uri(EntriesPath, UriKind.Relative), Ct);

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Fact]
    public async Task Answers_403_to_a_signed_in_user_without_the_view_permission()
    {
        var client = await SignedInAsync("user@trislab.com", "123qweASD1qasw2#ED");

        var response = await client.GetAsync(new Uri(EntriesPath, UriKind.Relative), Ct);

        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
    }

    // Reaches the handler and the module's own table, so it proves the Baseline migration and the model.
    [Fact]
    public async Task Lists_no_entries_for_a_user_with_the_view_permission_on_a_fresh_database()
    {
        var client = await SignedInAsync(ApiFactory.AdminEmail, ApiFactory.AdminPassword);

        var response = await client.GetAsync(new Uri(EntriesPath, UriKind.Relative), Ct);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal(0, (await response.Content.ReadFromJsonAsync<JsonElement>(Ct)).GetArrayLength());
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
`,
  };
}

/** Inserts `text` (one or more lines) before the line holding `marker`, with that line's indentation. */
export function insertBeforeMarker(source, marker, text) {
  const eol = source.includes('\r\n') ? '\r\n' : '\n';
  const lines = source.split(eol);
  const index = lines.findIndex((l) => l.includes(marker));
  if (index < 0) throw new Error(`the marker "${marker}" is missing`);
  const indent = lines[index].match(/^\s*/)[0];
  const added = text.split('\n').map((l) => indent + l);
  return [...lines.slice(0, index), ...added, ...lines.slice(index)].join(eol);
}

/** The registration edits: file -> [marker, text]. */
export function registrations(name) {
  const ns = `${PREFIX}.${name}`;
  return [
    ['src/Api/Api.csproj', 'add-module:references', `<ProjectReference Include="..\\Modules\\${name}\\Modules.${name}\\Modules.${name}.csproj" />`],
    ['src/Tests/Architecture.Tests/Architecture.Tests.csproj', 'add-module:references', `<ProjectReference Include="..\\..\\Modules\\${name}\\Modules.${name}\\Modules.${name}.csproj" />`],
    ['src/App.slnx', '<Folder Name="/Tests/">',
      `<Folder Name="/Modules/${name}/">
  <Project Path="Modules/${name}/Modules.${name}/Modules.${name}.csproj" />
  <Project Path="Modules/${name}/Modules.${name}.Contracts/Modules.${name}.Contracts.csproj" />
</Folder>`],
    ['src/Api/Program.cs', 'add-module:mediator', `typeof(${ns}.Contracts.${name}ContractsMarker),\ntypeof(${ns}.${name}Module),`],
    ['src/Api/Program.cs', 'add-module:assemblies', `typeof(${ns}.${name}Module).Assembly,`],
    ['src/Migrator/Program.cs', 'add-module:assemblies', `typeof(${ns}.${name}Module).Assembly,`],
  ];
}

/** The product modules in src/Modules: their folder name and load order. */
export function existingModules(root) {
  const modules = join(root, 'src', 'Modules');
  if (!existsSync(modules)) return [];
  const found = [];
  for (const dir of readdirSync(modules)) {
    const file = join(modules, dir, `Modules.${dir}`, `${dir}Module.cs`);
    if (!existsSync(file)) continue;
    const match = /\[assembly: TrislabModule\([^)]*\), (\d+)\)\]/.exec(readFileSync(file, 'utf8'));
    found.push({ name: dir, order: match ? Number(match[1]) : undefined });
  }
  return found;
}

/** The order of the next module: FIRST_ORDER, or 10 after the highest one in src/Modules. */
export function nextOrder(root) {
  const orders = existingModules(root).map((m) => m.order).filter((o) => o !== undefined);
  return orders.length === 0 ? FIRST_ORDER : Math.max(FIRST_ORDER - 10, ...orders) + 10;
}

/** The problems that make a name unusable: a framework module's name, or one that clashes with a module of the product. */
export function nameProblems(root, name) {
  const problems = [];
  const props = readFileSync(join(root, 'src', 'Directory.Packages.props'), 'utf8');
  if (new RegExp(String.raw`Include="Trislab\.(Modules|Framework)\.${name}(\.|")`, 'i').test(props) || FRAMEWORK_MODULES.includes(name.toLowerCase())) {
    problems.push(`"${name}" is the name of a framework module or building block: choose another`);
  }
  for (const m of existingModules(root)) {
    if (m.name.toLowerCase() === name.toLowerCase()) problems.push(`the module ${m.name} exists already, and its schema is the same`);
  }
  return problems;
}

function run(root, command, args) {
  // dotnet ef starts the API host to build the context; the host wants DATABASE_URL, and no connection is made.
  // The port is this repository's Postgres (ports.json), also when --root is a copy of the sources.
  const { ports } = JSON.parse(readFileSync(new URL('../ports.json', import.meta.url), 'utf8'));
  const env = { ...process.env, DATABASE_URL: process.env.DATABASE_URL ?? `postgresql://app:app@localhost:${ports.postgres}/app` };
  execFileSync(command, args, { cwd: root, env, stdio: ['ignore', 'inherit', 'inherit'] });
}

/** Adds the module. Returns the written paths. */
export function addModule(root, name, { order, dryRun = false, migration = true } = {}) {
  if (!NAME_PATTERN.test(name)) throw new Error(`"${name}" is not a PascalCase module name (letters and digits, e.g. Timesheets)`);
  const problems = nameProblems(root, name);
  if (problems.length > 0) throw new Error(problems.join('; '));
  const finalOrder = order ?? nextOrder(root);
  const clash = existingModules(root).find((m) => m.order === finalOrder);
  if (clash) throw new Error(`the order ${finalOrder} is the order of the module ${clash.name}: every module has its own`);
  if (finalOrder < FIRST_ORDER) throw new Error(`the order is ${finalOrder}: a product module's order is ${FIRST_ORDER} or more`);

  const files = moduleFiles(name, finalOrder);
  const edits = registrations(name);
  // Nothing is overwritten and nothing is registered twice: every target file and every line must be new.
  const existing = Object.keys(files).filter((f) => existsSync(join(root, f)));
  if (existing.length > 0) throw new Error(`these files exist already: ${existing.join(', ')}`);
  // Read and check every edit before writing anything.
  const edited = new Map();
  for (const [file, marker, text] of edits) {
    const current = edited.get(file) ?? readFileSync(join(root, file), 'utf8');
    if (current.includes(text.split('\n')[0])) throw new Error(`${file} registers ${name} already`);
    edited.set(file, insertBeforeMarker(current, marker, text));
  }
  if (dryRun) return [...Object.keys(files), ...edited.keys()];

  for (const [file, text] of Object.entries(files)) {
    const target = join(root, file);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, text);
  }
  for (const [file, text] of edited) writeFileSync(join(root, file), text);

  const rt = `src/Modules/${name}/Modules.${name}`;
  if (migration) {
    try {
      run(root, 'dotnet', ['tool', 'restore']);
      run(root, 'dotnet', ['restore', 'src/App.slnx']);
      run(root, 'dotnet', ['ef', 'migrations', 'add', 'Baseline', '--project', `${rt}/Modules.${name}.csproj`, '--startup-project', 'src/Api',
        '--context', `${name}DbContext`, '--output-dir', 'Migrations']);
    } catch (error) {
      // Everything was checked before the first write, so the module is whole except its migration.
      throw new Error(`the module is added and registered, but its Baseline migration failed (${error.message}); fix the build, then run the dotnet ef command of the add-module skill, step 2`);
    }
  }
  return [...Object.keys(files), ...edited.keys()];
}

function main(argv) {
  const args = argv.slice(2);
  const flag = (f) => args.includes(f);
  const value = (f) => (args.includes(f) ? args[args.indexOf(f) + 1] : undefined);
  const name = args.find((a, i) => !a.startsWith('--') && !['--order', '--root'].includes(args[i - 1]));
  if (!name || flag('-h') || flag('--help')) {
    console.log('Usage: node scripts/add-module.mjs <Name> [--order N] [--dry-run] [--no-migration] [--root <dir>]');
    return name ? 0 : 1;
  }
  const root = resolve(value('--root') ?? join(dirname(fileURLToPath(import.meta.url)), '..'));
  try {
    const written = addModule(root, name, { order: value('--order') ? Number(value('--order')) : undefined, dryRun: flag('--dry-run'), migration: !flag('--no-migration') });
    console.log(`${flag('--dry-run') ? 'Would write or change' : 'Wrote or changed'} ${written.length} files for the module ${name}.`);
    if (!flag('--dry-run')) console.log('Next: dotnet build src/App.slnx && node scripts/api-contract.mjs && dotnet test src/Tests/Architecture.Tests');
    return 0;
  } catch (error) {
    console.error(`add-module: ${error.message}`);
    return 1;
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) process.exitCode = main(process.argv);
