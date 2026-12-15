import { useCallback, useId, useMemo, useState } from 'react';
import { BookOpenText, ChevronLeft, ChevronRight, NotebookPen } from 'lucide-react';
import { Button, Card, PageHeader, cx } from '../../design-system';
import { useAuth } from '../../shell/AuthProvider';
import { formatDate, todayIso } from './calendar';
import { useAudience } from './ChildProvider';
import type { MyChild } from './myChild';
import { addDays, createMyStudyApi, diaryDays, entryCount, formatWeek, periodLabel, weekStart, weekdayName, type MyDiaryDay, type MyDiaryEntry } from './myStudy';
import { ErrorBox, Loading, Notice, TurnedOff, WithChild, useRemote } from './parts';

function Entry({ entry }: { entry: MyDiaryEntry }) {
  return (
    <li className="space-y-2 rounded-md border border-line-subtle bg-surface p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h4 className="font-medium text-fg">{entry.subjectName ?? 'Class'}</h4>
        <p className="text-sm text-fg-muted">
          {periodLabel(entry.period)}
          {entry.teacherName ? `, ${entry.teacherName}` : ''}
        </p>
      </div>
      <dl className="space-y-2 text-md">
        {entry.taught ? (
          <div>
            <dt className="text-sm font-medium text-fg-muted">Taught</dt>
            <dd className="whitespace-pre-line text-fg [overflow-wrap:anywhere]">{entry.taught}</dd>
          </div>
        ) : null}
        <div>
          <dt className="text-sm font-medium text-fg-muted">Homework{entry.homeworkDue ? `, due ${formatDate(entry.homeworkDue, false)}` : ''}</dt>
          <dd className="whitespace-pre-line text-fg [overflow-wrap:anywhere]">{entry.homework}</dd>
        </div>
        {entry.familyNote ? (
          <div className="rounded-md border border-info-line bg-info-bg px-3 py-2">
            <dt className="text-sm font-medium text-info">Note to families</dt>
            <dd className="whitespace-pre-line text-fg [overflow-wrap:anywhere]">{entry.familyNote}</dd>
          </div>
        ) : null}
      </dl>
    </li>
  );
}

function Day({ day, today }: { day: MyDiaryDay; today: string }) {
  const isToday = day.date === today;
  return (
    <li className="grid gap-3 py-4 md:grid-cols-[10rem_minmax(0,1fr)] md:gap-6">
      <h3 className="flex items-baseline gap-2 md:block">
        <span className={cx('block font-display text-lg font-semibold', isToday ? 'text-accent-fg' : 'text-fg')}>{weekdayName(day.date)}</span>
        <span className="block text-sm text-fg-muted">
          {formatDate(day.date, false)}
          {isToday ? ', today' : ''}
        </span>
      </h3>
      {day.entries.length === 0 ? (
        <p className="text-sm text-fg-subtle md:pt-1">Nothing written.</p>
      ) : (
        <ul className="space-y-3">
          {day.entries.map((e) => (
            <Entry key={e.id} entry={e} />
          ))}
        </ul>
      )}
    </li>
  );
}

function Week({ child, self }: { child: MyChild; self: boolean }) {
  const { session } = useAuth();
  const api = useMemo(() => createMyStudyApi(session), [session]);
  const today = todayIso();
  const thisWeek = weekStart(today);
  const [monday, setMonday] = useState(thisWeek);
  const fetcher = useCallback(() => api.diary(child.studentId, monday), [api, child.studentId, monday]);
  const [state, retry] = useRemote(fetcher);
  const titleId = useId();
  const week = state.phase === 'ready' ? state.data : null;

  if (state.phase === 'off') return <TurnedOff what="The class diary" />;

  return (
    <Card className="p-4 sm:p-6" role="region" aria-labelledby={titleId}>
      <div className="flex items-center justify-between gap-3 border-b border-line-subtle pb-4">
        <Button variant="secondary" aria-label="Previous week" onClick={() => setMonday(addDays(monday, -7))} className="w-10 px-0">
          <ChevronLeft aria-hidden="true" className="size-4" />
        </Button>
        <div className="min-w-0 text-center">
          <h2 id={titleId} aria-live="polite" className="font-display text-xl font-semibold text-fg">
            {formatWeek(monday)}
          </h2>
          <p className="truncate text-sm text-fg-muted">
            {self ? 'My class diary' : child.name}
            {monday === thisWeek ? ', this week' : ''}
          </p>
        </div>
        <Button variant="secondary" aria-label="Next week" onClick={() => setMonday(addDays(monday, 7))} className="w-10 px-0">
          <ChevronRight aria-hidden="true" className="size-4" />
        </Button>
      </div>
      {monday !== thisWeek ? (
        <div className="flex justify-center pt-3">
          <Button variant="ghost" size="sm" onClick={() => setMonday(thisWeek)}>
            Back to this week
          </Button>
        </div>
      ) : null}
      <div className="pt-4">
        {state.phase === 'loading' ? <Loading label="Loading the diary…" /> : null}
        {state.phase === 'error' ? <ErrorBox message="We could not load the diary for this week." onRetry={retry} /> : null}
        {state.phase === 'missing' ? (
          <Notice icon={BookOpenText} title="The diary is not available.">
            Your school has not made the class diary available here. Ask the school office if you need it.
          </Notice>
        ) : null}
        {week && entryCount(week) === 0 ? (
          <Notice icon={NotebookPen} title="Nothing in the diary this week." action={<Button variant="secondary" onClick={() => setMonday(addDays(monday, -7))}>See the previous week</Button>}>
            When a teacher writes what was taught or sets homework, it appears here.
          </Notice>
        ) : null}
        {week && entryCount(week) > 0 ? (
          <ul className="divide-y divide-line-subtle">
            {diaryDays(week).map((d) => (
              <Day key={d.date} day={d} today={today} />
            ))}
          </ul>
        ) : null}
      </div>
    </Card>
  );
}

/** SLF-04 (diary half): the class diary of the selected child (or a student's own), a Monday-to-Sunday week at a time. */
export function MyDiaryPage() {
  const self = useAudience() === 'student';
  return (
    <section className="space-y-6">
      <PageHeader eyebrow={self ? 'Me' : 'My child'} title="Diary" description="What was taught each day, the homework set, and notes from the teachers." />
      <WithChild>{(child) => <Week key={child.studentId} child={child} self={self} />}</WithChild>
    </section>
  );
}
