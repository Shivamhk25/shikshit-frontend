import { useCallback, useEffect, useId, useMemo, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, List, ShieldOff, LayoutGrid } from 'lucide-react';
import { Card, PageHeader, cx } from '../../design-system';
import { useAuth } from '../../shell/AuthProvider';
import { Can } from '../../shell/Can';
import { formatMonth, formatRange, monthGrid, todayIso } from '../slf/calendar';
import { ErrorBox, Loading, Notice, useRemote } from '../slf/parts';
import {
  KIND_LABELS, KIND_SINGULAR, KINDS, countOf, createYearCalendarApi, entriesOn, openingMonth, pickYear, stepMonth, subtypeText, totalOf,
  type CalendarEntry, type CalendarKind, type YearCalendar, type YearOption,
} from './yearCalendar';

const PERMISSION = 'aca.academic_year_calendar.view';
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const KIND_STYLE: Record<CalendarKind, string> = {
  term: 'bg-info-bg text-info border-info-line',
  holiday: 'bg-success-bg text-success border-success-line',
  event: 'bg-accent-subtle text-accent-fg border-line',
  exam: 'bg-warning-bg text-warning border-warning-line',
};
const KIND_BAR: Record<CalendarKind, string> = { term: 'bg-info', holiday: 'bg-success', event: 'bg-accent', exam: 'bg-warning' };

function KindPill({ kind }: { kind: CalendarKind }) {
  return <span className={cx('inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium', KIND_STYLE[kind])}>{KIND_SINGULAR[kind]}</span>;
}

function EntryRow({ entry }: { entry: CalendarEntry }) {
  const sub = subtypeText(entry);
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-md border border-line-subtle bg-surface p-3">
      <div className="min-w-0">
        <p className="break-words font-medium text-fg">{entry.title}</p>
        <p className="text-sm text-fg-muted">
          {formatRange(entry.startDate, entry.endDate)}
          {sub ? `, ${sub}` : ''}
        </p>
      </div>
      <KindPill kind={entry.kind} />
    </li>
  );
}

function MonthGrid({ month, items, selected, onSelect }: { month: string; items: CalendarEntry[]; selected: string | null; onSelect: (iso: string) => void }) {
  const today = todayIso();
  return (
    <div role="grid" aria-label={`${formatMonth(month)} calendar`} className="overflow-hidden rounded-lg border border-line bg-surface">
      <div role="row" className="grid grid-cols-7 border-b border-line bg-subtle text-center text-xs font-semibold uppercase tracking-wide text-fg-muted">
        {WEEKDAYS.map((d) => (
          <div key={d} role="columnheader" className="py-2">{d}</div>
        ))}
      </div>
      {monthGrid(month).map((week, i) => (
        <div key={i} role="row" className="grid grid-cols-7 border-b border-line-subtle last:border-b-0">
          {week.map((cell, j) => {
            if (!cell) return <div key={j} role="gridcell" aria-hidden="true" className="min-h-14 bg-subtle/40 sm:min-h-24" />;
            const here = entriesOn(items, cell.iso);
            const label = [`${cell.day}`, ...here.map((e) => `${KIND_SINGULAR[e.kind]}: ${e.title}`)].join(', ');
            return (
              <div key={j} role="gridcell" className="min-h-14 border-l border-line-subtle first:border-l-0 sm:min-h-24">
                <button
                  type="button"
                  aria-label={label}
                  aria-pressed={selected === cell.iso}
                  onClick={() => onSelect(cell.iso)}
                  className={cx('flex size-full min-h-14 flex-col items-stretch gap-1 p-1 text-left hover:bg-subtle focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring sm:min-h-24 sm:p-1.5', selected === cell.iso && 'bg-accent-subtle')}
                >
                  <span className={cx('flex size-6 items-center justify-center self-start rounded-full text-sm', cell.iso === today ? 'bg-accent font-semibold text-on-accent' : 'text-fg')}>{cell.day}</span>
                  <span aria-hidden="true" className="hidden flex-col gap-0.5 sm:flex">
                    {here.slice(0, 2).map((e) => (
                      <span key={e.kind + e.id} className={cx('truncate rounded border px-1 text-xs', KIND_STYLE[e.kind])}>{e.title}</span>
                    ))}
                    {here.length > 2 ? <span className="px-1 text-xs text-fg-muted">+{here.length - 2} more</span> : null}
                  </span>
                  <span aria-hidden="true" className="flex flex-wrap gap-0.5 sm:hidden">
                    {here.slice(0, 4).map((e) => (
                      <span key={e.kind + e.id} className={cx('size-1.5 rounded-full', KIND_BAR[e.kind])} />
                    ))}
                  </span>
                </button>
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}

function Denied() {
  return (
    <Notice icon={ShieldOff} title="You do not have access to the academic year calendar.">
      Ask your school administrator to give your role the calendar view permission.
    </Notice>
  );
}

function KindChips({ counts, kind, onPick }: { counts: YearCalendar['counts'] | null; kind: CalendarKind | ''; onPick: (k: CalendarKind | '') => void }) {
  const chip = (active: boolean) =>
    cx('inline-flex h-10 items-center gap-2 rounded-full border px-4 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring', active ? 'border-accent bg-accent text-on-accent' : 'border-line bg-surface text-fg hover:bg-subtle');
  return (
    <div role="group" aria-label="Show kind" className="flex flex-wrap gap-2">
      <button type="button" aria-pressed={kind === ''} onClick={() => onPick('')} className={chip(kind === '')}>
        All{counts ? <span className="tabular-nums opacity-80">{totalOf(counts)}</span> : null}
      </button>
      {KINDS.map((k) => (
        <button key={k} type="button" aria-pressed={kind === k} onClick={() => onPick(k)} className={chip(kind === k)}>
          {KIND_LABELS[k]}
          {counts ? <span className="tabular-nums opacity-80">{countOf(counts, k)}</span> : null}
        </button>
      ))}
    </div>
  );
}

function YearCalendarView({ year }: { year: YearOption }) {
  const { session } = useAuth();
  const api = useMemo(() => createYearCalendarApi(session), [session]);
  const [month, setMonth] = useState(() => openingMonth(year));
  const [kind, setKind] = useState<CalendarKind | ''>('');
  const [view, setView] = useState<'grid' | 'list'>('grid');
  const [selected, setSelected] = useState<string | null>(null);
  const live = useId();
  useEffect(() => setMonth(openingMonth(year)), [year]);
  useEffect(() => setSelected(null), [month, kind]);

  const fetcher = useCallback(() => api.overview(year.id, month, kind), [api, year.id, month, kind]);
  const [state, retry] = useRemote<YearCalendar>(fetcher);
  const [counts, setCounts] = useState<YearCalendar['counts'] | null>(null);
  useEffect(() => {
    if (state.phase === 'ready') setCounts(state.data.counts);
  }, [state]);
  useEffect(() => setCounts(null), [year.id, month]);

  const prev = stepMonth(month, -1, year);
  const next = stepMonth(month, 1, year);
  const toggle = (v: 'grid' | 'list', label: string, Icon: typeof List) => (
    <button
      type="button"
      aria-pressed={view === v}
      onClick={() => setView(v)}
      className={cx('inline-flex h-10 items-center gap-2 rounded px-3 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring', view === v ? 'bg-accent text-on-accent' : 'text-fg-muted hover:text-fg')}
    >
      <Icon aria-hidden="true" className="size-4" /> {label}
    </button>
  );
  const navBtn = 'inline-flex size-10 items-center justify-center rounded-md border border-line bg-surface hover:bg-subtle disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring';

  let body;
  if (state.phase === 'loading') body = <Loading label="Loading the calendar…" />;
  else if (state.phase === 'off') body = <Denied />;
  else if (state.phase !== 'ready') body = <ErrorBox message="The calendar could not be loaded." onRetry={retry} />;
  else {
    const cal = state.data;
    const chosen = selected ? entriesOn(cal.items, selected) : [];
    body =
      cal.items.length === 0 ? (
        <Notice icon={CalendarDays} title={kind ? `No ${KIND_LABELS[kind].toLowerCase()} in ${formatMonth(month)}.` : `Nothing is planned in ${formatMonth(month)}.`}>
          Terms, holidays, events and exams of {year.name} show here once they are added.
        </Notice>
      ) : view === 'grid' ? (
        <>
          <MonthGrid month={month} items={cal.items} selected={selected} onSelect={setSelected} />
          {selected ? (
            <Card className="space-y-2 p-4">
              <h2 className="font-display text-lg font-semibold text-fg">{formatRange(selected, selected)}</h2>
              {chosen.length ? <ul className="space-y-2">{chosen.map((e) => <EntryRow key={e.kind + e.id} entry={e} />)}</ul> : <p className="text-sm text-fg-muted">Nothing on this day.</p>}
            </Card>
          ) : (
            <p className="text-sm text-fg-muted">Choose a day to see what is on it.</p>
          )}
        </>
      ) : (
        <ul aria-label={`Entries in ${formatMonth(month)}`} className="space-y-2">
          {cal.items.map((e) => <EntryRow key={e.kind + e.id} entry={e} />)}
        </ul>
      );
    if (cal.page.total > cal.items.length) body = <>{body}<p className="text-sm text-fg-muted">Showing the first {cal.items.length} of {cal.page.total} entries. Pick a kind to narrow the list.</p></>;
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button type="button" className={navBtn} aria-label="Previous month" disabled={!prev} onClick={() => prev && setMonth(prev)}>
            <ChevronLeft aria-hidden="true" className="size-4" />
          </button>
          <h2 id={live} aria-live="polite" className="min-w-40 text-center font-display text-xl font-semibold text-fg">{formatMonth(month)}</h2>
          <button type="button" className={navBtn} aria-label="Next month" disabled={!next} onClick={() => next && setMonth(next)}>
            <ChevronRight aria-hidden="true" className="size-4" />
          </button>
        </div>
        <div role="group" aria-label="View" className="inline-flex rounded-md border border-line bg-surface p-0.5 shadow-soft">
          {toggle('grid', 'Month', LayoutGrid)}
          {toggle('list', 'List', List)}
        </div>
      </div>
      <KindChips counts={counts} kind={kind} onPick={setKind} />
      {body}
    </div>
  );
}

export function YearCalendarPage() {
  const { session } = useAuth();
  const api = useMemo(() => createYearCalendarApi(session), [session]);
  const [years, retry] = useRemote<YearOption[]>(useCallback(() => api.years(), [api]));
  const [yearId, setYearId] = useState('');
  const yearLabel = useId();
  const list = years.phase === 'ready' ? years.data : [];
  const year = list.find((y) => y.id === yearId) ?? pickYear(list, todayIso());

  let content;
  if (years.phase === 'loading') content = <Loading label="Loading academic years…" />;
  else if (years.phase === 'off') content = <Denied />;
  else if (years.phase !== 'ready') content = <ErrorBox message="The academic years could not be loaded." onRetry={retry} />;
  else if (!year) content = <Notice icon={CalendarDays} title="No academic year yet.">Add an academic year, then its terms, holidays and events appear here.</Notice>;
  else content = <YearCalendarView year={year} />;

  return (
    <section className="space-y-4">
      <PageHeader
        eyebrow="Academics"
        title="Academic year calendar"
        description="Terms, holidays, events and exams of an academic year, month by month."
        actions={
          list.length > 1 && year ? (
            <div className="flex items-center gap-2">
              <label htmlFor={yearLabel} className="text-sm font-medium text-fg">Academic year</label>
              <select id={yearLabel} value={year.id} onChange={(e) => setYearId(e.target.value)} className="h-10 rounded-md border border-line bg-surface px-3 text-sm text-fg shadow-soft focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring">
                {list.map((y) => <option key={y.id} value={y.id}>{y.name}</option>)}
              </select>
            </div>
          ) : undefined
        }
      />
      <Can permission={PERMISSION} fallback={<Denied />}>
        {content}
      </Can>
    </section>
  );
}
