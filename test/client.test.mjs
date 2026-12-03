import test from 'node:test';
import assert from 'node:assert/strict';
import { createClient } from '../lib/client.mjs';

test('the SDK client sends Authorization: Bearer and no x-api-key, and does not repeat a request', async () => {
  const seen = [];
  const fetch = async (url, init) => {
    seen.push({ url: String(url), headers: new Headers(init.headers) });
    return new Response(JSON.stringify({ type: 'error', error: { type: 'api_error', message: 'x' } }), { status: 500, headers: { 'content-type': 'application/json' } });
  };
  const client = await createClient({ ANTHROPIC_API_KEY: 'not-a-real-key' }, { fetch });
  await assert.rejects(client.messages.parse({
    model: 'm', max_tokens: 10, messages: [{ role: 'user', content: 'hi' }],
    output_config: { format: { type: 'json_schema', schema: { type: 'object', additionalProperties: false } } },
  }));
  assert.equal(seen.length, 1);
  assert.equal(seen[0].headers.get('authorization'), 'Bearer not-a-real-key');
  assert.equal(seen[0].headers.get('x-api-key'), null);
});
