import { useState } from 'react';
import { toast } from 'sonner';
import { Button, ConfirmDialog } from '../../design-system';
import type { Approval, ApprovalsApi } from './approvalsApi';
import { approveEach, type BulkResult } from './bulk';

/** The bar that appears when rows are ticked: approve them all after one confirmation. Rejecting needs a reason, so it stays one by one. */
export function BulkApprove({ api, selected, onClear, onDone }: { api: ApprovalsApi; selected: Approval[]; onClear: () => void; onDone: () => void }) {
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<BulkResult['failed']>([]);
  const n = selected.length;

  const run = async () => {
    setBusy(true);
    const r = await approveEach(api, selected);
    setBusy(false);
    setAsking(false);
    setFailed(r.failed);
    if (r.done > 0) toast.success(r.done === 1 ? 'Approved 1 request.' : `Approved ${r.done} requests.`);
    onDone();
  };

  return (
    <>
      {failed.length > 0 ? (
        <div role="alert" className="space-y-2 rounded-lg border border-danger-line bg-surface p-4 text-sm shadow-soft">
          <p className="font-medium text-fg">{failed.length === 1 ? '1 request was not approved.' : `${failed.length} requests were not approved.`}</p>
          <ul className="list-disc space-y-0.5 pl-5 text-fg-muted">
            {failed.map((f) => (
              <li key={f.approval.id}>
                {f.approval.typeTitle}, {f.approval.summary}: {f.message}
              </li>
            ))}
          </ul>
          <Button size="sm" variant="secondary" onClick={() => setFailed([])}>
            Dismiss
          </Button>
        </div>
      ) : null}
      {n > 0 ? (
        <div className="sticky top-2 z-10 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line bg-surface px-4 py-3 shadow-card">
          <p role="status" className="text-sm text-fg">
            {n} selected
          </p>
          <span className="flex gap-2">
            <Button size="sm" variant="ghost" onClick={onClear} disabled={busy}>
              Clear
            </Button>
            <Button size="sm" onClick={() => setAsking(true)} disabled={busy}>
              Approve {n}
            </Button>
          </span>
        </div>
      ) : null}
      <ConfirmDialog open={asking} onClose={() => !busy && setAsking(false)} title={n === 1 ? 'Approve 1 request?' : `Approve ${n} requests?`}>
        <p className="text-sm text-fg-muted">Each approval is recorded under your name, without a comment. To reject, or to add a comment, open the request.</p>
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setAsking(false)} disabled={busy}>
            Cancel
          </Button>
          <Button onClick={() => void run()} disabled={busy}>
            {busy ? 'Approving…' : 'Approve'}
          </Button>
        </div>
      </ConfirmDialog>
    </>
  );
}
