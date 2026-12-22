// Run: node --test scripts/generate-modules.test.mjs
// The generated lists of the product's modules are current, a stale one is caught, and two modules (and two web
// features with a menu entry) added in two worktrees merge without a conflict.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync, appendFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const python = process.platform === 'win32' ? 'python' : 'python3';
const generator = join(repo, 'scripts', 'generate-modules.py');

const generate = (root, ...args) => spawnSync(python, [generator, '--root', root, ...args], { encoding: 'utf8' });
const git = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });

/** A scratch repository with only what the generator reads and the merge attributes. */
function scratch() {
  const root = mkdtempSync(join(tmpdir(), 'generate-modules-'));
  copyFileSync(join(repo, '.gitattributes'), join(root, '.gitattributes'));
  for (const file of ['src/App.slnx', 'src/Api/framework-mediator.txt', 'src/Api/Modules.g.cs', 'src/Api/Modules.g.props', 'src/Migrator/Modules.g.cs', 'src/Tests/Architecture.Tests/Modules.g.props', 'web/src/modules.g.ts', 'web/src/features/admin/AdminPage.tsx']) {
    // A product made without the staff area has no AdminPage.tsx.
    if (!existsSync(join(repo, file))) continue;
    mkdirSync(dirname(join(root, file)), { recursive: true });
    copyFileSync(join(repo, file), join(root, file));
  }
  mkdirSync(join(root, 'src/Modules'), { recursive: true });
  git(root, 'init', '-q', '-b', 'main');
  git(root, 'config', 'user.email', 'test@example.com');
  git(root, 'config', 'user.name', 'test');
  git(root, 'config', 'commit.gpgsign', 'false');
  git(root, 'add', '-A');
  git(root, 'commit', '-q', '-m', 'base');
  return root;
}

/** A module folder and a web feature, as add-module and a feature author would write them, then the generator. */
function addModule(root, name) {
  const dir = join(root, 'src/Modules', name);
  for (const project of [`Modules.${name}`, `Modules.${name}.Contracts`]) {
    mkdirSync(join(dir, project), { recursive: true });
    writeFileSync(join(dir, project, `${project}.csproj`), '<Project Sdk="Microsoft.NET.Sdk" />\n');
  }
  const ns = `Trislab.Modules.${name}`;
  writeFileSync(join(dir, 'module.json'), JSON.stringify({ moduleType: `${ns}.${name}Module`, mediator: [`${ns}.Contracts.${name}ContractsMarker`, `${ns}.${name}Module`] }, null, 2));
  const feature = join(root, 'web/src/features', name.toLowerCase());
  mkdirSync(feature, { recursive: true });
  writeFileSync(join(feature, 'module.web.json'), JSON.stringify({ staffSection: `${name}Section`, namespaces: [name.toLowerCase()] }));
  const run = generate(root);
  assert.equal(run.status, 0, run.stderr);
  git(root, 'add', '-A');
  git(root, 'commit', '-q', '-m', `add ${name}`);
}

test('the generated files of this repository are current', () => {
  const run = generate(repo, '--check');
  assert.equal(run.status, 0, `${run.stdout}${run.stderr}\nrun: python3 scripts/generate-modules.py`);
});

test('a stale generated file is caught', () => {
  const root = scratch();
  try {
    appendFileSync(join(root, 'src/Api/Modules.g.cs'), '// edited\n');
    assert.equal(generate(root, '--check').status, 1);
    assert.equal(generate(root).status, 0);
    assert.equal(generate(root, '--check').status, 0);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

const hasStaffArea = existsSync(join(repo, 'web/src/features/admin/AdminPage.tsx'));

test('two modules added in two worktrees merge without a conflict, menu and texts included', { skip: !hasStaffArea && 'the menu entries need the staff area' }, () => {
  const root = scratch();
  try {
    git(root, 'worktree', 'add', '-q', '-b', 'mod-a', join(root, '..', `${root.split(/[\\/]/).pop()}-a`), 'main');
    git(root, 'worktree', 'add', '-q', '-b', 'mod-b', join(root, '..', `${root.split(/[\\/]/).pop()}-b`), 'main');
    const a = `${root}-a`;
    const b = `${root}-b`;
    addModule(a, 'Zebraa');
    addModule(b, 'Zebrab');

    git(root, 'merge', '-q', '--no-edit', 'mod-a');
    git(root, 'merge', '-q', '--no-edit', 'mod-b'); // a conflict throws here

    assert.equal(generate(root).status, 0);
    assert.equal(generate(root, '--check').status, 0);
    for (const n of ['Zebraa', 'Zebrab']) {
      assert.match(readFileSync(join(root, 'src/App.slnx'), 'utf8'), new RegExp(`Modules.${n}.csproj`));
      assert.match(readFileSync(join(root, 'src/Api/Modules.g.props'), 'utf8'), new RegExp(`Modules.${n}.csproj`));
      assert.match(readFileSync(join(root, 'src/Tests/Architecture.Tests/Modules.g.props'), 'utf8'), new RegExp(`Modules.${n}.csproj`));
      assert.match(readFileSync(join(root, 'src/Api/Modules.g.cs'), 'utf8'), new RegExp(`typeof\\(Trislab.Modules.${n}.${n}Module\\).Assembly`));
      assert.match(readFileSync(join(root, 'src/Api/Modules.g.cs'), 'utf8'), new RegExp(`typeof\\(Trislab.Modules.${n}.Contracts.${n}ContractsMarker\\)`));
      assert.match(readFileSync(join(root, 'src/Migrator/Modules.g.cs'), 'utf8'), new RegExp(`typeof\\(Trislab.Modules.${n}.${n}Module\\).Assembly`));
      assert.match(readFileSync(join(root, 'web/src/modules.g.ts'), 'utf8'), new RegExp(`features/${n.toLowerCase()}/${n}Section`));
      assert.match(readFileSync(join(root, 'web/src/modules.g.ts'), 'utf8'), new RegExp(`locales/en-US/${n.toLowerCase()}.json`));
    }
  } finally {
    for (const dir of [`${root}-a`, `${root}-b`]) rmSync(dir, { recursive: true, force: true });
    rmSync(root, { recursive: true, force: true });
  }
});

test('the product\'s own web features add nothing to a product without the staff area', () => {
  const root = scratch();
  try {
    rmSync(join(root, 'web/src/features/admin'), { recursive: true, force: true });
    assert.equal(generate(root).status, 0);
    assert.doesNotMatch(readFileSync(join(root, 'web/src/modules.g.ts'), 'utf8'), /StaffSection/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
