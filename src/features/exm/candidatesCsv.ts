import { ApiError } from '../../crud/client';
import type { ListQuery } from '../../crud/descriptor';

/** The CSV of the candidates the list shows (A-35 d): the same filters, search and sort, every row, no paging. */
export const EXPORT_PATH = '/entrance-exam-registrations/export.csv';
export const TOO_LARGE = 'Too many candidates to export; choose an exam or status first';

/** The list's current query as the export's parameters. Only the parameters the export takes are sent, and only when set. */
export function exportParams(list: ListQuery): URLSearchParams {
  const qs = new URLSearchParams();
  const exam = list.filters.entranceExamId ?? '';
  const status = list.filters.status ?? '';
  if (exam) qs.set('entranceExamId', exam);
  if (status) qs.set('status', status);
  if (list.q) qs.set('q', list.q);
  if (list.sort) qs.set('sort', list.sort);
  return qs;
}

/** The file name the server gave (Content-Disposition), or one with today's date when the header cannot be read. */
export function exportFileName(disposition: string | null, today = new Date()): string {
  const m = /filename="?([^";]+)"?/i.exec(disposition ?? '');
  return m ? m[1] : `entrance-exam-candidates-${today.toISOString().slice(0, 10)}.csv`;
}

/** What to tell the person when the export failed. */
export function exportMessage(err: unknown): string {
  if (err instanceof ApiError) return err.status === 422 && err.code === 'export_too_large' ? TOO_LARGE : err.message;
  return 'Something went wrong. Please try again.';
}
