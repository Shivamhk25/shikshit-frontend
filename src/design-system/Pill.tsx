import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { cx } from './cx';

export type PillTone = 'success' | 'warning' | 'danger' | 'info' | 'neutral';

const TONE: Record<PillTone, string> = {
  success: 'border-success-line bg-success-bg text-success',
  warning: 'border-warning-line bg-warning-bg text-warning',
  danger: 'border-danger-line bg-danger-bg text-danger',
  info: 'border-info-line bg-info-bg text-info',
  neutral: 'border-line bg-subtle text-fg-muted',
};

/**
 * A short fact about a row as a small rounded label: a status ("Active"), "40 seats", "Vehicle under maintenance".
 * An `icon` replaces the dot (decorative, hidden from screen readers). The dot marks a state; it shows for every tone except neutral unless `dot` says otherwise.
 */
export function Pill({ tone = 'neutral', dot = tone !== 'neutral', icon: Icon, children }: { tone?: PillTone; dot?: boolean; icon?: LucideIcon; children: ReactNode }) {
  return (
    <span data-tone={tone} className={cx('inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-medium', TONE[tone])}>
      {Icon ? <Icon aria-hidden="true" className="size-3.5 shrink-0" /> : dot ? <span aria-hidden="true" className="size-1.5 rounded-full bg-current" /> : null}
      {children}
    </span>
  );
}
