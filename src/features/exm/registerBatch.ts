/** Pure helpers of the "Register applicants" sheet (EXM-09), apart from the component so they can be tested alone. */

/** The server takes at most this many applicants in one call (contract `EntranceExamRegistrationCreate`). */
export const MAX_BATCH = 200;

export interface Applicant {
  id: string;
  label: string;
}

/** "3 applicants registered. 1 was already registered." from the server's counts. */
export function batchMessage(created: number, already: number): string {
  const added = created === 0 ? 'No new applicants registered.' : `${created} ${created === 1 ? 'applicant' : 'applicants'} registered.`;
  return already === 0 ? added : `${added} ${already} ${already === 1 ? 'was' : 'were'} already registered.`;
}

/** The server names a refused applicant by its place in the request (`studentRegistrationIds[3]`); this puts the name back. */
export function refusals(fields: Record<string, string>, chosen: Applicant[]): string[] {
  return Object.entries(fields).map(([field, message]) => {
    const m = /^studentRegistrationIds\[(\d+)\]$/.exec(field);
    const who = m ? chosen[Number(m[1])] : undefined;
    return who ? `${who.label}: ${message}` : message;
  });
}
