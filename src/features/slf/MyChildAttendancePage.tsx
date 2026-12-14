import { useCallback, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { CalendarCheck2, CalendarOff, CalendarX, ChevronLeft, ChevronRight, Hourglass, LogOut } from 'lucide-react';
import { Button, Card, PageHeader, cx } from '../../design-system';
import { LEAVE_LABELS, STAGE_LABELS, currentMonth, dayLabel, dayNote, formatDate, formatMonth, formatRange, legend, monthGrid, monthNotes, moveFocus, shiftMonth, summaryItems, textTone, todayIso } from './calendar';
import { useAuth } from '../../shell/AuthProvider';
import { useAudience, useMyChildApi } from './ChildProvider';
import { createLeaveApi, leaveDays, mergeLeave, type LeaveMark } from './leave';
import type { AbsenceStage, MyAttendanceCalendar, MyAttendanceDay, MyChild } from './myChild';
import { ErrorBox, Loading, Notice, TurnedOff, WithChild, useRemote } from './parts';

const WEEKDAYS = [
  ['Mon', 'Monday'],
  ['Tue', 'Tuesday'],
  ['Wed', 'Wednesday'],
  ['Thu', 'Thursday'],
  ['Fri', 'Friday'],
  ['Sat', 'Saturday'],
  ['Sun', 'Sunday'],
] as const;

const STAGE_TONE: Record<AbsenceStage, string> = {
  reported: 'border-info-line bg-info-bg text-info',
  excused: 'border-success-line bg-success-bg text-success',
  not_excused: 'border-warning-line bg-warning-bg text-warning',
};

/** Marks a day that has a note from school: a dot, so it is a shape and not colour alone; the cell's label says it. */
function NoteDot({ className }: { className?: string }) {
  return <span aria-hidden="true" data-slot="note-dot" className={cx('inline-block size-2 shrink-0 rounded-full bg-accent', className)} />;
}

/** A status colour chosen by the school, with ink or white text, whichever reads better on it. */
function StatusChip({ color, label, className }: { color: string; label: string; className?: string }) {
  const tone = textTone(color);
  return (
    <span
      className={cx('inline-block truncate rounded px-1.5 text-xs font-semibold leading-5', tone === null ? 'bg-subtle text-fg' : tone === 'dark' ? 'text-brand-ink-deep' : 'text-white', className)}
      style={tone === null ? undefined : { backgroundColor: color }}
    >
      {label}
    </span>
  );
}

/** Leave on a day: a tick-calendar when approved, an hourglass while the school decides (shapes, not colour alone). */
function LeaveIcon({ mark, className }: { mark: LeaveMark; className?: string }) {
  const Icon = mark === 'approved' ? CalendarCheck2 : Hourglass;
  return <Icon aria-hidden="true" data-slot={`leave-${mark}`} className={cx('size-3.5 shrink-0', mark === 'approved' ? 'text-success' : 'text-info', className)} />;
}

function MonthGrid({ month, days, leave, titleId }: { month: string; days: MyAttendanceDay[]; leave: ReadonlyMap<string, LeaveMark>; titleId: string }) {
  const weeks = useMemo(() => monthGrid(month), [month]);
  const byDate = useMemo(() => new Map(days.map((d) => [d.date, d])), [days]);
  const today = todayIso();
  const offset = weeks[0].findIndex((c) => c !== null);
  const count = weeks.flat().filter(Boolean).length;
  const todayIndex = today.startsWith(month) ? Number(today.slice(8)) - 1 : 0;
  const [focus, setFocus] = useState(todayIndex);
  const cells = useRef<(HTMLTableCellElement | null)[]>([]);

  const onKeyDown = (e: KeyboardEvent<HTMLTableElement>) => {
    const next = moveFocus(focus, e.key, count, offset);
    if (next === null) return;
    e.preventDefault();
    setFocus(next);
    cells.current[next]?.focus();
  };

  return (
    <table role="grid" aria-labelledby={titleId} onKeyDown={onKeyDown} className="w-full table-fixed border-separate border-spacing-1">
      <thead>
        <tr>
          {WEEKDAYS.map(([short, long]) => (
            <th key={short} scope="col" abbr={long} className="pb-1 text-center text-xs font-semibold uppercase tracking-[0.08em] text-fg-muted">
              {short}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {weeks.map((week, w) => (
          <tr key={w}>
            {week.map((cell, i) => {
              if (!cell) return <td key={i} role="gridcell" />;
              const entry = byDate.get(cell.iso);
              const index = cell.day - 1;
              const isToday = cell.iso === today;
              const away = leave.get(cell.iso) ?? null;
              return (
                <td
                  key={cell.iso}
                  role="gridcell"
                  ref={(el) => (cells.current[index] = el)}
                  tabIndex={index === focus ? 0 : -1}
                  aria-label={dayLabel(cell.iso, entry, isToday, away)}
                  onFocus={() => setFocus(index)}
                  className={cx(
                    'h-14 rounded-md border p-1 align-top sm:h-20 sm:p-2',
                    'focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring',
                    entry ? 'border-line-subtle bg-surface' : away ? 'border-dashed border-line bg-canvas' : 'border-transparent bg-canvas',
                    isToday && 'border-accent',
                  )}
                >
                  <span aria-hidden="true" className="flex h-full flex-col justify-between gap-1">
                    <span className="flex items-center justify-between gap-1">
                      <span className={cx('text-sm tabular-nums', isToday ? 'font-semibold text-accent-fg' : 'text-fg')}>{cell.day}</span>
                      <span className="flex items-center gap-0.5">
                        {away ? <LeaveIcon mark={away} /> : null}
                        {dayNote(entry) ? <NoteDot /> : null}
                      </span>
                    </span>
                    {entry ? (
                      <span className="flex min-w-0 items-center gap-1">
                        <StatusChip color={entry.color} label={entry.shortName ?? entry.statusName} className="min-w-0 max-w-full" />
                        {entry.earlyCheckout ? <LogOut className="size-3 shrink-0 text-fg-muted" /> : null}
                      </span>
                    ) : null}
                  </span>
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Summary({ cal, leave }: { cal: MyAttendanceCalendar; leave: ReadonlyMap<string, LeaveMark> }) {
  const marks = new Set(leave.values());
  const items = legend(cal.days);
  return (
    <div className="space-y-6">
      <section aria-labelledby="slf-summary">
        <h3 id="slf-summary" className="font-display text-lg font-semibold text-fg">This month</h3>
        <dl className="mt-3 grid grid-cols-2 gap-2">
          {summaryItems(cal.summary).map((s) => (
            <div key={s.label} className="rounded-md border border-line-subtle bg-canvas px-3 py-2">
              <dt className="text-sm text-fg-muted">{s.label}</dt>
              <dd className="font-display text-2xl font-semibold tabular-nums text-fg">{s.value}</dd>
            </div>
          ))}
        </dl>
      </section>
      <section aria-labelledby="slf-legend">
        <h3 id="slf-legend" className="font-display text-lg font-semibold text-fg">Key</h3>
        <ul className="mt-3 space-y-2 text-sm text-fg">
          {items.map((l) => (
            <li key={l.statusName} className="flex items-center gap-2">
              <StatusChip color={l.color} label={l.shortName ?? l.statusName} className="min-w-8 text-center" />
              {l.statusName}
            </li>
          ))}
          {cal.days.some((d) => dayNote(d)) ? (
            <li className="flex items-center gap-2">
              <span className="flex w-8 justify-center">
                <NoteDot />
              </span>
              Note from school
            </li>
          ) : null}
          {(['approved', 'pending'] as const).filter((m) => marks.has(m)).map((m) => (
            <li key={m} className="flex items-center gap-2">
              <span className="flex w-8 justify-center">
                <LeaveIcon mark={m} className="size-4" />
              </span>
              {LEAVE_LABELS[m]}
            </li>
          ))}
          {cal.days.some((d) => d.earlyCheckout) ? (
            <li className="flex items-center gap-2">
              <span className="flex w-8 justify-center">
                <LogOut aria-hidden="true" className="size-4 text-fg-muted" />
              </span>
              Left early
            </li>
          ) : null}
        </ul>
      </section>
    </div>
  );
}

/** The teachers' notes for the month, as plain text (React escapes it; it is never read as HTML). */
function Notes({ days }: { days: MyAttendanceDay[] }) {
  const notes = monthNotes(days);
  if (notes.length === 0) return null;
  return (
    <section aria-labelledby="slf-notes" className="mt-6 border-t border-line-subtle pt-4">
      <h3 id="slf-notes" className="font-display text-lg font-semibold text-fg">Notes from school</h3>
      <ul className="mt-2 divide-y divide-line-subtle">
        {notes.map((n) => (
          <li key={n.date} className="py-2">
            <span className="block text-sm font-medium text-fg-muted">{formatDate(n.date)}</span>
            <span className="block whitespace-pre-line text-fg [overflow-wrap:anywhere]">{n.note}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Absences({ cal }: { cal: MyAttendanceCalendar }) {
  return (
    <Card className="space-y-3 p-6" role="region" aria-labelledby="slf-absences">
      <div>
        <h2 id="slf-absences" className="font-display text-lg font-semibold text-fg">Absence reports</h2>
        <p className="text-sm text-fg-muted">Days away that were reported to the school and what the school decided.</p>
      </div>
      {cal.absences.length === 0 ? (
        <p className="text-sm text-fg-muted">No absence reports this month.</p>
      ) : (
        <ul className="divide-y divide-line-subtle">
          {cal.absences.map((a) => (
            <li key={a.code} className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1 py-3">
              <span className="min-w-0">
                <span className="block font-medium text-fg">{a.reason}</span>
                <span className="block text-sm text-fg-muted">
                  {formatRange(a.firstDayAway, a.lastDayAway)} · {a.code}
                </span>
              </span>
              <span className={cx('rounded-full border px-2.5 py-0.5 text-sm font-medium', STAGE_TONE[a.stage])}>{STAGE_LABELS[a.stage]}</span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function Calendar({ child, self }: { child: MyChild; self: boolean }) {
  const api = useMyChildApi();
  const [month, setMonth] = useState(currentMonth);
  const fetcher = useCallback(() => api.calendar(child.studentId, month), [api, child.studentId, month]);
  const [state, retry] = useRemote(fetcher);
  const titleId = useId();
  const cal = state.phase === 'ready' ? state.data : null;
  // SLF-08: leave asked for or approved; the calendar marks only days with a mark, the requests also give future days.
  // A failed or turned-off leave list only means no leave marks.
  const { session } = useAuth();
  const leaveApi = useMemo(() => createLeaveApi(session), [session]);
  const [requests, setRequests] = useState<Awaited<ReturnType<typeof leaveApi.list>>>([]);
  useEffect(() => {
    let live = true;
    leaveApi.list(child.studentId).then(
      (r) => live && setRequests(r),
      () => live && setRequests([]),
    );
    return () => {
      live = false;
    };
  }, [leaveApi, child.studentId]);
  const leave = useMemo(() => mergeLeave(cal?.days ?? [], leaveDays(requests, child.studentId, month)), [cal, requests, child.studentId, month]);
  const showGrid = cal !== null && (cal.days.length > 0 || leave.size > 0);

  return (
    <div className="space-y-6">
      <Card className="p-4 sm:p-6">
        <div className="mb-4 flex items-center justify-between gap-3">
          <Button variant="secondary" aria-label="Previous month" onClick={() => setMonth(shiftMonth(month, -1))} className="w-10 px-0">
            <ChevronLeft aria-hidden="true" className="size-4" />
          </Button>
          <div className="min-w-0 text-center">
            <h2 id={titleId} aria-live="polite" className="font-display text-xl font-semibold text-fg">
              {formatMonth(month)}
            </h2>
            <p className="truncate text-sm text-fg-muted">{self ? 'My attendance' : child.name}</p>
          </div>
          <Button variant="secondary" aria-label="Next month" onClick={() => setMonth(shiftMonth(month, 1))} className="w-10 px-0">
            <ChevronRight aria-hidden="true" className="size-4" />
          </Button>
        </div>
        {state.phase === 'loading' ? <Loading label="Loading attendance…" /> : null}
        {state.phase === 'error' ? <ErrorBox message="We could not load attendance for this month." onRetry={retry} /> : null}
        {state.phase === 'off' ? <TurnedOff what="The attendance calendar" /> : null}
        {state.phase === 'missing' ? (
          <Notice icon={CalendarOff} title="Attendance is not available.">
            Your school has not made attendance available here. Ask the school office if you need it.
          </Notice>
        ) : null}
        {cal && !showGrid ? (
          <Notice icon={CalendarX} title="No attendance recorded this month." action={<Button variant="secondary" onClick={() => setMonth(shiftMonth(month, -1))}>See the previous month</Button>} />
        ) : null}
        {cal && showGrid ? (
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
            <div className="min-w-0">
              <MonthGrid key={month} month={month} days={cal.days} leave={leave} titleId={titleId} />
              <Notes days={cal.days} />
            </div>
            <Summary cal={cal} leave={leave} />
          </div>
        ) : null}
      </Card>
      {cal ? <Absences cal={cal} /> : null}
    </div>
  );
}

/** SLF-03: the selected child's attendance (or a student's own), a month at a time. */
export function MyChildAttendancePage() {
  const self = useAudience() === 'student';
  return (
    <section className="space-y-6">
      {self ? (
        <PageHeader eyebrow="Me" title="My attendance" description="Each day the school marked you, and any absences that were reported." />
      ) : (
        <PageHeader eyebrow="My child" title="Attendance" description="Each day the school marked, and any absences you or the school reported." />
      )}
      <WithChild>{(child) => <Calendar child={child} self={self} />}</WithChild>
    </section>
  );
}
