import type { FormValues } from './descriptor';

/**
 * Form checks a descriptor can run before saving (`CrudDescriptor.validate`), written as data so the screen generator
 * can emit them. Values compare as text, which orders "HH:MM" times and "YYYY-MM-DD" dates correctly. The server
 * runs the same checks; these only spare a round trip and put the message under the right field.
 */
export type Rule =
  /** Both fields filled in, or both empty. The message goes on the empty one. */
  | { kind: 'together'; keys: [string, string]; message: string }
  /** `key` must be later than `than`, when both are filled in. */
  | { kind: 'after'; key: string; than: string; message: string }
  /** `key` must be the same as or later than `than`, when both are filled in. */
  | { kind: 'notBefore'; key: string; than: string; message: string }
  /** `key` must be filled in while `when.key` has the value `when.equals`. */
  | { kind: 'requiredWhen'; key: string; when: { key: string; equals: string }; message: string };

const filled = (v: FormValues, k: string) => String(v[k] ?? '').trim();

export function checkRules(values: FormValues, rules: Rule[]): Record<string, string> {
  const out: Record<string, string> = {};
  const flag = (k: string, m: string) => {
    if (!out[k]) out[k] = m;
  };
  for (const r of rules) {
    if (r.kind === 'together') {
      const [a, b] = r.keys;
      if (filled(values, a) && !filled(values, b)) flag(b, r.message);
      if (!filled(values, a) && filled(values, b)) flag(a, r.message);
    } else if (r.kind === 'requiredWhen') {
      if (filled(values, r.when.key) === r.when.equals && !filled(values, r.key)) flag(r.key, r.message);
    } else {
      const a = filled(values, r.key);
      const b = filled(values, r.than);
      if (!a || !b) continue;
      if (r.kind === 'after' ? a <= b : a < b) flag(r.key, r.message);
    }
  }
  return out;
}
