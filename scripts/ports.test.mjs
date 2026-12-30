// The local ports (docs/local-ports.md): ports.json follows the block's formula, every place that repeats a number
// agrees with it, and no configuration or documentation file has another fixed host port.
// Run: node --test scripts/ports.test.mjs
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { blockPorts, PORT_FILES, POSITIONS, portsJson, repoint } from './ports.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = (file) => readFileSync(`${root}/${file}`, 'utf8');
const { block, ports } = JSON.parse(read('ports.json'));

// [file, pattern with the port as its group, the service whose port it must be]. Every match is checked.
const PLACES = [
  ['.env.example', /^WEB_PORT=(\d+)/gm, 'app'],
  ['.env.example', /^POSTGRES_PORT=(\d+)/gm, 'postgres'],
  ['.env.example', /^ASPIRE_PORT=(\d+)/gm, 'aspire'],
  ['docker-compose.yml', /\$\{WEB_PORT:-(\d+)\}/g, 'app'],
  ['docker-compose.yml', /\$\{POSTGRES_PORT:-(\d+)\}/g, 'postgres'],
  ['docker-compose.yml', /\$\{ASPIRE_PORT:-(\d+)\}/g, 'aspire'],
  ['src/Api/Properties/launchSettings.json', /"applicationUrl": "http:\/\/localhost:(\d+)/g, 'api'],
  ['src/Api/Properties/launchSettings.json', /@localhost:(\d+)\//g, 'postgres'],
  ['src/Web/Properties/launchSettings.json', /"applicationUrl": "http:\/\/localhost:(\d+)/g, 'app_bff'],
  ['src/Web/Properties/launchSettings.json', /"API_UPSTREAM": "http:\/\/localhost:(\d+)/g, 'api'],
  ['src/Api/appsettings.Development.json', /http:\/\/localhost:(\d+)/g, 'app_dev'],
  ['src/Api/appsettings.json', /"OriginUrl": "http:\/\/localhost:(\d+)/g, 'api'],
  ['src/Api/config-manifest.json', /"OriginOptions:OriginUrl".*?"default": "http:\/\/localhost:(\d+)/g, 'api'],
];

// Ports that are not this repository's to open, so they are outside the block.
const OUTSIDE = [
  'host.docker.internal:5432', // a shared Postgres that already runs on the machine
  'localhost:4317', // the OTLP standard default the framework would send to; nothing here listens on it
  '127.0.0.1:14318', // the shared local collector of tl-platform, named in .factory/factory.yaml
];

// How a fixed host port is written in configuration, scripts and docs.
const HOST_PORT = [
  /(?:localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\]|host\.docker\.internal):(\d{2,5})/g,
  /\$\{\w*PORT\w*:-(\d+)\}/g,
  /^\s*(?:export )?\w*PORT\w*\s*=\s*(\d+)/gm,
  /\bport["']?\s*:\s*(\d+)/g,
  /--port[= ](\d+)/g,
];

const NOT_CHECKED = /(^|\/)(node_modules|Tests|Migrations|upgrading)\/|\.test\.|pnpm-lock\.yaml$|^openapi\/|^LICENSE$/;

const files = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', '-z'], { cwd: root, encoding: 'utf8' })
  .split('\0')
  .filter((f) => f && !NOT_CHECKED.test(f) && existsSync(`${root}/${f}`))
  .filter((f) => /\.(json|ya?ml|md|mjs|js|ts|tsx|cs|csproj|props|toml|sh|ps1)$|(^|\/)(\.env[^/]*|Dockerfile)$/.test(f));

test('ports.json has the ports of its block', () => {
  assert.ok(Number.isInteger(block) && block >= 0 && block <= 99, `block ${block} is not 0 to 99`);
  assert.deepEqual(ports, blockPorts(block));
});

test('every place that repeats a port agrees with ports.json', () => {
  for (const [file, pattern, name] of PLACES) {
    const found = [...read(file).matchAll(pattern)].map((m) => Number(m[1]));
    assert.ok(found.length > 0, `${file}: no port of ${name} found`);
    for (const port of found) assert.equal(port, ports[name], `${file}: ${name}`);
  }
});

test('docs/local-ports.md has a row with the number of every port', () => {
  const doc = read('docs/local-ports.md');
  for (const name of Object.keys(POSITIONS)) {
    const row = doc.match(new RegExp(`^\\| \`${name}\` \\|[^|]*\\| (\\d+) \\|`, 'm'));
    assert.equal(Number(row?.[1]), ports[name], `docs/local-ports.md: the row of ${name}`);
  }
});

test('no file has a fixed host port outside the block', () => {
  const own = new Set(Object.values(ports));
  const errors = [];
  for (const file of files) {
    let text = read(file);
    for (const outside of OUTSIDE) text = text.replaceAll(outside, 'outside');
    for (const pattern of HOST_PORT) {
      for (const m of text.matchAll(pattern)) {
        if (!own.has(Number(m[1]))) errors.push(`${file}: ${m[0].trim()}`);
      }
    }
  }
  assert.deepEqual(errors, [], 'take the port from ports.json (docs/local-ports.md)');
});

test('every port Compose publishes is bound to 127.0.0.1 and set from the block', () => {
  const lines = read('docker-compose.yml').split('\n');
  const published = [];
  let inPorts = -1;
  for (const line of lines) {
    const indent = line.length - line.trimStart().length;
    if (/^\s*ports:\s*$/.test(line)) inPorts = indent;
    else if (inPorts >= 0 && indent > inPorts && line.trim().startsWith('- ')) published.push(line.trim().slice(2));
    else if (line.trim() && !line.trim().startsWith('#')) inPorts = -1;
  }
  assert.ok(published.length > 0);
  for (const entry of published) assert.match(entry, /^"127\.0\.0\.1:\$\{\w+_PORT:-\d+\}:\d+"$/);
});

test('every file that names a port of the block is one init-repo-setup rewrites', () => {
  const pattern = new RegExp(`(?<![\\d.,])(${Object.values(ports).join('|')})(?!\\d)(?!\\s*\\+)`);
  const naming = files.filter((f) => f !== 'ports.json' && pattern.test(read(f)));
  assert.deepEqual(naming.filter((f) => !PORT_FILES.includes(f)), [], 'add the file to PORT_FILES in scripts/ports.mjs');
});

test('another block moves every port, and leaves the formula', () => {
  assert.equal(blockPorts(3).postgres, 20322);
  assert.equal(JSON.parse(portsJson(3)).ports.app, 20300);
  assert.equal(
    repoint('localhost:20000 and 20022, block n starts at 20000 + 100n; 200000', blockPorts(0), blockPorts(3)),
    'localhost:20300 and 20322, block n starts at 20000 + 100n; 200000',
  );
});
