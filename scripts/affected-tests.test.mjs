import assert from 'node:assert/strict';
import { test } from 'node:test';

import { PARTS, selectParts } from './affected-tests.mjs';

const parts = (...paths) => selectParts(paths).map(({ part }) => part);

test('documentation alone runs no test', () => {
  assert.deepEqual(parts('README.md', 'docs/modules.md', 'web/README.md', '.claude/rules/testing.md', 'LICENSE'), []);
});

test('a change to the API runs the API tests, the contract check and the sample module', () => {
  assert.deepEqual(parts('src/Api/Program.cs'), ['api', 'contract', 'sample-module']);
  assert.deepEqual(parts('src/Directory.Packages.props', 'global.json'), ['api', 'contract', 'sample-module']);
});

test('a change to the front end, the scripts or the manifest runs only the front-end tests', () => {
  assert.deepEqual(parts('web/src/App.tsx'), ['web']);
  assert.deepEqual(parts('scripts/check-template-manifest.mjs'), ['web']);
  assert.deepEqual(parts('template-manifest.yaml'), ['web']);
});

test('both sides changed runs both, in PARTS order', () => {
  assert.deepEqual(parts('web/src/App.tsx', 'src/Api/Program.cs'), ['api', 'web', 'contract', 'sample-module']);
});

test('a path no rule knows runs every part', () => {
  assert.deepEqual(parts('something-new/file.txt'), Object.keys(PARTS));
  assert.match(selectParts(['something-new/file.txt'])[0].because, /no rule/);
});

test('what decides the tests runs every part', () => {
  assert.deepEqual(parts('scripts/affected-tests.mjs'), Object.keys(PARTS));
  assert.deepEqual(parts('.github/workflows/ci.yml'), Object.keys(PARTS));
});

test('files that app-ci or their own workflow check run no test', () => {
  assert.deepEqual(parts('.trivyignore', '.audit-accepted', 'renovate.json', 'platform.yaml', '.github/workflows/deploy.yml'), []);
});

test('each part names the first path that needs it', () => {
  assert.deepEqual(selectParts(['README.md', 'src/Api/A.cs', 'src/Api/B.cs']), [
    { part: 'api', because: 'src/Api/A.cs (src/**)' },
    { part: 'contract', because: 'src/Api/A.cs (src/**)' },
    { part: 'sample-module', because: 'src/Api/A.cs (src/**)' },
  ]);
});

test('a change to the contract checks it, and runs the front end when its types changed', () => {
  assert.deepEqual(parts('openapi/Api.json'), ['contract']);
  assert.deepEqual(parts('src/Tests/Api.Tests/A.cs'), ['api', 'sample-module']);
  assert.deepEqual(parts('web/src/api/generated/schema.d.ts'), ['web', 'contract']);
  assert.deepEqual(parts('web/package.json'), ['web', 'contract']);
  assert.deepEqual(parts('scripts/api-contract.mjs'), ['web', 'contract']);
});

test('the add-module script runs its own check and its unit tests', () => {
  assert.deepEqual(parts('scripts/add-module.mjs'), ['web', 'sample-module']);
  assert.deepEqual(parts('scripts/sample-module-check.mjs'), ['sample-module']);
  assert.deepEqual(parts('.config/dotnet-tools.json'), ['api', 'sample-module']);
});

test('a setting that repeats a local port also runs the front-end part, which checks the ports', () => {
  assert.deepEqual(parts('src/Web/Properties/launchSettings.json'), ['api', 'web']);
  assert.deepEqual(parts('src/Api/appsettings.json'), ['api', 'web', 'contract', 'sample-module']);
  assert.deepEqual(parts('ports.json'), Object.keys(PARTS));
});
