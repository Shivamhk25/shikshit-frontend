import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BarChart3, Download, Printer, RefreshCw } from 'lucide-react';
import { Button, Card, PageHeader, cx } from '../../design-system';
import { createCrudClient } from '../../crud/client';
import { useAuth } from '../../shell/AuthProvider';
import { API_BASE } from '../../shell/web-session';
import { createAttendanceInsightsApi, formatRate, indiaDay, insightsCsv, rangeProblem, type AttendanceInsights, type AttendanceInsightsApi, type InsightFilters, type InsightStudent } from './insights';

type Option = { value: string; label: string };
type Load = { phase: 'idle' } | { phase: 'loading' } | { phase: 'error'; message: string } | { phase: 'ready'; data: AttendanceInsights };

const CONTROL = 'h-10 rounded-md border border-line bg-surface px-3 text-sm text-fg shadow-soft hover:border-line-strong focus-visible:border-accent focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent-subtle';

function useOptions(endpoint: string): Option[] {
  const { session } = useAuth();
  const [opts, setOpts] = useState<Option[]>([]);
  useEffect(() => {
    let live = true;
    createCrudClient<Record<string, unknown> & { id: string }, never>(session, API_BASE, endpoint)
      .list({ page: 1, pageSize: 200, sort: undefined })
      .then((r) => live && setOpts(r.items.map((row) => ({ value: String(row.id), label: String(row.name) }))))
      .catch(() => live && setOpts([]));
    return () => {
      live = false;
    };
  }, [session, endpoint]);
  return opts;
}

function Kpi({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <li className="rounded-lg border border-line-subtle bg-surface p-5 shadow-card">
      <span className="text-sm text-fg-muted">{label}</span>
      <span className="mt-2 block font-display text-4xl font-semibold tracking-tight text-fg">{value}</span>
      {hint ? <span className="mt-1 block text-sm text-fg-muted">{hint}</span> : null}
    </li>
  );
}

function Trend({ d }: { d: AttendanceInsights }) {
  const [showTable, setShowTable] = useState(false);
  const summary = `Daily attendance rate from ${d.from} to ${d.to}. The same figures are in the table.`;
  return (
    <Card className="space-y-4 p-6" role="region" aria-labelledby="att-trend-title">
      <div>
        <h2 id="att-trend-title" className="font-display text-lg font-semibold text-fg">Day by day</h2>
        <p className="text-sm text-fg-muted">Attendance rate on each day attendance was saved.</p>
      </div>
      {d.trend.length === 0 ? <p className="text-sm text-fg-muted">No attendance was saved in these dates.</p> : (
        <div role="img" aria-label={summary} className="flex h-44 items-end gap-1 border-b border-line">
          {d.trend.map((t) => <span key={t.date} title={`${t.date}: ${formatRate(t.rate)}`} className="block min-w-0 max-w-6 flex-1 rounded-t-sm bg-brand-ink" style={{ height: `${t.rate === null ? 0 : Math.max(2, t.rate)}%` }} />)}
        </div>
      )}
      <Button type="button" variant="ghost" size="sm" aria-expanded={showTable} aria-controls="att-trend-table" onClick={() => setShowTable(!showTable)} className="print:hidden">
        {showTable ? 'Hide the table' : 'Show as a table'}
      </Button>
      <div id="att-trend-table" className={cx('overflow-x-auto', showTable ? '' : 'sr-only print:not-sr-only')}>
        <table className="w-full text-left text-sm">
          <caption className="sr-only">Marks for each day</caption>
          <thead>
            <tr className="border-b border-line text-fg-muted">
              {['Date', 'Present', 'Absent', 'Late', 'Half day', 'Holiday', 'Rate'].map((h, i) => <th key={h} scope="col" className={cx('py-2 pr-4 font-medium', i ? 'text-right' : '')}>{h}</th>)}
            </tr>
          </thead>
          <tbody>
            {d.trend.map((t) => (
              <tr key={t.date} className="border-b border-line-subtle last:border-0">
                <th scope="row" className="py-2 pr-4 font-normal text-fg">{t.date}</th>
                {[t.counts.present, t.counts.absent, t.counts.late, t.counts.halfDay, t.counts.holiday].map((n, i) => <td key={i} className="py-2 pr-4 text-right tabular-nums">{n}</td>)}
                <td className="py-2 pr-4 text-right tabular-nums">{formatRate(t.rate)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

function People({ title, id, rows, empty, extra }: { title: string; id: string; rows: InsightStudent[]; empty: string; extra: (s: InsightStudent) => string }) {
  return (
    <Card className="space-y-3 p-6" role="region" aria-labelledby={id}>
      <h2 id={id} className="font-display text-lg font-semibold text-fg">{title}</h2>
      {rows.length === 0 ? <p className="text-sm text-fg-muted">{empty}</p> : (
        <ul className="divide-y divide-line-subtle">
          {rows.map((s) => (
            <li key={s.studentId} className="flex items-center justify-between gap-3 py-2 text-sm">
              <span><span className="font-medium text-fg">{s.name}</span> <span className="text-fg-muted">{s.registrationCode} · {s.className} {s.sectionName}</span></span>
              <span className="tabular-nums text-fg">{extra(s)}</span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/** ATT-06 Attendance insights: how many came, day by day, who was away on the last day and who is below the threshold. */
export function AttendanceInsightsPage({ api: given }: { api?: AttendanceInsightsApi }) {
  const { session } = useAuth();
  const api = useMemo(() => given ?? createAttendanceInsightsApi(session), [given, session]);
  const years = useOptions('/academic-years');
  const classes = useOptions('/classes');
  const [f, setF] = useState<InsightFilters>({ yearId: '', classId: '', from: indiaDay(-29), to: indiaDay(0), threshold: 75 });
  const [load, setLoad] = useState<Load>({ phase: 'idle' });
  const seq = useRef(0);
  const problem = f.yearId ? rangeProblem(f) : '';

  useEffect(() => {
    if (!f.yearId && years.length) setF((x) => ({ ...x, yearId: years[0].value }));
  }, [years, f.yearId]);

  const fetchData = useCallback(async () => {
    if (!f.yearId || rangeProblem(f)) return;
    const mine = ++seq.current;
    setLoad((l) => (l.phase === 'ready' ? l : { phase: 'loading' }));
    try {
      const data = await api.get(f);
      if (mine === seq.current) setLoad({ phase: 'ready', data });
    } catch (e) {
      if (mine === seq.current) setLoad({ phase: 'error', message: e instanceof Error ? e.message : 'Something went wrong.' });
    }
  }, [api, f]);
  useEffect(() => {
    void fetchData();
  }, [fetchData]);

  const data = load.phase === 'ready' ? load.data : null;
  const set = (k: keyof InsightFilters) => (v: string) => setF({ ...f, [k]: k === 'threshold' ? Number(v) : v });

  return (
    <section className="space-y-6 print:space-y-4">
      <PageHeader
        eyebrow="Attendance"
        title="Attendance insights"
        description="How many students came, day by day, and who needs attention."
        actions={
          <>
            <Button type="button" variant="secondary" disabled={!data} onClick={() => data && download(`attendance-${data.from}-${data.to}.csv`, insightsCsv(data))} className="print:hidden">
              <Download aria-hidden="true" className="size-4" /> Export CSV
            </Button>
            <Button type="button" variant="secondary" onClick={() => window.print()} className="print:hidden">
              <Printer aria-hidden="true" className="size-4" /> Print
            </Button>
          </>
        }
      />
      <Card className="p-4 print:hidden">
        <form role="search" aria-label="Filter the figures" className="flex flex-wrap items-end gap-3" onSubmit={(e) => e.preventDefault()}>
          <label className="flex flex-col gap-1 text-sm text-fg-muted">
            Academic year
            <select className={CONTROL} value={f.yearId} onChange={(e) => set('yearId')(e.target.value)}>
              {years.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm text-fg-muted">
            Class
            <select className={CONTROL} value={f.classId} onChange={(e) => set('classId')(e.target.value)}>
              <option value="">All classes</option>
              {classes.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm text-fg-muted">
            From
            <input type="date" className={CONTROL} value={f.from} onChange={(e) => set('from')(e.target.value)} />
          </label>
          <label className="flex flex-col gap-1 text-sm text-fg-muted">
            To
            <input type="date" className={CONTROL} value={f.to} onChange={(e) => set('to')(e.target.value)} />
          </label>
          <label className="flex flex-col gap-1 text-sm text-fg-muted">
            Below (%)
            <input type="number" min={1} max={100} className={cx(CONTROL, 'w-24')} value={f.threshold} onChange={(e) => set('threshold')(e.target.value)} />
          </label>
          {problem ? <p role="alert" className="basis-full text-sm text-danger">{problem}</p> : null}
        </form>
      </Card>
      <p className="hidden text-sm text-fg-muted print:block">{`${years.find((y) => y.value === f.yearId)?.label ?? ''} · ${f.classId ? classes.find((c) => c.value === f.classId)?.label : 'All classes'} · ${f.from} to ${f.to}`}</p>

      {load.phase === 'loading' ? <div role="status" className="h-32 animate-pulse rounded-lg bg-subtle"><span className="sr-only">Loading attendance insights…</span></div> : null}
      {load.phase === 'error' ? (
        <div role="alert" className="space-y-3 rounded-lg border border-danger-line bg-surface p-6 shadow-soft">
          <p className="text-fg">{load.message}</p>
          <Button variant="secondary" onClick={() => void fetchData()}><RefreshCw aria-hidden="true" className="size-4" /> Try again</Button>
        </div>
      ) : null}

      {data && data.counts.total === 0 ? (
        <Card className="px-6 py-16 text-center">
          <span className="mx-auto flex size-12 items-center justify-center rounded-full bg-accent-subtle text-accent-fg"><BarChart3 aria-hidden="true" className="size-5" /></span>
          <h2 className="mt-4 font-display text-xl font-semibold text-fg">No attendance saved in these dates</h2>
          <p className="mx-auto mt-1.5 max-w-sm text-sm text-fg-muted">Choose other dates, or capture attendance first.</p>
        </Card>
      ) : null}

      {data && data.counts.total > 0 ? (
        <>
          <ul aria-label="Key figures" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Kpi label="Attendance rate" value={formatRate(data.rate)} hint="Present, late and half days, holidays left out" />
            <Kpi label="Days saved" value={String(data.registers)} hint="Class sections times days" />
            <Kpi label="Absent marks" value={String(data.counts.absent)} hint={`of ${data.counts.total} marks`} />
            <Kpi label="Late marks" value={String(data.counts.late)} />
          </ul>
          <div className="print:break-inside-avoid"><Trend d={data} /></div>
          <div className="grid gap-6 lg:grid-cols-2 print:break-inside-avoid">
            <People title={`Absent on ${data.to}`} id="att-absent-title" rows={data.absentees} empty="Nobody was marked absent that day." extra={(s) => s.statusName ?? ''} />
            <People title={`Below ${data.threshold}%`} id="att-defaulters-title" rows={data.defaulters} empty="Everyone is at or above the threshold." extra={(s) => `${formatRate(s.rate)} of ${s.days} days`} />
          </div>
        </>
      ) : null}
    </section>
  );
}
