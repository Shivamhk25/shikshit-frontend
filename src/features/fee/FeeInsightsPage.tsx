import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Printer } from 'lucide-react';
import { Button, Card, PageHeader, cx } from '../../design-system';
import { useAccessState } from '../../shell/AccessProvider';
import { useAuth } from '../../shell/AuthProvider';
import { CONTROL } from '../stu/ElectiveParts';
import { formatPaise } from './money';
import { createReportsApi, formatBp, monthName, ReportError, sliceBp, type FeeDashboard, type FeeTrend, type Slice } from './reports';

type Opt = { id: string; name: string };

function Kpi({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <li className="rounded-lg border border-line-subtle bg-surface p-5 shadow-card">
      <span className="text-sm text-fg-muted">{label}</span>
      <span className="mt-2 block font-display text-3xl font-semibold tracking-tight tabular-nums text-fg">{value}</span>
      {hint ? <span className="mt-1 block text-sm text-fg-muted">{hint}</span> : null}
    </li>
  );
}

/** One table of slices (classes or schedules) with a collected bar; the percentage is always written next to it. */
function SliceTable({ title, rows, link }: { title: string; rows: Slice[]; link?: (s: Slice) => string | null }) {
  return (
    <Card className="overflow-x-auto" tabIndex={0} role="region" aria-label={title}>
      <table className="w-full text-left text-sm">
        <caption className="px-5 pt-4 text-left font-display text-lg font-semibold text-fg">{title}</caption>
        <thead className="border-b border-line-subtle text-[11px] uppercase tracking-[0.08em] text-fg-subtle">
          <tr>
            {['Name', 'Net billed', 'Collected', 'Outstanding', 'Collected share'].map((h, i) => (
              <th key={h} scope="col" className={cx('whitespace-nowrap px-5 py-3 font-semibold', i > 0 && i < 4 && 'text-right')}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td colSpan={5} className="px-5 py-10 text-center text-fg-muted">
                Nothing billed yet.
              </td>
            </tr>
          ) : null}
          {rows.map((s) => {
            const bp = sliceBp(s.figures);
            const to = link?.(s) ?? null;
            return (
              <tr key={s.id} className="border-b border-line-subtle last:border-0">
                <th scope="row" className="px-5 py-3 font-medium text-fg">
                  {to ? (
                    <Link to={to} className="underline-offset-2 hover:underline">
                      {s.name}
                    </Link>
                  ) : (
                    s.name
                  )}
                  {s.dueDate ? <span className="block text-xs font-normal text-fg-subtle">due {s.dueDate}</span> : null}
                </th>
                <td className="whitespace-nowrap px-5 py-3 text-right tabular-nums">{formatPaise(s.figures.net)}</td>
                <td className="whitespace-nowrap px-5 py-3 text-right tabular-nums">{formatPaise(s.figures.collected)}</td>
                <td className="whitespace-nowrap px-5 py-3 text-right tabular-nums">{formatPaise(s.figures.outstanding)}</td>
                <td className="px-5 py-3">
                  <span className="flex items-center gap-3">
                    <span aria-hidden="true" className="h-2 w-28 overflow-hidden rounded-full bg-subtle">
                      <span className="block h-full rounded-full bg-success" style={{ width: `${Math.min(100, bp / 100)}%` }} />
                    </span>
                    <span className="tabular-nums text-fg-muted">{formatBp(bp)}</span>
                  </span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </Card>
  );
}

/** FEE-07 Fee insights: a year's billed, collected and outstanding, by class, by schedule and by month. */
export function FeeInsightsPage() {
  const { session } = useAuth();
  const api = useMemo(() => createReportsApi(session), [session]);
  const access = useAccessState();
  const canView = access.phase === 'ready' && access.access.can('fee.fee_insights.view');
  const canRegister = access.phase === 'ready' && access.access.can('fee.student_fee_collection_register.view');
  const [years, setYears] = useState<Opt[]>([]);
  const [classes, setClasses] = useState<Opt[]>([]);
  const [yearId, setYearId] = useState('');
  const [classId, setClassId] = useState('');
  const [dash, setDash] = useState<FeeDashboard | null>(null);
  const [trend, setTrend] = useState<FeeTrend | null>(null);
  const [error, setError] = useState('');
  const latest = useRef(0);

  useEffect(() => {
    api.options('/academic-years').then((r) => setYears(r.map((x) => ({ id: x.id ?? '', name: x.name ?? '' })))).catch(() => setYears([]));
    api.options('/classes').then((r) => setClasses(r.map((x) => ({ id: x.id ?? '', name: x.name ?? '' })))).catch(() => setClasses([]));
  }, [api]);
  const reload = useCallback(async () => {
    const mine = ++latest.current;
    setError('');
    try {
      const [d, t] = await Promise.all([api.dashboard(yearId, classId), api.trend(yearId, classId)]);
      if (mine !== latest.current) return;
      setDash(d);
      setTrend(t);
    } catch (e) {
      if (mine === latest.current) setError(e instanceof ReportError ? e.message : 'Something went wrong.');
    }
  }, [api, yearId, classId]);
  useEffect(() => {
    void reload();
  }, [reload]);

  if (access.phase === 'ready' && !canView) return null;
  const f = dash?.figures;
  const maxMonth = Math.max(1, ...(trend?.months ?? []).map((m) => m.collected));

  return (
    <section className="space-y-6">
      <PageHeader title="Fee insights" description={dash ? `${dash.yearName}${classId ? ` · ${classes.find((c) => c.id === classId)?.name ?? ''}` : ''}. Late fees paid are counted as penalty, not as billed; outstanding includes late fees accrued today.` : 'Billed, collected and outstanding fees.'} />
      <div className="flex flex-wrap items-center gap-3 print:hidden">
        <select aria-label="Academic year" className={CONTROL} value={yearId} onChange={(e) => setYearId(e.target.value)}>
          <option value="">Current year</option>
          {years.map((y) => (
            <option key={y.id} value={y.id}>
              {y.name}
            </option>
          ))}
        </select>
        <select aria-label="Class" className={CONTROL} value={classId} onChange={(e) => setClassId(e.target.value)}>
          <option value="">All classes</option>
          {classes.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <Button variant="secondary" onClick={() => window.print()}>
          <Printer aria-hidden="true" className="size-4" /> Print
        </Button>
      </div>

      {error ? (
        <div role="alert" className="space-y-3 rounded-lg border border-danger-line bg-surface p-6 shadow-soft">
          <p className="text-fg">{error}</p>
          <Button variant="secondary" onClick={() => void reload()}>
            Try again
          </Button>
        </div>
      ) : !dash || !f ? (
        <p role="status" className="text-sm text-fg-muted">
          Loading fee insights…
        </p>
      ) : (
        <>
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4" aria-label="Key figures">
            <Kpi label="Net billed" value={formatPaise(f.net)} hint={`${formatPaise(f.billed)} billed less ${formatPaise(f.concession)} concessions`} />
            <Kpi label="Collected" value={formatPaise(f.collected)} hint={`${formatBp(dash.efficiencyBp)} of net billed`} />
            <Kpi label="Outstanding" value={formatPaise(f.outstanding)} hint={f.lateFeeDue ? `Includes ${formatPaise(f.lateFeeDue)} of late fees accrued` : undefined} />
            <Kpi label="Late fees paid" value={formatPaise(dash.penalty)} hint={dash.refunded ? `${formatPaise(dash.refunded)} refunded this year` : 'No refunds this year'} />
          </ul>
          <SliceTable title="By fee schedule" rows={dash.bySchedule} link={canRegister ? (s) => `/student-fee-collection-registers?scheduleId=${s.id}${classId ? `&classId=${classId}` : ''}` : undefined} />
          <SliceTable title="By class" rows={dash.byClass} />
          <Card className="overflow-x-auto" tabIndex={0} role="region" aria-label="Month by month">
            <table className="w-full text-left text-sm">
              <caption className="px-5 pt-4 text-left font-display text-lg font-semibold text-fg">Month by month</caption>
              <thead className="border-b border-line-subtle text-[11px] uppercase tracking-[0.08em] text-fg-subtle">
                <tr>
                  <th scope="col" className="px-5 py-3 font-semibold">Month</th>
                  <th scope="col" className="px-5 py-3 text-right font-semibold">Taken</th>
                  <th scope="col" className="px-5 py-3 text-right font-semibold">Refunded</th>
                  <th scope="col" className="px-5 py-3 font-semibold">
                    <span className="sr-only">Bar</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {trend?.months.length ? null : (
                  <tr>
                    <td colSpan={4} className="px-5 py-10 text-center text-fg-muted">
                      No payments this year yet.
                    </td>
                  </tr>
                )}
                {trend?.months.map((m) => (
                  <tr key={m.month} className="border-b border-line-subtle last:border-0">
                    <th scope="row" className="whitespace-nowrap px-5 py-3 font-medium text-fg">{monthName(m.month)}</th>
                    <td className="whitespace-nowrap px-5 py-3 text-right tabular-nums">{formatPaise(m.collected)}</td>
                    <td className="whitespace-nowrap px-5 py-3 text-right tabular-nums text-fg-muted">{m.refunded ? formatPaise(m.refunded) : '—'}</td>
                    <td className="w-1/2 px-5 py-3">
                      <span aria-hidden="true" className="block h-2 rounded-full bg-info" style={{ width: `${Math.max(2, Math.round((m.collected / maxMonth) * 100))}%` }} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        </>
      )}
    </section>
  );
}
