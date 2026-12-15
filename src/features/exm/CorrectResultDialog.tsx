import { useState, type FormEvent } from 'react';
import { Button, ConfirmDialog } from '../../design-system';
import { FieldControl } from '../../crud/CrudPage';
import { formatDate } from '../adm/dates';
import { MAX_REASON, ResultsError, buildCorrection, correctionNote, shownDraft, type Draft, type EntranceResult, type ResultsApi } from './results';

/**
 * Corrects one published result. The reason (5 to 500 characters) is required and kept with the old and new values.
 * The API returns how many corrections a result has and when the last was made, not their text, so that is what is shown.
 */
export function CorrectResultDialog({ row, api, maxMarks, onClose, onDone }: { row: EntranceResult; api: ResultsApi; maxMarks: number; onClose: () => void; onDone: () => void }) {
  const start = shownDraft(row, {});
  const [draft, setDraft] = useState<Draft>(start);
  const [reason, setReason] = useState('');
  const [errors, setErrors] = useState<{ marks?: string; reason?: string }>({});
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);
  const note = correctionNote(row, formatDate);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError('');
    const built = buildCorrection(draft, reason, maxMarks);
    if ('errors' in built) return setErrors(built.errors);
    setErrors({});
    setBusy(true);
    try {
      await api.correct(row.registrationId, built.body);
      onDone();
    } catch (err) {
      if (err instanceof ResultsError) {
        const marks = err.fields.find((f) => f.field === 'marks')?.message;
        const why = err.fields.find((f) => f.field === 'reason')?.message;
        if (marks || why) setErrors({ marks, reason: why });
        else setFormError(err.message);
      } else setFormError('Something went wrong.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <ConfirmDialog open title={`Correct the result of ${row.applicantName}`} onClose={onClose}>
      <form noValidate onSubmit={(e) => void submit(e)} className="space-y-4">
        <p className="text-sm text-fg-muted">The results are published. A correction keeps the old value, the new value and your reason on file. It cannot be deleted.</p>
        {note ? <p className="text-sm text-fg-muted">{note}.</p> : null}
        <label className="flex min-h-10 items-center gap-2 text-sm text-fg">
          <input
            type="checkbox"
           
            checked={draft.absent}
            onChange={(e) => setDraft({ absent: e.target.checked, marks: e.target.checked ? '' : draft.marks })}
          />
          Absent
        </label>
        {draft.absent ? null : (
          <FieldControl
            field={{ key: 'marks', label: 'Marks', kind: 'text', required: true, hint: `From 0 to ${maxMarks}, at most two decimals.` }}
            value={draft.marks}
            error={errors.marks}
            onChange={(v) => setDraft({ absent: false, marks: String(v) })}
          />
        )}
        <FieldControl
          field={{ key: 'reason', label: 'Reason', kind: 'textarea', required: true, maxLength: MAX_REASON, hint: 'At least 5 characters.' }}
          value={reason}
          error={errors.reason}
          onChange={(v) => setReason(String(v))}
        />
        {formError ? (
          <p role="alert" className="text-sm text-danger">
            {formError}
          </p>
        ) : null}
        <div className="flex gap-2">
          <Button type="submit" loading={busy}>
            Save correction
          </Button>
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
        </div>
      </form>
    </ConfirmDialog>
  );
}
