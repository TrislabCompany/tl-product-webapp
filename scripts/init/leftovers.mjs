// What a removed module leaves in files that cannot carry a `module:<name>` marker: its npm package in
// web/package.json and web/pnpm-lock.yaml, its section in src/Api/appsettings.json, its rows in
// docs/configuration.md and single keys of JSON files. The registry (scripts/init/choices.json) lists them per
// module as `npm`, `settings` and `lines`. Each function takes the file's text and returns the new text. The JSON
// files are edited as text, never parsed and written back, so their formatting stays as it is.

const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Removes lines[from..to] of a JSON file. When they were the last members of their object (no comma after them),
 * the comma of the line before goes too, so the object stays valid.
 */
function dropMembers(lines, from, to) {
  const last = lines[to].trimEnd().endsWith(',') === false;
  lines.splice(from, to - from + 1);
  if (last && from > 0 && lines[from - 1].trimEnd().endsWith(',')) {
    lines[from - 1] = lines[from - 1].trimEnd().slice(0, -1);
  }
}

/** The lines that contain `needle`, for a one-line member of a JSON file, such as a key of a texts file. */
export function removeLinesContaining(text, needle) {
  const lines = text.split('\n');
  for (let i = lines.length - 1; i >= 0; i--) {
    if (lines[i].includes(needle)) dropMembers(lines, i, i);
  }
  return lines.join('\n');
}

/** A dependency of web/package.json. */
export function removeNpmPackage(packageJson, name) {
  return removeLinesContaining(packageJson, `"${name}":`);
}

/** The package's entry under `importers`, and its `packages` and `snapshots` entries. */
export function removeLockPackage(lock, name) {
  const importer = new RegExp(`^ {6}'${escape(name)}':\\n(?: {8}.*\\n)+`, 'gm');
  const entry = new RegExp(`^ {2}'${escape(name)}@[^\\n]*:\\n(?: {4}.*\\n)+\\n?`, 'gm');
  return lock.replace(importer, '').replace(entry, '');
}

/** A top-level section of src/Api/appsettings.json: from its key line to the line that closes it. */
export function removeSettingsSection(appsettings, section) {
  const lines = appsettings.split('\n');
  const start = lines.findIndex((line) => line.startsWith(`  "${section}":`));
  if (start === -1) return appsettings;
  const end = lines.findIndex((line, i) => i > start && /^ {2}\}/.test(line));
  dropMembers(lines, start, end);
  return lines.join('\n');
}

/** The generated table of docs/configuration.md: one row per setting, starting with the setting's key. */
export function removeDocRows(text, prefix) {
  return text
    .split('\n')
    .filter((line) => !line.startsWith(`| \`${prefix}`))
    .join('\n');
}
