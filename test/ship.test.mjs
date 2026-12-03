// What ships around the agent: agent.yaml, the ignore files, the licences and the README. Offline.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const read = (f) => readFileSync(join(ROOT, f), 'utf8');
const yamlText = read('agent.yaml');
const cfg = parse(yamlText);
const pkg = JSON.parse(read('package.json'));

function sourceFiles(dir) {
  const out = [];
  for (const e of readdirSync(join(ROOT, dir), { withFileTypes: true })) {
    const rel = `${dir}/${e.name}`;
    if (e.isDirectory()) out.push(...sourceFiles(rel));
    else if (/\.(mjs|js|css)$/.test(e.name)) out.push(rel);
  }
  return out;
}
const code = ['agent.mjs', ...sourceFiles('lib'), ...sourceFiles('scripts')];

test('agent.yaml keeps the fixed fields', () => {
  assert.equal(cfg.name, 'store-shots');
  // Chosen last, from measured runs: TODO until the price stage sets them.
  assert.ok(cfg.price === 'TODO' || (Number.isInteger(cfg.price) && cfg.price > 0), `price ${cfg.price}`);
  assert.ok(cfg.max_response_time === 'TODO' || /^[1-9][0-9]*[smh]$/.test(cfg.max_response_time),
    `max_response_time ${cfg.max_response_time}`);
  assert.equal(cfg.harness.run, 'node agent.mjs');
  assert.equal(cfg.harness.install, 'npm ci --omit=dev');
  assert.equal(cfg.workspace.install, 'npm ci --omit=dev');
  assert.equal(cfg.workspace.gpu, undefined);
  assert.deepEqual(cfg.tools, []);
  for (const k of ['category', 'audience', 'summary']) assert.equal(cfg[k], undefined, k);
  assert.ok(!yamlText.includes('<<'));
});

test('the only credential is ANTHROPIC_API_KEY, a plain key with the Bearer header', () => {
  assert.deepEqual(Object.keys(cfg.harness.credentials), ['ANTHROPIC_API_KEY']);
  const c = cfg.harness.credentials.ANTHROPIC_API_KEY;
  assert.deepEqual(c.hosts, ['api.anthropic.com']);
  assert.equal(c.header, 'Authorization: Bearer {value}');
  assert.deepEqual(Object.keys(c).sort(), ['header', 'hosts']);
  assert.ok(!/kind|tool_login|oauth|!!/.test(yamlText.replace(/#.*$/gm, '')));
  assert.equal(cfg.workspace.credentials, undefined);
});

test('inputs.params follow the design', () => {
  const p = cfg.inputs.params;
  assert.deepEqual(p.required, ['app_name', 'what_it_does']);
  assert.equal(p.additionalProperties, false);
  assert.deepEqual([p.properties.app_name.minLength, p.properties.app_name.maxLength], [1, 30]);
  assert.deepEqual([p.properties.what_it_does.minLength, p.properties.what_it_does.maxLength], [10, 200]);
  const re = new RegExp(p.properties.brand_color.pattern);
  assert.ok(re.test('#1273c4') && !re.test('1273c4') && !re.test('#12c'));
});

test('the five required output files', () => {
  const req = cfg.outputs.files.filter((f) => f.required).map((f) => f.name).sort();
  assert.deepEqual(req, ['overview.png', 'preview.html', 'result.md', 'store-shots.zip', 'store-text.md']);
});

test('2 or 3 tests with names, distinct requests, existing inputs outside test/, and a careful must', () => {
  const t = cfg.tests;
  assert.ok(t.length >= 2 && t.length <= 3);
  assert.equal(new Set(t.map((x) => x.request)).size, t.length);
  assert.equal(new Set(t.map((x) => x.name)).size, t.length);
  for (const x of t) {
    assert.ok(x.name && x.request && x.must, x.name);
    assert.ok(x.must.includes('(other files may be listed too)'), x.name);
    assert.ok(x.must.includes('FAIL'), x.name);
    assert.ok(x.input.length >= 3);
    for (const f of x.input) {
      assert.ok(f.startsWith('./samples/'), f);
      assert.ok(existsSync(join(ROOT, f)), f);
    }
  }
});

test('package.json: no type, exact versions, every imported package is a dependency', () => {
  assert.equal(pkg.type, undefined);
  for (const g of [pkg.dependencies, pkg.devDependencies]) for (const v of Object.values(g)) assert.match(v, /^\d+\.\d+\.\d+$/);
  assert.ok(existsSync(join(ROOT, 'package-lock.json')));
  const imported = new Set();
  for (const f of code) {
    for (const m of read(f).matchAll(/(?:from\s+|import\s*\(\s*|require\(\s*)'([^.'][^']*)'/g)) {
      if (m[1].startsWith('node:')) continue;
      const parts = m[1].split('/');
      imported.add(m[1].startsWith('@') ? parts.slice(0, 2).join('/') : parts[0]);
    }
  }
  assert.ok(imported.size >= 4);
  for (const name of imported) assert.ok(pkg.dependencies[name], `${name} must be in dependencies`);
});

test('README has no TODO, the Starwish address and the run command', () => {
  const md = read('README.md');
  assert.ok(!md.includes('TODO'));
  assert.ok(md.includes('https://starwish.ing/@yukitanaka/store-shots'));
  assert.ok(md.includes('node local/run-job.mjs --request-file request.json'));
  assert.ok(md.includes('npm test'));
  for (const h of ['What it does', 'Input', 'Output', 'Run it yourself', 'Or hire it on Starwish', 'Licence']) assert.match(md, new RegExp(`^## ${h}$`, 'm'));
  assert.ok(!/sk-ant-/.test(md));
});

test('the ignore files keep their lines and leave the job its files', () => {
  const lines = (f) => read(f).split('\n').map((l) => l.trim());
  const sw = lines('.starwishignore');
  const gi = lines('.gitignore');
  for (const l of ['node_modules/', '.git/', '.env', '/local/', '/test/', '/DESIGN.md', '/plan.json', '/dev-requests.json', '/local-inputs.json']) assert.ok(sw.includes(l), l);
  for (const l of ['node_modules/', '.env']) assert.ok(gi.includes(l), l);
  const needed = ['agent.mjs', 'lib', 'scripts', 'look', 'look/fonts', 'look/fonts/inter-OFL.txt', 'samples', 'package.json', 'package-lock.json'];
  for (const n of needed) {
    assert.ok(existsSync(join(ROOT, n)), n);
    for (const l of [...sw, ...gi]) {
      if (!l || l.startsWith('#')) continue;
      const bare = l.replace(/^\//, '').replace(/\/$/, '');
      assert.notEqual(bare, n, `${l} would leave out ${n}`);
      assert.ok(!(l.startsWith('/') === false && !/[*?]/.test(l) && (n === bare || n.endsWith(`/${bare}`))), `${l} matches ${n}`);
    }
  }
});

test('THIRD-PARTY.md names every dependency with its exact version and licence', () => {
  const md = read('THIRD-PARTY.md');
  for (const [name, v] of Object.entries(pkg.dependencies)) {
    const p = JSON.parse(read(`node_modules/${name}/package.json`));
    const row = md.split('\n').find((l) => l.includes(`\`${name}\``));
    assert.ok(row, name);
    assert.ok(row.includes(v), `${name} ${v}`);
    assert.equal(p.version, v);
    assert.ok(row.includes(p.license), `${name} ${p.license}`);
  }
  for (const w of ['libvips', 'Space Grotesk', 'Inter', 'Space Mono', 'look/fonts/', 'no font file']) assert.ok(md.includes(w), w);
});

test('no run-time file holds a typed /job or /agent or the build\'s own file names', () => {
  for (const f of code) {
    const s = read(f);
    if (f !== 'lib/paths.mjs') assert.ok(!/['"`]\/(job|agent)/.test(s), `${f} types /job or /agent`);
    for (const n of ['DESIGN.md', 'dev-requests.json', 'local-inputs.json']) assert.ok(!s.includes(n), `${f} names ${n}`);
  }
  for (const f of code) {
    if (f === 'lib/client.mjs') continue;
    assert.ok(!/local\//.test(read(f).replace(/\/\/.*$/gm, '')), `${f} imports local/`);
  }
  assert.match(read('lib/client.mjs'), /AGENT_CLAUDE_PLAN[\s\S]*local\/claude-plan-client/);
});

test('LICENSE is MIT for Yuki Tanaka', () => {
  const s = read('LICENSE');
  assert.match(s, /^MIT License/);
  assert.ok(s.includes('Yuki Tanaka'));
});
