import { useCallback, useId, useMemo, useState, type FormEvent } from 'react';
import { CalendarOff, CalendarPlus, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { Button, Card, ConfirmDialog, Input, PageHeader, Sheet, cx } from '../../design-system';
import { useAuth } from '../../shell/AuthProvider';
import { formatRange, todayIso } from './calendar';
import { useAudience } from './ChildProvider';
import { LEAVE_STATUS, LeaveError, MAX_DAYS_BACK, MAX_REASON, canWithdraw, createLeaveApi, earliestFirstDay, leaveProblems, type LeaveApi, type LeaveProblems, type LeaveRequest } from './leave';
import type { MyChild } from './myChild';
import { ErrorBox, Loading, Notice, Pill, TurnedOff, WithChild, useRemote } from './parts';

/** First day, last day and reason. Field errors (ours or the server's 400) sit on their fields; a 409 above the button. */
function LeaveForm({ api, child, onDone }: { api: LeaveApi; child: MyChild; onDone: (r: LeaveRequest) => void }) {
  const today = todayIso();
  const [first, setFirst] = useState(today);
  const [last, setLast] = useState(today);
  const [reason, setReason] = useState('');
  const [problems, setProblems] = useState<LeaveProblems>({});
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const ids = { reason: useId(), message: useId() };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const p = leaveProblems({ firstDayAway: first, lastDayAway: last, reason }, today);
    setProblems(p);
    setMessage('');
    if (Object.keys(p).length > 0) return;
    setBusy(true);
    try {
      onDone(await api.create({ studentId: child.studentId, firstDayAway: first, lastDayAway: last, reason: reason.trim() }));
    } catch (err) {
      const fields = err instanceof LeaveError ? err.fields : {};
      setProblems(fields);
      setMessage(Object.keys(fields).length > 0 ? '' : err instanceof Error ? err.message : 'Something went wrong. Please try again.');
      setBusy(false);
    }
  };

  return (
    <form className="space-y-4" onSubmit={(e) => void submit(e)} noValidate aria-describedby={message ? ids.message : undefined}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Input label="First day away" type="date" min={earliestFirstDay(today)} value={first} error={problems.firstDayAway} onChange={(e) => setFirst(e.target.value)} />
        <Input label="Last day away" type="date" min={first || undefined} value={last} error={problems.lastDayAway} onChange={(e) => setLast(e.target.value)} />
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor={ids.reason} className="text-sm font-medium text-fg">
          Reason
        </label>
        <textarea
          id={ids.reason}
          maxLength={MAX_REASON}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          aria-invalid={problems.reason ? true : undefined}
          aria-describedby={`${ids.reason}-${problems.reason ? 'error' : 'hint'}`}
          className={cx(
            'h-28 w-full rounded-md border bg-surface px-3 py-2 text-md text-fg shadow-soft hover:border-line-strong focus-visible:border-accent focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent-subtle',
            problems.reason ? 'border-danger' : 'border-line',
          )}
        />
        {problems.reason ? (
          <p id={`${ids.reason}-error`} className="text-sm text-danger">
            {problems.reason}
          </p>
        ) : (
          <p id={`${ids.reason}-hint`} className="text-sm text-fg-muted">
            The class teacher and the school office read this.
          </p>
        )}
      </div>
      {message ? (
        <p id={ids.message} role="alert" className="rounded-md border border-danger-line bg-danger-bg px-3 py-2 text-sm text-danger">
          {message}
        </p>
      ) : null}
      <Button type="submit" loading={busy} className="w-full">
        Send to the school
      </Button>
    </form>
  );
}

function RequestRow({ r, onWithdraw }: { r: LeaveRequest; onWithdraw: (r: LeaveRequest) => void }) {
  const status = LEAVE_STATUS[r.status];
  const note = r.decisionNote?.trim();
  return (
    <li className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2 py-4">
      <span className="min-w-0 flex-1 space-y-1">
        <span className="block font-medium text-fg">{formatRange(r.firstDayAway, r.lastDayAway)}</span>
        <span className="block text-fg [overflow-wrap:anywhere]">{r.reason}</span>
        <span className="block text-sm text-fg-muted">{r.code}</span>
        {note ? (
          <span className="block text-sm text-fg [overflow-wrap:anywhere]">
            <span className="font-medium text-fg-muted">School&apos;s note: </span>
            {note}
          </span>
        ) : null}
      </span>
      <span className="flex items-center gap-3">
        <Pill tone={status.tone}>{status.label}</Pill>
        {canWithdraw(r) ? (
          <Button size="sm" variant="danger" aria-label={`Withdraw ${r.code}`} onClick={() => onWithdraw(r)}>
            Withdraw
          </Button>
        ) : null}
      </span>
    </li>
  );
}

function Leave({ child, self }: { child: MyChild; self: boolean }) {
  const { session } = useAuth();
  const api = useMemo(() => createLeaveApi(session), [session]);
  const fetcher = useCallback(() => api.list(child.studentId), [api, child.studentId]);
  const [state, retry] = useRemote(fetcher);
  const [asking, setAsking] = useState(false);
  const [withdrawing, setWithdrawing] = useState<LeaveRequest | null>(null);
  const [busy, setBusy] = useState(false);
  const [announce, setAnnounce] = useState('');
  const rows = state.phase === 'ready' ? state.data.filter((r) => r.studentId === child.studentId) : [];

  const tell = (message: string) => {
    setAnnounce(message);
    toast.success(message);
    retry();
  };
  const withdraw = async (r: LeaveRequest) => {
    setBusy(true);
    try {
      await api.withdraw(r.id);
      tell(`${r.code} withdrawn.`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'It could not be withdrawn. Please try again.');
      if (e instanceof LeaveError && e.code === 'not_pending') retry();
    } finally {
      setBusy(false);
      setWithdrawing(null);
    }
  };

  if (state.phase === 'off') return <TurnedOff what="Leave requests" />;
  if (state.phase === 'missing')
    return (
      <Notice icon={CalendarOff} title="Leave requests are not available.">
        Your school has not made leave requests available here. Ask the school office if you need them.
      </Notice>
    );

  const ask = (
    <Button onClick={() => setAsking(true)}>
      <Plus aria-hidden="true" className="size-4" /> Ask for leave
    </Button>
  );
  const whose = self ? 'you' : child.name;
  return (
    <>
      <p role="status" className="sr-only">
        {announce}
      </p>
      {state.phase === 'loading' ? <Loading label="Loading leave requests…" /> : null}
      {state.phase === 'error' ? <ErrorBox message="We could not load leave requests." onRetry={retry} /> : null}
      {state.phase === 'ready' && rows.length === 0 ? (
        <Notice icon={CalendarPlus} title="No leave asked for yet." action={ask}>
          Ask the school to excuse days {self ? 'you are' : `${child.name} is`} away, up to {MAX_DAYS_BACK} days back or any day ahead.
        </Notice>
      ) : null}
      {rows.length > 0 ? (
        <Card className="p-6" role="region" aria-labelledby="leave-list">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 id="leave-list" className="font-display text-lg font-semibold text-fg">Requests</h2>
              <p className="text-sm text-fg-muted">Newest first. The school approves or declines each one.</p>
            </div>
            {ask}
          </div>
          <ul className="mt-2 divide-y divide-line-subtle">
            {rows.map((r) => (
              <RequestRow key={r.id} r={r} onWithdraw={setWithdrawing} />
            ))}
          </ul>
        </Card>
      ) : null}
      <Sheet open={asking} onClose={() => setAsking(false)} title="Ask for leave" description={`Days ${whose} will be away from school. Attendance marks stay as the teacher records them.`}>
        {asking ? (
          <LeaveForm
            api={api}
            child={child}
            onDone={(r) => {
              setAsking(false);
              tell(`Sent as ${r.code}. The school will tell you what it decides.`);
            }}
          />
        ) : null}
      </Sheet>
      {withdrawing ? (
        <ConfirmDialog open title={`Withdraw ${withdrawing.code}?`} onClose={() => setWithdrawing(null)}>
          <p className="text-sm text-fg-muted">The school stops considering {formatRange(withdrawing.firstDayAway, withdrawing.lastDayAway)}. You can ask again later.</p>
          <div className="mt-5 flex gap-2">
            <Button variant="destructive" loading={busy} onClick={() => void withdraw(withdrawing)}>
              Withdraw
            </Button>
            <Button variant="secondary" onClick={() => setWithdrawing(null)}>
              Keep it
            </Button>
          </div>
        </ConfirmDialog>
      ) : null}
    </>
  );
}

/** SLF-08: ask the school to excuse the selected child (or a student themself) for some days, and see the answers. */
export function MyChildLeavePage() {
  const self = useAudience() === 'student';
  return (
    <section className="space-y-6">
      <PageHeader
        eyebrow={self ? 'Me' : 'My child'}
        title={self ? 'My leave' : 'Leave'}
        description="Ask the school to excuse days away, and see what it decided."
      />
      <WithChild>{(child) => <Leave key={child.studentId} child={child} self={self} />}</WithChild>
    </section>
  );
}
