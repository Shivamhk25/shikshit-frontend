import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { RefreshCw, ShieldOff, ToggleLeft, type LucideIcon } from 'lucide-react';
import { Button, Card, cx } from '../../design-system';
import { useAudience, useMyChildren } from './ChildProvider';
import { MyChildError, type MyChild } from './myChild';

export type Remote<T> = { phase: 'loading' } | { phase: 'missing' } | { phase: 'off' } | { phase: 'error'; message: string } | { phase: 'ready'; data: T };

/**
 * Runs `fetcher` whenever it changes; only the latest answer is kept. A 404 becomes 'missing' (not linked or module
 * off), a 403 becomes 'off' (the school turned the feature off for parents).
 */
// eslint-disable-next-line react-refresh/only-export-components
export function useRemote<T>(fetcher: () => Promise<T>): [Remote<T>, () => void] {
  const [state, setState] = useState<Remote<T>>({ phase: 'loading' });
  const seq = useRef(0);
  const run = useCallback(() => {
    const mine = ++seq.current;
    setState({ phase: 'loading' });
    fetcher().then(
      (data) => mine === seq.current && setState({ phase: 'ready', data }),
      (e: unknown) => {
        if (mine !== seq.current) return;
        if (e instanceof MyChildError && e.status === 404) setState({ phase: 'missing' });
        else if (e instanceof MyChildError && e.status === 403) setState({ phase: 'off' });
        else setState({ phase: 'error', message: e instanceof Error ? e.message : 'Something went wrong.' });
      },
    );
  }, [fetcher]);
  useEffect(run, [run]);
  return [state, run];
}

export function Loading({ label }: { label: string }) {
  return (
    <div role="status" className="h-48 animate-pulse rounded-lg bg-subtle">
      <span className="sr-only">{label}</span>
    </div>
  );
}

export function ErrorBox({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div role="alert" className="space-y-3 rounded-lg border border-danger-line bg-surface p-6 shadow-soft">
      <p className="text-fg">{message}</p>
      <Button variant="secondary" onClick={onRetry}>
        <RefreshCw aria-hidden="true" className="size-4" /> Try again
      </Button>
    </div>
  );
}

export function Notice({ icon: Icon, title, children, action }: { icon: LucideIcon; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <Card className="px-6 py-14 text-center">
      <span className="mx-auto flex size-12 items-center justify-center rounded-full bg-subtle text-fg-muted">
        <Icon aria-hidden="true" className="size-5" />
      </span>
      <p className="mt-4 font-display text-lg font-semibold text-fg">{title}</p>
      {children ? <p className="mx-auto mt-1 max-w-md text-sm text-fg-muted">{children}</p> : null}
      {action ? <div className="mt-5 flex justify-center">{action}</div> : null}
    </Card>
  );
}

/** A 403: the school has turned this self-service feature off for parents (or for students). Nothing to retry. */
export function TurnedOff({ what }: { what: string }) {
  const who = useAudience() === 'student' ? 'students' : 'parents';
  return (
    <Notice icon={ToggleLeft} title={`Your school has not turned this on for ${who}.`}>
      {what} is switched off by your school. Ask the school office if you need it.
    </Notice>
  );
}

/** Shows the page for the selected child once the children are known; loading, error and "not a parent" otherwise. */
export function WithChild({ children }: { children: (child: MyChild) => ReactNode }) {
  const s = useMyChildren();
  if (s.phase === 'loading') return <Loading label="Loading your children…" />;
  if (s.phase === 'error') return <ErrorBox message="We could not load your children." onRetry={s.retry} />;
  if (!s.selected)
    return (
      <section role="alert">
        <Notice icon={ShieldOff} title="Not available">
          This page is for parents. Your account is not linked to a child yet; ask your school to link it.
        </Notice>
      </section>
    );
  return <>{children(s.selected)}</>;
}

export type PillTone = 'success' | 'warning' | 'danger' | 'info' | 'neutral';

const PILL_TONE: Record<PillTone, string> = {
  success: 'border-success-line bg-success-bg text-success',
  warning: 'border-warning-line bg-warning-bg text-warning',
  danger: 'border-danger-line bg-danger-bg text-danger',
  info: 'border-info-line bg-info-bg text-info',
  neutral: 'border-line bg-subtle text-fg-muted',
};

/** A status as a pill: a word and a tone, never colour alone. */
export function Pill({ tone, children }: { tone: PillTone; children: string }) {
  return <span className={cx('inline-block whitespace-nowrap rounded-full border px-2.5 py-0.5 text-sm font-medium', PILL_TONE[tone])}>{children}</span>;
}
