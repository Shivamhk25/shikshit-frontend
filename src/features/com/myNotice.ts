import type { Session } from '@shikshit/shared/session';
import { API_BASE } from '../../shell/web-session';

/**
 * What a parent, a student or any other recipient reads of a notice that was sent to them (backend
 * com-circulars-actions.yaml `getMyCircular`, and `getMyInstantMessage`). Access is the delivery record: a notice that
 * was not delivered to the caller, a malformed id and a notice of another school all answer 404. The first read sets
 * `readAt`. Instant messages carry no summary or importance, so both are optional here.
 */
export type NoticeKind = 'circulars' | 'instant-messages';
export interface MyNotice {
  id: string;
  title: string;
  body: string;
  summary?: string | null;
  importance?: 'normal' | 'important' | 'urgent';
  sentAt: string;
  readAt: string | null;
}

export class NoticeError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

/** Reads one notice. 404 means "not available" (never says why), 403 means the account may not read notices. */
export async function fetchMyNotice(session: Session, kind: NoticeKind, id: string): Promise<MyNotice> {
  let res: Response;
  try {
    res = await session.fetch(`${API_BASE}/me/${kind}/${encodeURIComponent(id)}`, { cache: 'no-store' });
  } catch {
    throw new NoticeError(0, 'Cannot reach the server. Check your connection.');
  }
  if (res.status === 404) throw new NoticeError(404, 'not available');
  if (res.status === 403) throw new NoticeError(403, 'You do not have permission to read this.');
  if (!res.ok) throw new NoticeError(res.status, 'Something went wrong. Please try again.');
  return (await res.json()) as MyNotice;
}
