// The local ports of this repository (docs/local-ports.md): block n owns 20000 + 100n to 20099 + 100n on
// 127.0.0.1, and each service has a fixed position in it. ports.json holds this repository's block and ports.
// scripts/ports.test.mjs checks it and every place that repeats a number; init-repo-setup writes both for a product.

/** Each service's position in a block. A new service gets one here, in ports.json and in docs/local-ports.md. */
export const POSITIONS = { app: 0, aspire: 15, postgres: 22, api: 2, app_bff: 4, app_dev: 6, app_preview: 8, app_prototype: 26 };

/** The files that repeat a port number. Configuration that can read ports.json does so instead (web/vite.config.ts). */
export const PORT_FILES = [
  '.env.example',
  'docker-compose.yml',
  'src/Api/Properties/launchSettings.json',
  'src/Web/Properties/launchSettings.json',
  'src/Api/appsettings.json',
  'src/Api/appsettings.Development.json',
  'src/Api/config-manifest.json',
  'README.md',
  'AGENTS.md',
  'docs/configuration.md',
  'docs/deployment.md',
  'docs/getting-started.md',
  'docs/local-ports.md',
];

/** The ports of block n. */
export function blockPorts(n) {
  return Object.fromEntries(Object.entries(POSITIONS).map(([name, position]) => [name, 20000 + 100 * n + position]));
}

/** The text of ports.json for block n. */
export function portsJson(n) {
  return `${JSON.stringify({ block: n, ports: blockPorts(n) }, null, 2)}\n`;
}

/** The text with every port of `from` replaced by the same service's port of `to`. A formula (`20000 + 100n`) stays. */
export function repoint(text, from, to) {
  const next = new Map(Object.entries(from).map(([name, port]) => [String(port), String(to[name] ?? port)]));
  return text.replace(/(?<![\d.,])\d{5}(?!\d)(?!\s*\+)/g, (found) => next.get(found) ?? found);
}
