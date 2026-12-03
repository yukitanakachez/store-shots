// The one counter for paid Claude calls. Every attempt spends one; the call after `max` throws.
export function createBudget(max = 4) {
  let n = 0;
  return {
    spend(label) {
      if (n >= max) throw new Error(`Claude call budget of ${max} is used up (${label})`);
      n += 1;
    },
    used: () => n,
  };
}
