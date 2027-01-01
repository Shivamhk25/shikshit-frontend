import { useId } from 'react';
import * as Tooltip from '@radix-ui/react-tooltip';
import { deviceHealthText, type DeviceHealthBadgeProps } from './deviceHealthText';
import { cx } from './cx';
import { Pill } from './Pill';

/** Health of a device as a pill: icon, label and a tooltip with the detail. A disabled device shows "Disabled" whatever its health. */
export function DeviceHealthBadge(props: DeviceHealthBadgeProps) {
  const { size = 'sm' } = props;
  const { view, lines } = deviceHealthText(props);
  const descId = useId();
  return (
    <Tooltip.Provider delayDuration={200}>
      <Tooltip.Root>
        <Tooltip.Trigger asChild>
          <span tabIndex={0} aria-describedby={descId} className="inline-flex rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent">
            <span className={cx('inline-flex transition-colors duration-[120ms] motion-reduce:transition-none', size === 'md' ? '[&_svg]:size-3.5 text-sm' : '[&_svg]:size-3 text-xs')}>
              <Pill tone={view.tone} icon={view.icon}>
                <span className={cx('max-[359px]:sr-only', size === 'md' ? 'text-sm' : 'text-xs')}>{view.label}</span>
              </Pill>
            </span>
          </span>
        </Tooltip.Trigger>
        <span id={descId} className="sr-only">{lines.map((l) => (l.endsWith('.') ? l : `${l}.`)).join(' ')}</span>
        <Tooltip.Portal>
          <Tooltip.Content side="top" sideOffset={6} className="z-50 max-w-64 rounded-md bg-brand-ink-deep px-2.5 py-1.5 text-xs font-medium text-white shadow-card">
            {lines.map((l, i) => <p key={i} className={i ? 'mt-0.5 text-white/70' : ''}>{l}</p>)}
            <Tooltip.Arrow className="fill-brand-ink-deep" />
          </Tooltip.Content>
        </Tooltip.Portal>
      </Tooltip.Root>
    </Tooltip.Provider>
  );
}
