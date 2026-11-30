import { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '../../design-system';
import { useAccessState } from '../../shell/AccessProvider';
import { CONTROL } from '../stu/ElectiveParts';
import { createCrudClient } from '../../crud/client';
import { useAuth } from '../../shell/AuthProvider';
import { API_BASE } from '../../shell/web-session';
import { ResourcePage } from '../aca/ResourcePage';
import { SCOPE_TEXT, studentFeeElectionsDescriptor, type ElectionScope, type FeeSettings } from './elections';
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

/** The school's election scope; the Admin may change it while no elections exist. */
function ElectionScopePanel({ settings, onSaved }: { settings: FeeSettings; onSaved: (s: FeeSettings) => void }) {
  const { session } = useAuth();
  const access = useAccessState();
  const canManage = access.phase === 'ready' && access.access.can('iam.institute_settings.manage');
  const [choice, setChoice] = useState<ElectionScope>(settings.electionScope);
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try {
      const res = await session.fetch(`${API_BASE}/fee-settings`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ electionScope: choice }) });
      const body = (await res.json().catch(() => ({}))) as FeeSettings & { errors?: { message?: string }[] };
      if (!res.ok) throw new Error(body.errors?.[0]?.message ?? 'The setting could not be saved.');
      toast.success('Saved.');
      onSaved(body);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'The setting could not be saved.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-lg border border-line-subtle bg-surface px-4 py-3 text-sm">
      <p className="text-fg-muted">{SCOPE_TEXT[settings.electionScope]}</p>
      {canManage && !settings.locked ? (
        <>
          <select aria-label="Record elections" className={CONTROL} value={choice} onChange={(e) => setChoice(e.target.value as ElectionScope)}>
            <option value="year">Per academic year</option>
            <option value="schedule">Per fee schedule</option>
          </select>
          <Button variant="secondary" disabled={busy || choice === settings.electionScope} onClick={() => void save()}>
            Save
          </Button>
        </>
      ) : canManage ? (
        <p className="text-fg-subtle">It cannot change now that elections are recorded.</p>
      ) : null}
    </div>
  );
}

/** FEE-05 Student fee elections. */
export function StudentFeeElectionsPage() {
  const { session } = useAuth();
  const types = useFeeTypeChoices();
  const [settings, setSettings] = useState<FeeSettings | null>(null);
  const loadSettings = useCallback(() => {
    session
      .fetch(`${API_BASE}/fee-settings`)
      .then(async (r) => (r.ok ? ((await r.json()) as FeeSettings) : { electionScope: 'year' as const, locked: true }))
      .then(setSettings)
      .catch(() => setSettings({ electionScope: 'year', locked: true }));
  }, [session]);
  useEffect(loadSettings, [loadSettings]);
  const scope = settings?.electionScope;
  const d = useMemo(() => (types && scope ? studentFeeElectionsDescriptor(types, scope) : null), [types, scope]);
  if (!d || !settings) return <p role="status" className="text-sm text-fg-muted">Loading fee elections…</p>;
  return (
    <div className="space-y-4">
      <ResourcePage key={settings.electionScope} descriptor={d} />
      <ElectionScopePanel key={settings.electionScope + String(settings.locked)} settings={settings} onSaved={setSettings} />
    </div>
  );
}
