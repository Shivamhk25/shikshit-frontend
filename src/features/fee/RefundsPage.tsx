import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Inbox, Search } from 'lucide-react';
import { toast } from 'sonner';
import { Button, Card, PageHeader, Sheet, cx } from '../../design-system';
import { useAccessState } from '../../shell/AccessProvider';
import { useAuth } from '../../shell/AuthProvider';
import { CONTROL } from '../stu/ElectiveParts';
import { formatPaise } from './money';
import { createRefundsApi, PAGE_SIZE, REFUND_METHODS, REFUND_STATUSES, RefundError, refundStatusLabel, type FeeRefund } from './refunds';

const KIND_LABEL = { refund: 'Refund', cancellation: 'Cancellation' } as const;
const methodLabel = (m: string) => REFUND_METHODS.find((x) => x.value === m)?.label ?? m;
const STATUS_TONE: Record<string, string> = { requested: 'text-warning', approved: 'text-success', rejected: 'text-fg-muted', cancelled: 'text-fg-muted' };

function Detail({ r, onClose }: { r: FeeRefund; onClose: () => void }) {
  return (
    <Sheet open onClose={onClose} title={`${KIND_LABEL[r.kind]} ${r.number}`} description={`${r.studentName} (${r.registrationCode}) · payment ${r.receiptNumber}`}>
      <dl className="grid grid-cols-[8rem_1fr] gap-x-4 gap-y-2 text-sm">
        <dt className="text-fg-subtle">Status</dt>
        <dd className={cx('font-medium', STATUS_TONE[r.status])}>
          {refundStatusLabel(r.status)}
          {r.status === 'requested' ? <span className="block text-xs font-normal text-fg-subtle">No money moves until another accountant approves it in Approvals.</span> : null}
        </dd>
        <dt className="text-fg-subtle">Amount</dt>
        <dd className="font-medium tabular-nums text-fg">{formatPaise(r.amount)}</dd>
        <dt className="text-fg-subtle">Date</dt>
        <dd className="text-fg">{r.refundedOn}</dd>
        <dt className="text-fg-subtle">Paid back by</dt>
        <dd className="text-fg">
          {methodLabel(r.method)}
          {r.reference ? ` (${r.reference})` : ''}
        </dd>
        <dt className="text-fg-subtle">Reason</dt>
        <dd className="break-words text-fg">{r.reason}</dd>
        <dt className="text-fg-subtle">Asked by</dt>
        <dd className="text-fg">{r.refundedBy ?? '—'}</dd>
        <dt className="text-fg-subtle">{r.status === 'rejected' ? 'Rejected by' : 'Approved by'}</dt>
        <dd className="text-fg">{r.decidedBy ?? '—'}</dd>
      </dl>
      {r.lines.length > 0 ? (
        <table className="w-full text-left text-sm">
          <caption className="pb-2 text-left text-xs font-semibold uppercase tracking-[0.1em] text-fg-subtle">Fees given back</caption>
          <tbody>
            {r.lines.map((l) => (
              <tr key={l.feeTypeId} className="border-b border-line-subtle">
                <th scope="row" className="py-2 font-normal text-fg">{l.name}</th>
                <td className="py-2 text-right tabular-nums">{formatPaise(l.amount)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="text-sm text-fg-muted">{r.status === 'approved' ? 'The whole payment was cancelled; its fees are owed again.' : 'Cancels the whole payment once approved; its fees are then owed again.'}</p>
      )}
    </Sheet>
  );
}

/** FEE-16 Payment refunds: every refund and cancellation, newest first, with the total given back. */
export function RefundsPage() {
  const { session } = useAuth();
  const api = useMemo(() => createRefundsApi(session), [session]);
  const access = useAccessState();
  const canView = access.phase === 'ready' && access.access.can('fee.payment_refunds.view');
  const [rows, setRows] = useState<FeeRefund[]>([]);
  const [total, setTotal] = useState(0);
  const [totalAmount, setTotalAmount] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState('');
  const [status, setStatus] = useState('');
  const [load, setLoad] = useState<'loading' | 'ready' | 'error'>('loading');
  const [error, setError] = useState('');
  const [detail, setDetail] = useState<FeeRefund | null>(null);
  const latest = useRef(0);

  useEffect(() => {
    const t = setTimeout(() => {
      setQuery(search.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [search]);

  const reload = useCallback(async () => {
    const mine = ++latest.current;
    setLoad('loading');
    try {
      const r = await api.list({ page, sort: '-createdAt', search: query, kind, status });
      if (mine !== latest.current) return;
      setRows(r.items);
      setTotal(r.page.total);
      setTotalAmount(r.totalAmount);
      setLoad('ready');
    } catch (e) {
      if (mine !== latest.current) return;
      setError(e instanceof RefundError ? e.message : 'Something went wrong.');
      setLoad('error');
    }
  }, [api, page, query, kind, status]);
  useEffect(() => {
    void reload();
  }, [reload]);

  const open = async (r: FeeRefund) => {
    try {
      setDetail(await api.get(r.id));
    } catch (e) {
      toast.error(e instanceof RefundError ? e.message : 'The refund could not be opened.');
    }
  };
  const lastPage = Math.max(1, Math.ceil(total / PAGE_SIZE));

  if (access.phase === 'ready' && !canView) return null;

  return (
    <section className="space-y-4">
      <PageHeader
        title="Payment refunds"
        description={total > 0 ? `${total} ${total === 1 ? 'entry' : 'entries'} · ${formatPaise(totalAmount)} given back (approved)` : 'Refunds and cancellations are given from a payment’s details on the Payments screen.'}
      />
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative w-full max-w-sm">
          <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-fg-subtle" />
          <input type="search" aria-label="Search refunds" placeholder="Search by refund, payment or student" value={search} onChange={(e) => setSearch(e.target.value)} className={cx(CONTROL, 'w-full pl-10 placeholder:text-fg-subtle')} />
        </div>
        <select
          aria-label="Kind"
          className={CONTROL}
          value={kind}
          onChange={(e) => {
            setKind(e.target.value);
            setPage(1);
          }}
        >
          <option value="">Refunds and cancellations</option>
          <option value="refund">Refunds</option>
          <option value="cancellation">Cancellations</option>
        </select>
        <select
          aria-label="Status"
          className={CONTROL}
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
          }}
        >
          <option value="">Every status</option>
          {REFUND_STATUSES.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </select>
      </div>
      {load === 'error' ? (
        <div role="alert" className="space-y-3 rounded-lg border border-danger-line bg-surface p-6 shadow-soft">
          <p className="text-fg">{error}</p>
          <Button variant="secondary" onClick={() => void reload()}>
            Try again
          </Button>
        </div>
      ) : (
        <Card className="overflow-x-auto">
          <table className="w-full text-left text-sm" aria-busy={load === 'loading'}>
            <thead className="border-b border-line-subtle text-[11px] uppercase tracking-[0.08em] text-fg-subtle">
              <tr>
                {['Number', 'Kind', 'Status', 'Payment', 'Student', 'Date', 'Paid back by', 'Amount'].map((h) => (
                  <th key={h} scope="col" className={cx('whitespace-nowrap px-5 py-3.5 font-semibold', h === 'Amount' && 'text-right')}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {load === 'ready' && rows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-5 py-16 text-center text-fg-muted">
                    <Inbox aria-hidden="true" className="mx-auto mb-3 size-6 text-fg-subtle" />
                    {query || kind || status ? 'Nothing matches.' : 'No refunds or cancellations yet.'}
                  </td>
                </tr>
              ) : null}
              {rows.map((r) => (
                <tr key={r.id} className="border-b border-line-subtle transition-colors last:border-0 hover:bg-canvas">
                  <td className="whitespace-nowrap px-5 py-3.5">
                    <button type="button" onClick={() => void open(r)} aria-label={`Open ${r.number}`} className="rounded font-medium tabular-nums text-fg underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
                      {r.number}
                    </button>
                  </td>
                  <td className={cx('whitespace-nowrap px-5 py-3.5', r.kind === 'cancellation' ? 'text-danger' : 'text-fg-muted')}>{KIND_LABEL[r.kind]}</td>
                  <td className={cx('whitespace-nowrap px-5 py-3.5 font-medium', STATUS_TONE[r.status])}>{refundStatusLabel(r.status)}</td>
                  <td className="whitespace-nowrap px-5 py-3.5 tabular-nums text-fg-muted">{r.receiptNumber}</td>
                  <td className="px-5 py-3.5">
                    <span className="font-medium text-fg">{r.studentName}</span>
                    <span className="block whitespace-nowrap text-xs text-fg-subtle">{r.registrationCode}</span>
                  </td>
                  <td className="whitespace-nowrap px-5 py-3.5 tabular-nums text-fg-muted">{r.refundedOn}</td>
                  <td className="whitespace-nowrap px-5 py-3.5 text-fg-muted">{methodLabel(r.method)}</td>
                  <td className="whitespace-nowrap px-5 py-3.5 text-right font-medium tabular-nums text-fg">{formatPaise(r.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
      {load === 'ready' && total > PAGE_SIZE ? (
        <nav className="flex items-center justify-end gap-2 text-sm" aria-label="Pagination">
          <Button size="sm" variant="secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>
            <ChevronLeft aria-hidden="true" className="size-4" />
            Previous
          </Button>
          <Button size="sm" variant="secondary" disabled={page >= lastPage} onClick={() => setPage(page + 1)}>
            Next
            <ChevronRight aria-hidden="true" className="size-4" />
          </Button>
        </nav>
      ) : null}
      {detail ? <Detail r={detail} onClose={() => setDetail(null)} /> : null}
    </section>
  );
}
