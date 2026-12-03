// Claude call A: the headlines, with the screenshots in view.
import { MODEL } from './model.mjs';
import { PLAN_SCHEMA, planSystemPrompt, retryNote } from './prompts.mjs';
import { validatePlan, finishTheme } from './validate.mjs';
import { attempts } from './attempts.mjs';

const hex = (n) => Math.round(n).toString(16).padStart(2, '0');
function colourText(dominant) {
  if (Array.isArray(dominant)) dominant = { r: dominant[0], g: dominant[1], b: dominant[2] };
  if (dominant && typeof dominant === 'object' && 'r' in dominant) {
    const { r, g, b } = dominant;
    return `rgb(${r}, ${g}, ${b}) #${hex(r)}${hex(g)}${hex(b)}`;
  }
  return String(dominant);
}

function userTurn({ job, images, thumbs, colours, note }) {
  const content = [];
  for (const img of images) {
    const colour = colours.find((c) => c.index === img.index);
    const thumb = thumbs.find((t) => t.index === img.index);
    content.push({ type: 'text', text: `Screenshot ${img.index}: file kind ${img.kind}, dominant colour ${colour ? colourText(colour.dominant) : 'unknown'}` });
    if (thumb) content.push({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: thumb.base64 } });
  }
  const lines = [
    `App name: ${job.app_name}`,
    `What it does: ${job.what_it_does}`,
    `The buyer's request: ${job.request}`,
    `Brand colour: ${job.brand_color || 'none given'}`,
  ];
  if (note) lines.push('', note);
  content.push({ type: 'text', text: lines.join('\n') });
  return { role: 'user', content };
}

export async function planCall({ client, budget, job, images, thumbs, colours, save, log }) {
  const buyer = { request: job.request, app_name: job.app_name, what_it_does: job.what_it_does };
  const result = await attempts({
    client, budget, label: 'headlines', rawName: 'plan-raw', save, log,
    makeParams: (problems) => ({
      model: MODEL,
      max_tokens: 2000,
      system: planSystemPrompt(buyer),
      messages: [userTurn({ job, images, thumbs, colours, note: problems ? retryNote(problems, 'plan') : null })],
      output_config: { format: { type: 'json_schema', schema: PLAN_SCHEMA } },
    }),
    check: (plan) => ({ problems: validatePlan(plan, { imageCount: images.length, buyer }), value: plan }),
  });
  if (!result.ok) return result;
  const plan = { ...result.value, theme: finishTheme(result.value.theme, job.brand_color) };
  await save('plan.json', plan);
  return { ok: true, plan };
}
