/** Pure helpers of the "Register applicants" sheet (EXM-09), apart from the component so they can be tested alone. */

/** The server takes at most this many applicants in one call (contract `EntranceExamRegistrationCreate`). */
export const MAX_BATCH = 200;

export interface Applicant {
  id: string;
  label: string;
  /** Why the applicant cannot be chosen (the admission application is closed); absent when they can. */
  closed?: string;
}

/**
 * Admission application statuses (ADM-06) the server refuses for an exam (A-35 b), with the reason shown in the
 * picker. A candidate withdrawn from the exam itself is not here: their application is still open and they may be
 * registered again (A-35 c).
 */
const CLOSED_APPLICATIONS: Record<string, string> = {
  rejected: 'Application rejected',
  withdrawn: 'Application withdrawn',
};

/** The reason an admission application cannot be registered for an exam, or undefined when it can. */
export function closedReason(applicationStatus: unknown): string | undefined {
  return typeof applicationStatus === 'string' ? CLOSED_APPLICATIONS[applicationStatus] : undefined;
}

const n = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

/** "2 newly registered, 1 registered again with their roll number, 0 already registered." from the server's counts. */
export function batchMessage(created: number, reRegistered: number, already: number): string {
  return `${n(created, 'applicant', 'applicants')} newly registered, ${reRegistered} registered again with their roll number, ${already} already registered.`;
}

/** Which chosen applicant each refusal is about, by id; the server names them by place (`studentRegistrationIds[3]`). */
export function refusedById(fields: Record<string, string>, chosen: Applicant[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [field, message] of Object.entries(fields)) {
    const m = /^studentRegistrationIds\[(\d+)\]$/.exec(field);
    const who = m ? chosen[Number(m[1])] : undefined;
    if (who) out[who.id] = message;
  }
  return out;
}

/** The server names a refused applicant by its place in the request (`studentRegistrationIds[3]`); this puts the name back. */
export function refusals(fields: Record<string, string>, chosen: Applicant[]): string[] {
  return Object.entries(fields).map(([field, message]) => {
    const m = /^studentRegistrationIds\[(\d+)\]$/.exec(field);
    const who = m ? chosen[Number(m[1])] : undefined;
    return who ? `${who.label}: ${message}` : message;
  });
}
