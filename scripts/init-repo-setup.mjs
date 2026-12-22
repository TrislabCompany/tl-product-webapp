// `node scripts/init-repo-setup.mjs` turns a fresh copy of the template into a webapp repository with its own identity:
// it keeps only the framework modules and the optional features the product chooses, deletes what is only for the
// template, writes the product's README.md and the header and Role block of AGENTS.md from scripts/init/, and renames
// every identifier that carries the template's name. Run it once, in the repository's first pull request
// (docs/modules.md). It removes, never adds: a module a product needs later is added by hand with the `add-module` skill.
//
//   node scripts/init-repo-setup.mjs --name "Timesheets" --description "Hours and absences of our staff." \
//     --slug timesheets --modules identity,files --features staff-area --port-block 3 [--dry-run]
//
// --name and --description are the product's name and a one-line English description. --slug is its id (kebab-case):
// the compose project name, the database trislab_<slug> and the package names. --port-block is its block of local
// ports (docs/local-ports.md). --modules (alias --keep) lists the framework modules to keep, or none. Optional:
// --template-version and --template-commit write .template-version when the platform has not. --skip-pnpm leaves
// the lock file for the caller to prune.
//
// What "keep" means is in scripts/init/choices.json: each module and feature has the lines that belong to it,
// marked in the files with `module:<name>` or `feature:<name>` at the end of the line, and the files that
// belong only to it. The template-only files and the sample content are found from template-manifest.yaml.
// The README and AGENTS.md templates are scripts/init/readme.template and scripts/init/agents-header.template.
import { execFileSync } from 'node:child_process';
import { blockPorts, PORT_FILES, portsJson, repoint } from './ports.mjs';
import { removeDocRows, removeLinesContaining, removeLockPackage, removeNpmPackage, removeSettingsSection } from './init/leftovers.mjs';
import { existsSync, readdirSync, readFileSync, rmSync, rmdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';

/** The files that may hold marked lines. */
export const MARKED_FILES = [
  'src/Api/Program.cs',
  // The framework modules' mediator entries and the generated file that copies them (scripts/generate-modules.py):
  // both lose the same lines, so the generated file stays current.
  'src/Api/framework-mediator.txt',
  'src/Api/Modules.g.cs',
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
  'docs/architecture.md',
  'docs/configuration.md',
  'docs/modules.md',
];

/** What the template is called in the files a product keeps: the name, the compose project and the database. */
export const TEMPLATE_NAME = 'tl-product-webapp';
export const TEMPLATE_DATABASE = 'trislab_webapp';

/** Files that carry the compose project or the package name: they get the product's slug. */
export const SLUG_FILES = ['web/package.json', 'web/src/i18n.ts', '.claude/rules/docker.md', 'docs/local-ports.md'];

/** Files that carry the template's database name besides .env.example and the launch profile. */
export const DATABASE_FILES = [
  'docs/configuration.md',
  'docs/deployment.md',
  'docs/getting-started.md',
  'src/Tests/Integration.Tests/ApiFactory.cs',
];

/**
 * Removes what only describes the template from a Markdown text: a line that ends with `<!-- starter-only -->`
 * (in a table row the marker may stand before the closing pipe, so the row keeps the pipes the Markdown lint asks
 * for) and a block between a `<!-- starter-only:start -->` line and a `<!-- starter-only:end -->` line, with the
 * blank line after it.
 */
export function removeStarterLines(text) {
  const out = [];
  let inBlock = false;
  let afterBlock = false;
  for (const line of text.split('\n')) {
    const bare = line.replace(/\r$/, '');
    if (/^\s*<!-- starter-only:start -->\s*$/.test(bare)) {
      inBlock = true;
      continue;
    }
    if (inBlock) {
      if (/^\s*<!-- starter-only:end -->\s*$/.test(bare)) {
        inBlock = false;
        afterBlock = true;
      }
      continue;
    }
    if (afterBlock && bare === '') {
      afterBlock = false;
      continue;
    }
    afterBlock = false;
    if (/<!-- starter-only -->\s*\|?\s*$/.test(bare)) continue;
    out.push(line);
  }
  return out.join('\n');
}

/** A Markdown text where the removal of a line left two blank lines in a row: one of them goes (the Markdown lint asks for it). */
export function squeezeBlankLines(after, before) {
  return after === before ? after : after.replace(/(\r?\n)(?:\r?\n){2,}/g, '$1$1');
}

/** A template text with its `{{key}}` placeholders replaced. */
export function render(template, values) {
  return template.replace(/\{\{(\w+)\}\}/g, (all, key) => (key in values ? String(values[key]) : all));
}

/**
 * The AGENTS.md of a product: the rendered header and Role block (up to the "Working on a change" section) in place
 * of the template's own.
 */
export function replaceAgentsHeader(agents, header) {
  const at = agents.search(/^## Working on a change$/m);
  if (at < 0) throw new Error('AGENTS.md has no "Working on a change" section');
  const eol = agents.includes('\r\n') ? '\r\n' : '\n';
  return header.trimEnd().replace(/\r?\n/g, eol) + eol + eol + agents.slice(at);
}

/** The relative Markdown links of a text that point to a file which does not exist (anchors and web links ignored). */
export function brokenLinks(file, text, exists) {
  const broken = [];
  const withoutCode = text.replace(/```[\s\S]*?```/g, '').replace(/`[^`\n]*`/g, '');
  for (const m of withoutCode.matchAll(/\]\(([^)\s]+)\)/g)) {
    const target = m[1].split('#')[0];
    if (!target || /^[a-z][a-z0-9+.-]*:/i.test(target)) continue;
    const path = join(dirname(file), decodeURI(target)).replaceAll('\\', '/');
    if (!exists(path)) broken.push(`${file}: ${m[1]}`);
  }
  return broken;
}

/** The Markdown files that may still name the template: the update skill and the update notes read it by name. */
export const MAY_NAME_TEMPLATE = new Set([
  '.agents/skills/update-from-template/SKILL.md',
  '.claude/skills/update-from-template/SKILL.md',
  'docs/upgrading/README.md',
]);

/**
 * What a new product still carries of the template, in the files that stay: a name of the template in a Markdown
 * file (but the update skill and notes), a release tag of the template, and a Markdown link to a file that is gone.
 */
export function leftoverProblems(files, read, exists) {
  const problems = [];
  for (const file of files.filter((f) => f.endsWith('.md'))) {
    const text = read(file);
    if (!MAY_NAME_TEMPLATE.has(file)) {
      if (text.includes(TEMPLATE_NAME)) problems.push(`${file} still names ${TEMPLATE_NAME}`);
      if (/template-webapp\/v\d/.test(text)) problems.push(`${file} still names a template release`);
    }
    problems.push(...brokenLinks(file, text, exists).map((l) => `broken link ${l}`));
  }
  return problems;
}

/** The text of a template manifest's template-only and sample paths: the rules are one-line flow maps. */
export function manifestPaths(text) {
  return [...text.matchAll(/^\s*-\s*\{\s*path:\s*(\S+?),\s*ownership:\s*([\w-]+)\s*\}/gm)].map((m) => ({ path: m[1], ownership: m[2] }));
}

/**
 * Removes every line marked with `module:<name>` or `feature:<name>` of a name that is not kept.
 * A marker is only recognised at the end of a line, after a `//` or inside `<!-- -->`, so the word
 * can appear elsewhere in prose.
 */
export function removeMarkedLines(text, removed) {
  if (removed.length === 0) return text;
  const names = removed.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
  const marker = new RegExp(`(?://|<!--|/\\*|\\{/\\*)\\s*(?:module|feature):(?:${names})\\s*(?:-->|\\*/\\}|\\*/)?\\s*\\|?\\s*$`);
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
  const out = {
    modules: [],
    features: [],
    name: undefined,
    description: undefined,
    slug: undefined,
    portBlock: undefined,
    templateVersion: undefined,
    templateCommit: undefined,
    dryRun: false,
    skipPnpm: false,
    modulesGiven: false,
  };
  const list = (v) => (v === 'none' || v === '' ? [] : v.split(',').map((s) => s.trim()).filter(Boolean));
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const value = () => {
      const v = argv[++i];
      if (v === undefined || v.startsWith('--')) throw new Error(`${a} needs a value`);
      return v;
    };
    if (a === '--dry-run') out.dryRun = true;
    else if (a === '--skip-pnpm') out.skipPnpm = true;
    else if (a === '--modules' || a === '--keep') {
      out.modules = [...new Set([...out.modules, ...list(value())])];
      out.modulesGiven = true;
    } else if (a === '--features') out.features = list(value());
    else if (a === '--name') out.name = value().trim();
    else if (a === '--description') out.description = value().trim();
    else if (a === '--template-version') {
      out.templateVersion = value();
      if (!/^v\d+\.\d+\.\d+$/.test(out.templateVersion)) throw new Error('--template-version is a version such as v0.1.0');
    } else if (a === '--template-commit') {
      out.templateCommit = value();
      if (!/^[0-9a-f]{7,40}$/.test(out.templateCommit)) throw new Error('--template-commit is a commit hash');
    } else if (a === '--slug') {
      out.slug = value();
      if (!/^[a-z][a-z0-9-]{1,40}$/.test(out.slug)) throw new Error('--slug is the product id in kebab-case, such as timesheets');
    } else if (a === '--port-block') {
      out.portBlock = Number(value());
      if (!Number.isInteger(out.portBlock) || out.portBlock < 2 || out.portBlock > 99) {
        throw new Error('--port-block is a whole number from 2 to 99 (0 and 1 are the starters)');
      }
    } else throw new Error(`unknown option ${a}`);
  }
  if (out.description !== undefined && (out.description.includes('\n') || out.description === '')) {
    throw new Error('--description is one line');
  }
  return out;
}

/** The database of a product: trislab_ and its slug, with _ for -. */
export function databaseName(slug) {
  return `trislab_${slug.replaceAll('-', '_')}`;
}

/** .env.example or a launch profile with the product's database, at the end of every Postgres URL, comments included. */
export function localDatabase(text, { slug }) {
  const db = databaseName(slug);
  return text.replace(/^POSTGRES_DB=.*$/m, `POSTGRES_DB=${db}`).replace(/(postgresql:\/\/[^\s/"]+\/)trislab_[a-z0-9_]+/g, `$1${db}`);
}

/** docker-compose.yml with the product's project name, so its volumes are its own. */
export function localCompose(text, { slug }) {
  return text.replace(/^name: .*$/m, `name: ${slug}`);
}

function templateOnlyPaths() {
  return manifestPaths(readFileSync('template-manifest.yaml', 'utf8'))
    .filter((r) => r.ownership === 'template-only' || r.ownership === 'sample')
    .map((r) => r.path);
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
  let args;
  try {
    args = parseArgs(process.argv.slice(2));
  } catch (e) {
    console.error(`init-repo-setup: ${e.message}`);
    process.exit(1);
  }
  const registry = JSON.parse(readFileSync('scripts/init/choices.json', 'utf8'));
  if (!existsSync('template-manifest.yaml')) {
    console.error('init-repo-setup: there is no template-manifest.yaml: this repository is already a product.');
    process.exit(1);
  }
  if (!args.modulesGiven) {
    console.error(
      `init-repo-setup: choose the modules with --modules (a list, or none for only the required ones).\n` +
        `  modules:  ${Object.entries(registry.modules).map(([n, m]) => n + (m.required ? ' (always kept)' : '')).join(', ')}\n` +
        `  features: ${Object.keys(registry.features).join(', ') || '(none)'}`,
    );
    process.exit(1);
  }
  if (!args.name || !args.description) {
    console.error('init-repo-setup: give the product name with --name "Timesheets" and a one-line English description with --description "...".');
    process.exit(1);
  }
  if (args.slug === undefined || args.portBlock === undefined) {
    console.error('init-repo-setup: give the product id with --slug and its local port block with --port-block (docs/local-ports.md).');
    process.exit(1);
  }
  const p = plan(registry, args);
  if (p.errors.length) {
    for (const e of p.errors) console.error(`init-repo-setup: ${e}`);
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
    let after = removeMarkedLines(before, names);
    if (file.endsWith('.md')) after = squeezeBlankLines(after, before);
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

  // 4. The product's identity: the README and the header and Role block of AGENTS.md from scripts/init/, and the
  // identifiers that carry the template's name.
  const database = databaseName(args.slug);
  const values = { name: args.name, description: args.description, slug: args.slug, app_port: blockPorts(args.portBlock).app };
  if (!args.dryRun) {
    writeFileSync('README.md', removeMarkedLines(render(readFileSync('scripts/init/readme.template', 'utf8'), values), names));
  }
  edited.push('README.md');
  leftovers('AGENTS.md', (t) => replaceAgentsHeader(t, render(readFileSync('scripts/init/agents-header.template', 'utf8'), values)));
  for (const file of ['web/src/locales/en-US/common.json', 'web/src/locales/sl-SI/common.json', 'web/index.html']) {
    leftovers(file, (t) => t.replaceAll(TEMPLATE_NAME, args.name));
  }
  for (const file of SLUG_FILES) leftovers(file, (t) => t.replaceAll(TEMPLATE_NAME, args.slug).replaceAll(TEMPLATE_DATABASE, database));
  for (const file of DATABASE_FILES) leftovers(file, (t) => t.replaceAll(TEMPLATE_DATABASE, database));
  // What only describes the template goes from every Markdown file that stays.
  for (const file of files.filter((f) => f.endsWith('.md') && f !== 'README.md')) leftovers(file, (t) => squeezeBlankLines(removeStarterLines(t), t));
  if (args.templateVersion && !existsSync('.template-version')) {
    const commit = args.templateCommit ? `commit: ${args.templateCommit}\n` : '';
    if (!args.dryRun) writeFileSync('.template-version', `# made from the template\ntemplate: template-webapp\nversion: ${args.templateVersion}\n${commit}`);
    edited.push('.template-version');
  }

  // 5. The local ports, database and compose project of the product: ports.json, and every file that repeats a port.
  const from = JSON.parse(readFileSync('ports.json', 'utf8')).ports;
  const to = blockPorts(args.portBlock);
  const databaseFiles = ['.env.example', 'src/Api/Properties/launchSettings.json'];
  leftovers('ports.json', () => portsJson(args.portBlock));
  for (const file of PORT_FILES) {
    leftovers(file, (text) => {
      let out = repoint(text, from, to);
      if (databaseFiles.includes(file)) out = localDatabase(out, args);
      if (file === 'docker-compose.yml') out = localCompose(out, args);
      return out;
    });
  }

  if (!args.dryRun) {
    for (const f of deleted) {
      rmSync(f, { force: true });
      // A folder the deletion leaves empty goes too, up to the repository root.
      for (let d = dirname(f); d !== '.' && existsSync(d) && readdirSync(d).length === 0; d = dirname(d)) rmdirSync(d);
    }
  }

  // The generated lists (scripts/generate-modules.py) name the features and the staff area: write them again for what is left.
  if (!args.dryRun && existsSync('scripts/generate-modules.py')) {
    execFileSync(process.platform === 'win32' ? 'python' : 'python3', ['scripts/generate-modules.py'], { stdio: 'inherit' });
  }

  let problems = [];
  if (!args.dryRun) {
    const remaining = files.filter((f) => !deleted.has(f));
    problems = leftoverProblems(remaining, (f) => readFileSync(f, 'utf8'), (f) => existsSync(f));
    for (const problem of problems) console.error(`init-repo-setup: ${problem}`);
  }

  console.log(
    `init-repo-setup${args.dryRun ? ' (dry run)' : ''}: kept modules ${[...p.keptModules].join(', ')}; ` +
      `kept features ${[...p.keptFeatures].join(', ') || 'none'}; removed ${removedTags.length} choice(s), ` +
      `edited ${new Set(edited).size} file(s), deleted ${deleted.size} file(s).`,
  );
  // A removed module's package leaves its own dependencies behind in the lock file: pnpm prunes them.
  if (npmRemoved && !args.dryRun && !args.skipPnpm) {
    try {
      execFileSync('pnpm', ['--dir', 'web', 'install', '--no-frozen-lockfile', '--lockfile-only'], { stdio: 'inherit', shell: process.platform === 'win32' });
    } catch {
      console.error('init-repo-setup: pnpm could not prune web/pnpm-lock.yaml (is PACKAGES_TOKEN set?). Run `pnpm --dir web install --no-frozen-lockfile` and commit the lock file.');
    }
  }
  if (!args.dryRun) {
    console.log('Next: run `dotnet build src/App.slnx`, `node scripts/api-contract.mjs` (the OpenAPI document and the front end\'s types, without the removed modules) and `pnpm --dir web test`, then read README.md and docs/ once for what is specific to the product.');
  }
  if (!args.dryRun && !existsSync('.template-version')) {
    console.error(
      'init-repo-setup: warning: there is no .template-version, so update-from-template would take this repository for the template itself. ' +
        'Pass --template-version vX.Y.Z --template-commit <hash> (the release it was copied from) unless the platform\'s onboarding writes the file.',
    );
  }
  if (problems.length) process.exit(1);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) main();
