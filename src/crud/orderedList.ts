/**
 * An ordered list of picked records (the staff of a duty roster). A form value is text, so the list travels in the
 * form as JSON text; these helpers are the only code that reads or writes that text.
 */
export interface Picked {
  id: string;
  name: string;
}

export function decodePicked(value: string | number | boolean | undefined): Picked[] {
  if (typeof value !== 'string' || !value) return [];
  try {
    const raw = JSON.parse(value) as unknown;
    return Array.isArray(raw) ? dedupe(raw.filter((p): p is Picked => !!p && typeof (p as Picked).id === 'string')) : [];
  } catch {
    return [];
  }
}

export const encodePicked = (list: Picked[]): string => JSON.stringify(dedupe(list));

/** Keeps the first place of each record; a person can be on a list once. */
export function dedupe(list: Picked[]): Picked[] {
  const seen = new Set<string>();
  return list.filter((p) => (seen.has(p.id) ? false : (seen.add(p.id), true)));
}

/** Adds to the end of the list; a record already on the list is left where it is. */
export const addPicked = (list: Picked[], p: Picked): Picked[] => dedupe([...list, p]);

export const removePicked = (list: Picked[], id: string): Picked[] => list.filter((p) => p.id !== id);

/** Moves one record a place up (-1) or down (1); at either end nothing moves. */
export function movePicked(list: Picked[], id: string, by: -1 | 1): Picked[] {
  const from = list.findIndex((p) => p.id === id);
  const to = from + by;
  if (from < 0 || to < 0 || to >= list.length) return list;
  const out = [...list];
  [out[from], out[to]] = [out[to], out[from]];
  return out;
}

/** 1 → "1st", 2 → "2nd", 11 → "11th", 22 → "22nd". */
export function ordinal(n: number): string {
  const last2 = n % 100;
  if (last2 >= 11 && last2 <= 13) return `${n}th`;
  return `${n}${({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10] ?? 'th'}`;
}
