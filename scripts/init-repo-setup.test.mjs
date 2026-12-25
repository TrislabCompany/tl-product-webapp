import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import {
  brokenLinks,
  squeezeBlankLines,
  leftoverProblems,
  localCompose,
  localDatabase,
  manifestPaths,
  MARKED_FILES,
  parseArgs,
  plan,
  removeMarkedLines,
  removeStarterLines,
  render,
  replaceAgentsHeader,
} from './init-repo-setup.mjs';
import { blockPorts, PORT_FILES, repoint } from './ports.mjs';
import { removeDocRows, removeLinesContaining, removeLockPackage, removeNpmPackage, removeSettingsSection } from './init/leftovers.mjs';

const registry = {
  modules: { identity: { required: true }, files: {}, notifications: {}, webhooks: { needs: ['identity'] } },
  features: { 'staff-area': { needs: ['identity'] } },
};

test('removes the lines of a module that is not kept, in C#, XML and TSX', () => {
  const text = [
    'using Trislab.Modules.Files; // module:files',
    'typeof(IdentityModule).Assembly, // module:identity',
    '<PackageReference Include="Trislab.Modules.Files" /> <!-- module:files -->',
    '{/* feature:staff-area */}',
    'the word module:files in prose stays',
    '',
  ].join('\n');

  assert.equal(
    removeMarkedLines(text, ['files', 'staff-area']),
    ['typeof(IdentityModule).Assembly, // module:identity', 'the word module:files in prose stays', ''].join('\n'),
  );
});

test('edits every file that has a module or feature marker', () => {
  // A marked line in a file init-repo-setup doesn't read stays behind, and the product no longer builds.
  const marker = /(?:\/\/|<!--|\{\/\*)\s*(?:module|feature):[a-z-]+\s*(?:-->|\*\/\})?\s*$/m;
  const root = new URL('..', import.meta.url);
  const files = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', 'src', 'web/src'], { cwd: root, encoding: 'utf8' }).split('\n').filter(Boolean);
  const marked = files.filter((f) => marker.test(readFileSync(new URL(f, root), 'utf8')));
  assert.deepEqual(marked.filter((f) => !MARKED_FILES.includes(f)), []);
});

test('does not mistake a longer name for a shorter one', () => {
  assert.equal(removeMarkedLines('a // module:files-extra', ['files']), 'a // module:files-extra');
});

test('keeps CRLF files intact', () => {
  assert.equal(removeMarkedLines('a // module:files\r\nb\r\n', ['files']), 'b\r\n');
});

test('always keeps the required modules', () => {
  const p = plan(registry, { modules: ['files'], features: [] });
  assert.deepEqual([...p.keptModules].sort(), ['files', 'identity']);
  assert.deepEqual(p.removedModules.sort(), ['notifications', 'webhooks']);
  assert.deepEqual(p.removedFeatures, ['staff-area']);
  assert.deepEqual(p.errors, []);
});

test('keeps Parties with InvoiceDocuments: the real registry says one needs the other', () => {
  const real = JSON.parse(readFileSync(new URL('./init/choices.json', import.meta.url), 'utf8'));
  assert.deepEqual(real.modules['invoice-documents'].needs, ['parties']);
  assert.deepEqual(plan(real, { modules: ['invoice-documents', 'parties'], features: [] }).errors, []);
  assert.deepEqual(plan(real, { modules: ['parties'], features: [] }).errors, []);
  assert.deepEqual(plan(real, { modules: ['invoice-documents'], features: [] }).errors, ['module invoice-documents needs parties']);
});

test('removes what a module leaves outside the markers: package, lock entry, settings, docs rows, texts', () => {
  const pkg = '{\n  "dependencies": {\n    "a": "1",\n    "@trislabcompany/module-parties": "0.20.0"\n  }\n}';
  assert.equal(removeNpmPackage(pkg, '@trislabcompany/module-parties'), '{\n  "dependencies": {\n    "a": "1"\n  }\n}');

  const lock = [
    'importers:',
    '  .:',
    '    dependencies:',
    "      '@trislabcompany/module-identity':",
    '        specifier: 0.20.0',
    '        version: 0.20.0(x)',
    "      '@trislabcompany/module-parties':",
    '        specifier: 0.20.0',
    '        version: 0.20.0(x)',
    '      react:',
    '        specifier: 1',
    '',
    'packages:',
    '',
    "  '@trislabcompany/module-identity@0.20.0':",
    '    resolution: {integrity: sha512-a}',
    '',
    "  '@trislabcompany/module-parties@0.20.0':",
    '    resolution: {integrity: sha512-b}',
    '',
    'snapshots:',
    '',
    "  '@trislabcompany/module-parties@0.20.0(x)':",
    '    dependencies:',
    '      react: 1',
    '',
    '  react@1:',
    '    {}',
    '',
  ].join('\n');
  const cut = removeLockPackage(lock, '@trislabcompany/module-parties');
  assert.ok(!cut.includes('module-parties'));
  assert.ok(cut.includes('module-identity@0.20.0') && cut.includes('      react:\n') && cut.includes('  react@1:'));

  // A section is cut as text: the rest keeps its formatting, and a section that was last leaves no trailing comma.
  const middle = '{\n  "A": {\n    "x": 1\n  },\n  "PartiesOptions": {\n    "y": 2\n  },\n  "B": [ "k" ]\n}';
  assert.equal(removeSettingsSection(middle, 'PartiesOptions'), '{\n  "A": {\n    "x": 1\n  },\n  "B": [ "k" ]\n}');
  const last = '{\n  "A": {\n    "x": 1\n  },\n  "PartiesOptions": {\n    "y": 2\n  }\n}';
  assert.equal(removeSettingsSection(last, 'PartiesOptions'), '{\n  "A": {\n    "x": 1\n  }\n}');
  assert.equal(removeNpmPackage('{\n  "d": {\n    "a": "1",\n    "p": "2"\n  }\n}', 'p'), '{\n  "d": {\n    "a": "1"\n  }\n}');

  const docs = '| `A:b` | x |\n| `PartiesOptions:AllowPersons` | y |\n| `PartiesOptionsOther` | z |';
  assert.equal(removeDocRows(docs, 'PartiesOptions:'), '| `A:b` | x |\n| `PartiesOptionsOther` | z |');
  assert.equal(removeLinesContaining('{\n  "a": 1,\n  "menuParties": "x",\n  "b": 2\n}', '"menuParties"'), '{\n  "a": 1,\n  "b": 2\n}');
  // The last key: the comma before it goes too.
  assert.equal(removeLinesContaining('{\n  "a": 1,\n  "menuParties": "x"\n}', '"menuParties"'), '{\n  "a": 1\n}');
});

test('removes a CSS comment marker', () => {
  assert.equal(removeMarkedLines('@import "a"; /* module:parties */\n@import "b";', ['parties']), '@import "b";');
});

test('rejects an unknown choice', () => {
  const p = plan(registry, { modules: ['mailing'], features: ['blog'] });
  assert.equal(p.errors.length, 2);
});

test('parses the options', () => {
  assert.deepEqual(
    parseArgs(['--modules', 'files,webhooks', '--features', 'none', '--name', 'Timesheets', '--description', 'Hours of our staff.', '--dry-run']),
    {
      modules: ['files', 'webhooks'],
      features: [],
      name: 'Timesheets',
      description: 'Hours of our staff.',
      slug: undefined,
      portBlock: undefined,
      templateVersion: undefined,
      templateCommit: undefined,
      dryRun: true,
      skipPnpm: false,
      modulesGiven: true,
    },
  );
  assert.throws(() => parseArgs(['--x']));
  assert.throws(() => parseArgs(['--name']));
  assert.throws(() => parseArgs(['--name', '--slug']));
});

test('takes a comma list of modules, with --keep as an alias, and the template version', () => {
  assert.deepEqual(parseArgs(['--keep', 'auditing, files,notifications']).modules, ['auditing', 'files', 'notifications']);
  assert.deepEqual(parseArgs(['--modules', 'a,b', '--keep', 'b,c']).modules, ['a', 'b', 'c']);
  assert.deepEqual(parseArgs(['--modules', 'none']).modules, []);
  const a = parseArgs(['--template-version', 'v0.2.0', '--template-commit', 'abc1234']);
  assert.equal(a.templateVersion, 'v0.2.0');
  assert.throws(() => parseArgs(['--template-version', '0.2']));
});

test('renders the templates and replaces the header of AGENTS.md up to the working section', () => {
  assert.equal(render('# {{name}}: {{description}} {{other}}', { name: 'A', description: 'b' }), '# A: b {{other}}');
  const agents = '# This repository\n\n## Role\n\nold\n\n## Working on a change\n\nsteps\n';
  assert.equal(replaceAgentsHeader(agents, '# A\n\n## Role\n\nnew\n'), '# A\n\n## Role\n\nnew\n\n## Working on a change\n\nsteps\n');
  assert.throws(() => replaceAgentsHeader('# x\n', 'h'));
});

test('reads the paths of the manifest without a YAML package', () => {
  const text = 'template: x\npaths:\n  # c\n  - { path: scripts/init/**, ownership: template-only }\n  - { path: docs/**, ownership: shared }\n';
  assert.deepEqual(manifestPaths(text), [
    { path: 'scripts/init/**', ownership: 'template-only' },
    { path: 'docs/**', ownership: 'shared' },
  ]);
  const real = manifestPaths(readFileSync(new URL('../template-manifest.yaml', import.meta.url), 'utf8'));
  assert.ok(real.some((r) => r.path === 'scripts/init-repo-setup.mjs' && r.ownership === 'template-only'));
  assert.ok(real.some((r) => r.path === 'scripts/init-repo-setup.test.mjs' && r.ownership === 'template-only'));
});

test('finds a link to a deleted file and a name of the template that stays', () => {
  const exists = (f) => ['docs/a.md', 'README.md'].includes(f);
  assert.deepEqual(brokenLinks('docs/b.md', '[a](a.md#x) [r](../README.md) [w](https://x.y/z) [gone](gone.md) `[c](code.md)`', exists), ['docs/b.md: gone.md']);
  const files = { 'README.md': '# T\nsee tl-product-webapp [x](docs/a.md)', 'docs/a.md': 'v template-webapp/v0.1.0', 'docs/upgrading/README.md': 'tl-product-webapp' };
  const problems = leftoverProblems(Object.keys(files), (f) => files[f], (f) => f in files);
  assert.deepEqual(problems, ['README.md still names tl-product-webapp', 'docs/a.md still names a template release']);
});

test('removes a block that describes the starter, with the blank line after it', () => {
  assert.equal(removeStarterLines('a\n\n<!-- starter-only:start -->\nx\n\ny\n<!-- starter-only:end -->\n\nb\n'), 'a\n\nb\n');
});

test('leaves one blank line where a removal left two', () => {
  assert.equal(squeezeBlankLines('a\n\n\nb\n', 'x'), 'a\n\nb\n');
  assert.equal(squeezeBlankLines('a\r\n\r\n\r\nb\r\n', 'x'), 'a\r\n\r\nb\r\n');
  assert.equal(squeezeBlankLines('a\n\n\nb\n', 'a\n\n\nb\n'), 'a\n\n\nb\n');
});

test('removes the lines that describe the starter', () => {
  assert.equal(
    removeStarterLines('a\n| b | c | <!-- starter-only -->\nd <!-- starter-only -->\r\ne\n'),
    'a\ne\n',
  );
  // The marker inside the last cell, before the closing pipe.
  assert.equal(removeStarterLines('| a | b |\n| c | d <!-- starter-only --> |\n| e | f |\n'), '| a | b |\n| e | f |\n');
  // Only at the end of a line: a marker in the middle of a sentence stays.
  assert.equal(removeStarterLines('the `<!-- starter-only -->` marker, see below\n'), 'the `<!-- starter-only -->` marker, see below\n');
});

test('parses the slug and the port block, and rejects the blocks of the starters', () => {
  const a = parseArgs(['--slug', 'time-sheets', '--port-block', '3']);
  assert.equal(a.slug, 'time-sheets');
  assert.equal(a.portBlock, 3);
  assert.throws(() => parseArgs(['--port-block', '1']));
  assert.throws(() => parseArgs(['--port-block', 'x']));
  assert.throws(() => parseArgs(['--slug', 'Time Sheets']));
});

test('writes the database of the product into .env.example and the launch profile', () => {
  const env = [
    '# postgresql://app:app@host.docker.internal:5432/trislab_webapp: the migrator',
    'POSTGRES_DB=trislab_webapp',
    'DATABASE_URL=postgresql://app:app@postgres:5432/trislab_webapp',
    '"DATABASE_URL": "postgresql://app:app@localhost:20022/trislab_webapp"',
    '',
  ].join('\n');
  assert.equal(
    localDatabase(env, { slug: 'time-sheets' }),
    [
      '# postgresql://app:app@host.docker.internal:5432/trislab_time_sheets: the migrator',
      'POSTGRES_DB=trislab_time_sheets',
      'DATABASE_URL=postgresql://app:app@postgres:5432/trislab_time_sheets',
      '"DATABASE_URL": "postgresql://app:app@localhost:20022/trislab_time_sheets"',
      '',
    ].join('\n'),
  );
});

test('moves every file that names a port to the block of the product', () => {
  const from = JSON.parse(readFileSync(new URL('../ports.json', import.meta.url), 'utf8')).ports;
  const to = blockPorts(7);
  for (const file of PORT_FILES) {
    const url = new URL(`../${file}`, import.meta.url);
    if (!existsSync(url)) continue;
    const after = repoint(readFileSync(url, 'utf8'), from, to);
    for (const port of Object.values(from)) assert.doesNotMatch(after, new RegExp(`localhost:${port}(?!\\d)`), `${file} keeps ${port}`);
  }
  const compose = repoint(readFileSync(new URL('../docker-compose.yml', import.meta.url), 'utf8'), from, to);
  assert.match(compose, /\$\{WEB_PORT:-20700\}/);
  assert.match(compose, /\$\{POSTGRES_PORT:-20722\}/);
  assert.match(repoint(readFileSync(new URL('../.env.example', import.meta.url), 'utf8'), from, to), /^ASPIRE_PORT=20715$/m);
});

test('names the compose project after the product', () => {
  assert.equal(localCompose('# x\nname: tl-product-webapp\nservices:\n', { slug: 'time-sheets' }), '# x\nname: time-sheets\nservices:\n');
});

test('turns a copy into a repository with its own identity, and nothing of the template remains', () => {
  const root = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
  const dir = mkdtempSync(join(tmpdir(), 'init-repo-setup-'));
  try {
    const git = (...a) => execFileSync('git', a, { cwd: dir, encoding: 'utf8' });
    const files = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', '-z'], { cwd: root, encoding: 'utf8' })
      .split('\0')
      .filter((f) => f && existsSync(join(root, f)));
    for (const f of files) {
      mkdirSync(dirname(join(dir, f)), { recursive: true });
      cpSync(join(root, f), join(dir, f));
    }
    git('init', '-q');
    git('add', '-A');
    const run = (script) => execFileSync('node', [script, '--name', 'Timesheets', '--description', 'Hours and absences of our staff.', '--slug', 'time-sheets', '--port-block', '3', '--modules', 'files,notifications', '--features', 'none', '--skip-pnpm', '--template-version', 'v0.1.0', '--template-commit', 'abc1234'], { cwd: dir, encoding: 'utf8' });
    assert.match(run('scripts/init-repo-setup.mjs'), /kept modules files, notifications, identity|kept modules identity|kept modules files/);

    const read = (f) => readFileSync(join(dir, f), 'utf8');
    assert.match(read('README.md'), /^# Timesheets\r?\n\r?\nHours and absences of our staff\.\r?\n/);
    assert.match(read('README.md'), /localhost:20300/);
    assert.match(read('AGENTS.md'), /^# Timesheets\r?\n\r?\n> Hours and absences of our staff\./);
    assert.match(read('AGENTS.md'), /\*\*Released as:\*\* a tag `vX\.Y\.Z`, made by the `release` skill\./);
    assert.match(read('AGENTS.md'), /\n## Working on a change\r?\n/);
    assert.doesNotMatch(read('AGENTS.md'), /c:\\tl|c:\/tl/i);
    assert.match(read('.template-version'), /^# made from the template\r?\ntemplate: template-webapp\r?\nversion: v0\.1\.0\r?\ncommit: abc1234\r?\n$/);
    assert.equal(JSON.parse(read('web/package.json')).name, 'time-sheets-web');
    assert.match(read('web/src/i18n.ts'), /storageKey: "time-sheets\.web"/);
    assert.match(read('web/index.html'), /<title>Timesheets<\/title>/);
    assert.match(read('docker-compose.yml'), /^name: time-sheets$/m);

    // The script, its test, its skill, the templates and the workflow are gone, and the manifest check passes without a manifest.
    for (const gone of ['scripts/init-repo-setup.mjs', 'scripts/init-repo-setup.test.mjs', 'scripts/init/readme.template', 'template-manifest.yaml', '.agents/skills/init-repo-setup', '.claude/skills/init-repo-setup', '.github/workflows/template-init.yml', 'docs/template-releases.md']) {
      assert.equal(existsSync(join(dir, gone)), false, `${gone} remains`);
    }
    // The check needs the front end's dependencies (the yaml package): the workflow and a developer have installed them.
    if (existsSync(join(root, 'web/node_modules/yaml'))) {
      symlinkSync(join(root, 'web/node_modules'), join(dir, 'web/node_modules'), 'junction');
      execFileSync('node', ['scripts/check-template-manifest.mjs'], { cwd: dir });
    }

    // Nothing names the template outside the update files, and no Markdown link is dead.
    const left = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', '-z'], { cwd: dir, encoding: 'utf8' }).split('\0').filter((f) => f && existsSync(join(dir, f)));
    assert.deepEqual(leftoverProblems(left, read, (f) => existsSync(join(dir, f))), []);
    // A developer without access to the private records can follow every Markdown file.
    // The factory's copies name it as their source; they are not the template's text.
    const copy = /Generated from `[^`]+` \([^)]+\), do not edit here\./;
    for (const f of left.filter((f) => f.endsWith('.md') && !copy.test(read(f)))) assert.doesNotMatch(read(f), /tl-product-ideas/, `${f} names a private repository`);
    for (const f of left.filter((f) => /\.(md|json|yml|yaml|ts|tsx|cs|csproj|html|example)$/.test(f) && !f.includes('pnpm-lock') && !f.startsWith('web/src/api/generated'))) {
      assert.doesNotMatch(read(f), /trislab_webapp/, `${f} keeps the template's database`);
    }
  } finally {
    // The junction to the dependencies goes first: removing the copy must never reach into the real folder.
    rmSync(join(dir, 'web/node_modules'), { force: true });
    rmSync(dir, { recursive: true, force: true });
  }
});
