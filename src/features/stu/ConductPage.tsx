import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Eye, Inbox, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button, Card, ConfirmDialog, PageHeader, cx } from '../../design-system';
import { useAccessState } from '../../shell/AccessProvider';
import { useAuth } from '../../shell/AuthProvider';
import { formatDate } from '../adm/dates';
import { KindPill, SeverityPill, ConductDetail } from './ConductDetail';
import { ConductSheet } from './ConductSheet';
import { allowedActions, ConductError, createConductApi, KINDS, PAGE_SIZE, SEVERITIES, type ConductAction, type ConductPerms, type ConductRecord } from './conduct';

const CONTROL = 'h-10 rounded-md border border-line bg-surface px-3 text-sm text-fg shadow-soft hover:border-line-strong focus-visible:border-accent focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent-subtle';

type Editing = { mode: 'create' } | { mode: 'edit'; row: ConductRecord };

const COLUMNS: { key: string; label: string; sort?: string }[] = [
  { key: 'student', label: 'Student', sort: 'studentName' },
  { key: 'kind', label: 'Kind', sort: 'kind' },
  { key: 'severity', label: 'Severity', sort: 'severity' },
  { key: 'happenedOn', label: 'Date', sort: 'happenedOn' },
  { key: 'what', label: 'What happened' },
  { key: 'family', label: 'Family told' },
];

/** STU-06 Student conduct: merit and misconduct records on students. The list, the add/edit sheet, the detail and delete. */
export function ConductPage() {
  const { session } = useAuth();
  const api = useMemo(() => createConductApi(session), [session]);
  const access = useAccessState();
  const can = (code: string) => access.phase === 'ready' && access.access.can(code);
  const perms: ConductPerms = { view: can('stu.student_conduct.view'), create: can('stu.student_conduct.create'), edit: can('stu.student_conduct.edit'), delete: can('stu.student_conduct.delete') };
  const canViewStudents = can('stu.students.view');

  const [rows, setRows] = useState<ConductRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [sort, setSort] = useState('-happenedOn');
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState('');
  const [severity, setSeverity] = useState('');
  const [load, setLoad] = useState<'loading' | 'ready' | 'error'>('loading');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const latest = useRef(0);

  const [editing, setEditing] = useState<Editing | null>(null);
  const [detail, setDetail] = useState<ConductRecord | null>(null);
  const [deleting, setDeleting] = useState<ConductRecord | null>(null);
  const [deleteError, setDeleteError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => {
      setQuery(search.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [search]);

  const reload = useCallback(async () => {
    const mine = ++latest.current;
    setLoad('loading');
    try {
      const r = await api.list({ page, pageSize: PAGE_SIZE, sort, search: query, kind, severity });
      if (mine !== latest.current) return;
      setRows(r.items);
      setTotal(r.page.total);
      setLoad('ready');
    } catch (e) {
      if (mine !== latest.current) return;
      setError(e instanceof ConductError ? e.message : 'Something went wrong.');
      setLoad('error');
    }
  }, [api, page, sort, query, kind, severity]);
  useEffect(() => {
    void reload();
  }, [reload]);

  const say = (msg: string) => {
    setNotice(msg);
    toast.success(msg);
  };

  const sortKey = sort.replace(/^-/, '');
  const descending = sort.startsWith('-');
  const toggleSort = (key: string) => {
    setSort(sortKey === key && !descending ? `-${key}` : key);
    setPage(1);
  };

  const act = (a: ConductAction, row: ConductRecord) => {
    if (a === 'view') setDetail(row);
    else if (a === 'edit') setEditing({ mode: 'edit', row });
    else {
      setDeleteError('');
      setDeleting(row);
    }
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    setBusy(true);
    setDeleteError('');
    try {
      await api.remove(deleting.id);
      say(`Conduct record of ${deleting.studentName} deleted.`);
      if (detail?.id === deleting.id) setDetail(null);
      setDeleting(null);
      await reload();
    } catch (e) {
      setDeleteError(e instanceof ConductError ? e.message : 'Something went wrong. Please try again.');
      if (e instanceof ConductError && e.status === 404) void reload();
    } finally {
      setBusy(false);
    }
  };

  const filtered = Boolean(kind || severity);
  const lastPage = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const from = total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const to = Math.min(page * PAGE_SIZE, total);
  const actions = allowedActions(perms);

  if (access.phase === 'ready' && !perms.view) return null;

  return (
    <section className="space-y-4">
      <PageHeader
        title="Student conduct"
        description={total > 0 ? `${total} ${total === 1 ? 'record' : 'records'}` : 'Merit and misconduct records on students.'}
        actions={
          perms.create ? (
            <Button onClick={() => setEditing({ mode: 'create' })}>
              <Plus aria-hidden="true" className="size-4" />
              Add conduct record
            </Button>
          ) : null
        }
      />

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative w-full max-w-sm">
          <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-fg-subtle" />
          <input type="search" aria-label="Search conduct records" placeholder="Search by student name or code" value={search} onChange={(e) => setSearch(e.target.value)} className={cx(CONTROL, 'w-full pl-10 placeholder:text-fg-subtle')} />
        </div>
        <select
          aria-label="Kind"
          className={CONTROL}
          value={kind}
          onChange={(e) => {
            setKind(e.target.value);
            setPage(1);
          }}
        >
          <option value="">All kinds</option>
          {KINDS.map((k) => (
            <option key={k.value} value={k.value}>
              {k.label}
            </option>
          ))}
        </select>
        <select
          aria-label="Severity"
          className={CONTROL}
          value={severity}
          onChange={(e) => {
            setSeverity(e.target.value);
            setPage(1);
          }}
        >
          <option value="">All severities</option>
          {SEVERITIES.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </select>
      </div>

      <div role="status" aria-live="polite" className="sr-only">
        {notice}
      </div>

      {load === 'error' ? (
        <div role="alert" className="space-y-3 rounded-lg border border-danger-line bg-surface p-6 shadow-soft">
          <p className="text-fg">{error}</p>
          <Button variant="secondary" onClick={() => void reload()}>
            Try again
          </Button>
        </div>
      ) : (
        <Card className="overflow-x-auto">
          <table className="w-full text-left text-sm" aria-busy={load === 'loading'}>
            <thead className="border-b border-line-subtle text-[11px] uppercase tracking-[0.08em] text-fg-subtle">
              <tr>
                {COLUMNS.map((c) => (
                  <th key={c.key} scope="col" aria-sort={c.sort && sortKey === c.sort ? (descending ? 'descending' : 'ascending') : undefined} className="whitespace-nowrap px-4 py-3.5 font-semibold">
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
                <th scope="col" className="px-4 py-3.5 text-right font-semibold">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody>
              {load === 'ready' && rows.length === 0 ? (
                <tr>
                  <td colSpan={COLUMNS.length + 1} className="px-5 py-16 text-center text-fg-muted">
                    <Inbox aria-hidden="true" className="mx-auto mb-3 size-6 text-fg-subtle" />
                    {query ? `No conduct records match “${query}”.` : filtered ? 'No conduct records match these filters.' : 'No conduct records yet.'}
                    {!query && !filtered && perms.create ? ' Use “Add conduct record” to note a merit or an incident.' : ''}
                  </td>
                </tr>
              ) : null}
              {load === 'loading' && rows.length === 0 ? (
                <tr>
                  <td colSpan={COLUMNS.length + 1} className="px-5 py-16 text-center text-fg-muted">
                    Loading…
                  </td>
                </tr>
              ) : null}
              {rows.map((r) => (
                <ConductRow key={r.id} row={r} actions={actions} onAction={(a) => act(a, r)} />
              ))}
            </tbody>
          </table>
        </Card>
      )}

      {load === 'ready' && total > 0 ? (
        <nav className="flex items-center justify-between text-sm text-fg-muted" aria-label="Pagination">
          <span>
            Showing {from}–{to} of {total}
          </span>
          <span className="flex items-center gap-2">
            <Button size="sm" variant="secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>
              <ChevronLeft aria-hidden="true" className="size-4" />
              Previous
            </Button>
            <Button size="sm" variant="secondary" disabled={page >= lastPage} onClick={() => setPage(page + 1)}>
              Next
              <ChevronRight aria-hidden="true" className="size-4" />
            </Button>
          </span>
        </nav>
      ) : null}

      {detail && !editing ? <ConductDetail record={detail} actions={actions} onClose={() => setDetail(null)} onAction={(a) => act(a, detail)} /> : null}

      {editing ? (
        <ConductSheet
          api={api}
          record={editing.mode === 'edit' ? editing.row : undefined}
          canViewStudents={canViewStudents}
          onClose={() => setEditing(null)}
          onSaved={(r, created) => {
            setEditing(null);
            if (detail && !created) setDetail(r);
            setNotice(created ? 'Conduct record added.' : 'Conduct record saved.');
            if (created) {
              setPage(1);
              setSort('-happenedOn');
            }
            void reload();
          }}
        />
      ) : null}

      {deleting ? (
        <ConfirmDialog open title={`Delete the conduct record of ${deleting.studentName}?`} onClose={() => setDeleting(null)}>
          <p className="text-sm text-fg-muted">
            The {deleting.kind === 'merit' ? 'merit' : 'misconduct'} record from {formatDate(deleting.happenedOn)} is removed from the student’s file. This cannot be undone here.
          </p>
          {deleteError ? (
            <p role="alert" className="mt-3 text-sm text-danger">
              {deleteError}
            </p>
          ) : null}
          <div className="mt-5 flex gap-2">
            <Button variant="destructive" loading={busy} onClick={() => void confirmDelete()}>
              Delete record
            </Button>
            <Button variant="secondary" onClick={() => setDeleting(null)}>
              Keep it
            </Button>
          </div>
        </ConfirmDialog>
      ) : null}
    </section>
  );
}

/** One row: what the school reads at a glance, and the actions the person may take. */
function ConductRow({ row: r, actions, onAction }: { row: ConductRecord; actions: ConductAction[]; onAction: (a: ConductAction) => void }) {
  const has = (a: ConductAction) => actions.includes(a);
  const who = `${r.studentName} (${r.registrationCode})`;
  return (
    <tr className="border-b border-line-subtle transition-colors last:border-0 hover:bg-canvas">
      <td className="px-4 py-3.5">
        <button type="button" onClick={() => onAction('view')} className="rounded text-left font-medium text-fg underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
          {r.studentName}
        </button>
        <span className="block whitespace-nowrap text-xs text-fg-subtle">{r.registrationCode}</span>
      </td>
      <td className="px-4 py-3.5">
        <KindPill kind={r.kind} />
      </td>
      <td className="px-4 py-3.5">
        <SeverityPill severity={r.severity} />
      </td>
      <td className="whitespace-nowrap px-4 py-3.5 text-fg-muted">{formatDate(r.happenedOn)}</td>
      <td className="max-w-xs px-4 py-3.5 text-fg-muted">
        {r.category ? <span className="block text-fg">{r.category}</span> : null}
        <span className="line-clamp-2">{r.description ?? <span className="text-fg-subtle">No description</span>}</span>
      </td>
      <td className="whitespace-nowrap px-4 py-3.5 text-fg-muted">{r.familyInformed ? 'Yes' : 'Not yet'}</td>
      <td className="px-3 py-2.5">
        <div className="flex flex-nowrap items-center justify-end gap-1">
          {has('view') ? (
            <Button size="sm" variant="ghost" onClick={() => onAction('view')} aria-label={`View conduct record of ${who}`} title="View">
              <Eye aria-hidden="true" className="size-3.5" />
            </Button>
          ) : null}
          {has('edit') ? (
            <Button size="sm" variant="ghost" onClick={() => onAction('edit')} aria-label={`Edit conduct record of ${who}`} title="Edit">
              <Pencil aria-hidden="true" className="size-3.5" />
            </Button>
          ) : null}
          {has('delete') ? (
            <Button size="sm" variant="ghost" className="hover:text-danger" onClick={() => onAction('delete')} aria-label={`Delete conduct record of ${who}`} title="Delete">
              <Trash2 aria-hidden="true" className="size-3.5" />
            </Button>
          ) : null}
        </div>
      </td>
    </tr>
  );
}
