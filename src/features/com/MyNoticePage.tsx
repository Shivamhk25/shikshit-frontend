import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Megaphone, MessageSquare } from 'lucide-react';
import { Button, Card, PageHeader, Pill } from '../../design-system';
import { useAuth } from '../../shell/AuthProvider';
import { formatDateTime } from '../adm/dates';
import { fetchMyNotice, NoticeError, type MyNotice, type NoticeKind } from './myNotice';

const COPY: Record<NoticeKind, { eyebrow: string; fallbackTitle: string; gone: string }> = {
  circulars: { eyebrow: 'Circular', fallbackTitle: 'Circular', gone: 'This circular is not available.' },
  'instant-messages': { eyebrow: 'Message', fallbackTitle: 'New message', gone: 'This message is not available.' },
};

/**
 * A notice the school sent to the signed-in person, read-only: a circular at /me/circulars/:id or an instant message at
 * /me/instant-messages/:id. Notification links for parents and students point here. Not in the server menu. A notice
 * that was not delivered to this account is "not available" (the server answers 404 and never says why).
 */
export function MyNoticePage({ kind }: { kind: NoticeKind }) {
  const { id = '' } = useParams();
  const { session } = useAuth();
  const [notice, setNotice] = useState<MyNotice | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'missing' | 'denied' | 'error'>('loading');
  const [error, setError] = useState('');
  const copy = COPY[kind];

  const load = useCallback(async () => {
    setState('loading');
    try {
      setNotice(await fetchMyNotice(session, kind, id));
      setState('ready');
    } catch (e) {
      if (e instanceof NoticeError && e.status === 404) return setState('missing');
      if (e instanceof NoticeError && e.status === 403) return setState('denied');
      setError(e instanceof Error ? e.message : 'Something went wrong. Please try again.');
      setState('error');
    }
  }, [session, kind, id]);
  useEffect(() => void load(), [load]);

  const back = (
    <Link to="/notifications" className="inline-flex items-center gap-1.5 text-sm font-medium text-accent-fg hover:underline focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent-subtle">
      <ArrowLeft aria-hidden="true" className="size-4" />
      All notifications
    </Link>
  );
  const Icon = kind === 'circulars' ? Megaphone : MessageSquare;
  const message = (text: string) => (
    <Card className="px-5 py-16 text-center text-fg-muted">
      <Icon aria-hidden="true" className="mx-auto mb-3 size-6 text-fg-subtle" />
      {text}
    </Card>
  );

  if (state === 'denied')
    return (
      <section className="space-y-4">
        {back}
        {message('You do not have access to read this.')}
      </section>
    );
  if (state === 'loading') return <p role="status" className="py-16 text-center text-fg-muted">Loading…</p>;
  if (state === 'missing')
    return (
      <section className="space-y-4">
        {back}
        {message(copy.gone)}
      </section>
    );
  if (state === 'error' || !notice)
    return (
      <section className="space-y-4">
        {back}
        <div role="alert" className="space-y-3 rounded-lg border border-danger-line bg-surface p-6 shadow-soft">
          <p className="text-fg">{error}</p>
          <Button variant="secondary" onClick={() => void load()}>
            Try again
          </Button>
        </div>
      </section>
    );

  return (
    <section className="space-y-4">
      {back}
      <PageHeader eyebrow={copy.eyebrow} title={notice.title || copy.fallbackTitle} description={`Sent ${formatDateTime(notice.sentAt)}`} />
      <Card className="max-w-3xl space-y-4 p-5">
        {notice.importance && notice.importance !== 'normal' ? <Pill tone={notice.importance === 'urgent' ? 'danger' : 'warning'}>{notice.importance === 'urgent' ? 'Urgent' : 'Important'}</Pill> : null}
        {notice.summary ? <p className="font-medium text-fg">{notice.summary}</p> : null}
        <p className="whitespace-pre-wrap text-fg">{notice.body}</p>
      </Card>
    </section>
  );
}
