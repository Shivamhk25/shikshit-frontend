// Report card templates (CRT-04): reading the server's lists for the term and signer editors, and reordering.

/** A term as the multi-select needs it, from GET /academic-terms. */
export interface TermOption {
  id: string;
  yearId: string;
  yearName: string;
  title: string;
}

/** A signer as GET /report-card-templates/signature-options lists it. */
export interface SignerOption {
  code: string;
  label: string;
}

const str = (v: unknown) => (typeof v === 'string' ? v : '');

/** Keeps only well-formed terms from the server list. */
export function readTerms(rows: readonly Record<string, unknown>[]): TermOption[] {
  return rows.flatMap((r) => (str(r.id) && str(r.yearId) ? [{ id: str(r.id), yearId: str(r.yearId), yearName: str(r.yearName) || 'Academic year', title: str(r.title) || str(r.code) }] : []));
}

/** Keeps only well-formed signers from the server answer. */
export function readSigners(body: unknown): SignerOption[] {
  const items = (body as { items?: unknown } | null)?.items;
  if (!Array.isArray(items)) return [];
  return items.flatMap((i) => {
    const o = i as Record<string, unknown> | null;
    return o && str(o.code) ? [{ code: str(o.code), label: str(o.label) || str(o.code) }] : [];
  });
}

/** Moves the item at `from` by `step` places (−1 up, +1 down); out of range leaves the list as it is. */
export function moveItem<T>(list: readonly T[], from: number, step: number): T[] {
  const to = from + step;
  if (from < 0 || from >= list.length || to < 0 || to >= list.length) return [...list];
  const next = [...list];
  [next[from], next[to]] = [next[to], next[from]];
  return next;
}
