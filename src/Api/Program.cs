using System.Reflection;
using System.Text.Json.Serialization;
using Api.Data;
using Api.Features.Health;
using Api.Features.Staff; // feature:staff-area
using Api.Features.Items;
using Api.Platform;
using Microsoft.AspNetCore.Diagnostics.HealthChecks;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Trislab.Framework.Eventing;
using Trislab.Framework.Shared.Health;
using Trislab.Framework.Shared.Multitenancy;
using Trislab.Framework.Tenancy;
using Trislab.Framework.Web;
using Trislab.Framework.Web.Modules;
using Trislab.Modules.Auditing; // module:auditing
using Trislab.Modules.Files; // module:files
using Trislab.Modules.Identity; // module:identity
using Trislab.Modules.InvoiceDocuments; // module:invoice-documents
using Trislab.Modules.InvoiceDocuments.Si; // module:invoice-documents
using Trislab.Modules.Identity.Contracts.v1.Tokens.TokenGeneration; // module:identity
using Trislab.Modules.Identity.Features.v1.Tokens.TokenGeneration; // module:identity
using Trislab.Modules.Notifications; // module:notifications
using Trislab.Modules.Translations; // module:translations
using Trislab.Modules.Webhooks; // module:webhooks

var builder = WebApplication.CreateBuilder(args);

// The platform's settings, such as DATABASE_URL, become the options the framework reads, and only here.
builder.Configuration.AddPlatformSettings();

// Enums travel as string names, as the framework's own API sends them.
builder.Services.ConfigureHttpJsonOptions(options => options.SerializerOptions.Converters.Add(new JsonStringEnumConverter()));

if (builder.Environment.IsProduction())
{
    // Postgres and the signing key of the sign-in tokens are required; everything else falls back to what
    // needs no service (an in-memory cache, mail only logged).
    foreach (var (key, setting) in new[] { ("DatabaseOptions:ConnectionString", "DATABASE_URL"), ("JwtOptions:SigningKey", "JWT_SIGNING_KEY") })
    {
        if (string.IsNullOrWhiteSpace(builder.Configuration[key]))
        {
            throw new InvalidOperationException($"{setting} is not set. The stamp sets it; locally, .env sets it (docs/configuration.md).");
        }
    }
}

// The modules this product uses: the ones of tl-framework that support single-tenant mode (docs/modules.md).
// A line that ends with `module:<name>` belongs to that module: `init-product` removes the lines of the modules a
// product does not choose, here, in the migrator's Program.cs, in Api.csproj and in Directory.Packages.props
// (docs/modules.md). A module needs its Contracts type and its module type in the mediator's assemblies, and its
// assembly in moduleAssemblies; a missing mediator type leaves the module's handlers undiscovered.
builder.Services.AddMediator(o =>
{
    o.ServiceLifetime = ServiceLifetime.Scoped;
    o.Assemblies =
    [
        typeof(GenerateTokenCommand), // module:identity
        typeof(GenerateTokenCommandHandler), // module:identity
        typeof(Trislab.Modules.Auditing.Contracts.AuditEnvelope), // module:auditing
        typeof(Trislab.Modules.Auditing.Persistence.AuditDbContext), // module:auditing
        typeof(Trislab.Modules.Files.Contracts.v1.Commands.RequestUploadUrlCommand), // module:files
        typeof(FilesModule), // module:files
        typeof(Trislab.Modules.Notifications.Contracts.v1.Commands.MarkNotificationReadCommand), // module:notifications
        typeof(NotificationsModule), // module:notifications
        typeof(Trislab.Modules.Translations.Contracts.TranslationsContractsMarker), // module:translations
        typeof(TranslationsModule), // module:translations
        typeof(Trislab.Modules.Webhooks.Contracts.v1.CreateWebhookSubscription.CreateWebhookSubscriptionCommand), // module:webhooks
        typeof(WebhooksModule), // module:webhooks
        typeof(Trislab.Modules.InvoiceDocuments.Contracts.v1.Documents.IssueDocumentCommand), // module:invoice-documents
        typeof(InvoiceDocumentsModule), // module:invoice-documents
    ];
});

var moduleAssemblies = new Assembly[]
{
    typeof(IdentityModule).Assembly, // module:identity
    typeof(AuditingModule).Assembly, // module:auditing
    typeof(FilesModule).Assembly, // module:files
    typeof(NotificationsModule).Assembly, // module:notifications
    typeof(TranslationsModule).Assembly, // module:translations
    typeof(WebhooksModule).Assembly, // module:webhooks
    typeof(InvoiceDocumentsModule).Assembly, // module:invoice-documents
};

// The app's own permissions, registered before the modules: the optional staff area's (docs/staff-area.md) and
// the sample's.
StaffPermissions.Register(); // feature:staff-area
ItemPermissions.Register();

// Tenancy first: one fixed tenant, set in TenancyOptions:SingleTenant (docs/configuration.md). There is no
// tenant catalog, sign-up, plan or quota. SelectSupported drops any module the mode does not support.
builder.AddTrislabTenancy(t => t.UseSingleTenant());
moduleAssemblies = ModuleLoader.SelectSupported(TenancyOptions.ReadMode(builder.Configuration), moduleAssemblies);

builder.AddTrislabPlatform(o =>
{
    o.EnableCaching = true;
    o.EnableMailing = true;
    o.EnableJobs = true;
    // Files checks the storage quota before an upload; in single-tenant mode the check always allows. // module:files
    o.EnableQuotas = true; // module:files
    // Notifications pushes each new notification to the user's open pages through the realtime hub. // module:notifications
    o.EnableRealtime = true; // module:notifications
});

// The transactional outbox is framework infrastructure with one owner, so the host registers it once.
builder.Services.AddEventingCore(builder.Configuration);

builder.AddModules(moduleAssemblies);
// The Slovenian rule pack of InvoiceDocuments; a product adds the packs of the countries it serves. // module:invoice-documents
builder.Services.AddInvoiceDocumentsSi(); // module:invoice-documents

// The app's own features: the sample's context, on the same Postgres.
builder.Services.AddAppDbContext(builder.Configuration);
builder.Services.AddHealthChecks().AddDbContextCheck<AppDbContext>(tags: ["ready"]);

// The OpenAPI document is written at build time by running this host under dotnet-getdocument (scripts/api-contract.mjs).
// That run only needs the endpoints: no hosted service starts, so no database, cache or job store is reached.
if (Assembly.GetEntryAssembly()?.GetName().Name == "GetDocument.Insider")
{
    builder.Services.RemoveAll<IHostedService>();
}

var app = builder.Build();

app.UseTrislabTenancy();
app.UseTrislabPlatform(p =>
{
    // The front end's nginx serves the build and passes /api on; the API serves no files.
    p.ServeStaticFiles = false;
});

// Every route of the app is under /api, the path the front end's nginx passes on unchanged.
var api = app.MapGroup("/api");
api.MapHealthInfo();
api.MapItems();
api.MapStaffArea(app.Configuration); // feature:staff-area

// Liveness: the process answers. Readiness: every health check passes, Postgres included.
app.MapHealthChecks("/healthz", new HealthCheckOptions { Predicate = _ => false }).AllowAnonymous();
// The details-only checks (GET /api/health/details, for Admins) never take the instance out of service.
app.MapHealthChecks("/readyz", new HealthCheckOptions { Predicate = c => !c.Tags.Contains(HealthCheckTags.DetailsOnly) }).AllowAnonymous();

app.Logger.LogInformation("Starting in the environment {Environment}", app.Configuration["Platform:Environment"]);

await app.RunAsync();

/// <summary>The entry point, so the tests can start the API.</summary>
public partial class Program;
