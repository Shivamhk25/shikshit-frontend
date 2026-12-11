import type { ReactNode } from 'react';
import { useAccessState } from './AccessProvider';

/**
 * Shows its children only when the signed-in user holds `permission`, or may approve workflow type `approve`.
 * While access is loading, or when it is missing, it shows `fallback` (nothing by default). The server still decides;
 * this only keeps controls out of sight that would be refused.
 */
export function Can({ permission, approve, fallback = null, children }: { permission?: string; approve?: string; fallback?: ReactNode; children: ReactNode }) {
  const state = useAccessState();
  if (state.phase !== 'ready') return <>{fallback}</>;
  const ok = (permission === undefined || state.access.can(permission)) && (approve === undefined || state.access.canApprove(approve));
  return <>{ok ? children : fallback}</>;
}
