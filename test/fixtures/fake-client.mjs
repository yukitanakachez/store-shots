// A stand-in for the Anthropic client: answers from a list of hand-written replies, records every call.
import { readFileSync } from 'node:fs';

export const fixture = (name) => JSON.parse(readFileSync(new URL(`./${name}`, import.meta.url), 'utf8'));

/** A reply as `messages.parse` returns it. */
export const reply = (parsed, extra = {}) => ({ stop_reason: 'end_turn', parsed_output: parsed, ...extra });

/** `replies`: messages, or Error objects to throw. `events` (optional) gets 'call' for each call. */
export function createFakeClient(replies, events = []) {
  const calls = [];
  return {
    calls,
    messages: {
      async parse(params) {
        calls.push(structuredClone(params));
        events.push('call');
        const next = replies[calls.length - 1];
        if (next === undefined) throw new Error('fake client: no reply left');
        if (next instanceof Error) throw next;
        return next;
      },
    },
  };
}

export const BUYER = { request: 'Make store images for my running app', app_name: 'LapTimer', what_it_does: 'A stopwatch that records laps for runners' };
export const JOB = { ...BUYER, brand_color: null };
export const IMAGES = [1, 2, 3, 4, 5].map((index) => ({ index, name: `0${index}.png`, kind: 'png' }));
export const THUMBS = IMAGES.map(({ index }) => ({ index, base64: `QUJD${index}` }));
export const COLOURS = IMAGES.map(({ index }) => ({ index, dominant: { r: 10 * index, g: 20, b: 30 } }));

/** A save function that records what is stored, in order, and the shared event list. */
export function createSaver(events = []) {
  const saved = [];
  return { saved, save: async (name, value) => { saved.push({ name, value }); events.push(`save:${name}`); } };
}
