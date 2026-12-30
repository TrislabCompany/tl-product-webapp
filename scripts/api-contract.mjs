#!/usr/bin/env node
// Writes the API contract the front end is typed from, or checks that the committed copy is current.
//
//   node scripts/api-contract.mjs            # writes the files below
//   node scripts/api-contract.mjs --check    # regenerates into a temporary folder and fails on any difference
//   node scripts/api-contract.mjs -- <args>  # passes <args> to dotnet build (a local framework build, say)
//
// 1. openapi/Api.json: the API's OpenAPI document. dotnet-getdocument (Microsoft.Extensions.ApiDescription.Server)
//    builds src/Api and runs it without starting it: no hosted service runs (Program.cs), so no database, cache or
//    mail server is reached. It runs as Production, as the integration tests do, with OpenAPI and the staff area on,
//    and the settings below are placeholders that nothing opens or signs with.
// 2. web/src/api/generated/schema.d.ts: the types of every path and schema, from openapi-typescript.
//
// Never edit the generated files. Change the API, then run this script and commit what it writes
// (.claude/rules/coding-typescript.md). ci / ci runs --check through scripts/affected-tests.mjs.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const documentName = 'Api.json';
const web = join(root, 'web');
const generated = join(web, 'src', 'api', 'generated');
const lf = (text) => text.replace(/\r\n/g, '\n');

const run = (command, args, options = {}) =>
  execFileSync(command, args, {
    cwd: root,
    stdio: ['ignore', 'pipe', 'pipe'],
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
    ...options,
  });

/** Stops the script with a message; main prints it after the temporary folder is gone. */
function fail(message, error) {
  const detail = error ? `\n${String(error.stdout ?? '')}${String(error.stderr ?? error.message ?? '')}` : '';
  throw new Error(`api-contract: ${message}${detail}`, { cause: 'api-contract' });
}

/** Builds the API and writes its OpenAPI document into folder. */
function writeDocument(folder, buildArgs) {
  const env = {
    ...process.env,
    ASPNETCORE_ENVIRONMENT: 'Production',
    OpenApiOptions__Enabled: 'true',
    StaffArea__Enabled: 'true',
    DATABASE_URL: 'postgresql://none:none@openapi.invalid:5432/none',
    JWT_SIGNING_KEY: 'openapi-generation-placeholder-not-a-secret-0123456789',
    // Every environment validates the web app's address at start (ADR-016); the document needs a placeholder.
    FrontendOptions__DefaultOrigin: 'https://openapi.invalid',
  };
  // The generation is incremental on this file (the list of documents it last wrote): without it, an unchanged
  // build skips the document, also into another folder.
  rmSync(join(root, 'src', 'Api', 'obj', 'Api.OpenApiFiles.cache'), { force: true });
  try {
    run(
      'dotnet',
      [
        'build',
        'src/Api',
        '--nologo',
        '-v',
        'q',
        '-p:OpenApiGenerateDocumentsOnBuild=true',
        `-p:OpenApiDocumentsDirectory=${folder}`,
        ...buildArgs,
      ],
      { env },
    );
  } catch (error) {
    fail('the build of src/Api or its OpenAPI document failed', error);
  }
  const document = join(folder, documentName);
  if (!existsSync(document)) fail(`the build wrote no ${documentName} into ${folder}`);
  // LF on every machine (.gitattributes), so a regeneration on Windows leaves git quiet.
  writeFileSync(document, lf(readFileSync(document, 'utf8')));
  return document;
}

/**
 * The document as the front end reads it. The API reads a number from a string too, so the document types every
 * number as `["integer", "string"]` with a pattern; the API always writes a number, so the types say `number`.
 */
function forTypes(document, folder) {
  const numeric = (schema) =>
    Array.isArray(schema.type) &&
    schema.type.includes('string') &&
    (schema.type.includes('integer') || schema.type.includes('number')) &&
    typeof schema.pattern === 'string';
  const walk = (node) => {
    if (Array.isArray(node)) return node.map(walk);
    if (node === null || typeof node !== 'object') return node;
    const copy = Object.fromEntries(Object.entries(node).map(([key, value]) => [key, walk(value)]));
    if (numeric(copy)) {
      copy.type = copy.type.filter((type) => type !== 'string');
      if (copy.type.length === 1) copy.type = copy.type[0];
      delete copy.pattern;
    }
    return copy;
  };
  const path = join(folder, 'Api.types.json');
  writeFileSync(path, JSON.stringify(walk(JSON.parse(readFileSync(document, 'utf8')))));
  return path;
}

/** Writes schema.d.ts into folder. */
function writeTypes(typesDocument, folder) {
  const cli = join(web, 'node_modules', 'openapi-typescript', 'bin', 'cli.js');
  const manifest = JSON.parse(readFileSync(join(web, 'package.json'), 'utf8'));
  if (!manifest.devDependencies?.['openapi-typescript']) {
    fail('web/package.json has no openapi-typescript. Add it as the template\'s does, then pnpm --dir web install (docs/upgrading/).');
  }
  if (!existsSync(cli)) {
    // A fresh checkout (CI) gets the packages; an existing install is never replaced behind the developer's back.
    if (existsSync(join(web, 'node_modules'))) fail('web/node_modules has no openapi-typescript: run pnpm --dir web install');
    try {
      run('pnpm', ['--dir', 'web', 'install', '--frozen-lockfile'], { shell: process.platform === 'win32' });
    } catch (error) {
      fail('pnpm --dir web install failed (PACKAGES_TOKEN set? docs/getting-started.md)', error);
    }
  }
  mkdirSync(folder, { recursive: true });
  try {
    // Every property is required: the API writes each one, null included (a property it may omit is nullable).
    run(process.execPath, [cli, typesDocument, '--properties-required-by-default', '--output', join(folder, 'schema.d.ts')]);
  } catch (error) {
    fail('openapi-typescript failed', error);
  }
}

function main(argv) {
  const separator = argv.indexOf('--');
  const buildArgs = separator >= 0 ? argv.slice(separator + 1) : [];
  const options = separator >= 0 ? argv.slice(0, separator) : argv;
  const check = options.includes('--check');

  const temp = mkdtempSync(join(tmpdir(), 'api-contract-'));
  try {
    if (!check) {
      const folder = join(root, 'openapi');
      mkdirSync(folder, { recursive: true });
      const document = writeDocument(folder, buildArgs);
      writeTypes(forTypes(document, temp), generated);
      console.log(`api-contract: wrote openapi/${documentName} and web/src/api/generated/schema.d.ts`);
      return;
    }

    const document = writeDocument(temp, buildArgs);
    writeTypes(forTypes(document, temp), temp);
    const pairs = [
      [join(root, 'openapi', documentName), document],
      [join(generated, 'schema.d.ts'), join(temp, 'schema.d.ts')],
    ];
    const stale = pairs
      .filter(([committed, fresh]) => !existsSync(committed) || lf(readFileSync(committed, 'utf8')) !== lf(readFileSync(fresh, 'utf8')))
      .map(([committed]) => relative(root, committed).replaceAll('\\', '/'));
    if (stale.length > 0) {
      fail(`out of date: ${stale.join(', ')}. Run node scripts/api-contract.mjs and commit what it writes.`);
    }
    console.log('api-contract: the committed contract matches the API');
  } finally {
    rmSync(temp, { recursive: true, force: true, maxRetries: 3 });
  }
}

try {
  main(process.argv.slice(2));
} catch (error) {
  if (error?.cause !== 'api-contract') throw error;
  console.error(error.message);
  process.exitCode = 1;
}
