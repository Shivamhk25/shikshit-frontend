import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Button, Card, PageHeader, cx } from '../../design-system';
import { useAccessState } from '../../shell/AccessProvider';
import { useAuth } from '../../shell/AuthProvider';
import { CONTROL, EmptyRow, LoadError, TH, THEAD } from '../stu/ElectiveParts';
import { CaptureError, countByStatus, createCaptureApi, lockWords, markAll, rowsToSave, saveSummary, shownStatus, todayInIndia, type CaptureSheet, type Marks } from './capture';
import { LockSettings } from './LockSettings';

type Opt = { id: string; name: string };

/** ATT-01 Capture attendance: pick a class section and a day, everyone starts at the default status, mark the rest, save. */
export function CaptureAttendancePage() {
  const { session } = useAuth();
  const api = useMemo(() => createCaptureApi(session), [session]);
  const access = useAccessState();
  const canEdit = access.phase === 'ready' && access.access.can('att.capture_attendance.edit');

  const [years, setYears] = useState<Opt[]>([]);
  const [classes, setClasses] = useState<Opt[]>([]);
  const [maps, setMaps] = useState<{ classId: string; sectionId: string; sectionName: string }[]>([]);
  const [yearId, setYearId] = useState('');
  const [classId, setClassId] = useState('');
  const [sectionId, setSectionId] = useState('');
  const [date, setDate] = useState(todayInIndia());
  const [sheet, setSheet] = useState<CaptureSheet | null>(null);
  const [marks, setMarks] = useState<Marks>({});
  const [load, setLoad] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void Promise.all([api.options('/academic-years'), api.options('/classes')])
      .then(([y, c]) => {
        setYears(y);
        setClasses(c);
      })
      .catch(() => setError('The lists could not be loaded.'));
  }, [api]);
  useEffect(() => {
    setMaps([]);
    if (yearId) void api.classSections(yearId).then(setMaps).catch(() => setMaps([]));
  }, [api, yearId]);

  const sections = maps.filter((m) => m.classId === classId);
  const ready = Boolean(yearId && classId && sectionId && date);
  const reset = () => {
    setSheet(null);
    setLoad('idle');
  };
  const open = async () => {
    setLoad('loading');
    setError('');
    try {
      setSheet(await api.sheet(yearId, classId, sectionId, date));
      setMarks({});
      setLoad('ready');
    } catch (e) {
      setSheet(null);
      setError(e instanceof CaptureError ? e.message : 'The class could not be loaded.');
      setLoad('error');
    }
  };
  const rows = useMemo(() => (sheet ? rowsToSave(sheet, marks) : []), [sheet, marks]);
  const counts = useMemo(() => (sheet ? countByStatus(sheet, marks) : {}), [sheet, marks]);
  const save = async () => {
    setBusy(true);
    try {
      toast.success(saveSummary(await api.save({ yearId, classId, sectionId, date, rows })));
      await open();
    } catch (e) {
      toast.error(e instanceof CaptureError ? e.message : 'Something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
  };
  const select = (label: string, value: string, set: (v: string) => void, list: Opt[], disabled = false) => (
    <select aria-label={label} className={CONTROL} value={value} disabled={disabled} onChange={(e) => { set(e.target.value); reset(); }}>
      <option value="">{label}</option>
      {list.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
    </select>
  );
  const defaultStatus = sheet?.statuses.find((s) => s.isDefault);
  const canSave = Boolean(sheet?.editable);

  return (
    <div className="space-y-6">
      <PageHeader title="Capture attendance" description="Everyone starts as the default mark. Change only the students who are not." />
      <div className="flex flex-wrap items-center gap-3">
        {select('Academic year', yearId, (v) => { setYearId(v); setClassId(''); setSectionId(''); }, years)}
        {select('Class', classId, (v) => { setClassId(v); setSectionId(''); }, classes, !yearId)}
        {select('Section', sectionId, setSectionId, sections.map((m) => ({ id: m.sectionId, name: m.sectionName })), !classId)}
        <input type="date" aria-label="Date" className={CONTROL} value={date} onChange={(e) => { setDate(e.target.value); reset(); }} />
        <Button disabled={!ready} loading={load === 'loading'} onClick={() => void open()}>Show students</Button>
      </div>
      {load === 'idle' ? <p className="text-sm text-fg-muted">Choose a year, class, section and day to see the students.</p> : null}
      {load === 'error' ? <LoadError message={error} onRetry={() => void open()} /> : null}
      {sheet ? (
        <>
          <div className="flex flex-wrap items-center gap-2 text-sm" aria-live="polite">
            <span className="text-fg-muted">
              {sheet.class.name} · {sheet.section.name} · {sheet.date}
              {sheet.register ? ` · ${sheet.register.code}` : ' · not saved yet'} · {lockWords(sheet)}
            </span>
            <span className="rounded-full border border-line bg-subtle px-2.5 py-0.5 text-xs text-fg">Everybody {sheet.students.length}</span>
            {sheet.statuses.map((st) => (
              <span key={st.id} className="inline-flex items-center gap-1.5 rounded-full border border-line px-2.5 py-0.5 text-xs text-fg">
                <span aria-hidden="true" className="size-2 rounded-full" style={{ backgroundColor: st.color }} />
                {st.name} {counts[st.id] ?? 0}
              </span>
            ))}
          </div>
          {sheet.statuses.length === 0 ? <p className="text-sm text-warning">No attendance statuses are set up. Add them under Attendance statuses first.</p> : null}
          {canSave && defaultStatus && sheet.students.length > 0 ? (
            <div>
              <Button variant="secondary" onClick={() => setMarks(markAll(sheet, marks, defaultStatus.id))}>Mark everyone {defaultStatus.name}</Button>
            </div>
          ) : null}
          <Card className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className={THEAD}>
                <tr>
                  <th scope="col" className={TH}>Roll</th>
                  <th scope="col" className={TH}>Student</th>
                  <th scope="col" className={TH}>Mark</th>
                  <th scope="col" className={TH}>Left early</th>
                </tr>
              </thead>
              <tbody>
                {sheet.students.length === 0 ? <EmptyRow cols={4} text="No students are enrolled in this section." /> : null}
                {sheet.students.map((s) => {
                  const now = shownStatus(s, marks);
                  const early = marks[s.studentId]?.earlyCheckout ?? s.earlyCheckout;
                  return (
                    <tr key={s.studentId} className="border-b border-line-subtle last:border-0">
                      <td className="px-5 py-3 text-fg-muted">{s.rollNumber ?? '—'}</td>
                      <td className="px-5 py-3">
                        <span className="font-medium text-fg">{s.name}</span> <span className="text-fg-muted">{s.registrationCode}</span>
                        {!s.marked && !marks[s.studentId] ? <span className="ml-2 text-xs text-fg-subtle">default</span> : null}
                        {s.onApprovedLeave ? <span className="ml-2 inline-flex whitespace-nowrap rounded-full border border-info-line bg-info-bg px-2 py-0.5 text-xs font-medium text-info">On approved leave</span> : null}
                      </td>
                      <td className="px-5 py-3">
                        <div role="radiogroup" aria-label={`Mark for ${s.name}`} className="flex flex-wrap gap-1.5">
                          {sheet.statuses.map((st) => (
                            <button
                              key={st.id}
                              type="button"
                              role="radio"
                              aria-checked={now === st.id}
                              disabled={!canSave}
                              title={st.name}
                              aria-label={st.name}
                              onClick={() => setMarks({ ...marks, [s.studentId]: { ...marks[s.studentId], statusId: st.id } })}
                              className={cx('min-h-10 min-w-10 rounded-md border px-2.5 text-xs font-medium focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent-subtle disabled:cursor-not-allowed', now === st.id ? 'border-accent bg-accent-subtle text-fg' : 'border-line bg-surface text-fg-muted hover:border-line-strong')}
                            >
                              {st.code}
                            </button>
                          ))}
                        </div>
                      </td>
                      <td className="px-5 py-3">
                        <input type="checkbox" className="size-5 accent-[var(--color-accent)]" disabled={!canSave} aria-label={`${s.name} left early`} checked={early} onChange={() => setMarks({ ...marks, [s.studentId]: { ...marks[s.studentId], earlyCheckout: !early } })} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </Card>
          {canSave ? (
            <div className="flex items-center gap-3">
              <Button loading={busy} disabled={rows.length === 0} onClick={() => void save()}>
                {sheet.register ? `Save ${rows.length ? `${rows.length} ${rows.length === 1 ? 'change' : 'changes'}` : 'changes'}` : 'Save attendance'}
              </Button>
              {rows.length === 0 ? <span className="text-sm text-fg-muted">Nothing has changed yet.</span> : null}
            </div>
          ) : <p className="text-sm text-fg-muted">{sheet.locked ? 'This day is locked. Ask the principal to change it.' : 'You can look at this attendance but not change it.'}</p>}
        </>
      ) : null}
      {canEdit ? <LockSettings api={api} /> : null}
    </div>
  );
}
