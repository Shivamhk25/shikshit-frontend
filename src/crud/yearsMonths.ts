import type { FieldDef, FormValues } from './descriptor';

/**
 * An age typed as years and months, stored by the server as whole months (decision A-34: age in completed months on a
 * date). The form keeps what the person typed as "years|months" so a half-filled pair is not rewritten under them;
 * these helpers convert it exactly, both ways.
 */

const WHOLE = /^\d+$/;

/** "3|6" -> ["3", "6"]; "" -> ["", ""]. */
export function yearsMonthsParts(value: string | number | boolean | undefined): [string, string] {
  const [y = '', m = ''] = String(value ?? '').split('|');
  return [y, m];
}

/** The form value for two typed parts; empty when both are empty. */
export const joinYearsMonths = (years: string, months: string): string => (years === '' && months === '' ? '' : `${years}|${months}`);

/** 42 -> "3|6"; null -> "". */
export const toYearsMonths = (months: number | null): string => (months === null ? '' : `${Math.floor(months / 12)}|${months % 12}`);

/** "3|6" -> 42 months; both parts empty -> null. A missing part counts as 0. Parts must be whole numbers, months 0 to 11. */
export function parseYearsMonths(value: string | number | boolean | undefined): { months: number | null; error?: undefined } | { months?: undefined; error: string } {
  const [y, m] = yearsMonthsParts(value).map((s) => s.trim());
  if (!y && !m) return { months: null };
  if ((y && !WHOLE.test(y)) || (m && !WHOLE.test(m))) return { error: 'Enter whole years and months.' };
  const months = m ? Number(m) : 0;
  if (months > 11) return { error: 'Months must be from 0 to 11.' };
  return { months: (y ? Number(y) : 0) * 12 + months };
}

/** The request value: whole months, or null when empty. Call only after `yearsMonthsErrors` found nothing. */
export const monthsOrNull = (value: string | number | boolean | undefined): number | null => parseYearsMonths(value).months ?? null;

/** Errors for every years-and-months field that cannot be converted, keyed like the server's field errors. */
export function yearsMonthsErrors(fields: FieldDef[], values: FormValues): Record<string, string> {
  const out: Record<string, string> = {};
  for (const f of fields) {
    if (f.kind !== 'yearsMonths') continue;
    const r = parseYearsMonths(values[f.key]);
    if (r.error) out[f.key] = r.error;
  }
  return out;
}

/** 42 -> "3 y 6 m", 48 -> "4 y", 5 -> "5 m", 0 -> "0 m". */
export function formatYearsMonths(months: number): string {
  const y = Math.floor(months / 12);
  const m = months % 12;
  return [y ? `${y} y` : '', m || !y ? `${m} m` : ''].filter(Boolean).join(' ');
}
