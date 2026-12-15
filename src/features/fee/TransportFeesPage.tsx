import { useMemo } from 'react';
import { ResourcePage } from '../aca/ResourcePage';
import { useAccessState } from '../../shell/AccessProvider';
import { transportFeesDescriptorFor } from './transportFees';

/** FEE-12 Transport fees: with the transport module the route and stop come from Transport (A-32), without it they are typed. */
export function TransportFeesPage() {
  const access = useAccessState();
  const trn = access.phase === 'ready' && access.access.hasModule('trn');
  const descriptor = useMemo(() => transportFeesDescriptorFor(trn), [trn]);
  // A school that switches the module on or off gets a fresh page, so no picker or typed name carries over.
  return <ResourcePage key={trn ? 'trn' : 'text'} descriptor={descriptor} />;
}
