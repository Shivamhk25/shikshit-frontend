import { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '../../design-system';
import { useAuth } from '../../shell/AuthProvider';
import { CONTROL } from '../stu/ElectiveParts';
import { newKey } from './collection';
import { formatPaise, toHundredths } from './money';
import { createRefundsApi, REFUND_METHODS, RefundError, refundLines, refundProblem, type FeeRefund, type RefundKind, type RefundMethod, type RefundOptions } from './refunds';

function todayInIndia(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
}

const LABEL = 'flex flex-col gap-1 text-sm text-fg-muted';

/** FEE-16: give money back on a payment, as a refund of refundable fees or a cancellation of the whole payment. */
export function RefundForm({ paymentId, onDone }: { paymentId: string; onDone: (r: FeeRefund) => void }) {
  const { session } = useAuth();
  const api = useMemo(() => createRefundsApi(session), [session]);
  const [opts, setOpts] = useState<RefundOptions | null>(null);
  const [kind, setKind] = useState<RefundKind>('refund');
  const [amounts, setAmounts] = useState<Record<string, string>>({});
  const [method, setMethod] = useState<RefundMethod>('cash');
  const [reference, setReference] = useState('');
  const [on, setOn] = useState(todayInIndia());
  const [reason, setReason] = useState('');
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  // one key per attempt: kept after a lost connection so a retry cannot give the money twice
  const key = useRef(newKey());

  useEffect(() => {
    api.options(paymentId).then(setOpts).catch((e: unknown) => setProblem(e instanceof RefundError ? e.message : 'Could not load the payment.'));
  }, [api, paymentId]);

  if (!opts) return problem ? <p role="alert" className="text-sm text-danger">{problem}</p> : <p role="status" className="text-sm text-fg-muted">Loading…</p>;
  if (opts.cancelled) return <p className="text-sm text-fg-muted">This payment was cancelled. Nothing more can be given back.</p>;

  const refundable = opts.lines.filter((l) => l.refundable > 0);
  const paise = Object.fromEntries(Object.entries(amounts).map(([k, v]) => [k, v.trim() === '' ? 0 : toHundredths(v)]));
  const total = kind === 'cancellation' ? opts.amount : refundLines(opts, paise).reduce((s, l) => s + l.amount, 0);

  const submit = async () => {
    const p = refundProblem(kind, opts, paise, method, reference, reason);
    setProblem(p);
    if (p) return;
    setBusy(true);
    try {
      const r = await api.post(key.current, {
        receiptId: opts.receiptId, kind, refundedOn: on, method, reference: reference.trim() || null, reason: reason.trim(),
        ...(kind === 'refund' ? { lines: refundLines(opts, paise) } : {}),
      });
      key.current = newKey();
      toast.success(`${kind === 'cancellation' ? 'Cancellation' : 'Refund'} ${r.number} sent for approval. Another accountant approves it in Approvals.`);
      onDone(r);
    } catch (e) {
      if (!(e instanceof RefundError && e.kind === 'offline')) key.current = newKey();
      setProblem(e instanceof RefundError ? e.message : 'Something went wrong.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-labelledby="refund-title" className="space-y-4 border-t border-line-subtle pt-5">
      <h3 id="refund-title" className="text-xs font-semibold uppercase tracking-[0.1em] text-fg-subtle">
        Give money back
      </h3>
      <fieldset className="flex flex-wrap gap-4 text-sm text-fg">
        <legend className="sr-only">Kind</legend>
        <label className="flex items-center gap-2">
          <input type="radio" name="kind" checked={kind === 'refund'} onChange={() => setKind('refund')} disabled={refundable.length === 0} />
          Refund refundable fees
        </label>
        <label className="flex items-center gap-2">
          <input type="radio" name="kind" checked={kind === 'cancellation'} onChange={() => setKind('cancellation')} disabled={!opts.cancellable} />
          Cancel the whole payment
        </label>
      </fieldset>
      {kind === 'refund' ? (
        refundable.length === 0 ? (
          <p className="text-sm text-fg-muted">Nothing on this payment can be refunded: its fees are not refundable or were already given back.</p>
        ) : (
          <div className="space-y-3">
            {refundable.map((l) => (
              <label key={l.feeTypeId} className={LABEL}>
                {l.name} (₹, up to {formatPaise(l.refundable)})
                <input className={CONTROL} inputMode="decimal" value={amounts[l.feeTypeId] ?? ''} onChange={(e) => setAmounts({ ...amounts, [l.feeTypeId]: e.target.value })} />
              </label>
            ))}
          </div>
        )
      ) : (
        <p className="text-sm text-fg-muted">The whole payment of {formatPaise(opts.amount)} is given back and its fees are owed again.</p>
      )}
      <div className="grid grid-cols-2 gap-3">
        <label className={LABEL}>
          Paid back by
          <select className={CONTROL} value={method} onChange={(e) => setMethod(e.target.value as RefundMethod)}>
            {REFUND_METHODS.map((m) => (
              <option key={m.value} value={m.value}>
                {m.label}
              </option>
            ))}
          </select>
        </label>
        <label className={LABEL}>
          Date
          <input type="date" className={CONTROL} value={on} max={todayInIndia()} onChange={(e) => setOn(e.target.value)} />
        </label>
      </div>
      <label className={LABEL}>
        Reference{method === 'cheque' || method === 'bank_transfer' ? ' (required)' : ''}
        <input className={CONTROL} value={reference} maxLength={100} onChange={(e) => setReference(e.target.value)} />
      </label>
      <label className={LABEL}>
        Reason
        <textarea className={`${CONTROL} h-20 py-2`} value={reason} maxLength={500} onChange={(e) => setReason(e.target.value)} />
      </label>
      {problem ? (
        <p role="alert" className="text-sm text-danger">
          {problem}
        </p>
      ) : null}
      <Button onClick={() => void submit()} disabled={busy}>
        {kind === 'cancellation' ? 'Cancel payment' : `Refund ${formatPaise(total)}`}
      </Button>
    </section>
  );
}
