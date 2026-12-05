import { applyColorScheme, ClientErrorBoundary, SessionProvider } from "@trislabcompany/framework-ui";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router";
import App from "./App";
import { ErrorFallback } from "./ErrorFallback";
import { frameworkI18n } from "./i18n";
import { api } from "./lib/api";
import { startClientErrorReporting } from "./lib/clientErrors";
import { loadConfig } from "./lib/config";
import "./styles.css";

// Light or dark as the operating system says (the class `dark` on <html>, framework-ui's theme).
applyColorScheme("system");

// Errors the page raises are reported to the web app's BFF (src/lib/clientErrors.ts), which logs them.
const reporter = startClientErrorReporting();

// Loads /config.json first, so every part of the app sees the same values, then starts i18n with the
// deployment's default language (PUBLIC_DEFAULT_LANGUAGE; empty means the browser's). SessionProvider reads once,
// through the web app's BFF, who is signed in and what they may do, for every page.
loadConfig().then(async (config) => {
  await frameworkI18n.init(config.PUBLIC_DEFAULT_LANGUAGE);
  createRoot(document.getElementById("root")!).render(
    <StrictMode>
      <ClientErrorBoundary reporter={reporter} fallback={<ErrorFallback />}>
        <SessionProvider client={api}>
          <BrowserRouter>
            <App config={config} />
          </BrowserRouter>
        </SessionProvider>
      </ClientErrorBoundary>
    </StrictMode>,
  );
});
