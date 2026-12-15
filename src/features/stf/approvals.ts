/**
 * STF-06 My approvals: the home-page shortcut into the approvals inbox. It is shown only to someone who can approve
 * something: the account's approvals.canApprove list is not empty, or the inbox already holds requests for it (which is
 * how a handover from a colleague shows up). Anyone else does not see it. The count is the inbox total from
 * GET /me/workspace, the same number the inbox lists.
 */
export function showMyApprovals(waiting: number | null, canApprove: readonly string[]): boolean {
  return waiting !== null && (canApprove.length > 0 || waiting > 0);
}
