import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { contrastRatio, createTheme, type Preset } from '@shikshit/shared/tokens';
import { agoText } from './agoText';
import { DeviceHealthBadge } from './DeviceHealthBadge';
import { deviceHealthText } from './deviceHealthText';

const NOW = new Date('2026-12-12T12:00:00Z');
const ago = (ms: number) => new Date(NOW.getTime() - ms).toISOString();
const MIN = 60_000;

function badge(ui: Parameters<typeof DeviceHealthBadge>[0]) {
  const { container } = render(<DeviceHealthBadge now={NOW} {...ui} />);
  return container;
}

describe('DeviceHealthBadge states', () => {
  it.each([
    [{ health: 'online', status: 'enabled' }, 'Online', 'success', 'lucide-circle-check'],
    [{ health: 'stale', status: 'enabled' }, 'Not responding', 'warning', 'lucide-clock'],
    [{ health: 'never_seen', status: 'enabled' }, 'Not connected yet', 'neutral', 'lucide-circle-dashed'],
    [{ health: 'online', status: 'disabled' }, 'Disabled', 'neutral', 'lucide-ban'],
  ] as const)('%j shows %s', (props, label, tone, iconClass) => {
    const c = badge({ ...props, lastSeenAt: ago(3 * MIN) });
    expect(screen.getByText(label)).toBeInTheDocument();
    expect(c.querySelector(`[data-tone="${tone}"]`)).not.toBeNull();
    const icon = c.querySelector('svg')!;
    expect(icon).toHaveClass(iconClass);
    expect(icon).toHaveAttribute('aria-hidden', 'true');
  });

  it('disabled overrides every health value', () => {
    for (const health of ['online', 'stale', 'never_seen'] as const) {
      expect(deviceHealthText({ health, status: 'disabled' }).view.label).toBe('Disabled');
    }
  });

  it('never uses a title attribute and describes itself by id', () => {
    const c = badge({ health: 'stale', status: 'enabled', lastSeenAt: ago(2 * 60 * MIN) });
    expect(c.querySelector('[title]')).toBeNull();
    const trigger = c.querySelector('[tabindex="0"]')!;
    expect(trigger).toHaveAccessibleDescription(/Last seen 2 hours ago\. Check that the device is powered on and connected\./);
    expect(c.querySelector('[aria-live]')).toBeNull();
  });

  it('opens the tooltip on focus and closes it on Escape', async () => {
    badge({ health: 'online', status: 'enabled', lastSeenAt: ago(3 * MIN) });
    await userEvent.tab();
    expect((await screen.findAllByText('Last seen 3 minutes ago')).length).toBeGreaterThan(0);
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('tooltip')).toBeNull();
  });

  it('sizes the text and icon; hides the label under 360 px', () => {
    const c = badge({ health: 'online', status: 'enabled', size: 'md' });
    expect(screen.getByText('Online')).toHaveClass('text-sm', 'max-[359px]:sr-only');
    expect(c.innerHTML).toContain('size-3.5');
  });

  it('turns transitions off under reduced motion and never pulses', () => {
    const c = badge({ health: 'online', status: 'enabled' });
    expect(c.innerHTML).toContain('motion-reduce:transition-none');
    expect(c.innerHTML).not.toMatch(/animate-|pulse|blink/);
  });
});

describe('tooltip text', () => {
  const t = (p: Parameters<typeof deviceHealthText>[0]) => deviceHealthText({ now: NOW, ...p }).lines;
  it('covers each relative-time bucket', () => {
    expect(agoText(ago(10_000), NOW)).toBe('just now');
    expect(agoText(ago(MIN), NOW)).toBe('1 minute ago');
    expect(agoText(ago(3 * MIN), NOW)).toBe('3 minutes ago');
    expect(agoText(ago(2 * 60 * MIN), NOW)).toBe('2 hours ago');
    expect(agoText(ago(5 * 24 * 60 * MIN), NOW)).toBe('5 days ago');
    expect(agoText('nonsense', NOW)).toBe('');
  });
  it('online, stale, never seen and disabled', () => {
    expect(t({ health: 'online', status: 'enabled', lastSeenAt: ago(3 * MIN) })[0]).toBe('Last seen 3 minutes ago');
    expect(t({ health: 'stale', status: 'enabled', lastSeenAt: ago(120 * MIN) })[0]).toBe('Last seen 2 hours ago. Check that the device is powered on and connected.');
    expect(t({ health: 'never_seen', status: 'enabled' })).toEqual(['This device has not contacted Shikshit yet.']);
    expect(t({ health: 'online', status: 'disabled', lastSeenAt: ago(5 * 24 * 60 * MIN) })[0]).toBe('Disabled. Reports from this device are ignored. Last seen 5 days ago.');
    expect(t({ health: 'online', status: 'disabled' })[0]).toBe('Disabled. Reports from this device are ignored.');
  });
  it('second line is the absolute local time', () => {
    const at = ago(3 * MIN);
    expect(t({ health: 'online', status: 'enabled', lastSeenAt: at })[1]).toBe(new Date(at).toLocaleString());
  });
});

describe('pill tone contrast (createTheme)', () => {
  const presets: Preset[] = ['classic', 'modern', 'contrast'];
  const pairs = presets.flatMap((p) => (['light', 'dark'] as const).map((m) => [p, m] as const));
  it.each(pairs)('%s %s: success, warning and neutral text meet 4.5:1 on their fill', (preset, mode) => {
    const { color } = createTheme(mode, '#1F3A5F', preset);
    for (const s of ['success', 'warning'] as const) {
      expect(contrastRatio(color.status[s].fg, color.status[s].bg), `${s}`).toBeGreaterThanOrEqual(4.5);
    }
    expect(contrastRatio(color.text.secondary, color.bg.subtle), 'neutral').toBeGreaterThanOrEqual(4.5);
  });
});
