import { useCallback, useId, useMemo, useRef, useState, type FormEvent } from 'react';
import { CircleCheck, CreditCard, Download, FileCheck, ReceiptIndianRupee, UsersRound, WalletMinimal } from 'lucide-react';
import { toast } from 'sonner';
import { Button, Card, Input, PageHeader, Sheet, cx } from '../../design-system';
import { useAuth } from '../../shell/AuthProvider';
import { formatPaise } from '../fee/money';
import { saveBlob } from '../onboarding/format';
import { formatDate } from './calendar';
import { useAudience } from './ChildProvider';
import type { MyChild } from './myChild';
import {
  DECLARE_METHODS, MyFeesError, browser, checkoutTarget, createMyFeesApi, declareProblem, historyFor, isOverdue, keyAfter, newKey, payProblem, sortDues, toPaise, todayInIndia, totals,
  type DeclareMethod, type HistoryRow, type MyFeeDue, type MyFeesApi, type Tone,
} from './myFees';
import { ErrorBox, Loading, Notice, TurnedOff, WithChild, useRemote } from './parts';

const TONE: Record<Tone, string> = {
  success: 'border-success-line bg-success-bg text-success',
  warning: 'border-warning-line bg-warning-bg text-warning',
  danger: 'border-danger-line bg-danger-bg text-danger',
  info: 'border-info-line bg-info-bg text-info',
  neutral: 'border-line bg-subtle text-fg-muted',
};

const CONTROL =
  'h-10 w-full rounded-md border border-line bg-surface px-3 text-md text-fg shadow-soft hover:border-line-strong focus-visible:border-accent focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent-subtle';

function Pill({ tone, children }: { tone: Tone; children: string }) {
  return <span className={cx('inline-block whitespace-nowrap rounded-full border px-2.5 py-0.5 text-sm font-medium', TONE[tone])}>{children}</span>;
}

type Action = { mode: 'pay' | 'declare'; due: MyFeeDue };

function rupees(paise: number): string {
  return String(paise / 100);
}

/** Pay online, or tell the school about a payment made by bank transfer, UPI or cheque. Opens in a Sheet. */
function PayForm({ api, child, action, onDone }: { api: MyFeesApi; child: MyChild; action: Action; onDone: (message: string) => void }) {
  const { mode, due } = action;
  const today = todayInIndia();
  const [amount, setAmount] = useState(rupees(due.totalDue));
  const [method, setMethod] = useState<DeclareMethod>('bank_transfer');
  const [paidOn, setPaidOn] = useState(today);
  const [reference, setReference] = useState('');
  const [note, setNote] = useState('');
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  // one key per attempt: kept after a lost connection so a retry starts one payment, not two
  const key = useRef(newKey());
  const ids = { method: useId(), note: useId(), problem: useId() };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const paise = toPaise(amount);
    const p = mode === 'pay' ? payProblem(paise, due.totalDue) : declareProblem(paise, due.totalDue, paidOn, reference, today);
    setProblem(p);
    if (p) return;
    setBusy(true);
    try {
      if (mode === 'pay') {
        const payment = await api.pay(key.current, { studentId: child.studentId, scheduleId: due.scheduleId, amount: paise });
        key.current = keyAfter('answered', key.current);
        const target = checkoutTarget(payment.checkoutUrl);
        if (target) {
          toast.success(`Payment ${payment.ref} started. Taking you to the payment page.`);
          browser.open(target);
          return;
        }
        onDone(`Payment ${payment.ref} started. The school checks it and sends the receipt.`);
      } else {
        const d = await api.declare({ studentId: child.studentId, scheduleId: due.scheduleId, amount: paise, paidOn, method, reference: reference.trim(), note: note.trim() || null });
        onDone(`Sent as ${d.ackNo}. The school will check it and tell you.`);
      }
    } catch (err) {
      if (mode === 'pay') key.current = keyAfter(err instanceof MyFeesError && err.status === 0 ? 'offline' : 'answered', key.current);
      setProblem(err instanceof MyFeesError ? err.message : 'Something went wrong. Please try again.');
      setBusy(false);
    }
  };

  return (
    <form className="space-y-4" onSubmit={(e) => void submit(e)} noValidate aria-describedby={problem ? ids.problem : undefined}>
      <Input label="Amount in rupees" hint={`Up to ${formatPaise(due.totalDue)}.`} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
      {mode === 'declare' ? (
        <>
          <div className="flex flex-col gap-1.5">
            <label htmlFor={ids.method} className="text-sm font-medium text-fg">
              Paid by
            </label>
            <select id={ids.method} className={CONTROL} value={method} onChange={(e) => setMethod(e.target.value as DeclareMethod)}>
              {DECLARE_METHODS.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>
          <Input label="Day you paid" type="date" max={today} value={paidOn} onChange={(e) => setPaidOn(e.target.value)} />
          <Input label={method === 'cheque' ? 'Cheque number' : 'Transaction id'} maxLength={100} value={reference} onChange={(e) => setReference(e.target.value)} />
          <div className="flex flex-col gap-1.5">
            <label htmlFor={ids.note} className="text-sm font-medium text-fg">
              Note for the school (optional)
            </label>
            <textarea id={ids.note} className={cx(CONTROL, 'h-20 py-2')} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
          </div>
        </>
      ) : (
        <p className="text-sm text-fg-muted">You will be taken to the payment page to finish. The school sends the receipt once the payment is confirmed.</p>
      )}
      {problem ? (
        <p id={ids.problem} role="alert" className="rounded-md border border-danger-line bg-danger-bg px-3 py-2 text-sm text-danger">
          {problem}
        </p>
      ) : null}
      <Button type="submit" loading={busy} className="w-full">
        {mode === 'pay' ? 'Continue to payment' : 'Send to the school'}
      </Button>
    </form>
  );
}

function DueRow({ due, today, onAction }: { due: MyFeeDue; today: string; onAction: (a: Action) => void }) {
  const overdue = isOverdue(due, today);
  const owed = due.totalDue > 0;
  return (
    <li className={cx('relative flex flex-wrap items-center justify-between gap-x-6 gap-y-3 py-4 pl-4 pr-1', overdue && 'bg-danger-bg/40')}>
      <span aria-hidden="true" className={cx('absolute inset-y-3 left-0 w-1 rounded-full', overdue ? 'bg-danger' : owed ? 'bg-line' : 'bg-success')} />
      <span className="min-w-0 flex-1 basis-56">
        <span className="flex flex-wrap items-center gap-2">
          <span className="font-medium text-fg">{due.scheduleName}</span>
          {overdue ? <Pill tone="danger">Overdue</Pill> : owed ? null : <Pill tone="success">Paid up</Pill>}
        </span>
        <span className={cx('block text-sm', overdue ? 'text-danger' : 'text-fg-muted')}>
          {overdue ? `Was due on ${formatDate(due.dueDate)}` : `Due on ${formatDate(due.dueDate)}`}, {due.yearName}
        </span>
      </span>
      <span className="font-display text-xl font-semibold tabular-nums text-fg">{formatPaise(due.totalDue)}</span>
      {owed ? (
        <span className="flex w-full flex-wrap gap-2 sm:w-auto">
          <Button aria-label={`Pay online: ${due.scheduleName}`} onClick={() => onAction({ mode: 'pay', due })} className="flex-1 sm:flex-none">
            <CreditCard aria-hidden="true" className="size-4" /> Pay online
          </Button>
          <Button variant="secondary" aria-label={`I already paid: ${due.scheduleName}`} onClick={() => onAction({ mode: 'declare', due })} className="flex-1 sm:flex-none">
            I already paid
          </Button>
        </span>
      ) : null}
    </li>
  );
}

function Dues({ child, dues, onAction }: { child: MyChild; dues: MyFeeDue[]; onAction: (a: Action) => void }) {
  const today = todayInIndia();
  const sorted = useMemo(() => sortDues(dues, today), [dues, today]);
  const t = totals(dues, today);
  return (
    <Card className="p-6" role="region" aria-labelledby="fees-owed">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-line-subtle pb-5">
        <div>
          <h2 id="fees-owed" className="font-display text-xl font-semibold text-fg">
            What is owed
          </h2>
          <p className="text-sm text-fg-muted">For {child.name}, today, late fees included.</p>
        </div>
        <dl className="grid w-full grid-cols-2 gap-4 sm:flex sm:w-auto sm:gap-6 sm:text-right">
          <div>
            <dt className="text-sm text-fg-muted">Owed today</dt>
            <dd className="font-display text-2xl font-semibold tabular-nums text-fg sm:text-3xl">{formatPaise(t.owed)}</dd>
          </div>
          {t.overdue > 0 ? (
            <div>
              <dt className="text-sm text-danger">Overdue</dt>
              <dd className="font-display text-2xl font-semibold tabular-nums text-danger sm:text-3xl">{formatPaise(t.overdue)}</dd>
            </div>
          ) : null}
        </dl>
      </div>
      {t.overdueCount > 0 ? (
        <p className="mt-4 text-sm text-fg">
          {t.overdueCount === 1 ? 'One fee is' : `${t.overdueCount} fees are`} past the due date. Late fees may grow until it is paid.
        </p>
      ) : null}
      {sorted.length === 0 ? (
        <div className="py-10 text-center">
          <CircleCheck aria-hidden="true" className="mx-auto size-6 text-success" />
          <p className="mt-3 font-display text-lg font-semibold text-fg">Nothing is owed for {child.name}.</p>
          <p className="mt-1 text-sm text-fg-muted">When the school adds a fee, it appears here.</p>
        </div>
      ) : (
        <ul className="divide-y divide-line-subtle">
          {sorted.map((d) => (
            <DueRow key={d.scheduleId} due={d} today={today} onAction={onAction} />
          ))}
        </ul>
      )}
    </Card>
  );
}

function HistoryItem({ row, busy, onReceipt }: { row: HistoryRow; busy: boolean; onReceipt: (row: HistoryRow) => void }) {
  const Icon = row.kind === 'payment' ? CreditCard : FileCheck;
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 py-4">
      <span className="flex min-w-0 flex-1 basis-60 items-start gap-3">
        <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-md bg-subtle text-fg-muted">
          <Icon aria-hidden="true" className="size-4" />
        </span>
        <span className="min-w-0">
          <span className="block font-medium text-fg">
            {row.kind === 'payment' ? 'Paid online' : 'Told the school'}: {row.scheduleName}
          </span>
          <span className="block text-sm text-fg-muted">
            {row.code}, {formatDate(row.on)}
            {row.receiptNumber ? `, receipt ${row.receiptNumber}` : ''}
          </span>
          {row.note ? <span className="block text-sm text-fg [overflow-wrap:anywhere]">{row.note}</span> : null}
        </span>
      </span>
      <span className="flex flex-wrap items-center gap-3">
        <span className="font-display text-lg font-semibold tabular-nums text-fg">{formatPaise(row.amount)}</span>
        <Pill tone={row.status.tone}>{row.status.label}</Pill>
        {row.receiptId ? (
          <Button variant="secondary" loading={busy} aria-label={`Receipt ${row.receiptNumber ?? ''}`.trim()} onClick={() => onReceipt(row)}>
            {busy ? null : <Download aria-hidden="true" className="size-4" />} Receipt
          </Button>
        ) : null}
      </span>
    </li>
  );
}

function History({ api, child, rows }: { api: MyFeesApi; child: MyChild; rows: HistoryRow[] }) {
  const [busy, setBusy] = useState<string | null>(null);
  const download = async (row: HistoryRow) => {
    if (!row.receiptId) return;
    setBusy(row.key);
    try {
      const { blob, fileName } = await api.receiptPdf(row.receiptId, row.receiptNumber);
      saveBlob(blob, fileName);
      toast.success(row.receiptNumber ? `Receipt ${row.receiptNumber} downloaded.` : 'Receipt downloaded.');
    } catch (e) {
      toast.error(e instanceof MyFeesError ? e.message : 'The receipt could not be downloaded. Please try again.');
    } finally {
      setBusy(null);
    }
  };
  return (
    <Card className="p-6" role="region" aria-labelledby="fees-history">
      <h2 id="fees-history" className="font-display text-xl font-semibold text-fg">
        Payments and receipts
      </h2>
      <p className="text-sm text-fg-muted">Online payments and payments you told the school about, for {child.name}.</p>
      {rows.length === 0 ? (
        <div className="py-10 text-center">
          <ReceiptIndianRupee aria-hidden="true" className="mx-auto size-6 text-fg-muted" />
          <p className="mt-3 font-display text-lg font-semibold text-fg">No payments yet.</p>
          <p className="mx-auto mt-1 max-w-md text-sm text-fg-muted">When you pay online or tell the school about a payment, it appears here with its receipt.</p>
        </div>
      ) : (
        <ul className="mt-2 divide-y divide-line-subtle">
          {rows.map((r) => (
            <HistoryItem key={r.key} row={r} busy={busy === r.key} onReceipt={(row) => void download(row)} />
          ))}
        </ul>
      )}
    </Card>
  );
}

function Fees({ child }: { child: MyChild }) {
  const { session } = useAuth();
  const api = useMemo(() => createMyFeesApi(session), [session]);
  const duesFetcher = useCallback(() => api.dues(child.studentId), [api, child.studentId]);
  const historyFetcher = useCallback(() => Promise.all([api.payments(), api.declarations()]), [api]);
  const [dues, retryDues] = useRemote(duesFetcher);
  const [history, retryHistory] = useRemote(historyFetcher);
  const [action, setAction] = useState<Action | null>(null);
  const [announce, setAnnounce] = useState('');
  const rows = useMemo(() => (history.phase === 'ready' ? historyFor(child.studentId, history.data[0], history.data[1]) : []), [history, child.studentId]);

  // a 403 from any fee read: the school has not turned parent fees on; shown instead of the page, with no retry
  if (dues.phase === 'off' || history.phase === 'off') return <TurnedOff what="Fees" />;

  const done = (message: string) => {
    setAction(null);
    setAnnounce(message);
    toast.success(message);
    retryDues();
    retryHistory();
  };

  return (
    <div className="space-y-6">
      <p role="status" className="sr-only">
        {announce}
      </p>
      {dues.phase === 'loading' ? <Loading label="Loading what is owed…" /> : null}
      {dues.phase === 'error' ? <ErrorBox message="We could not load what is owed." onRetry={retryDues} /> : null}
      {dues.phase === 'missing' ? (
        <Notice icon={WalletMinimal} title="Fees are not available.">
          Your school has not made fees available here for {child.name}. Ask the school office if you need them.
        </Notice>
      ) : null}
      {dues.phase === 'ready' ? <Dues child={child} dues={dues.data} onAction={setAction} /> : null}
      {history.phase === 'loading' ? <Loading label="Loading payments…" /> : null}
      {history.phase === 'error' ? <ErrorBox message="We could not load your payments." onRetry={retryHistory} /> : null}
      {history.phase === 'ready' ? <History api={api} child={child} rows={rows} /> : null}
      <Sheet
        open={action !== null}
        onClose={() => setAction(null)}
        title={action?.mode === 'declare' ? 'Tell the school you paid' : 'Pay online'}
        description={action ? `${action.due.scheduleName} for ${child.name}. ${formatPaise(action.due.totalDue)} is owed.` : undefined}
      >
        {action ? <PayForm key={`${action.mode}-${action.due.scheduleId}`} api={api} child={child} action={action} onDone={done} /> : null}
      </Sheet>
    </div>
  );
}

/** SLF-07: what the selected child owes, paying online or telling the school about a payment, and the receipts. */
export function MyFeesPage() {
  const student = useAudience() === 'student';
  return (
    <section className="space-y-6">
      <PageHeader eyebrow="My child" title="Fees" description="What is owed, paying online, and the receipts for what you have paid." />
      {student ? (
        <Notice icon={UsersRound} title="Fees are with your parents.">
          Your parents see and pay your fees in their own account.
        </Notice>
      ) : (
        <WithChild>{(child) => <Fees key={child.studentId} child={child} />}</WithChild>
      )}
    </section>
  );
}
