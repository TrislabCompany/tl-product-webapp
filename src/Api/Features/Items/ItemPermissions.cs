using Trislab.Framework.Shared.Constants;

namespace Api.Features.Items;

/// <summary>
/// The sample's own permission: who may add, change and delete items. Reading the list stays public. The product
/// registers it at start-up, in the API and in the migrator, before the modules: the built-in Admin role gets it with
/// every other non-root permission, and the migrator's `Staff` role holds it too. A product that replaces the sample
/// replaces this permission with its own.
/// </summary>
public static class ItemPermissions
{
    /// <summary>The permission as the role claims name it: <c>Permissions.Items.Manage</c>.</summary>
    public static readonly string Manage = TrislabPermission.NameFor("Manage", "Items");

    public static readonly TrislabPermission ManagePermission = new("Add, change and delete items", "Manage", "Items");

    private static readonly object Gate = new();
    private static bool _registered;

    /// <summary>
    /// Registers the permission once per process. The framework's registry is a plain list: the API, the migrator
    /// and test hosts that start side by side must not add to it at the same time.
    /// </summary>
    public static void Register()
    {
        lock (Gate)
        {
            if (_registered)
            {
                return;
            }

            PermissionConstants.Register([ManagePermission]);
            _registered = true;
        }
    }
}
