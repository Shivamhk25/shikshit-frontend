import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight, Inbox, Plus, RefreshCw, Search } from 'lucide-react';
import { toast } from 'sonner';
import { Button, Card, PageHeader, Sheet, cx } from '../../design-system';
import { useAccessState } from '../../shell/AccessProvider';
import { useAuth } from '../../shell/AuthProvider';
import { CONTROL } from '../stu/ElectiveParts';
import { newKey } from './collection';
import { formatPaise, toHundredths } from './money';
import {
  createOnlineApi, DECLARATION_STATUS, GATEWAY_STATUS, METHOD_LABEL, OnlineError, PAGE_SIZE, REG_METHODS, regPaymentProblem,
  type Declaration, type GatewayPayment, type Page, type RegistrationPayment,
} from './online';

const LABEL = 'flex flex-col gap-1 text-sm text-fg-muted';
const STATUS_TONE: Record<string, string> = { paid: 'text-success', accepted: 'text-success', cancelled: 'text-fg-subtle', rejected: 'text-danger', failed: 'text-danger', awaiting_review: 'text-warning', awaiting_approval: 'text-warning', pending: 'text-warning' };

function todayInIndia(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
}

function useCan() {
  const access = useAccessState();
  return { ready: access.phase === 'ready', can: (code: string) => access.phase === 'ready' && access.access.can(code) };
}

/** Loads a page whenever the query changes; ignores answers to older queries. */
function useList<T>(load: () => Promise<Page<T>>) {
  const [data, setData] = useState<Page<T> | null>(null);
  const [error, setError] = useState('');
  const latest = useRef(0);
  const reload = useCallback(async () => {
    const mine = ++latest.current;
    setError('');
    try {
      const r = await load();
      if (mine === latest.current) setData(r);
    } catch (e) {
      if (mine === latest.current) setError(e instanceof OnlineError ? e.message : 'Something went wrong.');
    }
  }, [load]);
  useEffect(() => {
    void reload();
  }, [reload]);
  return { data, error, reload };
}

function useDebounced(value: string): string {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value.trim()), 300);
    return () => clearTimeout(t);
  }, [value]);
  return v;
}

interface Col<T> {
  label: string;
  right?: boolean;
  cell: (r: T) => ReactNode;
}

function Table<T extends { id: string }>({ caption, cols, data, error, reload, empty, page, setPage }: {
  caption: string; cols: Col<T>[]; data: Page<T> | null; error: string; reload: () => void; empty: string; page: number; setPage: (n: number) => void;
}) {
  if (error) {
    return (
      <div role="alert" className="space-y-3 rounded-lg border border-danger-line bg-surface p-6 shadow-soft">
        <p className="text-fg">{error}</p>
        <Button variant="secondary" onClick={reload}>
          Try again
        </Button>
      </div>
    );
  }
  const total = data?.page.total ?? 0;
  const last = Math.max(1, Math.ceil(total / PAGE_SIZE));
  return (
    <>
      <Card className="overflow-x-auto" tabIndex={0} role="region" aria-label={caption}>
        <table className="w-full text-left text-sm" aria-busy={!data}>
          <caption className="sr-only">{caption}</caption>
          <thead className="border-b border-line-subtle text-[11px] uppercase tracking-[0.08em] text-fg-subtle">
            <tr>
              {cols.map((c) => (
                <th key={c.label} scope="col" className={cx('whitespace-nowrap px-5 py-3.5 font-semibold', c.right && 'text-right')}>
                  {c.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data && data.items.length === 0 ? (
              <tr>
                <td colSpan={cols.length} className="px-5 py-16 text-center text-fg-muted">
                  <Inbox aria-hidden="true" className="mx-auto mb-3 size-6 text-fg-subtle" />
                  {empty}
                </td>
              </tr>
            ) : null}
            {!data ? (
              <tr>
                <td colSpan={cols.length} className="px-5 py-16 text-center text-fg-muted">
                  Loading…
                </td>
              </tr>
            ) : null}
            {data?.items.map((r) => (
              <tr key={r.id} className="border-b border-line-subtle last:border-0 hover:bg-canvas">
                {cols.map((c) => (
                  <td key={c.label} className={cx('px-5 py-3', c.right && 'whitespace-nowrap text-right tabular-nums')}>
                    {c.cell(r)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      {total > PAGE_SIZE ? (
        <nav className="flex items-center justify-end gap-2 text-sm" aria-label="Pagination">
          <Button size="sm" variant="secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>
            <ChevronLeft aria-hidden="true" className="size-4" />
            Previous
          </Button>
          <Button size="sm" variant="secondary" disabled={page >= last} onClick={() => setPage(page + 1)}>
            Next
            <ChevronRight aria-hidden="true" className="size-4" />
          </Button>
        </nav>
      ) : null}
    </>
  );
}

function SearchBox({ label, placeholder, value, onChange }: { label: string; placeholder: string; value: string; onChange: (v: string) => void }) {
  return (
    <div className="relative w-full max-w-sm">
      <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-fg-subtle" />
      <input type="search" aria-label={label} placeholder={placeholder} value={value} onChange={(e) => onChange(e.target.value)} className={cx(CONTROL, 'w-full pl-10 placeholder:text-fg-subtle')} />
    </div>
  );
}

function Status({ value, label }: { value: string; label: string }) {
  return <span className={cx('whitespace-nowrap font-medium', STATUS_TONE[value])}>{label}</span>;
}

function Opener({ label, onOpen, children }: { label: string; onOpen: () => void; children: ReactNode }) {
  return (
    <button type="button" onClick={onOpen} aria-label={label} className="rounded font-medium tabular-nums text-fg underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
      {children}
    </button>
  );
}

function Rows({ rows }: { rows: [string, ReactNode][] }) {
  return (
    <dl className="grid grid-cols-[8rem_1fr] gap-x-4 gap-y-2 text-sm">
      {rows.map(([k, v]) => (
        <div key={k} className="contents">
          <dt className="text-fg-subtle">{k}</dt>
          <dd className="min-w-0 break-words text-fg">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

function ReasonForm({ action, onSubmit }: { action: string; onSubmit: (reason: string) => Promise<void> }) {
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  return (
    <div className="space-y-2 border-t border-line-subtle pt-4">
      <label className={LABEL}>
        Reason
        <textarea className={`${CONTROL} h-20 py-2`} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} />
      </label>
      {problem ? (
        <p role="alert" className="text-sm text-danger">
          {problem}
        </p>
      ) : null}
      <Button
        variant="secondary"
        disabled={busy}
        onClick={() => {
          if (!reason.trim()) {
            setProblem('Enter the reason.');
            return;
          }
          setBusy(true);
          onSubmit(reason.trim())
            .catch((e: unknown) => setProblem(e instanceof OnlineError ? e.message : 'Something went wrong.'))
            .finally(() => setBusy(false));
        }}
      >
        {action}
      </Button>
    </div>
  );
}

// ---------- FEE-02

function TakeRegistrationFee({ onDone }: { onDone: () => void }) {
  const { session } = useAuth();
  const api = useMemo(() => createOnlineApi(session), [session]);
  const [search, setSearch] = useState('');
  const query = useDebounced(search);
  const [options, setOptions] = useState<{ id: string; label: string }[]>([]);
  const [registrationId, setRegistrationId] = useState('');
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<string>('cash');
  const [reference, setReference] = useState('');
  const [paidOn, setPaidOn] = useState(todayInIndia());
  const [note, setNote] = useState('');
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const key = useRef(newKey());
  useEffect(() => {
    if (query.length < 2) return;
    api.registrations(query).then((r) => setOptions(r.map((x) => ({ id: x.id, label: `${x.applicationNumber} · ${[x.firstName, x.lastName].filter(Boolean).join(' ')}` })))).catch(() => setOptions([]));
  }, [api, query]);
  const submit = async () => {
    const paise = toHundredths(amount);
    const p = regPaymentProblem(registrationId, paise, method, reference);
    setProblem(p);
    if (p) return;
    setBusy(true);
    try {
      const r = await api.takeRegPayment(key.current, { registrationId, method, amount: paise, paidOn, reference: reference.trim() || null, note: note.trim() || null });
      key.current = newKey();
      toast.success(`Registration fee ${r.number} taken.`);
      onDone();
    } catch (e) {
      if (!(e instanceof OnlineError && e.kind === 'offline')) key.current = newKey();
      setProblem(e instanceof OnlineError ? e.message : 'Something went wrong.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="space-y-4">
      <label className={LABEL}>
        Find the registration
        <input type="search" className={CONTROL} placeholder="Application number or name" value={search} onChange={(e) => setSearch(e.target.value)} />
      </label>
      <label className={LABEL}>
        Registration
        <select className={CONTROL} value={registrationId} onChange={(e) => setRegistrationId(e.target.value)}>
          <option value="">{options.length ? 'Choose…' : 'Type at least 2 letters above'}</option>
          {options.map((o) => (
            <option key={o.id} value={o.id}>
              {o.label}
            </option>
          ))}
        </select>
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label className={LABEL}>
          Amount received (₹)
          <input className={CONTROL} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </label>
        <label className={LABEL}>
          Paid by
          <select className={CONTROL} value={method} onChange={(e) => setMethod(e.target.value)}>
            {REG_METHODS.map((m) => (
              <option key={m} value={m}>
                {METHOD_LABEL[m]}
              </option>
            ))}
          </select>
        </label>
        <label className={LABEL}>
          Date
          <input type="date" className={CONTROL} value={paidOn} max={todayInIndia()} onChange={(e) => setPaidOn(e.target.value)} />
        </label>
        <label className={LABEL}>
          Reference{method === 'cheque' || method === 'bank_transfer' ? ' (required)' : ''}
          <input className={CONTROL} maxLength={100} value={reference} onChange={(e) => setReference(e.target.value)} />
        </label>
      </div>
      <label className={LABEL}>
        Note
        <textarea className={`${CONTROL} h-16 py-2`} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
      </label>
      {problem ? (
        <p role="alert" className="text-sm text-danger">
          {problem}
        </p>
      ) : null}
      <Button disabled={busy} onClick={() => void submit()}>
        Take fee
      </Button>
    </div>
  );
}

/** FEE-02 Registration payments: application fees taken for admission registrations, cancelled with a reason. */
export function RegistrationPaymentsPage() {
  const { session } = useAuth();
  const api = useMemo(() => createOnlineApi(session), [session]);
  const { ready, can } = useCan();
  const [search, setSearch] = useState('');
  const query = useDebounced(search);
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [taking, setTaking] = useState(false);
  const [detail, setDetail] = useState<RegistrationPayment | null>(null);
  const load = useCallback(() => api.regPayments({ page, q: query, status }), [api, page, query, status]);
  const { data, error, reload } = useList(load);
  if (ready && !can('fee.registration_payments.view')) return null;
  return (
    <section className="space-y-4">
      <PageHeader
        title="Registration payments"
        description={data && data.page.total > 0 ? `${data.page.total} payments · ${formatPaise(data.totalAmount ?? 0)} paid` : 'Application fees taken for admission registrations.'}
        actions={can('fee.registration_payments.create') ? (
          <Button onClick={() => setTaking(true)}>
            <Plus aria-hidden="true" className="size-4" /> Take registration fee
          </Button>
        ) : undefined}
      />
      <div className="flex flex-wrap items-center gap-3">
        <SearchBox label="Search registration payments" placeholder="Receipt, application number or name" value={search} onChange={(v) => { setSearch(v); setPage(1); }} />
        <select aria-label="Status" className={CONTROL} value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
          <option value="">Paid and cancelled</option>
          <option value="paid">Paid</option>
          <option value="cancelled">Cancelled</option>
        </select>
      </div>
      <Table<RegistrationPayment>
        caption="Registration payments" data={data} error={error} reload={() => void reload()} page={page} setPage={setPage}
        empty={query || status ? 'Nothing matches.' : 'No registration fees taken yet.'}
        cols={[
          { label: 'Receipt', cell: (r) => <Opener label={`Open ${r.number}`} onOpen={() => setDetail(r)}>{r.number}</Opener> },
          { label: 'Application', cell: (r) => <><span className="font-medium text-fg">{r.applicantName}</span><span className="block text-xs text-fg-subtle">{r.applicationNumber} · {r.className}</span></> },
          { label: 'Method', cell: (r) => METHOD_LABEL[r.method] ?? r.method },
          { label: 'Paid on', cell: (r) => <span className="tabular-nums">{r.paidOn}</span> },
          { label: 'Amount', right: true, cell: (r) => <span className={r.status === 'cancelled' ? 'text-fg-subtle line-through' : 'font-medium text-fg'}>{formatPaise(r.amount)}</span> },
          { label: 'Status', cell: (r) => <Status value={r.status} label={r.status === 'paid' ? 'Paid' : 'Cancelled'} /> },
        ]}
      />
      {taking ? (
        <Sheet open onClose={() => setTaking(false)} title="Take registration fee">
          <TakeRegistrationFee onDone={() => { setTaking(false); void reload(); }} />
        </Sheet>
      ) : null}
      {detail ? (
        <Sheet open onClose={() => setDetail(null)} title={`Registration fee ${detail.number}`} description={`${detail.applicantName} · ${detail.applicationNumber}`}>
          <Rows rows={[['Amount', formatPaise(detail.amount)], ['Paid on', detail.paidOn], ['Paid by', `${METHOD_LABEL[detail.method] ?? detail.method}${detail.reference ? ` (${detail.reference})` : ''}`],
            ['Taken by', detail.collectedBy ?? '—'], ['Status', detail.status === 'paid' ? 'Paid' : `Cancelled: ${detail.cancelReason ?? ''}`]]} />
          {detail.status === 'paid' && can('fee.registration_payments.edit') ? (
            <ReasonForm action="Cancel payment" onSubmit={async (reason) => { await api.cancelRegPayment(detail.id, reason); toast.success('Payment cancelled.'); setDetail(null); void reload(); }} />
          ) : null}
        </Sheet>
      ) : null}
    </section>
  );
}

// ---------- FEE-06

/** FEE-06 Payment declarations: parents' word that they paid outside the counter, accepted (posting a receipt) or rejected. */
export function DeclarationsPage() {
  const { session } = useAuth();
  const api = useMemo(() => createOnlineApi(session), [session]);
  const { ready, can } = useCan();
  const [search, setSearch] = useState('');
  const query = useDebounced(search);
  const [status, setStatus] = useState('awaiting_review');
  const [page, setPage] = useState(1);
  const [detail, setDetail] = useState<Declaration | null>(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => api.declarations({ page, q: query, status }), [api, page, query, status]);
  const { data, error, reload } = useList(load);
  if (ready && !can('fee.payment_declarations.view')) return null;
  const decide = can('fee.payment_declarations.edit') && detail?.status === 'awaiting_review';
  return (
    <section className="space-y-4">
      <PageHeader title="Payment declarations" description="Parents who say they paid by bank transfer, UPI or cheque. Accepting or rejecting one sends it to another accountant; their approval posts the receipt or tells the parent why not." />
      <div className="flex flex-wrap items-center gap-3">
        <SearchBox label="Search declarations" placeholder="ACK number, reference or student" value={search} onChange={(v) => { setSearch(v); setPage(1); }} />
        <select aria-label="Status" className={CONTROL} value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
          <option value="awaiting_review">Waiting for review</option>
          <option value="awaiting_approval">Waiting for approval</option>
          <option value="accepted">Accepted</option>
          <option value="rejected">Rejected</option>
          <option value="">All</option>
        </select>
      </div>
      <Table<Declaration>
        caption="Payment declarations" data={data} error={error} reload={() => void reload()} page={page} setPage={setPage}
        empty={status === 'awaiting_review' && !query ? 'Nothing is waiting for review.' : 'Nothing matches.'}
        cols={[
          { label: 'Acknowledgement', cell: (r) => <Opener label={`Open ${r.ackNo}`} onOpen={() => setDetail(r)}>{r.ackNo}</Opener> },
          { label: 'Student', cell: (r) => <><span className="font-medium text-fg">{r.studentName}</span><span className="block text-xs text-fg-subtle">{r.registrationCode} · {r.scheduleName}</span></> },
          { label: 'Paid by', cell: (r) => <>{METHOD_LABEL[r.method] ?? r.method}<span className="block text-xs text-fg-subtle">{r.reference}</span></> },
          { label: 'Paid on', cell: (r) => <span className="tabular-nums">{r.paidOn}</span> },
          { label: 'Amount', right: true, cell: (r) => formatPaise(r.amount) },
          { label: 'Status', cell: (r) => <Status value={r.status} label={DECLARATION_STATUS[r.status]} /> },
        ]}
      />
      {detail ? (
        <Sheet open onClose={() => setDetail(null)} title={`Declaration ${detail.ackNo}`} description={`${detail.studentName} (${detail.registrationCode}) · ${detail.scheduleName}`}>
          <Rows rows={[['Amount', formatPaise(detail.amount)], ['Paid on', detail.paidOn], ['Paid by', `${METHOD_LABEL[detail.method] ?? detail.method} (${detail.reference})`],
            ['Declared by', detail.declaredBy ?? '—'], ['Note', detail.note ?? '—'], ['Status', DECLARATION_STATUS[detail.status]],
            ...(detail.sentBy ? [['Sent for approval by', detail.sentBy] as [string, ReactNode]] : []),
            ...(detail.proposed ? [['Proposed', detail.proposed === 'reject' ? `Reject: ${detail.proposedReason ?? ''}` : 'Accept and post the receipt'] as [string, ReactNode]] : []), ...(detail.decidedBy ? [[detail.status === 'rejected' ? 'Rejected by' : 'Approved by', detail.decidedBy] as [string, ReactNode]] : []),
            ...(detail.receiptNumber ? [['Receipt', detail.receiptNumber] as [string, ReactNode]] : []), ...(detail.decisionNote ? [['Reason', detail.decisionNote] as [string, ReactNode]] : [])]} />
          {decide ? (
            <>
              <p className="text-sm text-fg-muted">Check the money reached the school's account. Another accountant then approves your decision in Approvals.</p>
              <Button
                disabled={busy}
                onClick={() => {
                  setBusy(true);
                  api.accept(detail.id)
                    .then(() => { toast.success('Sent for approval. The receipt is posted when another accountant approves it.'); setDetail(null); void reload(); })
                    .catch((e: unknown) => toast.error(e instanceof OnlineError ? e.message : 'Could not send it for approval.'))
                    .finally(() => setBusy(false));
                }}
              >
                Accept and send for approval
              </Button>
              <ReasonForm action="Reject" onSubmit={async (reason) => { await api.reject(detail.id, reason); toast.success('Sent for approval. The parent is told why once another accountant approves.'); setDetail(null); void reload(); }} />
            </>
          ) : null}
        </Sheet>
      ) : null}
    </section>
  );
}

// ---------- FEE-04

/** FEE-04 Online payments: payments parents started through the gateway; look one up and ask the gateway again. */
export function GatewayPage() {
  const { session } = useAuth();
  const api = useMemo(() => createOnlineApi(session), [session]);
  const { ready, can } = useCan();
  const [search, setSearch] = useState('');
  const query = useDebounced(search);
  const [status, setStatus] = useState('');
  const [needsReview, setNeedsReview] = useState(false);
  const [page, setPage] = useState(1);
  const [detail, setDetail] = useState<GatewayPayment | null>(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => api.gateway({ page, q: query, status, needsReview }), [api, page, query, status, needsReview]);
  const { data, error, reload } = useList(load);
  if (ready && !can('fee.payment_gateway_status.view')) return null;
  const act = (p: Promise<GatewayPayment>) => {
    setBusy(true);
    p.then((g) => { setDetail(g); void reload(); toast.success(`Gateway says ${GATEWAY_STATUS[g.status].toLowerCase()}.`); })
      .catch((e: unknown) => toast.error(e instanceof OnlineError ? e.message : 'Could not reach the gateway.'))
      .finally(() => setBusy(false));
  };
  const canEdit = can('fee.payment_gateway_status.edit');
  return (
    <section className="space-y-4">
      <PageHeader title="Online payments" description="Payments parents made through the payment gateway. Once the gateway says paid, a receipt is posted." />
      <div className="flex flex-wrap items-center gap-3">
        <SearchBox label="Search online payments" placeholder="GW- reference or student" value={search} onChange={(v) => { setSearch(v); setPage(1); }} />
        <select aria-label="Status" className={CONTROL} value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
          <option value="">Every status</option>
          <option value="pending">Pending</option>
          <option value="paid">Paid</option>
          <option value="failed">Failed</option>
        </select>
        <label className="flex items-center gap-2 text-sm text-fg">
          <input type="checkbox" checked={needsReview} onChange={(e) => { setNeedsReview(e.target.checked); setPage(1); }} />
          Paid but no receipt
        </label>
      </div>
      <Table<GatewayPayment>
        caption="Online payments" data={data} error={error} reload={() => void reload()} page={page} setPage={setPage}
        empty={query || status || needsReview ? 'Nothing matches.' : 'No online payments yet.'}
        cols={[
          { label: 'Reference', cell: (r) => <Opener label={`Open ${r.ref}`} onOpen={() => setDetail(r)}>{r.ref}</Opener> },
          { label: 'Student', cell: (r) => <><span className="font-medium text-fg">{r.studentName}</span><span className="block text-xs text-fg-subtle">{r.registrationCode} · {r.scheduleName}</span></> },
          { label: 'Started', cell: (r) => <span className="tabular-nums">{r.createdAt.slice(0, 10)}</span> },
          { label: 'Amount', right: true, cell: (r) => formatPaise(r.amount) },
          { label: 'Status', cell: (r) => <><Status value={r.status} label={GATEWAY_STATUS[r.status]} />{r.reviewNote ? <span className="block text-xs text-danger">Needs review</span> : null}</> },
          { label: 'Receipt', cell: (r) => r.receiptNumber ?? '—' },
        ]}
      />
      {detail ? (
        <Sheet open onClose={() => setDetail(null)} title={detail.ref} description={`${detail.studentName} (${detail.registrationCode}) · ${detail.scheduleName}`}>
          <Rows rows={[['Amount', formatPaise(detail.amount)], ['Gateway', detail.provider], ['Status', GATEWAY_STATUS[detail.status]], ['Started by', detail.initiatedBy ?? '—'],
            ['Last checked', detail.checkedAt ? detail.checkedAt.replace('T', ' ').slice(0, 16) : 'Never'], ['Receipt', detail.receiptNumber ?? '—'],
            ...(detail.failureReason ? [['Why it failed', detail.failureReason] as [string, ReactNode]] : []), ...(detail.reviewNote ? [['Needs review', detail.reviewNote] as [string, ReactNode]] : [])]} />
          {canEdit && !detail.receiptNumber ? (
            <div className="flex flex-wrap gap-2 border-t border-line-subtle pt-4">
              <Button disabled={busy} onClick={() => act(api.check(detail.id))}>
                <RefreshCw aria-hidden="true" className="size-4" /> Check again
              </Button>
              {detail.provider === 'sandbox' && detail.status !== 'paid' ? (
                <>
                  <Button variant="secondary" disabled={busy} onClick={() => act(api.settle(detail.id, 'paid'))}>
                    Sandbox: mark paid
                  </Button>
                  <Button variant="secondary" disabled={busy} onClick={() => act(api.settle(detail.id, 'failed'))}>
                    Sandbox: mark failed
                  </Button>
                </>
              ) : null}
            </div>
          ) : null}
        </Sheet>
      ) : null}
    </section>
  );
}
