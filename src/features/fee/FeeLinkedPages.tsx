import { useEffect, useMemo, useState } from 'react';
import { createCrudClient } from '../../crud/client';
import { useAuth } from '../../shell/AuthProvider';
import { API_BASE } from '../../shell/web-session';
import { ResourcePage } from '../aca/ResourcePage';
import { studentFeeElectionsDescriptor } from './elections';
import { feeSchedulesDescriptor, lateFeeRulesDescriptor, studentConcessionsDescriptor, type FeeTypeChoice } from './feeLinked';

/** Loads every fee type (active first) so the forms can offer one checkbox each; null while loading. */
function useFeeTypeChoices(): FeeTypeChoice[] | null {
  const { session } = useAuth();
  const [types, setTypes] = useState<FeeTypeChoice[] | null>(null);
  useEffect(() => {
    let live = true;
    createCrudClient<FeeTypeChoice & Record<string, unknown>, never>(session, API_BASE, '/fee-types')
      .list({ page: 1, pageSize: 200, sort: 'name' })
      .then((r) => live && setTypes([...r.items].sort((a, b) => Number(b.status === 'active') - Number(a.status === 'active'))))
      .catch(() => live && setTypes([]));
    return () => {
      live = false;
    };
  }, [session]);
  return types;
}

/** FEE-13 Fee schedules. */
export function FeeSchedulesPage() {
  const types = useFeeTypeChoices();
  const d = useMemo(() => (types ? feeSchedulesDescriptor(types) : null), [types]);
  return d ? <ResourcePage descriptor={d} /> : <p role="status" className="text-sm text-fg-muted">Loading fee schedules…</p>;
}

/** FEE-14 Late fee rules. */
export function LateFeeRulesPage() {
  const types = useFeeTypeChoices();
  const d = useMemo(() => (types ? lateFeeRulesDescriptor(types) : null), [types]);
  return d ? <ResourcePage descriptor={d} /> : <p role="status" className="text-sm text-fg-muted">Loading late fee rules…</p>;
}

/** FEE-03 Student concessions. */
export function StudentConcessionsPage() {
  const types = useFeeTypeChoices();
  const d = useMemo(() => (types ? studentConcessionsDescriptor(types) : null), [types]);
  return d ? <ResourcePage descriptor={d} /> : <p role="status" className="text-sm text-fg-muted">Loading student concessions…</p>;
}

/** FEE-05 Student fee elections. */
export function StudentFeeElectionsPage() {
  const types = useFeeTypeChoices();
  const d = useMemo(() => (types ? studentFeeElectionsDescriptor(types) : null), [types]);
  return d ? <ResourcePage descriptor={d} /> : <p role="status" className="text-sm text-fg-muted">Loading fee elections…</p>;
}
