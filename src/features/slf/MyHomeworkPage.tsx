import { useCallback, useId, useMemo, useState, type FormEvent } from 'react';
import { BookCheck, ChevronRight, ClipboardList, MessageSquareText, TriangleAlert } from 'lucide-react';
import { toast } from 'sonner';
import { Button, Card, PageHeader, Sheet, cx } from '../../design-system';
import { useAuth } from '../../shell/AuthProvider';
import { formatDate, todayIso } from './calendar';
import { useAudience } from './ChildProvider';
import type { MyChild } from './myChild';
import {
  BLOCK_MESSAGES, HOMEWORK_FILTERS, MAX_SUBMISSION, MyStudyError, canSubmit, createMyStudyApi, dueLabel, homeworkBadges, isLate, scoreLabel,
  type Badge, type HomeworkFilter, type MyAssignment, type MyAssignmentSummary, type MyStudyApi, type Tone,
} from './myStudy';
import { ErrorBox, Loading, Notice, TurnedOff, WithChild, useRemote } from './parts';

const TONE: Record<Tone, string> = {
  success: 'border-success-line bg-success-bg text-success',
  warning: 'border-warning-line bg-warning-bg text-warning',
  danger: 'border-danger-line bg-danger-bg text-danger',
  info: 'border-info-line bg-info-bg text-info',
  neutral: 'border-line bg-subtle text-fg-muted',
};

function Pills({ badges }: { badges: Badge[] }) {
  return (
    <span className="flex flex-wrap gap-1.5">
      {badges.map((b) => (
        <span key={b.label} className={cx('inline-block whitespace-nowrap rounded-full border px-2.5 py-0.5 text-sm font-medium', TONE[b.tone])}>
          {b.label}
        </span>
      ))}
    </span>
  );
}

function submittedOn(at: string): string {
  const d = new Date(at);
  return Number.isNaN(d.getTime()) ? at : d.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' });
}

/** Write, submit or replace the work. Late work is flagged before it is sent; the server's 409s come back as plain words. */
function SubmitForm({ api, child, a, onSaved }: { api: MyStudyApi; child: MyChild; a: MyAssignment; onSaved: (a: MyAssignment) => void }) {
  const today = todayIso();
  const verdict = canSubmit(a, today);
  const [text, setText] = useState(a.submission?.text ?? '');
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const ids = { text: useId(), hint: useId(), late: useId(), problem: useId() };

  if (!verdict.ok) {
    if (verdict.reason === 'already_scored') return null;
    return <p className="rounded-md border border-line bg-subtle px-3 py-2 text-sm text-fg">{BLOCK_MESSAGES[verdict.reason]}</p>;
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const work = text.trim();
    if (!work) {
      setProblem('Write the work before submitting.');
      return;
    }
    setProblem('');
    setBusy(true);
    try {
      const saved = await api.submit(child.studentId, a.id, work);
      setBusy(false);
      onSaved(saved);
    } catch (err) {
      setProblem(err instanceof MyStudyError ? err.message : 'The work could not be submitted. Please try again.');
      setBusy(false);
    }
  };

  const describedBy = [ids.hint, verdict.late ? ids.late : '', problem ? ids.problem : ''].filter(Boolean).join(' ');
  return (
    <form className="space-y-3" onSubmit={(e) => void submit(e)} noValidate>
      <div className="flex flex-col gap-1.5">
        <label htmlFor={ids.text} className="text-sm font-medium text-fg">
          {verdict.replace ? 'Replace the work' : 'The work'}
        </label>
        <textarea
          id={ids.text}
          value={text}
          maxLength={MAX_SUBMISSION}
          onChange={(e) => setText(e.target.value)}
          aria-describedby={describedBy}
          aria-invalid={problem ? true : undefined}
          className="min-h-40 w-full rounded-md border border-line bg-surface px-3 py-2 text-md text-fg shadow-soft hover:border-line-strong focus-visible:border-accent focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent-subtle"
        />
        <p id={ids.hint} className="text-sm text-fg-muted">
          {text.length} of {MAX_SUBMISSION} characters. Files can be handed in at school for now.
        </p>
      </div>
      {verdict.late ? (
        <p id={ids.late} className="flex items-start gap-2 rounded-md border border-warning-line bg-warning-bg px-3 py-2 text-sm text-warning">
          <TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          The due date has passed. This work will be marked late.
        </p>
      ) : null}
      {problem ? (
        <p id={ids.problem} role="alert" className="rounded-md border border-danger-line bg-danger-bg px-3 py-2 text-sm text-danger">
          {problem}
        </p>
      ) : null}
      <Button type="submit" loading={busy} className="w-full">
        {verdict.replace ? (verdict.late ? 'Replace work, late' : 'Replace work') : verdict.late ? 'Submit late' : 'Submit work'}
      </Button>
    </form>
  );
}

function Detail({ api, child, id, onChanged }: { api: MyStudyApi; child: MyChild; id: string; onChanged: (message: string) => void }) {
  const fetcher = useCallback(() => api.assignment(child.studentId, id), [api, child.studentId, id]);
  const [state, retry] = useRemote(fetcher);
  const [fresh, setFresh] = useState<MyAssignment | null>(null);
  const a = fresh ?? (state.phase === 'ready' ? state.data : null);

  if (state.phase === 'loading') return <Loading label="Loading the homework…" />;
  if (state.phase === 'error') return <ErrorBox message="We could not load this homework." onRetry={retry} />;
  if (state.phase === 'off') return <TurnedOff what="Homework" />;
  if (state.phase === 'missing' || !a) return <p className="text-fg">This homework is no longer available.</p>;

  const s = a.submission;
  const score = s ? scoreLabel(s) : null;
  const saved = (next: MyAssignment) => {
    setFresh(next);
    onChanged(next.submission?.late ? 'Work submitted, marked late.' : 'Work submitted.');
  };
  return (
    <div className="space-y-6">
      <dl className="grid grid-cols-2 gap-3 text-sm">
        <div>
          <dt className="text-fg-muted">Subject</dt>
          <dd className="font-medium text-fg">{a.subjectName}</dd>
        </div>
        <div>
          <dt className="text-fg-muted">Due</dt>
          <dd className={cx('font-medium', isLate(a.dueOn, todayIso()) && !s ? 'text-danger' : 'text-fg')}>{formatDate(a.dueOn)}</dd>
        </div>
      </dl>
      <div>
        <h3 className="text-sm font-medium text-fg-muted">Instructions</h3>
        <p className="mt-1 whitespace-pre-line text-fg [overflow-wrap:anywhere]">{a.instructions?.trim() || 'The teacher gave no written instructions.'}</p>
        <p className="mt-2 text-sm text-fg-muted">
          {a.allowLate ? 'Late work is taken and marked late.' : 'Late work is not taken.'} {a.allowChanges ? 'Work can be replaced until it is scored.' : 'Work cannot be changed once submitted.'}
        </p>
      </div>
      {s ? (
        <div className="space-y-2 rounded-md border border-line-subtle bg-subtle/50 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-medium text-fg">Submitted</h3>
            <Pills badges={homeworkBadges(a, todayIso())} />
          </div>
          <p className="text-sm text-fg-muted">On {submittedOn(s.submittedAt)}</p>
          {s.text === null ? <p className="text-sm text-fg">The school recorded this work.</p> : <p className="whitespace-pre-line text-fg [overflow-wrap:anywhere]">{s.text}</p>}
        </div>
      ) : null}
      {s && (score || s.feedback) ? (
        <div className="space-y-1 rounded-md border border-success-line bg-success-bg p-4" role="region" aria-label="Teacher's feedback">
          <h3 className="flex items-center gap-2 font-medium text-success">
            <MessageSquareText aria-hidden="true" className="size-4" /> From the teacher
          </h3>
          {score ? <p className="font-display text-xl font-semibold text-fg">{score}</p> : null}
          {s.feedback ? <p className="whitespace-pre-line text-fg [overflow-wrap:anywhere]">{s.feedback}</p> : null}
        </div>
      ) : null}
      <SubmitForm key={s?.submittedAt ?? 'new'} api={api} child={child} a={a} onSaved={saved} />
    </div>
  );
}

function Row({ a, today, onOpen }: { a: MyAssignmentSummary; today: string; onOpen: (a: MyAssignmentSummary) => void }) {
  const overdue = !a.submission && isLate(a.dueOn, today);
  return (
    <li>
      <button
        type="button"
        onClick={() => onOpen(a)}
        className="flex w-full items-center gap-4 rounded-md px-2 py-4 text-left hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring"
      >
        <span className="min-w-0 flex-1 space-y-1.5">
          <span className="block font-medium text-fg [overflow-wrap:anywhere]">{a.title}</span>
          <span className={cx('block text-sm', overdue ? 'text-danger' : 'text-fg-muted')}>
            {a.subjectName} · {dueLabel(a.dueOn, today)}
          </span>
          <Pills badges={homeworkBadges(a, today)} />
        </span>
        <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-fg-subtle" />
      </button>
    </li>
  );
}

const EMPTY: Record<HomeworkFilter, { title: string; body: string }> = {
  due: { title: 'Nothing is due.', body: 'Homework still to submit appears here.' },
  submitted: { title: 'Nothing submitted yet.', body: 'Work handed in from home or recorded by the school appears here.' },
  all: { title: 'No homework yet.', body: 'When a teacher sets homework, it appears here.' },
};

function Homework({ child, self }: { child: MyChild; self: boolean }) {
  const { session } = useAuth();
  const api = useMemo(() => createMyStudyApi(session), [session]);
  const [filter, setFilter] = useState<HomeworkFilter>('due');
  const fetcher = useCallback(() => api.assignments(child.studentId, filter), [api, child.studentId, filter]);
  const [state, retry] = useRemote(fetcher);
  const [open, setOpen] = useState<MyAssignmentSummary | null>(null);
  const [announce, setAnnounce] = useState('');
  const today = todayIso();
  const titleId = useId();

  if (state.phase === 'off') return <TurnedOff what="Homework" />;

  const changed = (message: string) => {
    setAnnounce(message);
    toast.success(message);
    retry();
  };

  return (
    <Card className="p-4 sm:p-6" role="region" aria-labelledby={titleId}>
      <p role="status" className="sr-only">
        {announce}
      </p>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line-subtle pb-4">
        <div>
          <h2 id={titleId} className="font-display text-xl font-semibold text-fg">
            {self ? 'My homework' : `Homework for ${child.name}`}
          </h2>
          <p className="text-sm text-fg-muted">Latest due date first.</p>
        </div>
        <div role="group" aria-label="Show" className="flex rounded-md border border-line bg-subtle p-0.5">
          {HOMEWORK_FILTERS.map((f) => (
            <button
              key={f.value}
              type="button"
              aria-pressed={filter === f.value}
              onClick={() => setFilter(f.value)}
              className={cx(
                'h-10 min-w-20 rounded px-3 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring',
                filter === f.value ? 'bg-surface text-fg shadow-soft' : 'text-fg-muted hover:text-fg',
              )}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>
      <div className="pt-2">
        {state.phase === 'loading' ? <Loading label="Loading homework…" /> : null}
        {state.phase === 'error' ? <ErrorBox message="We could not load the homework." onRetry={retry} /> : null}
        {state.phase === 'missing' ? (
          <Notice icon={ClipboardList} title="Homework is not available.">
            Your school has not made homework available here. Ask the school office if you need it.
          </Notice>
        ) : null}
        {state.phase === 'ready' && state.data.length === 0 ? (
          <Notice icon={BookCheck} title={EMPTY[filter].title} action={filter === 'all' ? undefined : <Button variant="secondary" onClick={() => setFilter('all')}>See all homework</Button>}>
            {EMPTY[filter].body}
          </Notice>
        ) : null}
        {state.phase === 'ready' && state.data.length > 0 ? (
          <ul className="divide-y divide-line-subtle">
            {state.data.map((a) => (
              <Row key={a.id} a={a} today={today} onOpen={setOpen} />
            ))}
          </ul>
        ) : null}
      </div>
      <Sheet open={open !== null} onClose={() => setOpen(null)} title={open?.title ?? 'Homework'} description={open ? `${open.subjectName} · ${dueLabel(open.dueOn, today)}` : undefined}>
        {open ? <Detail key={open.id} api={api} child={child} id={open.id} onChanged={changed} /> : null}
      </Sheet>
    </Card>
  );
}

/** SLF-05: the selected child's homework (or a student's own), with submitting and replacing work from home. */
export function MyHomeworkPage() {
  const self = useAudience() === 'student';
  return (
    <section className="space-y-6">
      <PageHeader eyebrow={self ? 'Me' : 'My child'} title="Homework" description="What is due, what was submitted, and the teacher's score and feedback." />
      <WithChild>{(child) => <Homework key={child.studentId} child={child} self={self} />}</WithChild>
    </section>
  );
}
