import { useId, useState, type FormEvent } from 'react';
import { ShieldAlert } from 'lucide-react';
import { toast } from 'sonner';
import { Button, Input, Sheet } from '../../design-system';
import { SearchPicker } from '../../crud/SearchPicker';
import { formatDate } from '../adm/dates';
import { ACTION_MAX, blankConductForm, ConductError, DESCRIPTION_MAX, formFromRecord, KINDS, SEVERITIES, studentOption, todayIndia, validateConductForm, type ConductApi, type ConductForm, type ConductRecord } from './conduct';

const CONTROL = 'w-full rounded-md border bg-surface px-3 text-base text-fg focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring';

function Select({ label, value, error, options, onChange }: { label: string; value: string; error?: string; options: { value: string; label: string }[]; onChange: (v: string) => void }) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-sm font-medium text-fg">
        {label}
      </label>
      <select id={id} className={`${CONTROL} h-10 ${error ? 'border-danger' : 'border-line'}`} value={value} onChange={(e) => onChange(e.target.value)} aria-invalid={error ? true : undefined} aria-describedby={error ? `${id}-e` : undefined}>
        <option value="" disabled>
          Choose…
        </option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      {error ? (
        <p id={`${id}-e`} className="text-sm text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}

function Text({ label, value, max, error, rows, onChange }: { label: string; value: string; max: number; error?: string; rows: number; onChange: (v: string) => void }) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-sm font-medium text-fg">
        {label}
      </label>
      <textarea id={id} rows={rows} className={`${CONTROL} py-2 ${error ? 'border-danger' : 'border-line'}`} value={value} onChange={(e) => onChange(e.target.value)} aria-invalid={error ? true : undefined} aria-describedby={`${id}-c${error ? ` ${id}-e` : ''}`} />
      <div className="flex items-start justify-between gap-3 text-sm">
        <p id={`${id}-e`} className="text-danger">
          {error ?? ''}
        </p>
        <p id={`${id}-c`} className={value.length > max ? 'shrink-0 text-danger' : 'shrink-0 text-fg-subtle'}>
          {value.length}/{max}
        </p>
      </div>
    </div>
  );
}

/** Add a conduct record (choose the student) or change one (the student is fixed). Every field is sent again on a change. */
export function ConductSheet({ api, record, canViewStudents, onClose, onSaved }: { api: ConductApi; record?: ConductRecord; canViewStudents: boolean; onClose: () => void; onSaved: (r: ConductRecord, created: boolean) => void }) {
  const [form, setForm] = useState<ConductForm>(() => (record ? formFromRecord(record) : blankConductForm()));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [failure, setFailure] = useState('');
  const [saving, setSaving] = useState(false);
  const informedId = useId();
  const set = (patch: Partial<ConductForm>) => {
    setForm((f) => ({ ...f, ...patch }));
    setErrors((e) => {
      const next = { ...e };
      for (const k of Object.keys(patch)) delete next[k];
      return next;
    });
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setFailure('');
    const found = validateConductForm(form);
    if (Object.keys(found).length > 0) {
      setErrors(found);
      return;
    }
    setSaving(true);
    try {
      const saved = record ? await api.update(record.id, form) : await api.create(form);
      toast.success(record ? 'Conduct record saved.' : 'Conduct record added.');
      onSaved(saved, !record);
    } catch (err) {
      if (err instanceof ConductError && Object.keys(err.fields).length > 0) setErrors(err.fields);
      setFailure(err instanceof ConductError ? err.message : 'Something went wrong. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const blocked = !record && !canViewStudents;
  return (
    <Sheet open onClose={onClose} title={record ? 'Edit conduct record' : 'Add conduct record'} description={record ? undefined : 'A merit or misconduct entry on a student’s file.'}>
      <form onSubmit={(e) => void submit(e)} className="flex flex-1 flex-col gap-4" noValidate>
        {record ? (
          <div className="rounded-md border border-line-subtle bg-canvas p-4 text-sm" data-testid="fixed-student">
            <p className="font-medium text-fg">
              {record.studentName} <span className="font-normal text-fg-muted">({record.registrationCode})</span>
            </p>
            <p className="text-xs text-fg-subtle">The student cannot be changed. To correct it, delete this record and add a new one. Recorded {formatDate(record.createdAt.slice(0, 10))}.</p>
          </div>
        ) : blocked ? (
          <div role="note" className="flex items-start gap-3 rounded-md border border-warning-line bg-warning-bg p-4 text-sm text-fg">
            <ShieldAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-warning" />
            <p>You need permission to view students to look one up here. Ask your school administrator to give you that, then try again.</p>
          </div>
        ) : (
          <SearchPicker label="Student" required hint="Search by name or registration code." error={errors.studentId} value={form.studentId} onChange={(v) => set({ studentId: v })} search={async (q) => (await api.students(q)).map(studentOption)} describe={() => Promise.resolve(null)} />
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <Select label="Kind *" value={form.kind} error={errors.kind} options={KINDS} onChange={(v) => set({ kind: v as ConductForm['kind'] })} />
          <Select label="Severity *" value={form.severity} error={errors.severity} options={SEVERITIES} onChange={(v) => set({ severity: v as ConductForm['severity'] })} />
        </div>
        <Input label="Happened on *" type="date" value={form.happenedOn} max={todayIndia()} onChange={(e) => set({ happenedOn: e.target.value })} error={errors.happenedOn} />
        <Input label="Category" value={form.category} onChange={(e) => set({ category: e.target.value })} error={errors.category} hint="Optional. For example Sports, Late to class, Helpfulness." />
        <Text label="What happened" value={form.description} max={DESCRIPTION_MAX} rows={4} error={errors.description} onChange={(v) => set({ description: v })} />
        <Text label="Action taken" value={form.actionTaken} max={ACTION_MAX} rows={3} error={errors.actionTaken} onChange={(v) => set({ actionTaken: v })} />
        <label htmlFor={informedId} className="flex items-center gap-2 text-sm text-fg">
          <input id={informedId} type="checkbox" className="size-4 accent-[var(--color-accent)]" checked={form.familyInformed} onChange={(e) => set({ familyInformed: e.target.checked })} />
          The family has been told
        </label>

        {failure ? (
          <p role="alert" className="text-sm text-danger">
            {failure}
          </p>
        ) : null}
        <div className="sticky -bottom-8 -mx-8 -mb-8 mt-auto flex gap-2 border-t border-line-subtle bg-surface px-8 py-4">
          <Button type="submit" loading={saving} disabled={blocked}>
            {record ? 'Save' : 'Add record'}
          </Button>
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
        </div>
      </form>
    </Sheet>
  );
}
