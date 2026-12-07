using System.Reflection;
using Trislab.Framework.Testing;

namespace Architecture.Tests;

/// <summary>
/// The module rules of D-45, for the framework's modules this app registers and for its own (src/Modules/):
/// a module uses another only through that module's Contracts, and no module owns or queries another's schema.
/// A product with another assembly prefix than <c>Trislab.Modules.</c> passes it to both calls.
/// </summary>
public sealed class ModuleBoundaryTests
{
    // Identity is always kept by init-product, so one module is the least this app has; the check throws below that, so
    // that a project reference lost from this project cannot make the tests pass on nothing.
    private static readonly IReadOnlyList<Assembly> Modules = ModuleBoundaryChecks.DiscoverModules(minimumCount: 1);

    [Fact]
    public void Modules_Use_Other_Modules_Only_Through_Their_Contracts() =>
        ModuleBoundaryChecks.AssertModulesUseOnlyContracts(Modules);

    [Fact]
    public void No_Module_Queries_Another_Modules_Schema() =>
        ModuleBoundaryChecks.AssertModulesDoNotQueryOtherSchemas(Modules);
}
