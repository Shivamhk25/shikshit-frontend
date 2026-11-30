import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Inbox, Printer, Search } from 'lucide-react';
import { Button, Card, PageHeader, cx } from '../../design-system';
import { useAccessState } from '../../shell/AccessProvider';
import { useAuth } from '../../shell/AuthProvider';
import { CONTROL } from '../stu/ElectiveParts';
import { formatPaise } from './money';
import { createReportsApi, PAGE_SIZE, REGISTER_STATUSES, ReportError, type RegisterPage as Page } from './reports';

type Opt = { id: string; name: string };

const TONE: Record<string, string> = { paid: 'text-success', partial: 'text-warning', unpaid: 'text-danger' };
const STATUS_LABEL: Record<string, string> = Object.fromEntries(REGISTER_STATUSES.map((s) => [s.value, s.label]));

const COLUMNS: { label: string; sort?: string; money?: boolean }[] = [
  { label: 'Student', sort: 'studentName' },
  { label: 'Class', sort: 'className' },
  { label: 'Billed', sort: 'billed', money: true },
  { label: 'Concession', money: true },
  { label: 'Paid', sort: 'paid', money: true },
  { label: 'Late fee', money: true },
  { label: 'Due', sort: 'due', money: true },
  { label: 'Status' },
];

/** FEE-17 Fee collection register: for one schedule, what every enrolled student was billed, paid and still owes. */
export function RegisterPage() {
  const { session } = useAuth();
  const api = useMemo(() => createReportsApi(session), [session]);
  const access = useAccessState();
  const canView = access.phase === 'ready' && access.access.can('fee.student_fee_collection_register.view');
  const [params] = useSearchParams();
  const [schedules, setSchedules] = useState<Opt[]>([]);
  const [classes, setClasses] = useState<Opt[]>([]);
  const [scheduleId, setScheduleId] = useState(params.get('scheduleId') ?? '');
  const [classId, setClassId] = useState(params.get('classId') ?? '');
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState('className,studentName');
  const [page, setPage] = useState(1);
  const [data, setData] = useState<Page | null>(null);
  const [error, setError] = useState('');
  const latest = useRef(0);

  useEffect(() => {
    api.options('/fee-schedules').then((r) => setSchedules(r.map((x) => ({ id: x.id ?? '', name: x.name ?? '' })))).catch(() => setSchedules([]));
    api.options('/classes').then((r) => setClasses(r.map((x) => ({ id: x.id ?? '', name: x.name ?? '' })))).catch(() => setClasses([]));
  }, [api]);
  useEffect(() => {
    const t = setTimeout(() => {
      setQuery(search.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [search]);

  const reload = useCallback(async () => {
    if (!scheduleId) return;
    const mine = ++latest.current;
    setError('');
    try {
      const r = await api.register({ scheduleId, classId, status, search: query, sort, page });
      if (mine === latest.current) setData(r);
    } catch (e) {
      if (mine === latest.current) setError(e instanceof ReportError ? e.message : 'Something went wrong.');
    }
  }, [api, scheduleId, classId, status, query, sort, page]);
  useEffect(() => {
    void reload();
  }, [reload]);

  const pick = (set: (v: string) => void) => (e: { target: { value: string } }) => {
    set(e.target.value);
    setPage(1);
  };
  const sortKey = sort.split(',')[0].replace(/^-/, '');
  const descending = sort.startsWith('-');
  const toggleSort = (key: string) => {
    setSort(sortKey === key && !descending ? `-${key}` : key);
    setPage(1);
  };
  const total = data?.page.total ?? 0;
  const lastPage = Math.max(1, Math.ceil(total / PAGE_SIZE));

  if (access.phase === 'ready' && !canView) return null;

  return (
    <section className="space-y-4">
      <PageHeader
        title="Fee collection register"
        description={data ? `${data.scheduleName}, ${data.yearName} · due ${data.dueDate} · ${data.totals.students} ${data.totals.students === 1 ? 'student' : 'students'}` : 'What every student was billed, paid and still owes for a fee schedule, with late fees accrued today.'}
      />
      <div className="flex flex-wrap items-center gap-3 print:hidden">
        <select aria-label="Fee schedule" className={CONTROL} value={scheduleId} onChange={pick(setScheduleId)}>
          <option value="">Choose a fee schedule</option>
          {schedules.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
        <select aria-label="Class" className={CONTROL} value={classId} onChange={pick(setClassId)}>
          <option value="">All classes</option>
          {classes.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <select aria-label="Status" className={CONTROL} value={status} onChange={pick(setStatus)}>
          <option value="">Every status</option>
          {REGISTER_STATUSES.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </select>
        <div className="relative w-full max-w-xs">
          <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-fg-subtle" />
          <input type="search" aria-label="Search students" placeholder="Search by name or code" value={search} onChange={(e) => setSearch(e.target.value)} className={cx(CONTROL, 'w-full pl-10 placeholder:text-fg-subtle')} />
        </div>
        {data ? (
          <Button variant="secondary" onClick={() => window.print()}>
            <Printer aria-hidden="true" className="size-4" /> Print
          </Button>
        ) : null}
      </div>

      {!scheduleId ? (
        <Card className="p-10 text-center text-fg-muted">Choose a fee schedule to see its register.</Card>
      ) : error ? (
        <div role="alert" className="space-y-3 rounded-lg border border-danger-line bg-surface p-6 shadow-soft">
          <p className="text-fg">{error}</p>
          <Button variant="secondary" onClick={() => void reload()}>
            Try again
          </Button>
        </div>
      ) : (
        <Card className="overflow-x-auto" tabIndex={0} role="region" aria-label="Fee collection register">
          <table className="w-full text-left text-sm" aria-busy={!data}>
            <caption className="sr-only">Fee collection register</caption>
            <thead className="border-b border-line-subtle text-[11px] uppercase tracking-[0.08em] text-fg-subtle">
              <tr>
                {COLUMNS.map((c) => (
                  <th key={c.label} scope="col" aria-sort={c.sort && sortKey === c.sort ? (descending ? 'descending' : 'ascending') : undefined} className={cx('whitespace-nowrap px-5 py-3.5 font-semibold', c.money && 'text-right')}>
                    {c.sort ? (
                      <button type="button" className="inline-flex items-center gap-1 uppercase tracking-[inherit] hover:text-fg" onClick={() => toggleSort(c.sort!)}>
                        {c.label}
                        {sortKey === c.sort ? <span aria-hidden="true">{descending ? '↓' : '↑'}</span> : null}
                      </button>
                    ) : (
                      c.label
                    )}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data && data.items.length === 0 ? (
                <tr>
                  <td colSpan={COLUMNS.length} className="px-5 py-16 text-center text-fg-muted">
                    <Inbox aria-hidden="true" className="mx-auto mb-3 size-6 text-fg-subtle" />
                    {query || status || classId ? 'No students match.' : 'No enrolled students are billed by this schedule.'}
                  </td>
                </tr>
              ) : null}
              {data?.items.map((r) => (
                <tr key={r.studentId} className="border-b border-line-subtle last:border-0 hover:bg-canvas">
                  <td className="px-5 py-3">
                    <span className="font-medium text-fg">{r.studentName}</span>
                    <span className="block whitespace-nowrap text-xs text-fg-subtle">
                      {r.registrationCode}
                      {r.rollNumber ? ` · roll ${r.rollNumber}` : ''}
                    </span>
                  </td>
                  <td className="whitespace-nowrap px-5 py-3 text-fg-muted">
                    {r.className} {r.sectionName}
                  </td>
                  <td className="whitespace-nowrap px-5 py-3 text-right tabular-nums">{formatPaise(r.billed)}</td>
                  <td className="whitespace-nowrap px-5 py-3 text-right tabular-nums text-fg-muted">{r.concession ? formatPaise(r.concession) : '—'}</td>
                  <td className="whitespace-nowrap px-5 py-3 text-right tabular-nums">{formatPaise(r.paid)}</td>
                  <td className="whitespace-nowrap px-5 py-3 text-right tabular-nums text-fg-muted">{r.lateFee ? formatPaise(r.lateFee) : '—'}</td>
                  <td className="whitespace-nowrap px-5 py-3 text-right font-medium tabular-nums text-fg">{formatPaise(r.due)}</td>
                  <td className={cx('whitespace-nowrap px-5 py-3 font-medium', TONE[r.status])}>{STATUS_LABEL[r.status]}</td>
                </tr>
              ))}
            </tbody>
            {data && data.items.length > 0 ? (
              <tfoot className="border-t-2 border-line font-semibold text-fg">
                <tr>
                  <th scope="row" colSpan={2} className="px-5 py-3 text-left">
                    Total ({data.totals.students})
                  </th>
                  <td className="px-5 py-3 text-right tabular-nums">{formatPaise(data.totals.billed)}</td>
                  <td className="px-5 py-3 text-right tabular-nums">{formatPaise(data.totals.concession)}</td>
                  <td className="px-5 py-3 text-right tabular-nums">{formatPaise(data.totals.paid)}</td>
                  <td className="px-5 py-3 text-right tabular-nums">{formatPaise(data.totals.lateFee)}</td>
                  <td className="px-5 py-3 text-right tabular-nums">{formatPaise(data.totals.due)}</td>
                  <td />
                </tr>
              </tfoot>
            ) : null}
          </table>
        </Card>
      )}

      {data && total > PAGE_SIZE ? (
        <nav className="flex items-center justify-end gap-2 text-sm print:hidden" aria-label="Pagination">
          <Button size="sm" variant="secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>
            <ChevronLeft aria-hidden="true" className="size-4" />
            Previous
          </Button>
          <Button size="sm" variant="secondary" disabled={page >= lastPage} onClick={() => setPage(page + 1)}>
            Next
            <ChevronRight aria-hidden="true" className="size-4" />
          </Button>
        </nav>
      ) : null}
    </section>
  );
}
