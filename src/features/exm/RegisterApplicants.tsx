import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { Search, X } from 'lucide-react';
import { Button } from '../../design-system';
import { ApiError } from '../../crud/client';
import type { CreateContext } from '../../crud/descriptor';
import { formatDate } from '../aca/structure';
import { MAX_BATCH, batchMessage, refusals, type Applicant } from './registerBatch';

interface ExamOption {
  id: string;
  label: string;
  yearId: string;
}

const CONTROL =
  'h-10 w-full rounded-md border border-line bg-surface px-3 text-base text-fg focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring disabled:opacity-55';

const applicantLabel = (r: Record<string, unknown>) => `${String(r.applicationNumber)} · ${String(r.fullName)} · ${String(r.className)}`;

/**
 * The "Register applicants" sheet: one entrance exam, then any number of admission applicants found by search (only
 * those who applied for the exam's academic year are offered), sent as one batch. The server registers all or none.
 */
export function RegisterApplicants({ optionsClient, done, close }: CreateContext) {
  const id = useId();
  const [exams, setExams] = useState<ExamOption[] | null>(null);
  const [examsFailed, setExamsFailed] = useState(false);
  const [examId, setExamId] = useState('');
  const [q, setQ] = useState('');
  const [results, setResults] = useState<Applicant[]>([]);
  const [searching, setSearching] = useState<'idle' | 'loading' | 'error'>('idle');
  const [chosen, setChosen] = useState<Applicant[]>([]);
  const [error, setError] = useState('');
  /** Applicants the server refused, by name; nobody was registered. */
  const [refused, setRefused] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const seq = useRef(0);
  const clientRef = useRef(optionsClient);
  clientRef.current = optionsClient;

  useEffect(() => {
    let live = true;
    clientRef.current('/entrance-exams')
      .list({ page: 1, pageSize: 200, sort: '-examDate' })
      .then((r) => live && setExams(r.items.map((e) => ({ id: e.id, yearId: String(e.yearId), label: `${String(e.title)} (${String(e.code)}), ${formatDate(String(e.examDate))}` }))))
      .catch(() => live && setExamsFailed(true));
    return () => {
      live = false;
    };
  }, []);

  const exam = exams?.find((e) => e.id === examId);
  const yearId = exam?.yearId ?? '';

  useEffect(() => {
    if (!yearId) return;
    const n = ++seq.current;
    setSearching('loading');
    const t = setTimeout(() => {
      clientRef.current('/student-registrations')
        .list({ page: 1, pageSize: 20, sort: 'applicationNumber', q: q.trim() || undefined, filters: { yearId } })
        .then((r) => {
          if (n !== seq.current) return;
          setResults(r.items.map((row) => ({ id: row.id, label: applicantLabel(row) })));
          setSearching('idle');
        })
        .catch(() => n === seq.current && setSearching('error'));
    }, 250);
    return () => clearTimeout(t);
  }, [q, yearId]);

  const isChosen = (a: Applicant) => chosen.some((c) => c.id === a.id);
  const toggle = (a: Applicant) => {
    setError('');
    setChosen((prev) => (prev.some((c) => c.id === a.id) ? prev.filter((c) => c.id !== a.id) : prev.length >= MAX_BATCH ? prev : [...prev, a]));
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setRefused([]);
    if (!examId) return setError('Choose an entrance exam.');
    if (chosen.length === 0) return setError('Choose at least one applicant.');
    setSaving(true);
    setError('');
    try {
      const body = { entranceExamId: examId, studentRegistrationIds: chosen.map((c) => c.id) };
      const r = (await optionsClient('/entrance-exam-registrations').create(body as never)) as unknown as { created: number; alreadyRegistered: number };
      done(batchMessage(r.created, r.alreadyRegistered));
    } catch (err) {
      if (err instanceof ApiError && Object.keys(err.fields).length > 0) setRefused(refusals(err.fields, chosen));
      else setError(err instanceof ApiError ? err.message : 'Something went wrong.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={(e) => void submit(e)} className="flex flex-1 flex-col gap-5" noValidate>
      <div className="flex flex-col gap-1">
        <label htmlFor={`${id}-exam`} className="text-sm font-medium text-fg">
          Entrance exam *
        </label>
        <select id={`${id}-exam`} className={CONTROL} value={examId} disabled={!exams} onChange={(e) => setExamId(e.target.value)}>
          <option value="" disabled>
            {exams ? (exams.length === 0 ? 'No entrance exams yet' : 'Choose…') : examsFailed ? 'Could not load the exams' : 'Loading exams…'}
          </option>
          {exams?.map((x) => (
            <option key={x.id} value={x.id}>
              {x.label}
            </option>
          ))}
        </select>
        {examsFailed ? (
          <p role="alert" className="text-sm text-danger">
            The entrance exams could not be loaded. Close this and try again.
          </p>
        ) : exams?.length === 0 ? (
          <p className="text-sm text-fg-muted">Add an entrance exam first, under Entrance exams.</p>
        ) : (
          <p className="text-sm text-fg-muted">Each new candidate gets the exam’s next roll number.</p>
        )}
      </div>

      <fieldset className="flex flex-col gap-2" disabled={!examId}>
        <legend className="mb-1 text-sm font-medium text-fg">Applicants *</legend>
        <div className="relative">
          <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-fg-subtle" />
          <input type="search" aria-label="Find applicants" placeholder={examId ? 'Search by REG number or name' : 'Choose an exam first'} value={q} onChange={(e) => setQ(e.target.value)} className={`${CONTROL} pl-10`} />
        </div>
        <p className="text-sm text-fg-muted">Only applicants for the exam’s academic year are listed.</p>
        {examId ? (
          <div className="max-h-64 overflow-y-auto rounded-md border border-line-subtle" aria-busy={searching === 'loading'}>
            {searching === 'error' ? (
              <p role="alert" className="px-3 py-3 text-sm text-danger">
                The search did not work. Type again to retry.
              </p>
            ) : results.length === 0 ? (
              <p className="px-3 py-3 text-sm text-fg-muted">{searching === 'loading' ? 'Searching…' : q.trim() ? `No applicant matches “${q.trim()}”.` : 'No applicants for this academic year.'}</p>
            ) : (
              <ul className="divide-y divide-line-subtle">
                {results.map((a) => (
                  <li key={a.id}>
                    <label className="flex min-h-11 cursor-pointer items-center gap-3 px-3 py-2 text-sm text-fg hover:bg-subtle">
                      <input type="checkbox" className="size-4 accent-accent" checked={isChosen(a)} disabled={!isChosen(a) && chosen.length >= MAX_BATCH} onChange={() => toggle(a)} />
                      <span className="min-w-0 break-words">{a.label}</span>
                    </label>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ) : null}
      </fieldset>

      <section aria-labelledby={`${id}-chosen`} className="flex flex-col gap-2">
        <h3 id={`${id}-chosen`} className="text-sm font-medium text-fg">
          {chosen.length === 0 ? 'No applicants chosen' : `${chosen.length} chosen`}
          {chosen.length >= MAX_BATCH ? <span className="font-normal text-fg-muted"> (the most one batch takes)</span> : null}
        </h3>
        {chosen.length > 0 ? (
          <ul className="flex flex-wrap gap-2">
            {chosen.map((a) => (
              <li key={a.id} className="inline-flex max-w-full items-center gap-1 rounded-full border border-line bg-subtle py-0.5 pl-3 pr-1 text-xs text-fg">
                <span className="truncate">{a.label}</span>
                <button type="button" onClick={() => toggle(a)} aria-label={`Remove ${a.label}`} className="flex size-7 shrink-0 items-center justify-center rounded-full text-fg-subtle hover:bg-surface hover:text-fg focus-visible:outline-2 focus-visible:outline-ring">
                  <X aria-hidden="true" className="size-3.5" />
                </button>
              </li>
            ))}
          </ul>
        ) : null}
      </section>

      {refused.length > 0 ? (
        <div role="alert" className="rounded-md border border-danger-line bg-danger-bg px-3 py-2 text-sm text-danger">
          <p className="font-medium">Nobody was registered. Remove these applicants and try again:</p>
          <ul className="mt-1 list-disc pl-5">
            {refused.map((m) => (
              <li key={m}>{m}</li>
            ))}
          </ul>
        </div>
      ) : error ? (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      ) : null}

      <div className="sticky -bottom-8 -mx-8 -mb-8 mt-auto flex gap-2 border-t border-line-subtle bg-surface px-8 py-4">
        <Button type="submit" loading={saving}>
          {chosen.length > 1 ? `Register ${chosen.length} applicants` : 'Register'}
        </Button>
        <Button type="button" variant="secondary" onClick={close}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
