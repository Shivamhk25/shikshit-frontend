import type { ReactNode } from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import { Button, Sheet, cx } from '../../design-system';
import { formatDate } from '../adm/dates';
import { kindLabel, severityLabel, type ConductAction, type ConductRecord } from './conduct';

const KIND_TONE: Record<string, string> = {
  merit: 'border-success-line bg-success-bg text-success',
  misconduct: 'border-danger-line bg-danger-bg text-danger',
};
const SEVERITY_TONE: Record<string, string> = {
  minor: 'border-line bg-subtle text-fg-muted',
  moderate: 'border-warning-line bg-warning-bg text-warning',
  major: 'border-danger-line bg-danger-bg text-danger',
};

function Pill({ tone, children }: { tone: string; children: ReactNode }) {
  return <span className={cx('inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-medium', tone)}>{children}</span>;
}

/** Merit or misconduct as a small pill. Colour is never the only signal: the word is always there. */
export const KindPill = ({ kind }: { kind: string }) => <Pill tone={KIND_TONE[kind] ?? KIND_TONE.merit}>{kindLabel(kind)}</Pill>;
export const SeverityPill = ({ severity }: { severity: string }) => <Pill tone={SEVERITY_TONE[severity] ?? SEVERITY_TONE.minor}>{severityLabel(severity)}</Pill>;

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <dt className="text-fg-subtle">{label}</dt>
      <dd className="min-w-0 whitespace-pre-wrap break-words text-fg">{children}</dd>
    </>
  );
}

/** Every field of one conduct record and the actions the person may take. */
export function ConductDetail({ record: r, actions, onClose, onAction }: { record: ConductRecord; actions: ConductAction[]; onClose: () => void; onAction: (a: ConductAction) => void }) {
  return (
    <Sheet open onClose={onClose} title={r.studentName} description={`${r.registrationCode} · ${formatDate(r.happenedOn)}`}>
      <div className="flex flex-1 flex-col gap-6" data-testid="conduct-detail">
        <div className="flex flex-wrap items-center gap-2">
          <KindPill kind={r.kind} />
          <SeverityPill severity={r.severity} />
        </div>
        <dl className="grid grid-cols-[9rem_1fr] gap-x-4 gap-y-2 text-sm">
          <Row label="Category">{r.category ?? <span className="text-fg-subtle">Not set</span>}</Row>
          <Row label="What happened">{r.description ?? <span className="text-fg-subtle">Not written</span>}</Row>
          <Row label="Action taken">{r.actionTaken ?? <span className="text-fg-subtle">None recorded</span>}</Row>
          <Row label="Family told">{r.familyInformed ? 'Yes' : 'Not yet'}</Row>
        </dl>
        <div className="mt-auto flex flex-wrap gap-2">
          {actions.includes('edit') ? (
            <Button onClick={() => onAction('edit')}>
              <Pencil aria-hidden="true" className="size-4" />
              Edit
            </Button>
          ) : null}
          {actions.includes('delete') ? (
            <Button variant="secondary" onClick={() => onAction('delete')}>
              <Trash2 aria-hidden="true" className="size-4" />
              Delete
            </Button>
          ) : null}
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
        </div>
      </div>
    </Sheet>
  );
}
