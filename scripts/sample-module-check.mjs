#!/usr/bin/env node
// Proves the add-module skill: copies the app's .NET sources to a temporary folder, adds a sample module there with
// scripts/add-module.mjs (migration included), builds, and runs the boundary tests, the sample's own tests and, where
// Docker runs, the sample's integration tests (the API after the real migrator, so after its Baseline migration).
// `ci / ci` runs it as the part `sample-module` of scripts/affected-tests.mjs when src/ or the script changes.
//
//   node scripts/sample-module-check.mjs [--keep]    # --keep leaves the folder for a look
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const keep = process.argv.includes('--keep');
const work = mkdtempSync(join(tmpdir(), 'sample-module-'));

const sh = (cwd, command, args) => execFileSync(command, args, { cwd, stdio: 'inherit' });

// Tracked and not-yet-committed files, never the ignored ones (bin, obj).
const listed = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard', '--', 'src', '.config', 'nuget.config', 'global.json', '.editorconfig', '.dockerignore'], { cwd: repo, encoding: 'utf8' })
  .split('\0').filter(Boolean).filter((f) => existsSync(join(repo, f)));
for (const file of listed) {
  mkdirSync(dirname(join(work, file)), { recursive: true });
  copyFileSync(join(repo, file), join(work, file));
}

// Without .dockerignore the images' context would hold the obj folders of the build above and skip their own restore.
if (!existsSync(join(work, '.dockerignore'))) throw new Error('.dockerignore is missing from the work copy');

function dockerRuns() {
  try {
    execFileSync('docker', ['info'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

const images = [];
const cleanup = () => {
  for (const tag of images) {
    try {
      execFileSync('docker', ['rmi', '-f', tag], { stdio: 'ignore' });
    } catch {
      // the image was not built
    }
  }
  if (keep || !existsSync(work)) return;
  try {
    rmSync(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 });
  } catch (error) {
    console.warn(`Could not remove ${work}: ${error.message}`);
  }
};
// A stop by the user (or the runner) still removes the copy; the repository itself is never touched.
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => { cleanup(); process.exit(1); });

try {
  sh(work, 'node', [join(repo, 'scripts', 'add-module.mjs'), 'Sample', '--root', work]);
  sh(work, 'dotnet', ['build', 'src/App.slnx', '--no-restore']);
  sh(work, 'dotnet', ['test', 'src/Tests/Architecture.Tests', '--no-build']);
  if (dockerRuns()) {
    sh(work, 'dotnet', ['test', 'src/Tests/Integration.Tests', '--no-build', '--filter', 'FullyQualifiedName~SampleModuleTests']);
    // The images copy src/Modules, so a module's project reference restores in them too (a throw-away image each).
    for (const [name, dockerfile] of [['api', 'src/Api/Dockerfile'], ['migrator', 'src/Migrator/Dockerfile']]) {
      const tag = `tl-tmp-sample-module-${name}`;
      images.push(tag);
      sh(work, 'docker', ['build', '--secret', 'id=packages,env=PACKAGES_TOKEN', '-f', dockerfile, '-t', tag, '.']);
    }
  } else if (process.env.CI) {
    throw new Error('Docker is not running, and the integration tests and image builds of the sample module need it');
  } else {
    console.log('Docker is not running: the integration tests and image builds of the sample module are skipped.');
  }
  console.log('The sample module was added by the add-module script and its tests pass.');
} finally {
  if (keep) console.log(`Kept ${work}`);
  cleanup();
}
