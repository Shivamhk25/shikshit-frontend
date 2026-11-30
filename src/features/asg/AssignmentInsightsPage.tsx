import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, NotebookPen, Printer, RefreshCw } from 'lucide-react';
import { Button, Card, PageHeader, cx } from '../../design-system';
import { sectionLimit } from '../../crud/scope';
import { useAccessState } from '../../shell/AccessProvider';
import { useAuth } from '../../shell/AuthProvider';
import { formatDate } from '../adm/dates';
import { monthName } from '../fee/reports';
import { CONTROL } from '../stu/ElectiveParts';
import { sectionLabel } from './assignments';
import {
  NO_FILTERS, createAsgInsightsApi, drillHref, formatBp, monthRange, rangeProblem, showsDrafts,
  type AsgInsightFilters, type AsgInsightsApi, type AssignmentDashboard, type AssignmentFigures, type AssignmentSlice, type AssignmentTrend,
} from './insights';

type Option = { value: string; label: string; yearId?: string };
type Load = { phase: 'loading' } | { phase: 'error'; message: string } | { phase: 'ready'; dash: AssignmentDashboard; trend: AssignmentTrend };
/** Builds a drill-down link, or null when the person may not open that list. */
type Drill = (list: 'assignments' | 'assignment-submissions', extra?: Record<string, string>) => string | null;

const LINK = 'rounded-sm underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent-subtle';
const count = (n: number) => n.toLocaleString('en-IN');

function Kpi({ label, value, hint, to, drillLabel }: { label: string; value: string; hint: string; to: string | null; drillLabel: string }) {
  const body = (
    <>
      <span className="flex items-start justify-between gap-2">
        <span className="text-sm text-fg-muted">{label}</span>
        {to ? <ArrowUpRight aria-hidden="true" className="size-4 shrink-0 text-fg-subtle transition-colors group-hover:text-accent-fg print:hidden" /> : null}
      </span>
      <span className="mt-2 block font-display text-4xl font-semibold tracking-tight tabular-nums text-fg">{value}</span>
      <span className="mt-1 block text-sm text-fg-muted">{hint}</span>
    </>
  );
  const box = 'group block h-full rounded-lg border border-line-subtle bg-surface p-5 shadow-card';
  return (
    <li>
      {to ? (
        <Link to={to} aria-label={drillLabel} className={cx(box, 'transition-[box-shadow,border-color] duration-200 hover:border-line hover:shadow-float focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent-subtle')}>
          {body}
        </Link>
      ) : (
        <div className={box}>{body}</div>
      )}
    </li>
  );
}

/** The share handed in as a bar, always with the percentage and counts written beside it. */
function HandedIn({ f, to, label }: { f: AssignmentFigures; to: string | null; label: string }) {
  const text = `${formatBp(f.submissionBp)} · ${count(f.submitted)} of ${count(f.recipients)}`;
  return (
    <span className="flex items-center gap-3">
      <span aria-hidden="true" className="h-2 w-24 shrink-0 overflow-hidden rounded-full bg-subtle">
        <span className="block h-full rounded-full bg-success" style={{ width: `${Math.min(100, (f.submissionBp ?? 0) / 100)}%` }} />
      </span>
      {to ? (
        <Link to={to} aria-label={label} className={cx(LINK, 'whitespace-nowrap tabular-nums text-fg')}>
          {text}
        </Link>
      ) : (
        <span className="whitespace-nowrap tabular-nums text-fg-muted">{text}</span>
      )}
    </span>
  );
}

const HEAD = ['Assignments', 'Handed in', 'Late', 'To review', 'Average score'];

/**
 * One table of slices (class sections, subjects or teachers). `filter` names the list filter a row narrows to; the
 * submissions list takes no teacher, so a teacher's row links only its assignments.
 */
function SliceTable({ title, rows, filter, drill, empty, drafts = false }: { title: string; rows: (AssignmentSlice & { drafts?: number | null })[]; filter: 'classSectionId' | 'subjectId' | 'teacherId'; drill: Drill; empty: string; drafts?: boolean }) {
  // Drafts are not counted assignments, so the column has no drill-down (the lists behind the figures are counted only).
  const head = drafts ? [...HEAD, 'Drafts'] : HEAD;
  return (
    <Card className="overflow-x-auto" tabIndex={0} role="region" aria-label={title}>
      <table className="w-full text-left text-sm">
        <caption className="px-5 pt-4 text-left font-display text-lg font-semibold text-fg">{title}</caption>
        <thead className="border-b border-line-subtle text-xs uppercase tracking-[0.08em] text-fg-subtle">
          <tr>
            {['Name', ...head].map((h, i) => (
              <th key={h} scope="col" className={cx('whitespace-nowrap px-5 py-3 font-semibold', i > 0 && i !== 2 && 'text-right')}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td colSpan={head.length + 1} className="px-5 py-10 text-center text-fg-muted">
                {empty}
              </td>
            </tr>
          ) : null}
          {rows.map((s) => {
            const by = { [filter]: s.id };
            const toList = drill('assignments', by);
            const toSubs = filter === 'teacherId' ? null : drill('assignment-submissions', by);
            return (
              <tr key={s.id} className="border-b border-line-subtle last:border-0">
                <th scope="row" className="px-5 py-3 font-medium text-fg">
                  {toList ? (
                    <Link to={toList} aria-label={`${s.name}, open its assignments`} className={LINK}>
                      {s.name}
                    </Link>
                  ) : (
                    s.name
                  )}
                </th>
                <td className="px-5 py-3 text-right tabular-nums">{count(s.figures.assignments)}</td>
                <td className="px-5 py-3">
                  <HandedIn f={s.figures} to={toSubs} label={`${s.name}, open its submissions`} />
                </td>
                <td className="px-5 py-3 text-right tabular-nums">{count(s.figures.late)}</td>
                <td className="px-5 py-3 text-right tabular-nums">{count(s.figures.pendingReview)}</td>
                <td className="px-5 py-3 text-right tabular-nums">{formatBp(s.figures.averageScoreBp)}</td>
                {drafts ? <td className="px-5 py-3 text-right tabular-nums">{typeof s.drafts === 'number' ? count(s.drafts) : '—'}</td> : null}
              </tr>
            );
          })}
        </tbody>
      </table>
    </Card>
  );
}

/** Month by month: a bar per month of the share handed in, and the same figures as a table. */
function Trend({ t, f, drill }: { t: AssignmentTrend; f: AsgInsightFilters; drill: Drill }) {
  const [showTable, setShowTable] = useState(false);
  return (
    <Card className="space-y-4 p-6" role="region" aria-labelledby="asg-trend-title">
      <div>
        <h2 id="asg-trend-title" className="font-display text-lg font-semibold text-fg">Month by month</h2>
        <p className="text-sm text-fg-muted">Share of the expected work handed in, by the month it was due.</p>
      </div>
      {t.months.length === 0 ? (
        <p className="text-sm text-fg-muted">No counted assignments were due in these dates.</p>
      ) : (
        <div role="img" aria-label={`Share handed in for each month from ${monthName(t.months[0].id)} to ${monthName(t.months[t.months.length - 1].id)}. The same figures are in the table.`} className="flex h-44 items-end gap-3 border-b border-line">
          {t.months.map((m) => (
            <span key={m.id} className="flex h-full min-w-0 max-w-16 flex-1 flex-col items-center justify-end gap-1">
              <span className="text-xs tabular-nums text-fg-muted">{formatBp(m.figures.submissionBp)}</span>
              <span className="block w-full rounded-t-sm bg-brand-ink" style={{ height: `${m.figures.submissionBp === null ? 0 : Math.max(2, m.figures.submissionBp / 125)}%` }} />
            </span>
          ))}
        </div>
      )}
      {t.months.length ? (
        <div className="flex gap-3 text-xs text-fg-muted" aria-hidden="true">
          {t.months.map((m) => (
            <span key={m.id} className="min-w-0 max-w-16 flex-1 truncate text-center">
              {monthName(m.id)}
            </span>
          ))}
        </div>
      ) : null}
      <Button type="button" variant="ghost" size="sm" aria-expanded={showTable} aria-controls="asg-trend-table" onClick={() => setShowTable(!showTable)} className="print:hidden">
        {showTable ? 'Hide the table' : 'Show as a table'}
      </Button>
      <div id="asg-trend-table" className={cx('overflow-x-auto', showTable ? '' : 'sr-only print:not-sr-only')}>
        <table className="w-full text-left text-sm">
          <caption className="sr-only">Figures for each month</caption>
          <thead>
            <tr className="border-b border-line text-fg-muted">
              {['Month', ...HEAD].map((h, i) => (
                <th key={h} scope="col" className={cx('whitespace-nowrap py-2 pr-4 font-medium', i > 0 && i !== 2 && 'text-right')}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {t.months.map((m) => {
              const to = drill('assignments', monthRange(m.id, f));
              return (
                <tr key={m.id} className="border-b border-line-subtle last:border-0">
                  <th scope="row" className="py-2 pr-4 font-normal text-fg">
                    {to ? (
                      <Link to={to} aria-label={`${monthName(m.id)}, open its assignments`} className={LINK}>
                        {monthName(m.id)}
                      </Link>
                    ) : (
                      monthName(m.id)
                    )}
                  </th>
                  <td className="py-2 pr-4 text-right tabular-nums">{count(m.figures.assignments)}</td>
                  <td className="py-2 pr-4 tabular-nums">{`${formatBp(m.figures.submissionBp)} · ${count(m.figures.submitted)} of ${count(m.figures.recipients)}`}</td>
                  <td className="py-2 pr-4 text-right tabular-nums">{count(m.figures.late)}</td>
                  <td className="py-2 pr-4 text-right tabular-nums">{count(m.figures.pendingReview)}</td>
                  <td className="py-2 pr-4 text-right tabular-nums">{formatBp(m.figures.averageScoreBp)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

function Recent({ d, canSubs }: { d: AssignmentDashboard; canSubs: boolean }) {
  return (
    <Card className="overflow-x-auto" tabIndex={0} role="region" aria-label="Latest due">
      <table className="w-full text-left text-sm">
        <caption className="px-5 pt-4 text-left font-display text-lg font-semibold text-fg">Latest due</caption>
        <thead className="border-b border-line-subtle text-xs uppercase tracking-[0.08em] text-fg-subtle">
          <tr>
            {['Assignment', 'Class', 'Subject', 'Teacher', 'Due', 'Handed in', 'To review'].map((h, i) => (
              <th key={h} scope="col" className={cx('whitespace-nowrap px-5 py-3 font-semibold', i === 6 && 'text-right')}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {d.recent.map((a) => (
            <tr key={a.id} className="border-b border-line-subtle last:border-0">
              <th scope="row" className="px-5 py-3 font-medium text-fg">
                {canSubs ? (
                  <Link to={`/assignment-submissions?q=${encodeURIComponent(a.code)}`} aria-label={`${a.code} ${a.title}, open its submissions`} className={LINK}>
                    {a.title}
                  </Link>
                ) : (
                  a.title
                )}
                <span className="block text-xs font-normal text-fg-subtle">{a.code}{a.lifecycle === 'closed' ? ' · closed' : ''}</span>
              </th>
              <td className="whitespace-nowrap px-5 py-3">{`${a.className} ${a.sectionName}`}</td>
              <td className="px-5 py-3">{a.subjectName}</td>
              <td className="px-5 py-3">{a.teacherName}</td>
              <td className="whitespace-nowrap px-5 py-3">{formatDate(a.dueOn)}</td>
              <td className="px-5 py-3">
                <HandedIn f={a.figures} to={null} label="" />
              </td>
              <td className="px-5 py-3 text-right tabular-nums">{count(a.figures.pendingReview)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}

/** ASG-01 Assignment insights: how much set work comes back, on time and scored, by class section, subject and teacher. */
export function AssignmentInsightsPage({ api: given }: { api?: AsgInsightsApi }) {
  const { session } = useAuth();
  const api = useMemo(() => given ?? createAsgInsightsApi(session), [given, session]);
  const access = useAccessState();
  const ready = access.phase === 'ready';
  const canAssignments = ready && access.access.can('asg.assignments.view');
  const canSubs = ready && access.access.can('asg.assignment_submissions.view');
  // A teacher limited to class sections is offered only those; the server narrows the figures the same way.
  const limit = ready ? sectionLimit(access.access, 'asg.assignment_insights') : null;

  const [years, setYears] = useState<Option[]>([]);
  const [sections, setSections] = useState<Option[]>([]);
  const [subjects, setSubjects] = useState<Option[]>([]);
  const [f, setF] = useState<AsgInsightFilters>(NO_FILTERS);
  const [load, setLoad] = useState<Load>({ phase: 'loading' });
  const latest = useRef(0);
  const problem = rangeProblem(f);

  useEffect(() => {
    const opt = (r: Record<string, unknown>[], label: (row: Record<string, unknown>) => string) => r.map((x) => ({ value: String(x.id), label: label(x), yearId: x.yearId ? String(x.yearId) : undefined }));
    api.options('/academic-years').then((r) => setYears(opt(r, (x) => String(x.name)))).catch(() => setYears([]));
    api.options('/class-section-mappings').then((r) => setSections(opt(r, sectionLabel))).catch(() => setSections([]));
    api.options('/subjects').then((r) => setSubjects(opt(r, (x) => String(x.name)))).catch(() => setSubjects([]));
  }, [api]);

  const reload = useCallback(async () => {
    if (rangeProblem(f)) return;
    const mine = ++latest.current;
    setLoad((l) => (l.phase === 'ready' ? l : { phase: 'loading' }));
    try {
      const [dash, trend] = await Promise.all([api.dashboard(f), api.trend(f)]);
      if (mine === latest.current) setLoad({ phase: 'ready', dash, trend });
    } catch (e) {
      if (mine === latest.current) setLoad({ phase: 'error', message: e instanceof Error ? e.message : 'Something went wrong.' });
    }
  }, [api, f]);
  useEffect(() => {
    void reload();
  }, [reload]);

  const dash = load.phase === 'ready' ? load.dash : null;
  const shownYear = f.yearId || dash?.yearId || '';
  const sectionOptions = sections.filter((s) => (!limit || limit.has(s.value)) && (!shownYear || !s.yearId || s.yearId === shownYear));
  const drill: Drill = (list, extra = {}) => ((list === 'assignments' ? canAssignments : canSubs) ? drillHref(list, dash?.yearId ?? f.yearId, f, extra) : null);
  const set = (k: keyof AsgInsightFilters) => (v: string) => setF((x) => ({ ...x, [k]: v, ...(k === 'yearId' ? { classSectionId: '' } : {}) }));
  const fig = dash?.figures;

  return (
    <section className="space-y-6 print:space-y-4">
      <PageHeader
        eyebrow="Assignments"
        title="Assignment insights"
        description={dash ? `${dash.yearName}. Published and closed assignments only; drafts and withdrawn work are left out.` : 'How much set work comes back, on time and scored.'}
        actions={
          <Button type="button" variant="secondary" onClick={() => window.print()} className="print:hidden">
            <Printer aria-hidden="true" className="size-4" /> Print
          </Button>
        }
      />
      <Card className="p-4 print:hidden">
        <form role="search" aria-label="Filter the figures" className="flex flex-wrap items-end gap-3" onSubmit={(e) => e.preventDefault()}>
          <label className="flex flex-col gap-1 text-sm text-fg-muted">
            Academic year
            <select className={CONTROL} value={f.yearId} onChange={(e) => set('yearId')(e.target.value)}>
              <option value="">Current year</option>
              {years.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm text-fg-muted">
            Due from
            <input type="date" className={CONTROL} value={f.from} onChange={(e) => set('from')(e.target.value)} />
          </label>
          <label className="flex flex-col gap-1 text-sm text-fg-muted">
            Due to
            <input type="date" className={CONTROL} value={f.to} onChange={(e) => set('to')(e.target.value)} />
          </label>
          <label className="flex flex-col gap-1 text-sm text-fg-muted">
            Class section
            <select className={CONTROL} value={f.classSectionId} onChange={(e) => set('classSectionId')(e.target.value)}>
              <option value="">{limit ? 'All my class sections' : 'All class sections'}</option>
              {sectionOptions.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm text-fg-muted">
            Subject
            <select className={CONTROL} value={f.subjectId} onChange={(e) => set('subjectId')(e.target.value)}>
              <option value="">All subjects</option>
              {subjects.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>
          {problem ? (
            <p role="alert" className="basis-full text-sm text-danger">
              {problem}
            </p>
          ) : null}
        </form>
      </Card>

      {load.phase === 'loading' ? (
        <div role="status" className="h-32 animate-pulse rounded-lg bg-subtle">
          <span className="sr-only">Loading assignment insights…</span>
        </div>
      ) : null}
      {load.phase === 'error' ? (
        <div role="alert" className="space-y-3 rounded-lg border border-danger-line bg-surface p-6 shadow-soft">
          <p className="text-fg">{load.message}</p>
          <Button variant="secondary" onClick={() => void reload()}>
            <RefreshCw aria-hidden="true" className="size-4" /> Try again
          </Button>
        </div>
      ) : null}

      {dash && fig && fig.assignments === 0 ? (
        <Card className="px-6 py-16 text-center">
          <span className="mx-auto flex size-12 items-center justify-center rounded-full bg-accent-subtle text-accent-fg">
            <NotebookPen aria-hidden="true" className="size-5" />
          </span>
          <h2 className="mt-4 font-display text-xl font-semibold text-fg">No assignments to count yet</h2>
          <p className="mx-auto mt-1.5 max-w-sm text-sm text-fg-muted">Only published or closed assignments are counted. Choose other filters, or publish an assignment.</p>
          {canAssignments ? (
            <Link to="/assignments" className="mt-5 inline-flex h-10 items-center gap-2 rounded-md border border-line bg-surface px-4 text-sm font-medium text-fg shadow-soft hover:border-line-strong focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent-subtle">
              Open assignments <ArrowUpRight aria-hidden="true" className="size-4" />
            </Link>
          ) : null}
        </Card>
      ) : null}

      {dash && fig && fig.assignments > 0 && load.phase === 'ready' ? (
        <>
          <ul aria-label="Key figures" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
            <Kpi label="Assignments" value={count(fig.assignments)} hint="Published or closed" to={drill('assignments')} drillLabel="Assignments, open the list" />
            <Kpi label="Handed in" value={formatBp(fig.submissionBp)} hint={`${count(fig.submitted)} of ${count(fig.recipients)} expected`} to={drill('assignment-submissions')} drillLabel="Handed in, open the submissions" />
            <Kpi label="Late" value={count(fig.late)} hint={`of ${count(fig.submitted)} handed in`} to={drill('assignment-submissions', { late: 'true' })} drillLabel="Late, open the late submissions" />
            <Kpi label="To review" value={count(fig.pendingReview)} hint="Handed in, not yet reviewed" to={drill('assignment-submissions', { stage: 'submitted' })} drillLabel="To review, open the submissions waiting" />
            <Kpi label="Average score" value={formatBp(fig.averageScoreBp)} hint={fig.scored ? `of the maximum, over ${count(fig.scored)} scored` : 'Nothing scored yet'} to={drill('assignment-submissions')} drillLabel="Average score, open the submissions" />
          </ul>
          <div className="print:break-inside-avoid">
            <Trend t={load.trend} f={f} drill={drill} />
          </div>
          <SliceTable title="By class section" rows={dash.byClassSection} filter="classSectionId" drill={drill} empty="No class section has counted assignments." />
          <SliceTable title="By subject" rows={dash.bySubject} filter="subjectId" drill={drill} empty="No subject has counted assignments." />
          <SliceTable title="By teacher" rows={dash.byTeacher} filter="teacherId" drill={drill} empty="No teacher has counted assignments." drafts={showsDrafts(dash.byTeacher)} />
          {dash.recent.length ? <Recent d={dash} canSubs={canSubs} /> : null}
        </>
      ) : null}
    </section>
  );
}
