import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { addModule, FIRST_ORDER, GENERATED, moduleFiles, nextOrder } from './add-module.mjs';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..');

test('the module owns a schema in a const Schema, a first order of 1000 or more, and its own Contracts project', () => {
  const files = moduleFiles('Timesheets', 1010);
  const paths = Object.keys(files);
  assert.ok(paths.includes('src/Modules/Timesheets/Modules.Timesheets/Modules.Timesheets.csproj'));
  assert.ok(paths.includes('src/Modules/Timesheets/Modules.Timesheets.Contracts/Modules.Timesheets.Contracts.csproj'));
  assert.match(files['src/Modules/Timesheets/Modules.Timesheets/Data/TimesheetsDbContext.cs'], /public const string Schema = "timesheets";/);
  assert.match(files['src/Modules/Timesheets/Modules.Timesheets/TimesheetsModule.cs'], /TrislabModule\(typeof\(Trislab\.Modules\.Timesheets\.TimesheetsModule\), 1010\)/);
  // The runtime project references its own Contracts and no other module.
  const csproj = files['src/Modules/Timesheets/Modules.Timesheets/Modules.Timesheets.csproj'];
  assert.equal([...csproj.matchAll(/ProjectReference/g)].length, 1);
  assert.doesNotMatch(csproj, /Include="Trislab\.Modules\./);
});

test('the module is registered by its module.json, and every generated file exists in the app', () => {
  const files = moduleFiles('Timesheets', 1010);
  const meta = JSON.parse(files['src/Modules/Timesheets/module.json']);
  assert.equal(meta.moduleType, 'Trislab.Modules.Timesheets.TimesheetsModule');
  assert.deepEqual(meta.mediator, ['Trislab.Modules.Timesheets.Contracts.TimesheetsContractsMarker', 'Trislab.Modules.Timesheets.TimesheetsModule']);
  for (const file of GENERATED) assert.ok(existsSync(join(repo, file)), `${file} is missing`);
});

test('a dry run lists the files and the generated lists, and changes nothing', () => {
  const written = addModule(repo, 'DryRunSample', { dryRun: true });
  assert.ok(written.includes('src/Modules/DryRunSample/module.json'));
  assert.ok(written.includes('src/Api/Modules.g.cs'));
  assert.ok(written.includes('src/Migrator/Modules.g.cs'));
  assert.ok(written.includes('src/App.slnx'));
  assert.ok(written.some((f) => f.endsWith('DryRunSampleModuleTests.cs')));
  assert.ok(!existsSync(join(repo, 'src/Modules/DryRunSample')));
});

test('a name must be PascalCase, and an order below 1000 or an existing module is refused', () => {
  assert.throws(() => addModule(repo, 'timesheets', { dryRun: true }), /PascalCase/);
  assert.throws(() => addModule(repo, 'Bad-Name', { dryRun: true }), /PascalCase/);
  assert.throws(() => addModule(repo, 'Timesheets', { order: 900, dryRun: true }), /1000 or more/);
});

test('the order of the next module is 1000, then 10 after the highest', () => {
  const root = mkdtempSync(join(tmpdir(), 'add-module-'));
  assert.equal(nextOrder(root), FIRST_ORDER);
  for (const [name, order] of [['A', 1000], ['B', 1030]]) {
    const dir = join(root, 'src', 'Modules', name, `Modules.${name}`);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, `${name}Module.cs`), `[assembly: TrislabModule(typeof(X.${name}Module), ${order})]\n`);
  }
  assert.equal(nextOrder(root), 1040);
});

test('a framework module\'s name, an existing module and a taken order are refused before anything is written', () => {
  for (const name of ['Identity', 'Files', 'Translations', 'InvoiceDocuments', 'Webhooks']) {
    assert.throws(() => addModule(repo, name, { dryRun: true }), /framework module/);
  }
  const root = mkdtempSync(join(tmpdir(), 'add-module-'));
  mkdirSync(join(root, 'src', 'Modules', 'Timesheets', 'Modules.Timesheets'), { recursive: true });
  writeFileSync(join(root, 'src', 'Directory.Packages.props'), '<Project />');
  writeFileSync(join(root, 'src', 'Modules', 'Timesheets', 'Modules.Timesheets', 'TimesheetsModule.cs'), '[assembly: TrislabModule(typeof(X.TimesheetsModule), 1000)]\n');
  assert.throws(() => addModule(root, 'TimeSheets', { dryRun: true }), /same/);
  assert.throws(() => addModule(root, 'Reports', { order: 1000, dryRun: true }), /order 1000/);
});

test('the images copy src/Modules before they restore, so a module\'s project reference resolves in them', () => {
  for (const dockerfile of ['src/Api/Dockerfile', 'src/Migrator/Dockerfile']) {
    const text = readFileSync(join(repo, dockerfile), 'utf8');
    const copy = text.indexOf('COPY src/Modules/ src/Modules/');
    assert.ok(copy > 0, `${dockerfile} does not copy src/Modules`);
    assert.ok(copy < text.indexOf('dotnet restore'), `${dockerfile} copies src/Modules after the restore`);
  }
  assert.ok(existsSync(join(repo, 'src', 'Modules', '.gitkeep')), 'src/Modules must exist with no module, or the COPY fails');
});

test('a module that exists already is never overwritten', () => {
  const root = mkdtempSync(join(tmpdir(), 'add-module-'));
  mkdirSync(join(root, 'src'), { recursive: true });
  writeFileSync(join(root, 'src', 'Directory.Packages.props'), '<Project />');
  const target = join(root, 'src/Modules/Reports/Modules.Reports/Domain');
  mkdirSync(target, { recursive: true });
  writeFileSync(join(target, 'ReportsEntry.cs'), 'mine');
  assert.throws(() => addModule(root, 'Reports', { dryRun: true }), /exist already/);
});
