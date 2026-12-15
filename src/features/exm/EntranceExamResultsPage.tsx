import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ClipboardList, Lock, Pencil, Search, Send } from 'lucide-react';
import { toast } from 'sonner';
import { Button, Card, ConfirmDialog, PageHeader, Pill } from '../../design-system';
import { useAccessState } from '../../shell/AccessProvider';
import { useAuth } from '../../shell/AuthProvider';
import { formatDate } from '../adm/dates';
import { CONTROL, EmptyRow, LoadError, TH, THEAD } from '../stu/ElectiveParts';
import { CorrectResultDialog } from './CorrectResultDialog';
import {
  MAX_SAVE,
  OUTCOMES,
  OUTCOME_TONE,
  PAGE_SIZE,
  SORTS,
  ResultsError,
  buildSave,
  chunk,
  correctionNote,
  createResultsApi,
  isChanged,
  itemProblems,
  outcomeLabel,
  shownDraft,
  type Drafts,
  type EntranceResult,
  type ExamOption,
  type ResultPage,
  type ResultSheet,
} from './results';

type Load<T> = { phase: 'loading' } | { phase: 'ready'; data: T } | { phase: 'denied' } | { phase: 'error'; message: string };
const fail = <T,>(err: unknown): Load<T> =>
  err instanceof ResultsError && err.status === 403 ? { phase: 'denied' } : { phase: 'error', message: err instanceof ResultsError ? err.message : 'Something went wrong. Please try again.' };

const without = <T,>(o: Record<string, T>, key: string): Record<string, T> => Object.fromEntries(Object.entries(o).filter(([k]) => k !== key));

function Denied() {
  return (
    <Card className="p-10 text-center">
      <Lock aria-hidden="true" className="mx-auto mb-3 size-6 text-fg-subtle" />
      <h2 className="font-display text-xl font-semibold text-fg">Not permitted</h2>
      <p className="mt-1 text-sm text-fg-muted">You do not have permission to see entrance exam results for the whole school.</p>
    </Card>
  );
}

function Figure({ label, value, tone }: { label: string; value: string | number; tone?: string }) {
  return (
    <div className="rounded-lg border border-line-subtle bg-surface px-4 py-3 shadow-soft">
      <dt className="text-sm text-fg-muted">{label}</dt>
      <dd className={`mt-0.5 font-display text-2xl font-semibold ${tone ?? 'text-fg'}`}>{value}</dd>
    </div>
  );
}

/**
 * EXM-04 Entrance exam results: pick an entrance exam, enter marks or mark candidates absent, save (at most 200 per
 * call), then publish. After publishing the sheet is read-only and only a correction with a reason changes a result.
 */
export function EntranceExamResultsPage() {
  const { session } = useAuth();
  const access = useAccessState();
  const api = useMemo(() => createResultsApi(session), [session]);
  const can = (code: string) => access.phase === 'ready' && access.access.can(code);
  const canCreate = can('exm.entrance_exam_results.create');
  const canEdit = can('exm.entrance_exam_results.edit');

  const [params, setParams] = useSearchParams();
  const examId = params.get('entranceExamId') ?? '';
  const [exams, setExams] = useState<Load<ExamOption[]>>({ phase: 'loading' });
  const [sheet, setSheet] = useState<Load<ResultSheet>>({ phase: 'loading' });
  const [list, setList] = useState<Load<ResultPage>>({ phase: 'loading' });
  const [page, setPage] = useState(1);
  const [sort, setSort] = useState('rollNumber');
  const [outcome, setOutcome] = useState('');
  const [typed, setTyped] = useState('');
  const [search, setSearch] = useState('');
  const [drafts, setDrafts] = useState<Drafts>({});
  const [rowErrors, setRowErrors] = useState<Record<string, string>>({});
  const [banner, setBanner] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirmPublish, setConfirmPublish] = useState(false);
  const [publishError, setPublishError] = useState('');
  const [publishing, setPublishing] = useState(false);
  const [correcting, setCorrecting] = useState<EntranceResult | null>(null);
  const seq = useRef(0);

  const loadExams = useCallback(async () => {
    setExams({ phase: 'loading' });
    try {
      setExams({ phase: 'ready', data: await api.exams() });
    } catch (err) {
      setExams(fail(err));
    }
  }, [api]);
  useEffect(() => {
    void loadExams();
  }, [loadExams]);

  useEffect(() => {
    const t = setTimeout(() => {
      setSearch(typed);
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [typed]);

  const loadSheet = useCallback(async () => {
    if (!examId) return;
    try {
      setSheet({ phase: 'ready', data: await api.sheet(examId) });
    } catch (err) {
      setSheet(fail(err));
    }
  }, [api, examId]);
  const loadList = useCallback(async () => {
    if (!examId) return;
    const mine = ++seq.current;
    try {
      const data = await api.list({ examId, page, sort, outcome, search });
      if (mine === seq.current) setList({ phase: 'ready', data });
    } catch (err) {
      if (mine === seq.current) setList(fail(err));
    }
  }, [api, examId, page, sort, outcome, search]);

  useEffect(() => {
    setSheet({ phase: 'loading' });
    void loadSheet();
  }, [loadSheet]);
  useEffect(() => {
    setList({ phase: 'loading' });
    void loadList();
  }, [loadList]);

  const pickExam = (id: string) => {
    setParams(id ? { entranceExamId: id } : {}, { replace: true });
    setDrafts({});
    setRowErrors({});
    setBanner('');
    setPage(1);
    setOutcome('');
    setTyped('');
    setSearch('');
  };
  const refresh = () => {
    void loadSheet();
    void loadList();
  };

  const published = sheet.phase === 'ready' && sheet.data.published;
  const maxMarks = sheet.phase === 'ready' ? sheet.data.maxMarks : 0;
  const editable = canCreate && sheet.phase === 'ready' && !published;
  const changes = list.phase === 'ready' ? Object.keys(drafts).length : 0;

  const setDraft = (r: EntranceResult, next: { absent: boolean; marks: string }) => {
    setRowErrors((e) => without(e, r.registrationId));
    setDrafts((d) => (isChanged(r, next) ? { ...d, [r.registrationId]: next } : without(d, r.registrationId)));
  };

  const save = async () => {
    if (sheet.phase !== 'ready') return;
    setBanner('');
    const { entries, errors } = buildSave(drafts, sheet.data.maxMarks);
    if (Object.keys(errors).length > 0) {
      setRowErrors(errors);
      setBanner('Some marks need a look. Fix the highlighted rows, then save again.');
      return;
    }
    setRowErrors({});
    setSaving(true);
    let savedCount = 0;
    try {
      for (const part of chunk(entries, MAX_SAVE)) {
        try {
          await api.save(sheet.data.entranceExamId, part);
        } catch (err) {
          if (err instanceof ResultsError) {
            const problems = itemProblems(err.fields, part);
            if (Object.keys(problems).length > 0) {
              setRowErrors(problems);
              setBanner('Some rows were refused, so this batch of results was not saved. Fix the highlighted rows and save again.');
            } else setBanner(err.message);
            if (err.code === 'published') refresh();
          } else setBanner('Something went wrong. Please try again.');
          if (savedCount > 0) {
            setDrafts((d) => Object.fromEntries(Object.entries(d).filter(([id]) => !entries.slice(0, savedCount).some((e) => e.registrationId === id))));
            refresh();
          }
          return;
        }
        savedCount += part.length;
      }
      setDrafts({});
      toast.success(entries.length === 1 ? 'Result saved.' : 'Results saved.');
      refresh();
    } finally {
      setSaving(false);
    }
  };

  const publish = async () => {
    if (sheet.phase !== 'ready') return;
    setPublishing(true);
    setPublishError('');
    try {
      setSheet({ phase: 'ready', data: await api.publish(sheet.data.entranceExamId) });
      setConfirmPublish(false);
      setDrafts({});
      toast.success('Results published.');
      void loadList();
    } catch (err) {
      setPublishError(err instanceof ResultsError ? err.message : 'Something went wrong.');
      if (err instanceof ResultsError && err.code === 'already_published') refresh();
    } finally {
      setPublishing(false);
    }
  };
  const showPending = () => {
    setConfirmPublish(false);
    setOutcome('pending');
    setPage(1);
  };

  const examName = (id: string) => {
    const e = exams.phase === 'ready' ? exams.data.find((x) => x.id === id) : undefined;
    return e ? `${e.code} · ${e.title}` : id;
  };

  const header = (
    <PageHeader
      eyebrow="Entrance exams"
      title="Entrance exam results"
      description="Enter each candidate's marks or mark them absent, save, then publish. After publishing, a result changes only by a correction with a reason."
      actions={
        sheet.phase === 'ready' && canEdit && !published ? (
          <Button
            onClick={() => {
              setPublishError('');
              setConfirmPublish(true);
            }}
            disabled={changes > 0}
          >
            <Send aria-hidden="true" className="size-4" />
            Publish results
          </Button>
        ) : null
      }
    />
  );

  if (exams.phase === 'denied') {
    return (
      <section className="space-y-6">
        {header}
        <Denied />
      </section>
    );
  }

  return (
    <section className="space-y-6">
      {header}

      <Card className="p-5">
        <label className="flex max-w-md flex-col gap-1.5 text-sm font-medium text-fg">
          Entrance exam
          <select className={CONTROL} value={examId} onChange={(e) => pickExam(e.target.value)} disabled={exams.phase !== 'ready'}>
            <option value="">{exams.phase === 'loading' ? 'Loading exams…' : 'Choose an exam'}</option>
            {exams.phase === 'ready' ? exams.data.map((x) => <option key={x.id} value={x.id}>{`${x.code} · ${x.title}`}</option>) : null}
          </select>
        </label>
      </Card>

      {exams.phase === 'error' ? <LoadError message={exams.message} onRetry={() => void loadExams()} /> : null}

      {exams.phase === 'ready' && !examId ? (
        <Card className="p-10 text-center">
          <ClipboardList aria-hidden="true" className="mx-auto mb-3 size-6 text-fg-subtle" />
          <p className="text-fg-muted">{exams.data.length === 0 ? 'There are no entrance exams yet. Add one under Entrance exams, then register applicants.' : 'Choose an entrance exam to see its candidates and enter their results.'}</p>
        </Card>
      ) : null}

      {examId && sheet.phase === 'loading' ? <p role="status" className="py-8 text-center text-fg-muted">Loading…</p> : null}
      {examId && sheet.phase === 'denied' ? <Denied /> : null}
      {examId && sheet.phase === 'error' ? <LoadError message={sheet.message} onRetry={() => void loadSheet()} /> : null}

      {examId && sheet.phase === 'ready' ? (
        <>
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-3">
              <h2 className="font-display text-xl font-semibold text-fg">{examName(sheet.data.entranceExamId)}</h2>
              {published ? <Pill tone="success">{`Published ${formatDate(sheet.data.publishedAt)}`}</Pill> : <Pill tone="warning">Not published</Pill>}
              <span className="text-sm text-fg-muted">
                Out of {sheet.data.maxMarks}, pass at {sheet.data.passingMarks}
                {published ? ' (kept as at publishing)' : ''}
              </span>
            </div>
            <dl aria-label="Results summary" className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
              <Figure label="Candidates" value={sheet.data.candidates} />
              <Figure label="No result yet" value={sheet.data.pending} />
              <Figure label="Absent" value={sheet.data.absent} />
              <Figure label="Qualified" value={sheet.data.qualified} tone="text-success" />
              <Figure label="Not qualified" value={sheet.data.notQualified} tone="text-danger" />
            </dl>
          </div>

          {published ? (
            <p role="status" className="rounded-md border border-line bg-subtle px-4 py-3 text-sm text-fg-muted">
              These results are published and read-only. {canEdit ? 'Use Correct on a row to change a result; you will be asked for a reason.' : 'Only people who may publish can correct a result.'}
            </p>
          ) : null}
          {banner ? (
            <p role="alert" className="rounded-md border border-danger-line bg-danger-bg px-4 py-3 text-sm text-danger">
              {banner}
            </p>
          ) : null}

          <div className="flex flex-wrap items-end gap-3">
            <label className="relative flex min-w-0 flex-1 basis-60 flex-col gap-1.5 text-sm font-medium text-fg">
              Search candidates
              <span className="relative">
                <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-fg-subtle" />
                <input className={`${CONTROL} w-full pl-9`} type="search" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="Roll, REG number or name" />
              </span>
            </label>
            <label className="flex flex-col gap-1.5 text-sm font-medium text-fg">
              Outcome
              <select
                className={CONTROL}
                value={outcome}
                onChange={(e) => {
                  setOutcome(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">All outcomes</option>
                {OUTCOMES.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1.5 text-sm font-medium text-fg">
              Sort by
              <select
                className={CONTROL}
                value={sort}
                onChange={(e) => {
                  setSort(e.target.value);
                  setPage(1);
                }}
              >
                {SORTS.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </select>
            </label>
            {editable ? (
              <Button onClick={() => void save()} loading={saving} disabled={changes === 0}>
                {changes > 0 ? `Save ${changes} ${changes === 1 ? 'result' : 'results'}` : 'Save results'}
              </Button>
            ) : null}
          </div>

          {list.phase === 'denied' ? <Denied /> : null}
          {list.phase === 'error' ? <LoadError message={list.message} onRetry={() => void loadList()} /> : null}
          {list.phase === 'loading' ? <p role="status" className="py-8 text-center text-fg-muted">Loading candidates…</p> : null}
          {list.phase === 'ready' ? (
            <Card className="overflow-hidden">
              <div className="overflow-x-auto focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent-subtle" tabIndex={0} role="region" aria-label="Candidates and their results">
                <table className="w-full text-left text-sm">
                  <caption className="sr-only">Candidates and their results</caption>
                  <thead className={THEAD}>
                    <tr>
                      <th scope="col" className={TH}>Roll</th>
                      <th scope="col" className={TH}>Applicant</th>
                      <th scope="col" className={TH}>Class</th>
                      <th scope="col" className={TH}>Marks</th>
                      <th scope="col" className={TH}>Absent</th>
                      <th scope="col" className={TH}>Rank</th>
                      <th scope="col" className={TH}>Outcome</th>
                      {published && canEdit ? <th scope="col" className={TH}><span className="sr-only">Actions</span></th> : null}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line-subtle">
                    {list.data.items.length === 0 ? (
                      <EmptyRow
                        cols={published && canEdit ? 8 : 7}
                        text={search || outcome ? 'No candidates match these filters.' : 'Nobody is registered for this exam yet. Register applicants under Entrance exam registrations.'}
                      />
                    ) : null}
                    {list.data.items.map((r) => {
                      const d = shownDraft(r, drafts);
                      const err = rowErrors[r.registrationId];
                      const note = correctionNote(r, formatDate);
                      const errId = `err-${r.registrationId}`;
                      return (
                        <tr key={r.registrationId} className={drafts[r.registrationId] ? 'bg-accent-subtle/40' : undefined}>
                          <td className="px-5 py-3 tabular-nums">{r.rollNumber}</td>
                          <td className="min-w-44 px-5 py-3">
                            <div className="font-medium text-fg">{r.applicantName}</div>
                            <div className="text-xs text-fg-muted">{r.applicationNumber}</div>
                            {note ? <div className="mt-0.5 text-xs text-fg-muted">{note}</div> : null}
                          </td>
                          <td className="whitespace-nowrap px-5 py-3">{r.className}</td>
                          <td className="px-5 py-3">
                            {editable ? (
                              <>
                                <input
                                  className={`${CONTROL} w-24 tabular-nums`}
                                  inputMode="decimal"
                                  aria-label={`Marks for ${r.applicantName}`}
                                  aria-invalid={err ? true : undefined}
                                  aria-describedby={err ? errId : undefined}
                                  value={d.marks}
                                  disabled={d.absent}
                                  onChange={(e) => setDraft(r, { absent: false, marks: e.target.value })}
                                />
                                {err ? <p id={errId} role="alert" className="mt-1 max-w-48 text-xs text-danger">{err}</p> : null}
                              </>
                            ) : (
                              <span className="tabular-nums">{r.marks === null ? '—' : r.marks}</span>
                            )}
                          </td>
                          <td className="px-5 py-3">
                            {editable ? (
                              <input
                                type="checkbox"
                                className="size-5"
                                aria-label={`Absent: ${r.applicantName}`}
                                checked={d.absent}
                                onChange={(e) => setDraft(r, { absent: e.target.checked, marks: e.target.checked ? '' : d.marks })}
                              />
                            ) : r.absent === true ? (
                              'Absent'
                            ) : (
                              '—'
                            )}
                          </td>
                          <td className="px-5 py-3 tabular-nums">{r.rank ?? '—'}</td>
                          <td className="px-5 py-3">
                            <Pill tone={OUTCOME_TONE[r.outcome]}>{outcomeLabel(r.outcome)}</Pill>
                          </td>
                          {published && canEdit ? (
                            <td className="px-5 py-3 text-right">
                              <Button size="sm" variant="secondary" aria-label={`Correct the result of ${r.applicantName}`} onClick={() => setCorrecting(r)}>
                                <Pencil aria-hidden="true" className="size-4" />
                                Correct
                              </Button>
                            </td>
                          ) : null}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              {list.data.page.total > PAGE_SIZE ? (
                <div className="flex items-center justify-between border-t border-line-subtle px-5 py-3 text-sm text-fg-muted">
                  <span>
                    Showing {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, list.data.page.total)} of {list.data.page.total}
                  </span>
                  <span className="flex gap-2">
                    <Button size="sm" variant="secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button>
                    <Button size="sm" variant="secondary" disabled={page * PAGE_SIZE >= list.data.page.total} onClick={() => setPage(page + 1)}>Next</Button>
                  </span>
                </div>
              ) : null}
            </Card>
          ) : null}
        </>
      ) : null}

      {confirmPublish && sheet.phase === 'ready' ? (
        <ConfirmDialog open title="Publish these results?" onClose={() => setConfirmPublish(false)}>
          <div className="space-y-3 text-sm text-fg-muted">
            <p>
              Publishing freezes the maximum marks ({sheet.data.maxMarks}) and the passing marks ({sheet.data.passingMarks}) and sets the ranks. After that, a result changes only by a correction with a reason. This cannot be undone.
            </p>
            {sheet.data.pending > 0 ? (
              <p>
                {sheet.data.pending} {sheet.data.pending === 1 ? 'candidate has' : 'candidates have'} no result yet. Publishing is refused until each one has marks or is marked absent.
              </p>
            ) : null}
            {publishError ? (
              <p role="alert" className="text-danger">
                {publishError}
              </p>
            ) : null}
          </div>
          <div className="mt-5 flex flex-wrap gap-2">
            <Button onClick={() => void publish()} loading={publishing}>Publish results</Button>
            {publishError && sheet.data.pending > 0 ? <Button variant="secondary" onClick={showPending}>Show candidates with no result</Button> : null}
            <Button variant="secondary" onClick={() => setConfirmPublish(false)}>Cancel</Button>
          </div>
        </ConfirmDialog>
      ) : null}

      {correcting && sheet.phase === 'ready' ? (
        <CorrectResultDialog
          row={correcting}
          api={api}
          maxMarks={maxMarks}
          onClose={() => setCorrecting(null)}
          onDone={() => {
            setCorrecting(null);
            toast.success('Correction saved.');
            refresh();
          }}
        />
      ) : null}
    </section>
  );
}
