import { useCallback } from 'react';
import { Link } from 'react-router-dom';
import { CalendarDays, UserRoundSearch } from 'lucide-react';
import { Card, PageHeader, buttonVariants, cx } from '../../design-system';
import { formatDate } from './calendar';
import { useMyChildApi } from './ChildProvider';
import { MY_CHILD_ATTENDANCE_PATH, type MyChild, type MyChildProfile } from './myChild';
import { ErrorBox, Loading, Notice, TurnedOff, WithChild, useRemote } from './parts';

const STATUS: Record<MyChildProfile['status'], { label: string; tone: string }> = {
  active: { label: 'Studying', tone: 'border-success-line bg-success-bg text-success' },
  paused: { label: 'Paused', tone: 'border-warning-line bg-warning-bg text-warning' },
  transferred: { label: 'Transferred', tone: 'border-line bg-subtle text-fg-muted' },
  alumni: { label: 'Alumni', tone: 'border-info-line bg-info-bg text-info' },
};

const RELATION: Record<MyChildProfile['relation'], string> = {
  father: 'Father',
  mother: 'Mother',
  guardian: 'Guardian',
  grandparent: 'Grandparent',
  sibling: 'Sibling',
  other: 'Family member',
};

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div className="space-y-1">
      <dt className="text-sm text-fg-muted">{label}</dt>
      <dd className="font-medium text-fg">{value}</dd>
    </div>
  );
}

function ProfileCard({ p }: { p: MyChildProfile }) {
  const e = p.enrollment;
  const status = STATUS[p.status];
  return (
    <Card className="max-w-3xl overflow-hidden">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-line-subtle px-6 py-5">
        <div className="space-y-1">
          <h2 className="font-display text-2xl font-semibold tracking-tight text-fg">{p.name}</h2>
          <p className="text-sm text-fg-muted">
            Registration {p.registrationCode} · you are listed as {RELATION[p.relation].toLowerCase()}
          </p>
        </div>
        <span className={cx('rounded-full border px-2.5 py-0.5 text-sm font-medium', status.tone)}>{status.label}</span>
      </div>
      <dl className="grid gap-x-8 gap-y-5 px-6 py-6 sm:grid-cols-2">
        <Field label="Class and section" value={e ? `${e.className} ${e.sectionName}` : 'Not enrolled this year'} />
        <Field label="Roll number" value={e?.rollNumber ?? 'Not given yet'} />
        <Field label="Academic year" value={e?.yearName ?? '—'} />
        <Field label="Date of birth" value={formatDate(p.dateOfBirth)} />
        <Field label="Admission date" value={p.admissionDate ? formatDate(p.admissionDate) : 'Not recorded'} />
      </dl>
      <div className="border-t border-line-subtle bg-canvas/60 px-6 py-4">
        <Link to={MY_CHILD_ATTENDANCE_PATH} className={buttonVariants({ variant: 'secondary' })}>
          <CalendarDays aria-hidden="true" className="size-4" /> See attendance
        </Link>
      </div>
    </Card>
  );
}

function Profile({ child }: { child: MyChild }) {
  const api = useMyChildApi();
  const fetcher = useCallback(() => api.profile(child.studentId), [api, child.studentId]);
  const [state, retry] = useRemote(fetcher);
  if (state.phase === 'loading') return <Loading label={`Loading ${child.name}'s details…`} />;
  if (state.phase === 'error') return <ErrorBox message="We could not load these details." onRetry={retry} />;
  if (state.phase === 'off') return <TurnedOff what="The child profile" />;
  if (state.phase === 'missing')
    return (
      <Notice icon={UserRoundSearch} title="Details not found">
        We could not find {child.name}&apos;s details. If this keeps happening, ask your school.
      </Notice>
    );
  return <ProfileCard p={state.data} />;
}

/** SLF-01: the selected child's school details for a parent. */
export function MyChildProfilePage() {
  return (
    <section className="space-y-6">
      <PageHeader eyebrow="My child" title="Profile" description="Your child's details as the school has them. Ask the school office to correct anything." />
      <WithChild>{(child) => <Profile key={child.studentId} child={child} />}</WithChild>
    </section>
  );
}
