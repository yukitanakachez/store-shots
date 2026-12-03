// The shared order of a Claude call with at most one retry. Used by planCall and textCall.
const empty = (rule, text) => [{ field: 'reply', rule, text }];

/**
 * `makeParams(problems|null)` builds the request. `suffix` names the raw file ('' then '-2').
 * `check(parsed)` returns { problems, value }. Returns { ok:true, value } | { ok:false, reason, problems }.
 */
export async function attempts({ client, budget, label, rawName, save, log, makeParams, check }) {
  let problems = null;
  let thrown = null;
  for (let n = 1; n <= 2; n++) {
    budget.spend(`${label} ${n}`);
    thrown = null;
    let message;
    try {
      message = await client.messages.parse(makeParams(problems));
    } catch (err) {
      thrown = err;
      problems = empty('error', 'the call failed');
      log?.(`${label}: attempt ${n} failed`);
      continue;
    }
    if (message?.stop_reason === 'refusal') return { ok: false, reason: 'refusal' };
    const parsed = message?.parsed_output;
    if (parsed !== undefined && parsed !== null) await save(`${rawName}${n === 1 ? '' : `-${n}`}.json`, parsed);
    if (message?.stop_reason === 'max_tokens') problems = empty('length', 'the reply was cut off; write it shorter');
    else if (parsed === undefined || parsed === null) problems = empty('missing', 'no reply in the required format');
    else {
      const checked = check(parsed);
      if (checked.problems.length === 0) return { ok: true, value: checked.value };
      problems = checked.problems;
    }
    log?.(`${label}: attempt ${n} was not valid`);
  }
  if (thrown) throw thrown;
  return { ok: false, reason: 'invalid', problems };
}
