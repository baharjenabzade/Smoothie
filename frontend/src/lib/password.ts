/** How strong a new password is. Only advice: the server's one rule is 8 characters.
 *  Adapted from the open-source "Password Strength" component by @ddoemonn. */
const COMMON = /^(?:password|passw0rd|qwerty|letmein|welcome|admin|iloveyou|monkey|dragon|abc123|111111|123123|123456)/i;
const REPEAT = /(.)\1{3,}/;
const RUN = /(?:0123|1234|2345|3456|4567|5678|6789|abcd|bcde|cdef|defg|qwer|wert|erty|asdf)/i;

export const RULES = {
  length: (v: string) => v.length >= 12,
  case: (v: string) => /[a-z]/.test(v) && /[A-Z]/.test(v),
  digit: (v: string) => /\d/.test(v),
  symbol: (v: string) => /[!-/:-@[-`{-~]/.test(v),
};
export type Rule = keyof typeof RULES;

export function strength(v: string): { score: number; guessable: boolean; met: Record<Rule, boolean> } {
  const met = Object.fromEntries(Object.entries(RULES).map(([k, test]) => [k, test(v)])) as Record<Rule, boolean>;
  const guessable = COMMON.test(v) || REPEAT.test(v) || RUN.test(v);
  const passed = Object.values(met).filter(Boolean).length;
  return { score: !v ? 0 : guessable ? 1 : Math.max(1, passed), guessable, met };
}
