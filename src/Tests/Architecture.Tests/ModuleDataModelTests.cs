using System.Reflection;
using Trislab.Framework.Testing;

namespace Architecture.Tests;

/// <summary>
/// ADR-032: every product module has a <c>data-model.md</c> next to its two projects, agreed before the build.
/// Only this product's own modules (src/Modules/&lt;Name&gt;/Modules.&lt;Name&gt;) are checked; the framework's modules
/// are not, and there is no allow-list: a new module has its file.
/// </summary>
public sealed class ModuleDataModelTests
{
    [Fact]
    public void Every_product_module_has_a_data_model()
    {
        var root = new DirectoryInfo(AppContext.BaseDirectory);
        while (root is not null && !File.Exists(Path.Combine(root.FullName, "App.slnx")))
        {
            root = root.Parent;
        }

        Assert.NotNull(root);
        var modulesFolder = Path.Combine(root.FullName, "Modules");
        var own = Directory.Exists(modulesFolder)
            ? Directory.GetDirectories(modulesFolder)
                .SelectMany(d => Directory.GetDirectories(d))
                .Select(Path.GetFileName)
                .Where(n => n!.StartsWith("Modules.", StringComparison.Ordinal) && !n.EndsWith(".Contracts", StringComparison.Ordinal))
                .Select(n => "Trislab." + n)
                .ToHashSet()
            : [];
        var discovered = ModuleBoundaryChecks.DiscoverModules(minimumCount: 1);
        var discoveredNames = discovered.Select(m => m.GetName().Name!).ToHashSet();
        var missing = own.Where(n => !discoveredNames.Contains(n!)).ToList();
        Assert.True(missing.Count == 0, "Product modules not found among the test's assemblies (add the project reference): " + string.Join(", ", missing));

        IReadOnlyList<Assembly> modules = discovered.Where(m => own.Contains(m.GetName().Name!)).ToList();

        ModuleDataModelChecks.AssertModulesHaveDataModel(modules, modulesFolder);
    }
}
