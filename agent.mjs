// Store Shots's harness program: runs one job through Starwish's tool server.
// The steps: check the input, post progress, do the work (the scripts run on the workspace machine,
// Claude is asked twice at most before anything is drawn), print the evidence, write result.md, leave a plain note
// on a crash. Progress lines are fixed phrases: they never carry the buyer's words or a result.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { plainName } from './lib/app-name.mjs';
import { createBudget } from './lib/budget.mjs';
import { checkFiles, checkParams } from './lib/check-input.mjs';
import { createClient } from './lib/client.mjs';
import { evidenceBlock } from './lib/evidence.mjs';
import { createMcpClient, readText } from './lib/mcp.mjs';
import { jobPaths } from './lib/paths.mjs';
import { planCall } from './lib/plan-call.mjs';
import { buildResult, headlineBlock, resultHeading, stopNote } from './lib/result.mjs';
import { FEATURE, OVERVIEW, setsFor } from './lib/sizes.mjs';
import { textCall } from './lib/text-call.mjs';

const CRASH_NOTE = '# The job could not be finished\n\nSomething went wrong on our side. Please try again.\n';
const SCRIPT_SECONDS = 240;

export async function runJob({ request, mcp, paths, getClient, log = () => {} }) {
  const resultPath = join(paths.output, 'result.md');
  // Progress is for the buyer's screen only: a refused line (Starwish limits how many a minute) must not end the job.
  const say = async (message) => {
    try { await mcp.call('progress', { message }); } catch (e) { log(`progress "${message}" was not posted: ${String(e?.message ?? e).slice(0, 200)}`); }
  };
  // A refused write is an error: main's apology and exit 1 then apply, and the log says why.
  const write = async (path, content) => {
    const r = await mcp.call('write_file', { path, content });
    if (r.isError) throw new Error(`could not write ${path}: ${String(r.text).slice(0, 200)}`);
  };
  const save = (name, value) => write(join(paths.work, name), JSON.stringify(value, null, 2));
  const readJson = async (path) => JSON.parse(await readText(mcp, path));
  // Every script must end with exit code 0 inside its time.
  const script = async (name, args = '') => {
    const command = `node "${join(paths.agent, 'scripts', `${name}.mjs`)}"${args ? ` ${args}` : ''}`;
    const r = await mcp.call('run_command', { command, timeout_seconds: SCRIPT_SECONDS });
    let report = null;
    try { report = JSON.parse(r.text); } catch { /* handled below */ }
    if (r.isError || !report || report.exit_code !== 0 || report.timed_out) {
      throw new Error(`${name}${args ? ` ${args}` : ''} did not finish (exit code ${report?.exit_code ?? 'unknown'}${report?.timed_out ? ', timed out' : ''})`);
    }
  };
  const refuse = async (checked) => {
    await write(resultPath, checked.note);
    log(`stopped: ${checked.reason}`);
    return { ok: false, reason: checked.reason };
  };

  // 1. Check the params, and refuse before anything is paid for.
  const params = checkParams(request?.params);
  if (!params.ok) return refuse(params);

  // 2. Check the files.
  await script('inspect');
  const files = checkFiles(await readJson(join(paths.work, 'inspect.json')));
  if (!files.ok) return refuse(files);
  const { images, notUsed } = files;
  const { app_name, what_it_does, brand_color } = params.job;
  const requestText = typeof request?.request === 'string' ? request.request.trim() : '';
  await save('job.json', { request: requestText, params: { app_name, what_it_does, brand_color }, images, notUsed });
  const job = { app_name, what_it_does, brand_color, request: requestText };

  // 3. Thumbnails and colours.
  await say('Checking your screenshots');
  await script('thumbs');
  const thumbs = [];
  for (const img of images) {
    const nn = String(img.index).padStart(2, '0');
    thumbs.push({ index: img.index, base64: (await readText(mcp, join(paths.work, 'thumbs', `${nn}.b64`))).split('\n').join('') });
  }
  const colours = await readJson(join(paths.work, 'colours.json'));

  // 4 and 5. Both paid calls finish before anything is drawn.
  const client = await getClient();
  const budget = createBudget(4);
  await say('Writing the headlines');
  const planned = await planCall({ client, budget, job, images, thumbs, colours, save, log });
  if (!planned.ok) return stop(planned.reason);
  await say('Writing the store text');
  const texted = await textCall({ client, budget, job, plan: planned.plan, save, log });
  if (!texted.ok) return stop(texted.reason);

  async function stop(reason) {
    await write(resultPath, stopNote(reason));
    log(`stopped: ${reason}`);
    return { ok: false, failed: true, reason };
  }

  // 6. Draw.
  await say('Drawing the listing images');
  for (const s of setsFor(images)) await script('render', `--set ${s.id}`);
  await script('render', `--set ${FEATURE.id}`);
  await script('render', `--set ${OVERVIEW.id}`);

  // 7. Pack.
  await say('Packing the files');
  await script('pack');

  // 8. Evidence, read back from the written files.
  await script('verify');
  const verified = await readJson(join(paths.work, 'verify.json'));
  const heading = resultHeading(app_name);
  const title = (await readText(mcp, join(paths.output, 'store-text.md'))).split('\n', 1)[0];
  const checks = [
    ...verified.checks,
    { name: 'result.md and store-text.md name the app', pass: title === `# ${plainName(app_name)}: store text` && heading === `# Store listing images for ${plainName(app_name)}` },
  ];
  const evidence = evidenceBlock({ files: verified.files, zipEntries: verified.zipEntries, checks });
  log(evidence);
  const plan = await readJson(join(paths.work, 'plan.json'));
  const headlines = headlineBlock(images, plan);
  log(headlines);

  // 9. result.md.
  await write(resultPath, buildResult({ appName: app_name, images, notUsed, plan, evidence, headlines }));
  await say('Done');
  return { ok: true };
}

/** Reads the request, runs the job and returns the exit code; a crash leaves the plain note (the error goes to stderr only). */
export async function runMain({ mcp, paths, requestFile, getClient, log = (l) => console.log(l) }) {
  try {
    const request = JSON.parse(readFileSync(requestFile, 'utf8'));
    await mcp.init();
    const out = await runJob({ request, mcp, paths, getClient, log });
    log(out.ok ? 'done' : `done: nothing made (${out.reason})`);
    return out.failed ? 1 : 0;
  } catch (e) {
    console.error(e?.stack ?? e);
    // Leave a plain note so the buyer is not left with nothing; the job still ends as failed.
    await mcp.call('write_file', { path: join(paths.output, 'result.md'), content: CRASH_NOTE }).catch(() => {});
    return 1;
  }
}

async function main() {
  const paths = jobPaths(process.env);
  const requestFile = process.env.STARWISH_REQUEST_FILE || join(paths.job, 'request.json');
  const mcp = createMcpClient({ url: process.env.STARWISH_MCP_URL, token: process.env.STARWISH_MCP_TOKEN });
  // The client is made only when a job gets past the input checks (lib/client.mjs picks the plan stand-in or the key).
  process.exitCode = await runMain({ mcp, paths, requestFile, getClient: () => createClient(process.env) });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
