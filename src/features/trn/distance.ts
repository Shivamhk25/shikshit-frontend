/**
 * Route lengths are whole metres in the API (distanceMeters); people read and type kilometres with at most one
 * decimal. The conversion works on the digits, not on floating point, so 12.3 km is exactly 12300 m.
 */

export const MIN_METRES = 100; // 0.1 km, the smallest distance one decimal can express
export const MAX_METRES = 500_000; // the API's upper bound, 500 km

const KM = [1, 2, 3].map((n) => new RegExp(`^(\\d*)(?:\\.(\\d{0,${n}})0*)?$`));

/**
 * Metres for a typed kilometre value such as "12.5", or null when it is not a number with at most `decimals` decimals
 * (1 for routes; 3, whole metres, for the gap between two stops).
 */
export function kmToMetres(input: string, decimals: 1 | 2 | 3 = 1): number | null {
  const m = KM[decimals - 1].exec(input.trim());
  if (!m || (m[1] === '' && !m[2])) return null;
  return Number(m[1] || '0') * 1000 + Number((m[2] ?? '').padEnd(3, '0'));
}

/** The kilometre value to put in the form: exact, so saving an unchanged row never changes its length. */
export function metresToKm(metres: number): string {
  const whole = Math.floor(metres / 1000);
  const rest = String(metres % 1000).padStart(3, '0').replace(/0+$/, '');
  return rest ? `${whole}.${rest}` : String(whole);
}

/** The distance as a list shows it: kilometres rounded to one decimal, "12.5 km". */
export function formatKm(metres: number): string {
  if (metres > 0 && metres < 50) return 'Under 0.1 km';
  return `${(Math.round(metres / 100) / 10).toLocaleString('en-IN', { maximumFractionDigits: 1 })} km`;
}

/** Why a typed distance cannot be sent, or null when it can. */
export function distanceProblem(input: string): string | null {
  if (input.trim() === '') return 'Enter the distance in kilometres.';
  const m = kmToMetres(input);
  if (m === null) return 'Enter kilometres with at most one decimal, for example 12.5.';
  if (m < MIN_METRES || m > MAX_METRES) return 'Enter a distance from 0.1 to 500 km.';
  return null;
}

/**
 * Why a typed gap from the previous stop cannot be sent, or null when it can. It is optional, may be 0 (the first
 * stop), and is exact to the metre, so up to three decimals.
 */
export function stopDistanceProblem(input: string): string | null {
  if (input.trim() === '') return null;
  const m = kmToMetres(input, 3);
  if (m === null) return 'Enter kilometres with at most three decimals, for example 0.35 for 350 m.';
  if (m > MAX_METRES) return 'Enter a distance up to 500 km.';
  return null;
}

/**
 * A gap between two stops as a list shows it: metres under 1 km ("350 m"), exact kilometres above ("2.35 km"), so the
 * list says what was typed.
 */
export function formatStopDistance(metres: number | null): string {
  if (metres === null) return '—';
  return metres < 1000 ? `${metres}\u00a0m` : `${metresToKm(metres)}\u00a0km`;
}
