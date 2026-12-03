// Claude call B: the store text, from the headlines. Text only.
import { MODEL } from './model.mjs';
import { TEXT_SCHEMA, textSystemPrompt, retryNote } from './prompts.mjs';
import { validateText, trimKeywords } from './validate.mjs';
import { attempts } from './attempts.mjs';

export async function textCall({ client, budget, job, plan, save, log }) {
  const buyer = { request: job.request, app_name: job.app_name, what_it_does: job.what_it_does };
  const screens = (plan.images ?? []).map((i) => `Screenshot ${i.index}: headline "${i.headline}"; shows: ${i.shows}`);
  const base = [
    `App name: ${job.app_name}`,
    `What it does: ${job.what_it_does}`,
    `The buyer's request: ${job.request}`,
    '',
    ...screens,
  ];
  const result = await attempts({
    client, budget, label: 'store text', rawName: 'text-raw', save, log,
    makeParams: (problems) => ({
      model: MODEL,
      max_tokens: 4000,
      system: textSystemPrompt(buyer),
      messages: [{ role: 'user', content: [{ type: 'text', text: (problems ? [...base, '', retryNote(problems, 'text')] : base).join('\n') }] }],
      output_config: { format: { type: 'json_schema', schema: TEXT_SCHEMA } },
    }),
    check: (raw) => {
      const text = structuredClone(raw);
      if (text?.app_store && typeof text.app_store === 'object') text.app_store.keywords = trimKeywords(text.app_store.keywords);
      return { problems: validateText(text, buyer), value: text };
    },
  });
  if (!result.ok) return result;
  await save('text.json', result.value);
  return { ok: true, text: result.value };
}
