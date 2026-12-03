// The Claude client. On a local run with AGENT_CLAUDE_PLAN=1 it is the plan stand-in (local/ is not uploaded).
import Anthropic from '@anthropic-ai/sdk';

export async function createClient(env = process.env, { fetch } = {}) {
  if (env.AGENT_CLAUDE_PLAN === '1') {
    const { createClaudePlanClient } = await import('../local/claude-plan-client.mjs');
    return createClaudePlanClient();
  }
  // apiKey null + authToken: the key goes in `Authorization: Bearer`. No SDK retries: the budget counts attempts.
  return new Anthropic({ apiKey: null, authToken: env.ANTHROPIC_API_KEY, maxRetries: 0, fetch });
}
