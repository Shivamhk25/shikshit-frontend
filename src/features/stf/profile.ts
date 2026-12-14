import type { EmergencyContact, StaffProfile } from './api';

/**
 * STF-02 rules on the web side. The server enforces all of them again; these keep people from sending what it would
 * refuse. CTO defaults awaiting founder confirmation (A-39): each is one constant here.
 */

/** The only fields a staff member may change about themselves. Anything else is refused with 400 read_only_field. */
export const SELF_EDIT_FIELDS = ['preferredName', 'personalPhone', 'personalEmail', 'address', 'emergencyContacts'] as const;
export const MAX_EMERGENCY_CONTACTS = 3;

/** PDF, JPEG or PNG up to 5 MB, the same limits as student documents on the server. */
export const STAFF_DOCUMENT_TYPES = ['application/pdf', 'image/jpeg', 'image/png'];
export const STAFF_DOCUMENT_ACCEPT = STAFF_DOCUMENT_TYPES.join(',');
export const STAFF_DOCUMENT_MAX_BYTES = 5 * 1024 * 1024;

/** Why a file cannot be uploaded, or null when it can. Checked before asking the server for an upload link. */
export function staffDocumentProblem(f: { type: string; size: number }): string | null {
  if (!STAFF_DOCUMENT_TYPES.includes(f.type)) return 'Choose a PDF, JPEG or PNG file.';
  if (f.size > STAFF_DOCUMENT_MAX_BYTES) return 'The file is larger than 5 MB.';
  if (f.size === 0) return 'The file is empty.';
  return null;
}

export interface ProfileForm {
  preferredName: string;
  personalPhone: string;
  personalEmail: string;
  address: string;
  contacts: EmergencyContact[];
}

export const blankContact = (): EmergencyContact => ({ name: '', relation: '', phone: '' });

export function profileToForm(p: StaffProfile): ProfileForm {
  return {
    preferredName: p.preferredName ?? '',
    personalPhone: p.personalPhone ?? '',
    personalEmail: p.personalEmail ?? '',
    address: p.address ?? '',
    contacts: p.emergencyContacts.map((c) => ({ ...c })),
  };
}

const isBlank = (c: EmergencyContact) => !c.name.trim() && !c.relation.trim() && !c.phone.trim();

/** Rows with some but not all parts filled, by index. Fully blank rows are dropped on save. */
export function contactProblems(contacts: EmergencyContact[]): Record<number, string> {
  const out: Record<number, string> = {};
  contacts.forEach((c, i) => {
    if (!isBlank(c) && (!c.name.trim() || !c.relation.trim() || !c.phone.trim())) out[i] = 'Fill in the name, relation and phone, or remove this contact.';
  });
  return out;
}

/**
 * The PATCH body: exactly the self-edit fields, picked one by one so nothing read-only can slip in. An empty string
 * clears a field on the server; the contact list replaces the stored one.
 */
export function profilePatch(f: ProfileForm): Record<(typeof SELF_EDIT_FIELDS)[number], unknown> {
  return {
    preferredName: f.preferredName.trim(),
    personalPhone: f.personalPhone.trim(),
    personalEmail: f.personalEmail.trim(),
    address: f.address.trim(),
    emergencyContacts: f.contacts.filter((c) => !isBlank(c)).slice(0, MAX_EMERGENCY_CONTACTS).map((c) => ({ name: c.name.trim(), relation: c.relation.trim(), phone: c.phone.trim() })),
  };
}

/** A read-only fact, or "Not recorded" when the school has not recorded it yet. */
export const recorded = (v: string | null | undefined) => (v && v.trim() ? v : 'Not recorded');

export const formatSize = (n: number) => (n >= 1024 * 1024 ? `${(n / (1024 * 1024)).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

export const MY_PROFILE_PATH = '/my-profile';
