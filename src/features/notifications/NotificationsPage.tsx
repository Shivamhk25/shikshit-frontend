import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BellOff, ChevronLeft, ChevronRight, CheckCheck, ShieldOff } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Button, Card, PageHeader, cx } from '../../design-system';
import { ApiError } from '../../crud/client';
import { useAuth } from '../../shell/AuthProvider';
import { API_BASE } from '../../shell/web-session';
import { relativeTime, safeLink, unreadSentence } from './logic';
import { createNotificationsApi, type AppNotification, type NotificationsApi } from './notificationsApi';

export const PAGE_SIZE = 20;
type Filter = 'all' | 'unread';
type Phase = 'loading' | 'ready' | 'error' | 'denied';

/**
 * The full inbox: every notification of the signed-in user, newest first, with an "Unread" filter and paging. Opening
 * one marks it read and follows its in-app link. A read-only support visit is refused by the server (403) and sees a
 * "not available" message instead of a list.
 */
export function NotificationsPage({ api: given }: { api?: NotificationsApi }) {
  const { session } = useAuth();
  const api = useMemo(() => given ?? createNotificationsApi(session, API_BASE), [given, session]);
  const navigate = useNavigate();
  const [filter, setFilter] = useState<Filter>('all');
  const [page, setPage] = useState(1);
  const [phase, setPhase] = useState<Phase>('loading');
  const [items, setItems] = useState<AppNotification[]>([]);
  const [total, setTotal] = useState(0);
  const [unread, setUnread] = useState(0);
  const [failed, setFailed] = useState('');
  /** Only the newest request may write its answer, so a slow earlier one cannot overwrite a later page or filter. */
  const latest = useRef(0);
  const live = useRef(true);

  const load = useCallback(
    async (quiet = false) => {
      const mine = ++latest.current;
      if (!quiet) setPhase('loading');
      try {
        const res = await api.list({ page, pageSize: PAGE_SIZE, unread: filter === 'unread' });
        if (!live.current || mine !== latest.current) return;
        // A page that no longer exists (everything on it was read under the Unread filter): step back.
        if (res.items.length === 0 && page > 1) return setPage(page - 1);
        setItems(res.items);
        setTotal(res.page.total);
        setUnread(res.unreadCount);
        setPhase('ready');
      } catch (e) {
        if (!live.current || mine !== latest.current) return;
        setPhase(e instanceof ApiError && e.status === 403 ? 'denied' : 'error');
      }
    },
    [api, page, filter],
  );

  useEffect(() => {
    live.current = true;
    void load();
    return () => void (live.current = false);
  }, [load]);

  const changeFilter = (f: Filter) => {
    if (f === filter) return;
    setFilter(f);
    setPage(1);
  };

  const open = async (n: AppNotification) => {
    const to = safeLink(n.link);
    if (!n.readAt) {
      try {
        await api.markRead(n.id);
      } catch {
        /* the link still works; the list is refreshed below */
      }
    }
    if (to) navigate(to);
    else void load(true);
  };

  const readAll = async () => {
    setFailed('');
    try {
      await api.markAllRead();
      await load(true);
    } catch (e) {
      setFailed(e instanceof ApiError ? e.message : 'Could not mark them as read. Please try again.');
    }
  };

  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        eyebrow="Account"
        title="Notifications"
        description="What the school and the system have told you, newest first."
        actions={
          <Button variant="secondary" disabled={phase !== 'ready' || unread === 0} onClick={() => void readAll()}>
            <CheckCheck aria-hidden="true" className="size-4" />
            Mark all as read
          </Button>
        }
      />
      {phase === 'denied' ? (
        <Card className="mx-auto max-w-lg p-10 text-center" role="status">
          <ShieldOff aria-hidden="true" className="mx-auto size-8 text-fg-subtle" />
          <h2 className="mt-3 font-display text-xl font-semibold">Notifications are not available here</h2>
          <p className="mt-1 text-sm text-fg-muted">This session cannot read notifications. Sign in with your own account to see them.</p>
        </Card>
      ) : (
        <>
          <div role="group" aria-label="Show" className="mb-4 flex gap-2">
            {(['all', 'unread'] as const).map((f) => (
              <Button key={f} size="sm" variant={filter === f ? 'primary' : 'secondary'} aria-pressed={filter === f} onClick={() => changeFilter(f)}>
                {f === 'all' ? 'All' : 'Unread'}
              </Button>
            ))}
          </div>
          <p role="status" className="sr-only">
            {phase === 'ready' ? unreadSentence(unread) : ''}
          </p>
          {failed ? (
            <p role="alert" className="mb-3 rounded-md border border-danger-line bg-danger-bg px-3 py-2 text-sm text-danger">
              {failed}
            </p>
          ) : null}
          <Card>
            {phase === 'loading' ? (
              <ul aria-busy="true" aria-label="Loading notifications" className="divide-y divide-line-subtle">
                {[0, 1, 2, 3].map((i) => (
                  <li key={i} className="space-y-2 px-5 py-4">
                    <div className="h-4 w-1/3 animate-pulse rounded bg-subtle" />
                    <div className="h-3 w-2/3 animate-pulse rounded bg-subtle" />
                  </li>
                ))}
              </ul>
            ) : phase === 'error' ? (
              <div role="alert" className="flex flex-col items-center gap-3 px-6 py-12 text-center">
                <p className="text-fg">We could not load your notifications.</p>
                <Button variant="secondary" onClick={() => void load()}>
                  Try again
                </Button>
              </div>
            ) : items.length === 0 ? (
              <div className="flex flex-col items-center gap-2 px-6 py-14 text-center">
                <span aria-hidden="true" className="flex size-11 items-center justify-center rounded-full bg-subtle text-fg-subtle">
                  <BellOff className="size-5" />
                </span>
                <p className="font-medium text-fg">{filter === 'unread' ? 'Nothing unread' : 'You are all caught up'}</p>
                <p className="text-sm text-fg-muted">
                  {filter === 'unread' ? 'Every notification has been read.' : 'New notifications about your account and your school appear here.'}
                </p>
                {filter === 'unread' ? (
                  <Button size="sm" variant="ghost" onClick={() => changeFilter('all')}>
                    Show all
                  </Button>
                ) : null}
              </div>
            ) : (
              <ul className="divide-y divide-line-subtle">
                {items.map((n) => {
                  const isUnread = n.readAt === null;
                  return (
                    <li key={n.id}>
                      <button
                        type="button"
                        onClick={() => void open(n)}
                        className={cx(
                          'flex min-h-14 w-full gap-3 px-5 py-4 text-left transition-colors hover:bg-subtle focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring',
                          isUnread && 'bg-accent-subtle/40',
                        )}
                      >
                        <span aria-hidden="true" className={cx('mt-2 size-2 shrink-0 rounded-full', isUnread ? 'bg-accent' : 'bg-transparent')} />
                        <span className="min-w-0 flex-1">
                          <span className="flex flex-wrap items-baseline justify-between gap-x-3">
                            <span className={cx('text-sm', isUnread ? 'font-semibold text-fg' : 'font-medium text-fg-muted')}>
                              {isUnread ? <span className="sr-only">Unread: </span> : null}
                              {n.title}
                            </span>
                            <time dateTime={n.createdAt} className="shrink-0 text-xs text-fg-subtle">
                              {relativeTime(n.createdAt)}
                            </time>
                          </span>
                          <span className="mt-0.5 block break-words text-sm text-fg-muted">{n.body}</span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
          {phase === 'ready' && pages > 1 ? (
            <nav aria-label="Pages" className="mt-4 flex items-center justify-between gap-3">
              <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>
                <ChevronLeft aria-hidden="true" className="size-4" />
                Newer
              </Button>
              <span className="text-sm text-fg-muted">
                Page {page} of {pages}
              </span>
              <Button variant="secondary" size="sm" disabled={page >= pages} onClick={() => setPage(page + 1)}>
                Older
                <ChevronRight aria-hidden="true" className="size-4" />
              </Button>
            </nav>
          ) : null}
        </>
      )}
    </div>
  );
}
