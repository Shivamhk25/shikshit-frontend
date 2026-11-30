import type { Placeholder } from './descriptor';

/** How a placeholder is written in template text. */
export const placeholderToken = (name: string) => `{{${name}}}`;

/**
 * The text with `{{name}}` put in place of the selection (or at the caret), and where the caret goes after it. Null
 * when the result would be longer than `maxLength`, so nothing is cut off silently.
 */
export function insertPlaceholder(text: string, start: number, end: number, name: string, maxLength?: number): { text: string; caret: number } | null {
  const token = placeholderToken(name);
  const from = Math.max(0, Math.min(start, text.length));
  const to = Math.max(from, Math.min(end, text.length));
  const next = text.slice(0, from) + token + text.slice(to);
  if (maxLength !== undefined && next.length > maxLength) return null;
  return { text: next, caret: from + token.length };
}

/** The placeholder list from the server's `{ items: [...] }`, keeping only well-formed entries. */
export function readPlaceholders(body: unknown): Placeholder[] {
  const items = (body as { items?: unknown } | null)?.items;
  if (!Array.isArray(items)) return [];
  return items.flatMap((p: unknown) => {
    const r = p as Partial<Placeholder> | null;
    return r && typeof r.name === 'string' && r.name !== '' ? [{ name: r.name, label: String(r.label ?? r.name), example: String(r.example ?? '') }] : [];
  });
}
