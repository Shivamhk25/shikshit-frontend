import type { Approval, ApprovalsApi } from './approvalsApi';

export interface BulkResult {
  done: number;
  failed: { approval: Approval; message: string }[];
}

/**
 * Approves one request at a time, each at the step the person saw, so every decision is audited on its own and a request
 * that moved on (409) is skipped rather than approved at the wrong step. There is no bulk endpoint on the server yet.
 */
export async function approveEach(api: Pick<ApprovalsApi, 'approve'>, items: Approval[]): Promise<BulkResult> {
  const result: BulkResult = { done: 0, failed: [] };
  for (const a of items) {
    try {
      await api.approve(a.id, { step: a.currentStep });
      result.done += 1;
    } catch (e) {
      result.failed.push({ approval: a, message: e instanceof Error ? e.message : 'Something went wrong.' });
    }
  }
  return result;
}
