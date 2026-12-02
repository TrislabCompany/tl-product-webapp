// The one place the app reads environment-specific values.
//
// The browser can't read environment variables, so the web app answers
// /config.json with every PLATFORM_* setting and every setting whose name starts
// with PUBLIC_ (src/Web/StaticSite.cs), and PUBLIC_SSO_PROVIDERS, the single
// sign-on providers its BFF offers. It holds no secrets, and not the API's
// address: the app calls the API at /api. With `pnpm dev`, the dev server passes
// it on to the web app; without the web app, every value is unset.

export interface AppConfig {
  PLATFORM_ENVIRONMENT?: string;
  PLATFORM_STAMP?: string;
  [name: `PLATFORM_${string}` | `PUBLIC_${string}`]: string | undefined;
}

export async function loadConfig(): Promise<AppConfig> {
  try {
    const response = await fetch("/config.json", { cache: "no-store" });
    return response.ok ? ((await response.json()) as AppConfig) : {};
  } catch {
    return {};
  }
}
