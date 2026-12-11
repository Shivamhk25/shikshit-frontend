import { useCallback, useMemo, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Bell, CalendarCheck, CalendarDays, CalendarOff, Sun, Wallet } from 'lucide-react';
import { Button, Card, buttonVariants, cx } from '../../design-system';
import { useAuth } from '../../shell/AuthProvider';
import { formatPaise } from '../fee/money';
import { openNotifications, relativeTime } from '../notifications/logic';
import { formatDate } from './calendar';
import { useMyChildren } from './ChildProvider';
import { MY_CHILD_ATTENDANCE_PATH, MY_CHILD_FEES_PATH, type MyChild } from './myChild';
import { ErrorBox, Loading, Notice, Pill, TurnedOff, useRemote } from './parts';
import { allCardsOff, createTodayApi, feeHeadline, unreadLine, whenLabel, type MyToday } from './today';

const LINK = cx(buttonVariants({ variant: 'secondary', size: 'md' }), 'w-full sm:w-auto');

function TodayCard({ icon: Icon, title, children, action }: { icon: typeof Sun; title: string; children: ReactNode; action?: ReactNode }) {
  const id = `today-${title.toLowerCase().replace(/[^a-z]+/g, '-')}`;
  return (
    <Card className="flex flex-col gap-4 p-6" role="region" aria-labelledby={id}>
      <div className="flex items-center gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-accent-subtle text-accent-fg">
          <Icon aria-hidden="true" className="size-4" />
        </span>
        <h3 id={id} className="font-display text-lg font-semibold text-fg">
          {title}
        </h3>
      </div>
      <div className="flex-1 space-y-2">{children}</div>
      {action ? <div>{action}</div> : null}
    </Card>
  );
}

function AttendanceCard({ a }: { a: NonNullable<MyToday['attendance']> }) {
  const note = a.note?.trim();
  return (
    <TodayCard icon={CalendarCheck} title="Attendance today" action={<Link to={MY_CHILD_ATTENDANCE_PATH} className={LINK}>See the month</Link>}>
      <Pill tone={a.tone}>{a.label}</Pill>
      {a.status === 'not_marked' ? <p className="text-sm text-fg-muted">The class teacher has not marked today yet.</p> : null}
      {note ? (
        <p className="text-sm text-fg [overflow-wrap:anywhere]">
          <span className="font-medium text-fg-muted">Note from school: </span>
          {note}
        </p>
      ) : null}
    </TodayCard>
  );
}

function FeesCard({ f }: { f: NonNullable<MyToday['fees']> }) {
  const head = feeHeadline(f);
  const next = f.nextDue && f.nextDue.amount > 0 ? f.nextDue : null;
  const big = (amount: number, danger = false) => <span className={cx('block font-display text-2xl font-semibold tabular-nums', danger ? 'text-danger' : 'text-fg')}>{formatPaise(amount)}</span>;
  return (
    <TodayCard icon={Wallet} title="Fees" action={<Link to={MY_CHILD_FEES_PATH} className={LINK}>Go to fees</Link>}>
      {head === 'overdue' ? (
        <p>
          {big(f.overdueTotal, true)}
          <span className="text-sm text-danger">is overdue.</span>
        </p>
      ) : null}
      {head === 'next' && next ? (
        <p>
          {big(next.amount)}
          <span className="text-sm text-fg-muted">
            {next.scheduleName}, due on {formatDate(next.dueOn)}.
          </span>
        </p>
      ) : null}
      {head === 'overdue' && next ? (
        <p className="text-sm text-fg-muted">
          Next: {formatPaise(next.amount)} for {next.scheduleName}, due on {formatDate(next.dueOn)}.
        </p>
      ) : null}
      {head === 'clear' ? <p className="text-fg">Nothing is owed right now.</p> : null}
    </TodayCard>
  );
}

function NoticesCard({ n }: { n: NonNullable<MyToday['notices']> }) {
  return (
    <TodayCard
      icon={Bell}
      title="Notices"
      action={
        <Button variant="secondary" className="w-full sm:w-auto" onClick={openNotifications}>
          See all notices
        </Button>
      }
    >
      <p className={cx('text-sm', n.unread > 0 ? 'font-medium text-fg' : 'text-fg-muted')}>{unreadLine(n.unread)}</p>
      {n.latest.length > 0 ? (
        <ul className="divide-y divide-line-subtle">
          {n.latest.slice(0, 3).map((x) => (
            <li key={x.id} className="flex items-baseline justify-between gap-3 py-2">
              <span className="min-w-0 text-fg [overflow-wrap:anywhere]">{x.title}</span>
              <span className="shrink-0 text-sm text-fg-muted">{relativeTime(x.createdAt)}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </TodayCard>
  );
}

function EventsCard({ events, today }: { events: NonNullable<MyToday['events']>; today: string }) {
  return (
    <TodayCard icon={CalendarDays} title="Coming up">
      {events.length === 0 ? (
        <p className="text-sm text-fg-muted">Nothing on the school calendar for the next two weeks.</p>
      ) : (
        <ul className="divide-y divide-line-subtle">
          {events.map((e) => (
            <li key={`${e.date}-${e.title}`} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2">
              <span className="min-w-0">
                <span className="block text-sm font-medium text-fg-muted">{whenLabel(e.date, today)}</span>
                <span className="block text-fg [overflow-wrap:anywhere]">{e.title}</span>
              </span>
              {e.kind === 'holiday' ? <Pill tone="neutral">Holiday</Pill> : null}
            </li>
          ))}
        </ul>
      )}
    </TodayCard>
  );
}

function Today({ child, student }: { child: MyChild; student: boolean }) {
  const { session } = useAuth();
  const api = useMemo(() => createTodayApi(session), [session]);
  const fetcher = useCallback(() => api.get(child.studentId), [api, child.studentId]);
  const [state, retry] = useRemote(fetcher);
  const t = state.phase === 'ready' ? state.data : null;

  return (
    <section aria-labelledby="today-title" className="space-y-4">
      <div>
        <h2 id="today-title" className="font-display text-2xl font-semibold tracking-tight text-fg">
          {student ? 'Your day' : `Today for ${t?.student.name ?? child.name}`}
        </h2>
        {t ? <p className="text-sm text-fg-muted">{[formatDate(t.date), t.student.className].filter(Boolean).join(' · ')}</p> : null}
      </div>
      {state.phase === 'loading' ? <Loading label="Loading today…" /> : null}
      {state.phase === 'error' ? <ErrorBox message="We could not load today's summary." onRetry={retry} /> : null}
      {state.phase === 'off' ? <TurnedOff what="The Today view" /> : null}
      {state.phase === 'missing' ? (
        <Notice icon={CalendarOff} title="Today's summary is not available.">
          Your school has not made it available here. Ask the school office if you need it.
        </Notice>
      ) : null}
      {t && allCardsOff(t) ? (
        <Notice icon={Sun} title="Nothing to show for today.">
          Your school has not turned on attendance, fees, notices or the school calendar here yet.
        </Notice>
      ) : null}
      {t && !allCardsOff(t) ? (
        <div className="grid gap-4 md:grid-cols-2">
          {t.attendance ? <AttendanceCard a={t.attendance} /> : null}
          {t.fees ? <FeesCard f={t.fees} /> : null}
          {t.notices ? <NoticesCard n={t.notices} /> : null}
          {t.events ? <EventsCard events={t.events} today={t.date} /> : null}
        </div>
      ) : null}
    </section>
  );
}

/** SLF-02: today for the selected child (or a student's own day), on the home page of parent and student accounts. */
export function TodayView() {
  const s = useMyChildren();
  if (s.phase !== 'ready' || !s.audience || !s.selected) return null;
  return <Today key={s.selected.studentId} child={s.selected} student={s.audience === 'student'} />;
}
