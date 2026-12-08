// `node scripts/init-product.mjs` turns a new copy of the template into a product: it keeps only the framework
// modules and the optional features the product chooses, and deletes what is only for the template. Run it once,
// in the repository's first pull request (docs/modules.md, docs/template-releases.md). It removes, never adds:
// a module a product needs later is added by hand with the `add-module` steps of tl-framework.
//
//   node scripts/init-product.mjs --modules identity,files --features staff-area --slug timesheets --port-block 3
//     [--name "Product name"] [--dry-run]
//
// --slug and --port-block write the product's local settings, so that many products run side by side
// (docs/local-ports.md): the compose project name, the database trislab_<slug> and the ports of block n.
//
// What "keep" means is in scripts/init/choices.json: each module and feature has the lines that belong to it,
// marked in the files with `module:<name>` or `feature:<name>` at the end of the line, and the files that
// belong only to it. The template-only files and the sample content are found from template-manifest.yaml.
import { execFileSync } from 'node:child_process';
import { removeDocRows, removeLinesContaining, removeLockPackage, removeNpmPackage, removeSettingsSection } from './init/leftovers.mjs';
import { existsSync, readdirSync, readFileSync, rmSync, rmdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

/** The files that may hold marked lines. */
export const MARKED_FILES = [
  'src/Api/Program.cs',
  'src/Api/Api.csproj',
  'src/Migrator/Program.cs',
  'src/Migrator/TestDataSeeder.cs',
  'src/Migrator/StaffRoleSeeder.cs',
  'src/Tests/Integration.Tests/StaffAreaTests.cs',
  'src/Tests/Integration.Tests/ConfigManifestTests.cs',
  'src/Api/config-manifest.json',
  'src/Directory.Packages.props',
  'web/src/App.tsx',
  'web/src/i18n.ts',
  'web/src/staffSections.ts',
  'web/src/staffPages.ts',
  'web/src/styles.css',
  'web/src/features/admin/AdminPage.tsx',
];

/**
 * Files whose lines that end with `<!-- starter-only -->` describe the starter, and go with it. In a table row the marker
 * may stand before the closing pipe, so the row keeps the pipes the Markdown lint asks for.
 */
export const STARTER_NOTES = ['AGENTS.md'];

export function removeStarterLines(text) {
  return text
    .split('\n')
    .filter((line) => !/<!-- starter-only -->\s*\|?\s*$/.test(line.replace(/\r$/, '')))
    .join('\n');
}

/**
 * Removes every line marked with `module:<name>` or `feature:<name>` of a name that is not kept.
 * A marker is only recognised at the end of a line, after a `//` or inside `<!-- -->`, so the word
 * can appear elsewhere in prose.
 */
export function removeMarkedLines(text, removed) {
  if (removed.length === 0) return text;
  const names = removed.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
  const marker = new RegExp(`(?://|<!--|/\\*|\\{/\\*)\\s*(?:module|feature):(?:${names})\\s*(?:-->|\\*/\\}|\\*/)?\\s*$`);
  return text
    .split('\n')
    .filter((line) => !marker.test(line.replace(/\r$/, '')))
    .join('\n');
}

/** The choices of the registry that are not kept, and what is wrong with the request. */
export function plan(registry, { modules, features }) {
  const errors = [];
  for (const name of modules) {
    if (!(name in registry.modules)) errors.push(`unknown module ${name} (known: ${Object.keys(registry.modules).join(', ')})`);
  }
  for (const name of features) {
    if (!(name in registry.features)) errors.push(`unknown feature ${name} (known: ${Object.keys(registry.features).join(', ')})`);
  }
  const keptModules = new Set([...modules, ...Object.entries(registry.modules).filter(([, m]) => m.required).map(([n]) => n)]);
  for (const name of keptModules) {
    for (const needed of registry.modules[name]?.needs ?? []) {
      if (!keptModules.has(needed)) errors.push(`module ${name} needs ${needed}`);
    }
  }
  const keptFeatures = new Set(features);
  for (const name of keptFeatures) {
    for (const needed of registry.features[name]?.needs ?? []) {
      if (!keptModules.has(needed)) errors.push(`feature ${name} needs the module ${needed}`);
    }
  }
  return {
    errors,
    keptModules,
    keptFeatures,
    removedModules: Object.keys(registry.modules).filter((n) => !keptModules.has(n)),
    removedFeatures: Object.keys(registry.features).filter((n) => !keptFeatures.has(n)),
  };
}

export function parseArgs(argv) {
  const out = { modules: [], features: [], name: undefined, slug: undefined, portBlock: undefined, dryRun: false, modulesGiven: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const list = (v) => (v === 'none' || v === '' ? [] : v.split(',').map((s) => s.trim()).filter(Boolean));
    if (a === '--dry-run') out.dryRun = true;
    else if (a === '--modules') {
      out.modules = list(argv[++i] ?? '');
      out.modulesGiven = true;
    } else if (a === '--features') out.features = list(argv[++i] ?? '');
    else if (a === '--name') out.name = argv[++i];
    else if (a === '--slug') {
      out.slug = argv[++i];
      if (!/^[a-z][a-z0-9-]{1,40}$/.test(out.slug ?? '')) throw new Error('--slug is the product id in kebab-case, such as timesheets');
    } else if (a === '--port-block') {
      out.portBlock = Number(argv[++i]);
      if (!Number.isInteger(out.portBlock) || out.portBlock < 2 || out.portBlock > 99) {
        throw new Error('--port-block is a whole number from 2 to 99 (0 and 1 are the starters)');
      }
    } else throw new Error(`unknown option ${a}`);
  }
  return out;
}

/** The ports of block n (docs/local-ports.md). Block 0 is the webapp starter's, block 1 the SaaS starter's. */
export function portBlock(n) {
  return { WEB_PORT: 8080 + 10 * n, POSTGRES_PORT: 5433 + n, ASPIRE_PORT: 18888 + n };
}

/** The database of a product: trislab_ and its slug, with _ for -. */
export function databaseName(slug) {
  return `trislab_${slug.replaceAll('-', '_')}`;
}

/** .env.example with the product's ports and database. Only the lines that set a name change. */
export function localEnv(text, { slug, block }) {
  const db = databaseName(slug);
  const values = { ...portBlock(block), POSTGRES_DB: db };
  let out = text;
  for (const [name, value] of Object.entries(values)) {
    out = out.replace(new RegExp(`^${name}=.*$`, 'm'), `${name}=${value}`);
  }
  // The database at the end of every Postgres URL, in DATABASE_URL and in the comments.
  return out.replace(/(postgresql:\/\/[^\s/]+\/)trislab_[a-z0-9_]+/g, `$1${db}`);
}

/** The API's launch profile with the product's own Postgres port and database, for `dotnet run`. */
export function localLaunch(text, { slug, block }) {
  return text.replace(/(postgresql:\/\/[^\s/"]+@localhost:)\d+\/trislab_[a-z0-9_]+/g, `$1${portBlock(block).POSTGRES_PORT}/${databaseName(slug)}`);
}

/** docker-compose.yml with the product's project name, so its volumes are its own. */
export function localCompose(text, { slug }) {
  return text.replace(/^name: .*$/m, `name: ${slug}`);
}

function templateOnlyPaths() {
  const { parse } = createRequire(resolve('web/package.json'))('yaml');
  const manifest = parse(readFileSync('template-manifest.yaml', 'utf8'));
  return (manifest.paths ?? []).filter((r) => r.ownership === 'template-only' || r.ownership === 'sample').map((r) => r.path);
}

function tracked() {
  return execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', '-z'], { encoding: 'utf8' })
    .split('\0')
    .filter((f) => f && existsSync(f));
}

function matches(glob, file) {
  let out = '';
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i];
    if (c === '*' && glob[i + 1] === '*') {
      out += '.*';
      i++;
    } else if (c === '*') out += '[^/]*';
    else out += c.replace(/[.+?^${}()|[\]\\]/g, '\\$&');
  }
  return new RegExp(`^${out}$`).test(file);
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const registry = JSON.parse(readFileSync('scripts/init/choices.json', 'utf8'));
  if (!existsSync('template-manifest.yaml')) {
    console.error('init-product: there is no template-manifest.yaml: this repository is already a product.');
    process.exit(1);
  }
  if (!args.modulesGiven) {
    console.error(
      `init-product: choose the modules with --modules (a list, or none for only the required ones).\n` +
        `  modules:  ${Object.entries(registry.modules).map(([n, m]) => n + (m.required ? ' (always kept)' : '')).join(', ')}\n` +
        `  features: ${Object.keys(registry.features).join(', ') || '(none)'}`,
    );
    process.exit(1);
  }
  if (args.slug === undefined || args.portBlock === undefined) {
    console.error('init-product: give the product id with --slug and its local port block with --port-block (docs/local-ports.md).');
    process.exit(1);
  }
  const p = plan(registry, args);
  if (p.errors.length) {
    for (const e of p.errors) console.error(`init-product: ${e}`);
    process.exit(1);
  }

  const removedTags = [...p.removedModules.map((n) => `module:${n}`), ...p.removedFeatures.map((n) => `feature:${n}`)];
  const names = [...p.removedModules, ...p.removedFeatures];
  const deleted = new Set();

  // 1. The files that belong only to a removed choice.
  const files = tracked();
  for (const [group, removed] of [['modules', p.removedModules], ['features', p.removedFeatures]]) {
    for (const name of removed) {
      for (const glob of registry[group][name].paths ?? []) {
        for (const f of files.filter((f) => matches(glob, f))) deleted.add(f);
      }
    }
  }
  // 2. What is only for the template: the files the manifest marks template-only or sample.
  const templateGlobs = templateOnlyPaths();
  for (const f of files) if (templateGlobs.some((g) => matches(g, f))) deleted.add(f);

  // 3. The marked lines of the files that stay.
  const edited = [];
  for (const file of MARKED_FILES) {
    if (!existsSync(file) || deleted.has(file)) continue;
    const before = readFileSync(file, 'utf8');
    const after = removeMarkedLines(before, names);
    if (after !== before) {
      edited.push(file);
      if (!args.dryRun) writeFileSync(file, after);
    }
  }

  const leftovers = (file, change) => {
    if (!existsSync(file) || deleted.has(file)) return;
    const before = readFileSync(file, 'utf8');
    const after = change(before);
    if (after !== before) {
      edited.push(file);
      if (!args.dryRun) writeFileSync(file, after);
    }
  };
  let npmRemoved = false;
  for (const name of p.removedModules) {
    const m = registry.modules[name];
    for (const pkg of m.npm ?? []) {
      npmRemoved = true;
      leftovers('web/package.json', (t) => removeNpmPackage(t, pkg));
      leftovers('web/pnpm-lock.yaml', (t) => removeLockPackage(t, pkg));
    }
    for (const [file, needle] of m.lines ?? []) leftovers(file, (t) => removeLinesContaining(t, needle));
    for (const section of m.settings ?? []) {
      leftovers('src/Api/appsettings.json', (t) => removeSettingsSection(t, section));
      leftovers('docs/configuration.md', (t) => removeDocRows(t, `${section}:`));
    }
  }

  for (const file of STARTER_NOTES) {
    if (!existsSync(file)) continue;
    const before = readFileSync(file, 'utf8');
    const after = removeStarterLines(before);
    if (after !== before) {
      edited.push(file);
      if (!args.dryRun) writeFileSync(file, after);
    }
  }

  // 4. The product's name.
  if (args.name) {
    for (const file of ['web/src/locales/en-US/common.json', 'web/src/locales/sl-SI/common.json', 'web/index.html']) {
      const before = readFileSync(file, 'utf8');
      const after = before.replaceAll('tl-product-webapp', args.name);
      if (after !== before) {
        edited.push(file);
        if (!args.dryRun) writeFileSync(file, after);
      }
    }
  }

  // 5. The local ports, database and compose project of the product.
  for (const [file, change] of [
    ['.env.example', localEnv],
    ['docker-compose.yml', localCompose],
    ['src/Api/Properties/launchSettings.json', localLaunch],
  ]) {
    const before = readFileSync(file, 'utf8');
    const after = change(before, { slug: args.slug, block: args.portBlock });
    if (after !== before) {
      edited.push(file);
      if (!args.dryRun) writeFileSync(file, after);
    }
  }

  if (!args.dryRun) {
    for (const f of deleted) {
      rmSync(f, { force: true });
      // A folder the deletion leaves empty goes too, up to the repository root.
      for (let d = dirname(f); d !== '.' && existsSync(d) && readdirSync(d).length === 0; d = dirname(d)) rmdirSync(d);
    }
  }

  console.log(
    `init-product${args.dryRun ? ' (dry run)' : ''}: kept modules ${[...p.keptModules].join(', ')}; ` +
      `kept features ${[...p.keptFeatures].join(', ') || 'none'}; removed ${removedTags.length} choice(s), ` +
      `edited ${edited.length} file(s), deleted ${deleted.size} file(s).`,
  );
  // A removed module's package leaves its own dependencies behind in the lock file: pnpm prunes them.
  if (npmRemoved && !args.dryRun) {
    try {
      execFileSync('pnpm', ['--dir', 'web', 'install', '--no-frozen-lockfile', '--lockfile-only'], { stdio: 'inherit', shell: process.platform === 'win32' });
    } catch {
      console.error('init-product: pnpm could not prune web/pnpm-lock.yaml (is PACKAGES_TOKEN set?). Run `pnpm --dir web install --no-frozen-lockfile` and commit the lock file.');
    }
  }
  if (!args.dryRun) {
    console.log('Next: run `dotnet build src/App.slnx`, `node scripts/api-contract.mjs` (the OpenAPI document and the front end\'s types, without the removed modules) and `pnpm --dir web test`, then update README.md and docs/.');
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) main();
