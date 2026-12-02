using System.Text.RegularExpressions;
using Microsoft.Extensions.Options;
using Trislab.Framework.Bff;

namespace Web;

/// <summary>
/// What nginx did before the web app became the BFF: the security headers on every answer, the caching of the built
/// files, <c>/config.json</c> and the routes of the single-page app.
/// </summary>
public static partial class StaticSite
{
    /// <summary>The security headers and the caching of every answer, then the built files of wwwroot.</summary>
    public static WebApplication UseStaticSite(this WebApplication app)
    {
        ArgumentNullException.ThrowIfNull(app);

        var csp = ContentSecurityPolicy(app.Services.GetRequiredService<IOptions<BffOptions>>().Value);
        app.Use((context, next) =>
        {
            var headers = context.Response.Headers;
            headers.ContentSecurityPolicy = csp;
            headers.StrictTransportSecurity = "max-age=31536000";
            headers.XContentTypeOptions = "nosniff";
            headers.XFrameOptions = "DENY";
            headers["Referrer-Policy"] = "strict-origin-when-cross-origin";
            headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()";
            if (CacheControl(context.Request.Path) is { } cacheControl)
            {
                headers.CacheControl = cacheControl;
            }

            return next(context);
        });
        app.UseStaticFiles();
        return app;
    }

    /// <summary>
    /// <c>/config.json</c>: every <c>PLATFORM_*</c> setting and every setting whose name starts with <c>PUBLIC_</c>, and
    /// nothing else, so no secret reaches the browser (web/src/lib/config.ts reads it). The web app adds
    /// <c>PUBLIC_SSO_PROVIDERS</c>, the names of the single sign-on providers its BFF offers, comma-separated.
    /// </summary>
    public static WebApplication MapConfigJson(this WebApplication app)
    {
        ArgumentNullException.ThrowIfNull(app);

        app.MapGet("/config.json", (IConfiguration configuration, IOptions<BffOptions> bff) =>
                Results.Json(PublicConfig(configuration, bff.Value)))
            .ExcludeFromDescription();
        return app;
    }

    /// <summary>
    /// Every other path without a file name is a route of the app: index.html, and the router in the browser shows the
    /// page or its "not found" page. A missing file, such as an old asset, is a 404, and so is an unknown BFF route.
    /// </summary>
    public static WebApplication MapSpaFallback(this WebApplication app)
    {
        ArgumentNullException.ThrowIfNull(app);

        app.MapFallback("/bff/{**rest}", () => Results.NotFound());
        app.MapFallbackToFile("index.html");
        return app;
    }

    internal static Dictionary<string, string> PublicConfig(IConfiguration configuration, BffOptions bff)
    {
        var values = new Dictionary<string, string>(StringComparer.Ordinal);
        foreach (var (key, value) in configuration.AsEnumerable())
        {
            if (value is not null && PublicName().IsMatch(key))
            {
                values[key] = value;
            }
        }

        values["PUBLIC_SSO_PROVIDERS"] = string.Join(',', bff.Sso.Keys.Order(StringComparer.Ordinal));
        return values;
    }

    /// <summary>
    /// The policy nginx sent, with the single sign-on providers' origins in <c>form-action</c>: a browser checks it on
    /// the redirect that follows a posted form too, such as linking a provider or accepting an invitation by SSO.
    /// </summary>
    internal static string ContentSecurityPolicy(BffOptions bff)
    {
        var formAction = string.Join(' ', bff.Sso.Values
            .Select(p => p.Authority?.GetLeftPart(UriPartial.Authority))
            .OfType<string>()
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .Order(StringComparer.Ordinal)
            .Prepend("'self'"));
        return "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; "
            + $"connect-src 'self'; object-src 'none'; base-uri 'self'; form-action {formAction}; frame-ancestors 'none'";
    }

    /// <summary>
    /// Hashed assets never change, so the browser keeps them for a year; <c>/config.json</c> and the BFF's answers are
    /// never stored; every other file is checked again on each visit. The API sets its own caching.
    /// </summary>
    internal static string? CacheControl(PathString path)
    {
        if (path.StartsWithSegments("/api"))
        {
            return null;
        }

        if (path.StartsWithSegments("/assets"))
        {
            return "public, max-age=31536000, immutable";
        }

        return path.StartsWithSegments("/bff") || path == "/config.json" ? "no-store" : "no-cache";
    }

    [GeneratedRegex("^(PLATFORM|PUBLIC)_[A-Za-z0-9_]+$")]
    private static partial Regex PublicName();
}
