/**
 * Route lengths are whole metres in the API (distanceMeters); people read and type kilometres with at most one
 * decimal. The conversion works on the digits, not on floating point, so 12.3 km is exactly 12300 m.
 */

export const MIN_METRES = 100; // 0.1 km, the smallest distance one decimal can express
export const MAX_METRES = 500_000; // the API's upper bound, 500 km

const KM = /^(\d*)(?:\.(\d)?0*)?$/;

/** Metres for a typed kilometre value such as "12.5", or null when it is not a number with at most one decimal. */
export function kmToMetres(input: string): number | null {
  const s = input.trim();
  const m = KM.exec(s);
  if (!m || (m[1] === '' && m[2] === undefined)) return null;
  return Number(m[1] || '0') * 1000 + Number(m[2] ?? '0') * 100;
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
