import { Ban, CircleCheck, CircleDashed, Clock, type LucideIcon } from 'lucide-react';
import { agoText } from './agoText';
import type { PillTone } from './Pill';

export type DeviceHealth = 'online' | 'stale' | 'never_seen';

export interface DeviceHealthBadgeProps {
  health: DeviceHealth;
  status: 'enabled' | 'disabled';
  lastSeenAt?: string | null;
  size?: 'sm' | 'md';
  /** For tests: the moment "ago" is measured from. */
  now?: Date;
}

export interface View { tone: PillTone; icon: LucideIcon; label: string }

const VIEW: Record<DeviceHealth | 'disabled', View> = {
  online: { tone: 'success', icon: CircleCheck, label: 'Online' },
  stale: { tone: 'warning', icon: Clock, label: 'Not responding' },
  never_seen: { tone: 'neutral', icon: CircleDashed, label: 'Not connected yet' },
  disabled: { tone: 'neutral', icon: Ban, label: 'Disabled' },
};

/** Tooltip lines: the sentence, then the absolute local time when the last contact is known. */
export function deviceHealthText(p: DeviceHealthBadgeProps): { view: View; lines: string[] } {
  const key = p.status === 'disabled' ? 'disabled' : p.health;
  const ago = p.lastSeenAt ? agoText(p.lastSeenAt, p.now) : '';
  const seen = ago ? `Last seen ${ago}` : '';
  let first: string;
  if (key === 'online') first = seen || 'Online';
  else if (key === 'stale') first = `${seen ? `${seen}. ` : ''}Check that the device is powered on and connected.`;
  else if (key === 'never_seen') first = 'This device has not contacted Shikshit yet.';
  else first = `Disabled. Reports from this device are ignored.${seen ? ` ${seen}.` : ''}`;
  const lines = [first];
  if (ago && key !== 'never_seen') lines.push(new Date(p.lastSeenAt as string).toLocaleString());
  return { view: VIEW[key], lines };
}

