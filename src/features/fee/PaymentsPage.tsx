import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Inbox, Search } from 'lucide-react';
import { toast } from 'sonner';
import { Button, Card, PageHeader, Sheet, cx } from '../../design-system';
import { useAccessState } from '../../shell/AccessProvider';
import { useAuth } from '../../shell/AuthProvider';
import { CONTROL } from '../stu/ElectiveParts';
import { CollectionError, createCollectionApi, METHODS, type FeeReceipt } from './collection';
import { Receipt } from './FeeCollectionPage';
import { RefundForm } from './RefundForm';
import { formatPaise } from './money';
import { createPaymentsApi, PAGE_SIZE, PaymentsError, rangeProblem, type Payment } from './payments';

const COLUMNS: { key: string; label: string; sort?: string; right?: boolean }[] = [
  { key: 'number', label: 'Receipt', sort: 'number' },
  { key: 'student', label: 'Student', sort: 'studentName' },
  { key: 'schedule', label: 'Fee schedule' },
  { key: 'method', label: 'Method' },
  { key: 'paidOn', label: 'Paid on', sort: 'paidOn' },
  { key: 'amount', label: 'Amount', sort: 'amount', right: true },
  { key: 'by', label: 'Taken by' },
];

const methodLabel = (m: string) => METHODS.find((x) => x.value === m)?.label ?? m;

/** FEE-15 Payments: every receipt posted at the counter, filtered by method and dates, with the total of the matches. */
export function PaymentsPage() {
  const { session } = useAuth();
  const api = useMemo(() => createPaymentsApi(session), [session]);
  const collection = useMemo(() => createCollectionApi(session), [session]);
  const access = useAccessState();
  const canView = access.phase === 'ready' && access.access.can('fee.payments.view');
  const canPdf = access.phase === 'ready' && access.access.can('fee.fee_collection.view');
  const canRefund = access.phase === 'ready' && access.access.can('fee.payment_refunds.create');

  const [rows, setRows] = useState<Payment[]>([]);
  const [total, setTotal] = useState(0);
  const [totalAmount, setTotalAmount] = useState(0);
  const [page, setPage] = useState(1);
  const [sort, setSort] = useState('-createdAt');
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [method, setMethod] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [load, setLoad] = useState<'loading' | 'ready' | 'error'>('loading');
  const [error, setError] = useState('');
  const [detail, setDetail] = useState<FeeReceipt | null>(null);
  const [detailId, setDetailId] = useState('');
  const latest = useRef(0);
  const badRange = rangeProblem(from, to);

  useEffect(() => {
    const t = setTimeout(() => {
      setQuery(search.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [search]);

  const reload = useCallback(async () => {
    if (badRange) return;
    const mine = ++latest.current;
    setLoad('loading');
    try {
      const r = await api.list({ page, sort, search: query, method, from, to });
      if (mine !== latest.current) return;
      setRows(r.items);
      setTotal(r.page.total);
      setTotalAmount(r.totalAmount);
      setLoad('ready');
    } catch (e) {
      if (mine !== latest.current) return;
      setError(e instanceof PaymentsError ? e.message : 'Something went wrong.');
      setLoad('error');
    }
  }, [api, page, sort, query, method, from, to, badRange]);
  useEffect(() => {
    void reload();
  }, [reload]);

  const open = async (p: Payment) => {
    try {
      setDetail(await api.get(p.id));
      setDetailId(p.id);
    } catch (e) {
      toast.error(e instanceof PaymentsError ? e.message : 'The receipt could not be opened.');
    }
  };
  const pdf = async () => {
    if (!detail) return;
    try {
      const url = URL.createObjectURL(await collection.receiptPdf(detail.id));
      const a = document.createElement('a');
      a.href = url;
      a.download = `receipt-${detail.number}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (e) {
      toast.error(e instanceof CollectionError ? e.message : 'The PDF could not be made.');
    }
  };

  const sortKey = sort.replace(/^-/, '');
  const descending = sort.startsWith('-');
  const toggleSort = (key: string) => {
    setSort(sortKey === key && !descending ? `-${key}` : key);
    setPage(1);
  };
  const filter = (set: (v: string) => void) => (e: { target: { value: string } }) => {
    set(e.target.value);
    setPage(1);
  };
  const filtered = Boolean(method || from || to);
  const lastPage = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const first = total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const last = Math.min(page * PAGE_SIZE, total);

  if (access.phase === 'ready' && !canView) return null;

  return (
    <section className="space-y-4">
      <PageHeader
        title="Payments"
        description={total > 0 ? `${total} ${total === 1 ? 'payment' : 'payments'} · ${formatPaise(totalAmount)} kept after refunds` : 'Payments taken at the fee counter.'}
      />

      <div className="flex flex-wrap items-end gap-3">
        <div className="relative w-full max-w-sm">
          <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-fg-subtle" />
          <input type="search" aria-label="Search payments" placeholder="Search by receipt, student name or code" value={search} onChange={(e) => setSearch(e.target.value)} className={cx(CONTROL, 'w-full pl-10 placeholder:text-fg-subtle')} />
        </div>
        <select aria-label="Method" className={CONTROL} value={method} onChange={filter(setMethod)}>
          <option value="">All methods</option>
          {METHODS.map((m) => (
            <option key={m.value} value={m.value}>
              {m.label}
            </option>
          ))}
        </select>
        <label className="flex flex-col gap-1 text-xs text-fg-muted">
          From
          <input type="date" className={CONTROL} value={from} onChange={filter(setFrom)} />
        </label>
        <label className="flex flex-col gap-1 text-xs text-fg-muted">
          To
          <input type="date" className={CONTROL} value={to} min={from || undefined} onChange={filter(setTo)} aria-invalid={badRange ? true : undefined} aria-describedby={badRange ? 'payments-range' : undefined} />
        </label>
      </div>
      {badRange ? (
        <p id="payments-range" role="alert" className="text-sm text-danger">
          {badRange}
        </p>
      ) : null}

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
                {COLUMNS.map((c) => (
                  <th key={c.key} scope="col" aria-sort={c.sort && sortKey === c.sort ? (descending ? 'descending' : 'ascending') : undefined} className={cx('whitespace-nowrap px-5 py-3.5 font-semibold', c.right && 'text-right')}>
                    {c.sort ? (
                      <button type="button" className="inline-flex items-center gap-1 uppercase tracking-[inherit] hover:text-fg" onClick={() => toggleSort(c.sort!)}>
                        {c.label}
                        {sortKey === c.sort ? <span aria-hidden="true">{descending ? '↓' : '↑'}</span> : null}
                      </button>
                    ) : (
                      c.label
                    )}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {load === 'ready' && rows.length === 0 ? (
                <tr>
                  <td colSpan={COLUMNS.length} className="px-5 py-16 text-center text-fg-muted">
                    <Inbox aria-hidden="true" className="mx-auto mb-3 size-6 text-fg-subtle" />
                    {query ? `No payments match “${query}”.` : filtered ? 'No payments match these filters.' : 'No payments yet. They appear here once the fee counter takes one.'}
                  </td>
                </tr>
              ) : null}
              {load === 'loading' && rows.length === 0 ? (
                <tr>
                  <td colSpan={COLUMNS.length} className="px-5 py-16 text-center text-fg-muted">
                    Loading…
                  </td>
                </tr>
              ) : null}
              {rows.map((r) => (
                <tr key={r.id} className="border-b border-line-subtle transition-colors last:border-0 hover:bg-canvas">
                  <td className="whitespace-nowrap px-5 py-3.5">
                    <button type="button" onClick={() => void open(r)} aria-label={`Open receipt ${r.number}`} className="rounded font-medium tabular-nums text-fg underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
                      {r.number}
                    </button>
                  </td>
                  <td className="px-5 py-3.5">
                    <span className="font-medium text-fg">{r.studentName}</span>
                    <span className="block whitespace-nowrap text-xs text-fg-subtle">{r.registrationCode}</span>
                  </td>
                  <td className="whitespace-nowrap px-5 py-3.5 text-fg-muted">
                    {r.scheduleName}
                    <span className="block text-xs text-fg-subtle">{r.yearName}</span>
                  </td>
                  <td className="whitespace-nowrap px-5 py-3.5 text-fg-muted">
                    {methodLabel(r.method)}
                    {r.reference ? <span className="block text-xs text-fg-subtle">{r.reference}</span> : null}
                  </td>
                  <td className="whitespace-nowrap px-5 py-3.5 tabular-nums text-fg-muted">{r.paidOn}</td>
                  <td className="whitespace-nowrap px-5 py-3.5 text-right tabular-nums">
                    <span className={cx('font-medium', r.status === 'cancelled' ? 'text-fg-subtle line-through' : 'text-fg')}>{formatPaise(r.amount)}</span>
                    {r.status === 'cancelled' ? <span className="block text-xs font-medium text-danger">Cancelled</span> : r.refunded > 0 ? <span className="block text-xs text-fg-muted">{formatPaise(r.refunded)} refunded</span> : null}
                  </td>
                  <td className="whitespace-nowrap px-5 py-3.5 text-fg-muted">{r.collectedBy ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      {load === 'ready' && total > 0 ? (
        <nav className="flex items-center justify-between text-sm text-fg-muted" aria-label="Pagination">
          <span>
            Showing {first}–{last} of {total}
          </span>
          <span className="flex items-center gap-2">
            <Button size="sm" variant="secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>
              <ChevronLeft aria-hidden="true" className="size-4" />
              Previous
            </Button>
            <Button size="sm" variant="secondary" disabled={page >= lastPage} onClick={() => setPage(page + 1)}>
              Next
              <ChevronRight aria-hidden="true" className="size-4" />
            </Button>
          </span>
        </nav>
      ) : null}

      {detail ? (
        <Sheet open onClose={() => setDetail(null)} title="Payment" description={`${formatPaise(detail.amount)} on ${detail.paidOn}`}>
          <Receipt r={detail} onPdf={canPdf ? () => void pdf() : undefined} />
          {canRefund ? (
            <RefundForm
              paymentId={detailId}
              onDone={() => {
                setDetail(null);
                void reload();
              }}
            />
          ) : null}
        </Sheet>
      ) : null}
    </section>
  );
}
