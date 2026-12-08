using Api.Features.Items;
using Api.Features.Staff;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Trislab.Framework.Shared.Constants;
using Trislab.Framework.Shared.Multitenancy;
using Trislab.Modules.Identity.Data;
using Trislab.Modules.Identity.Domain;
using Trislab.Modules.InvoiceDocuments.Contracts.Authorization; // module:invoice-documents
using Trislab.Modules.Parties.Contracts.Authorization; // module:parties

namespace Migrator;

/// <summary>
/// Creates the custom role `Staff`, for people who work in the staff area and nothing else (docs/staff-area.md): the
/// permission that opens it, and the permissions of what its pages show and do. Administrators have them all through
/// the built-in Admin role. Idempotent: it runs on every migration and adds what is missing. The demo staff user is
/// test data.
/// </summary>
internal static class StaffRoleSeeder
{
    public const string RoleName = "Staff";

    /// <summary>
    /// What the role holds: a section added to the staff area adds the permissions its page calls with, on the line
    /// of its module, so that init-product removes them with it.
    /// </summary>
    public static readonly IReadOnlyList<string> Permissions =
    [
        StaffPermissions.Access,
        ItemPermissions.Manage,
        PartiesPermissions.Parties.View, // module:parties
        PartiesPermissions.Parties.Create, // module:parties
        PartiesPermissions.Parties.Update, // module:parties
        PartiesPermissions.Parties.Delete, // module:parties
        PartiesPermissions.Parties.Contact, // module:parties
        InvoiceDocumentsPermissions.Documents.View, // module:invoice-documents
        InvoiceDocumentsPermissions.Documents.Create, // module:invoice-documents
        InvoiceDocumentsPermissions.Documents.Issue, // module:invoice-documents
        InvoiceDocumentsPermissions.Documents.MarkPaid, // module:invoice-documents
        InvoiceDocumentsPermissions.Customers.View, // module:invoice-documents
        InvoiceDocumentsPermissions.Items.View, // module:invoice-documents
    ];

    public const string DemoStaffEmail = "staff@trislab.com";

    public static async Task SeedRoleAsync(IServiceProvider services, AppTenantInfo tenant, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(tenant);

        using var scope = services.CreateScope();
        using var tenantUse = scope.ServiceProvider.GetRequiredService<ITenantAccessor>().Use(tenant);

        var roles = scope.ServiceProvider.GetRequiredService<RoleManager<TrislabRole>>();
        var role = await roles.FindByNameAsync(RoleName);
        if (role is null)
        {
            role = new TrislabRole(RoleName, "Staff: can use the staff area and what it shows");
            var created = await roles.CreateAsync(role);
            if (!created.Succeeded)
            {
                throw new InvalidOperationException($"The role {RoleName} was not created: {string.Join("; ", created.Errors.Select(e => e.Code))}");
            }
        }

        var db = scope.ServiceProvider.GetRequiredService<IdentityDbContext>();
        var held = (await roles.GetClaimsAsync(role))
            .Where(c => c.Type == ClaimConstants.Permission)
            .Select(c => c.Value)
            .ToHashSet(StringComparer.Ordinal);
        var missing = Permissions.Where(p => !held.Contains(p)).ToList();
        if (missing.Count == 0)
        {
            return;
        }

        foreach (var permission in missing)
        {
            db.RoleClaims.Add(new TrislabRoleClaim
            {
                RoleId = role.Id,
                ClaimType = ClaimConstants.Permission,
                ClaimValue = permission,
                CreatedBy = nameof(StaffRoleSeeder),
                CreatedOn = DateTimeOffset.UtcNow,
            });
        }

        await db.SaveChangesAsync(cancellationToken);
    }

    /// <summary>Test data: a demo user in the Staff role, with the public demo password.</summary>
    public static async Task SeedDemoStaffAsync(IServiceProvider provider, ILogger logger)
    {
        ArgumentNullException.ThrowIfNull(provider);
        ArgumentNullException.ThrowIfNull(logger);

        var users = provider.GetRequiredService<UserManager<TrislabUser>>();
        if (await users.FindByEmailAsync(DemoStaffEmail) is not null)
        {
            return;
        }

        var user = new TrislabUser
        {
            UserName = "demo.staff",
            Email = DemoStaffEmail,
            EmailConfirmed = true,
            FirstName = "Demo",
            LastName = "Staff",
        };
        var created = await users.CreateAsync(user, TestDataSeeder.DemoPassword);
        if (!created.Succeeded)
        {
            logger.LogWarning("The demo staff user was not created: {Errors}", string.Join("; ", created.Errors.Select(e => e.Code)));
            return;
        }

        await TestDataSeeder.AddMembershipAsync(provider, user);

        await users.AddToRoleAsync(user, RoleName);
        logger.LogInformation("Created the demo staff user");
    }
}
