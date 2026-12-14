import type { Session } from '@shikshit/shared/session';
import { API_BASE } from '../../shell/web-session';

/**
 * STF-01 staff workspace and STF-02 my profile and documents (backend stf-workspace.yaml, stf-profile.yaml). The
 * generated client does not have these operations yet, so these are typed wrappers over the session's fetch.
 */

export interface WorkspaceSection {
  classSectionId: string;
  name: string;
  students: number;
  attendanceMarked: boolean;
}

export interface WorkspaceNotices {
  unread: number;
  latest: { id: string; title: string; createdAt: string }[];
}

/** Each card is null when its module is off or the account lacks its permission; the page then hides the card. */
export interface MyWorkspace {
  date: string;
  sections: WorkspaceSection[] | null;
  /** Requests waiting for this person's decision (the /approvals inbox count). */
  approvalsWaiting: number | null;
  absenceReports: { thisWeek: number } | null;
  notices: WorkspaceNotices | null;
}

export interface EmergencyContact {
  name: string;
  relation: string;
  phone: string;
}

export interface StaffProfile {
  userId: string;
  legalName: string;
  loginEmail: string | null;
  roles: string[];
  staffType: string | null;
  employeeCode: string | null;
  joinedOn: string | null;
  preferredName: string | null;
  personalPhone: string | null;
  personalEmail: string | null;
  address: string | null;
  emergencyContacts: EmergencyContact[];
}

export type StaffContentType = 'application/pdf' | 'image/jpeg' | 'image/png';

export interface StaffDocument {
  id: string;
  userId: string;
  title: string;
  contentType: StaffContentType;
  sizeBytes: number;
  uploadedAt: string;
  uploadedBy: string | null;
}

export interface UploadTicket {
  fileId: string;
  uploadUrl: string;
  headers: Record<string, string>;
  expiresAt: string;
}

/** A failed call: the HTTP status (0 when the server could not be reached), the problem code and messages per field. */
export class StaffApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code: string = 'error',
    readonly fields: Record<string, string> = {},
  ) {
    super(message);
  }
}

type Problem = { code?: string; detail?: string; errors?: { field?: string; message?: string }[] };

async function call<T>(session: Session, path: string, init?: { method: string; body?: unknown }): Promise<T> {
  let res: Response;
  try {
    res = await session.fetch(`${API_BASE}${path}`, init ? { method: init.method, headers: init.body === undefined ? undefined : { 'Content-Type': 'application/json' }, body: init.body === undefined ? undefined : JSON.stringify(init.body) } : undefined);
  } catch {
    throw new StaffApiError('Cannot reach the server. Check your connection.', 0, 'network');
  }
  if (!res.ok) {
    const p = (await res.json().catch(() => ({}))) as Problem;
    const fields: Record<string, string> = {};
    for (const e of p.errors ?? []) if (e.field && e.message) fields[e.field] ??= e.message;
    const fallback = res.status === 403 ? 'You do not have permission to do this.' : res.status === 404 ? 'Not found.' : 'Something went wrong. Please try again.';
    throw new StaffApiError(p.detail ?? fallback, res.status, p.code ?? 'error', fields);
  }
  return (res.status === 204 ? undefined : await res.json()) as T;
}

export function createStaffApi(session: Session) {
  const doc = (id: string) => `/me/documents/${encodeURIComponent(id)}`;
  return {
    workspace: () => call<MyWorkspace>(session, '/me/workspace'),
    profile: () => call<StaffProfile>(session, '/me/profile'),
    updateProfile: (patch: Record<string, unknown>) => call<StaffProfile>(session, '/me/profile', { method: 'PATCH', body: patch }),
    documents: async () => (await call<{ items: StaffDocument[] }>(session, '/me/documents')).items,
    beginUpload: (contentType: string, sizeBytes: number) => call<UploadTicket>(session, '/me/documents/upload', { method: 'POST', body: { contentType, sizeBytes } }),
    confirmUpload: (fileId: string, title: string) => call<StaffDocument>(session, '/me/documents', { method: 'POST', body: { fileId, title } }),
    downloadLink: (id: string) => call<{ url: string; expiresAt: string }>(session, `${doc(id)}/download`),
    remove: (id: string) => call<void>(session, doc(id), { method: 'DELETE' }),
  };
}

export type StaffApi = ReturnType<typeof createStaffApi>;
