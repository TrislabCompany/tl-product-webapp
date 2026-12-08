// What a removed module leaves in files that cannot carry a `module:<name>` marker: its npm package in
// web/package.json and web/pnpm-lock.yaml, its section in src/Api/appsettings.json and its rows in
// docs/configuration.md. The registry (scripts/init/choices.json) lists them per module as `npm`, `settings` and
// the settings' prefixes. Each function takes the file's text and returns the new text.

const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function removeNpmPackage(packageJson, name) {
  const pkg = JSON.parse(packageJson);
  for (const key of ['dependencies', 'devDependencies']) if (pkg[key]) delete pkg[key][name];
  return `${JSON.stringify(pkg, null, 2)}\n`;
}

/** The package's entry under `importers`, and its `packages` and `snapshots` entries. */
export function removeLockPackage(lock, name) {
  const importer = new RegExp(`^ {6}'${escape(name)}':\n(?: {8}.*\n)+`, 'gm');
  const entry = new RegExp(`^ {2}'${escape(name)}@[^\n]*:\n(?: {4}.*\n)+\n?`, 'gm');
  return lock.replace(importer, '').replace(entry, '');
}

export function removeSettingsSection(appsettings, section) {
  const json = JSON.parse(appsettings);
  delete json[section];
  return `${JSON.stringify(json, null, 2)}\n`;
}

/** The generated table of docs/configuration.md: one row per setting, starting with the setting's key. */
export function removeDocRows(text, prefix) {
  return text
    .split('\n')
    .filter((line) => !line.startsWith(`| \`${prefix}`))
    .join('\n');
}

/** The lines that contain `text`, for a key of a JSON file that cannot carry a marker. */
export function removeLinesContaining(text, needle) {
  return text
    .split('\n')
    .filter((line) => !line.includes(needle))
    .join('\n');
}
