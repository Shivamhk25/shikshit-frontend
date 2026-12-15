import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Bell, CheckCircle2, ClipboardCheck, Clock, RefreshCw, UserX, Users } from 'lucide-react';
import { Button, Card, cx } from '../../design-system';
import { useAccessState } from '../../shell/AccessProvider';
import { useAuth } from '../../shell/AuthProvider';
import { permissionForPath } from '../../shell/registry';
import { formatDateTime } from '../adm/dates';
import { showMyApprovals } from './approvals';
import { createStaffApi, StaffApiError, type MyWorkspace, type WorkspaceSection } from './api';

type State = { phase: 'loading' } | { phase: 'error'; message: string } | { phase: 'hidden' } | { phase: 'ready'; data: MyWorkspace };

/**
 * STF-01: the staff member's day on the home page, from GET /me/workspace. Shown only to accounts holding
 * stf.my_workspace.view, so parent and student homes are unchanged. A card the server answers with null is not shown.
 */
export function WorkspaceCards() {
  const a = useAccessState();
  const allowed = a.phase === 'ready' && a.access.can('stf.my_workspace.view');
  return allowed ? <Workspace /> : null;
}

function Workspace() {
  const { session } = useAuth();
  const api = useMemo(() => createStaffApi(session), [session]);
  const a = useAccessState();
  const canGo = (path: string) => {
    const p = permissionForPath(path);
    return a.phase === 'ready' && (!p || a.access.can(p));
  };
  const [state, setState] = useState<State>({ phase: 'loading' });
  const load = useCallback(() => {
    let live = true;
    setState({ phase: 'loading' });
    api.workspace().then(
      (data) => live && setState({ phase: 'ready', data }),
      (e: unknown) => {
        if (!live) return;
        // module off (404) or the role lost the permission (403): the home page simply has no workspace
        if (e instanceof StaffApiError && (e.status === 403 || e.status === 404)) setState({ phase: 'hidden' });
        else setState({ phase: 'error', message: e instanceof Error ? e.message : 'Something went wrong.' });
      },
    );
    return () => {
      live = false;
    };
  }, [api]);
  useEffect(load, [load]);

  if (state.phase === 'hidden') return null;
  if (state.phase === 'loading')
    return (
      <div role="status" className="grid gap-4 md:grid-cols-3">
        <span className="sr-only">Loading your day…</span>
        <div className="h-40 animate-pulse rounded-lg bg-subtle md:col-span-2" />
        <div className="h-40 animate-pulse rounded-lg bg-subtle" />
      </div>
    );
  if (state.phase === 'error')
    return (
      <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-danger-line bg-surface p-5 shadow-soft">
        <p className="text-fg">Your day could not be loaded. {state.message}</p>
        <Button variant="secondary" size="sm" onClick={load}>
          <RefreshCw aria-hidden="true" className="size-4" /> Try again
        </Button>
      </div>
    );

  const w = state.data;
  const myApprovals = a.phase === 'ready' && showMyApprovals(w.approvalsWaiting, a.payload.approvals.canApprove);
  const any = w.sections !== null || (w.approvalsWaiting !== null && myApprovals) || w.absenceReports !== null || w.notices !== null;
  if (!any) return null;
  return (
    <section aria-labelledby="my-day" className="space-y-4">
      <h2 id="my-day" className="font-display text-xl font-semibold text-fg">
        Your day
      </h2>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {w.sections !== null ? <SectionsCard sections={w.sections} capture={canGo('/capture-attendance')} /> : null}
        {w.approvalsWaiting !== null && myApprovals ? (
          <CountCard icon={ClipboardCheck} title="My approvals" count={w.approvalsWaiting} none="Nothing is waiting for your decision." link={canGo('/approvals') ? { to: '/approvals', label: 'Open approvals' } : null} alwaysLink />
        ) : null}
        {w.absenceReports !== null ? (
          <CountCard icon={UserX} title="Absence reports this week" count={w.absenceReports.thisWeek} none="No absence reports for your classes this week." link={canGo('/student-absences') ? { to: '/student-absences', label: 'See absence reports' } : null} />
        ) : null}
        {w.notices !== null ? (
          <Tile icon={Bell} title="Notices">
            <p className="text-sm text-fg-muted">{w.notices.unread === 0 ? 'You have read everything.' : `${w.notices.unread} unread`}</p>
            {w.notices.latest.length > 0 ? (
              <ul className="mt-3 space-y-2">
                {w.notices.latest.map((n) => (
                  <li key={n.id} className="border-t border-line-subtle pt-2 first:border-0 first:pt-0">
                    <p className="text-sm font-medium text-fg">{n.title}</p>
                    <p className="text-xs text-fg-muted">{formatDateTime(n.createdAt)}</p>
                  </li>
                ))}
              </ul>
            ) : null}
          </Tile>
        ) : null}
      </div>
    </section>
  );
}

function Tile({ icon: Icon, title, className, children }: { icon: typeof Bell; title: string; className?: string; children: ReactNode }) {
  return (
    <Card className={cx('flex flex-col p-5', className)}>
      <div className="mb-3 flex items-center gap-3">
        <span className="flex size-9 items-center justify-center rounded-md bg-accent-subtle text-accent-fg">
          <Icon aria-hidden="true" className="size-4" />
        </span>
        <h3 className="font-display text-lg font-semibold text-fg">{title}</h3>
      </div>
      {children}
    </Card>
  );
}

const LINK = 'mt-auto inline-flex min-h-10 items-center pt-3 text-sm font-medium text-accent-fg underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent-subtle rounded-md';

function CountCard({ icon, title, count, none, link, alwaysLink }: { icon: typeof Bell; title: string; count: number; none: string; link: { to: string; label: string } | null; alwaysLink?: boolean }) {
  return (
    <Tile icon={icon} title={title}>
      {count === 0 ? <p className="text-sm text-fg-muted">{none}</p> : <p className="font-display text-4xl font-semibold text-fg">{count}</p>}
      {link && (alwaysLink || count > 0) ? (
        <Link to={link.to} className={LINK}>
          {link.label}
        </Link>
      ) : null}
    </Tile>
  );
}

function SectionsCard({ sections, capture }: { sections: WorkspaceSection[]; capture: boolean }) {
  const pending = sections.filter((s) => !s.attendanceMarked).length;
  return (
    <Tile icon={Users} title="Today's attendance" className="md:col-span-2">
      {sections.length === 0 ? (
        <p className="text-sm text-fg-muted">No class sections are assigned to you this year. Ask your school office if that is wrong.</p>
      ) : (
        <>
          <ul className="divide-y divide-line-subtle">
            {sections.map((s) => (
              <li key={s.classSectionId} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                <span>
                  <span className="font-medium text-fg">{s.name}</span>
                  <span className="ml-2 text-sm text-fg-muted">{s.students === 1 ? '1 student' : `${s.students} students`}</span>
                </span>
                {s.attendanceMarked ? (
                  <span className="inline-flex items-center gap-1 rounded-full border border-success-line bg-success-bg px-2.5 py-0.5 text-xs font-medium text-success">
                    <CheckCircle2 aria-hidden="true" className="size-3.5" /> Attendance marked
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full border border-warning-line bg-warning-bg px-2.5 py-0.5 text-xs font-medium text-warning">
                    <Clock aria-hidden="true" className="size-3.5" /> Not yet
                  </span>
                )}
              </li>
            ))}
          </ul>
          {capture ? (
            <Link to="/capture-attendance" className={LINK}>
              {pending > 0 ? `Capture attendance (${pending} to do)` : 'Capture attendance'}
            </Link>
          ) : null}
        </>
      )}
    </Tile>
  );
}
