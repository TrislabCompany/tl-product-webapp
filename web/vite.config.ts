import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { readFileSync } from "node:fs";
import { defineConfig } from "vitest/config";

// The build writes dist/, which the web app (src/Web) serves in the image. The dev
// server sends /api, /bff and /config.json to the local web app, whose BFF holds
// the session and passes /api on to the API, so the app calls the same relative
// paths everywhere (docs/getting-started.md). WEB_UPSTREAM overrides its address.
// The ports of this repository's block (docs/local-ports.md).
const { ports } = JSON.parse(readFileSync(new URL("../ports.json", import.meta.url), "utf8")) as {
  ports: Record<"app_bff" | "app_dev" | "app_preview", number>;
};
const web = process.env.WEB_UPSTREAM ?? `http://localhost:${ports.app_bff}`;

export default defineConfig({
  // Tailwind builds the classes of the framework's pages (the staff area's user management) and its UI kit.
  plugins: [react(), tailwindcss()],
  server: {
    port: ports.app_dev,
    strictPort: true,
    proxy: {
      "/api": web,
      "/bff": web,
      "/config.json": web,
    },
  },
  // `vite preview` takes the proxy of `server`.
  preview: { port: ports.app_preview, strictPort: true },
  test: {
    environment: "jsdom",
    setupFiles: ["./src/test-setup.ts"],
    // The framework UI's build has extensionless relative imports, which Node cannot load as it is; Vite resolves them.
    server: { deps: { inline: [/@trislabcompany/] } },
  },
});
