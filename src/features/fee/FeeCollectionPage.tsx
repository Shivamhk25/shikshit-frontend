import { useEffect, useMemo, useState } from 'react';
import { Download, Printer } from 'lucide-react';
import { toast } from 'sonner';
import { Button, Card, PageHeader, cx } from '../../design-system';
import { useAccessState } from '../../shell/AccessProvider';
import { useAuth } from '../../shell/AuthProvider';
import { CONTROL, EmptyRow, LoadError, TH, THEAD } from '../stu/ElectiveParts';
import { CollectionError, createCollectionApi, METHODS, newKey, paymentProblem, type FeeDues, type FeeReceipt, type Method, type RosterStudent } from './collection';
import { formatPaise, fromHundredths, toHundredths } from './money';

type Opt = { id: string; name: string };

function todayInIndia(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
}

/** A posted receipt. The PDF and next-student buttons show only when their handlers are given. */
export function Receipt({ r, onPdf, onNext }: { r: FeeReceipt; onPdf?: () => void; onNext?: () => void }) {
  return (
    <Card className="space-y-4 p-6" role="region" aria-labelledby="receipt-title">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="receipt-title" className="font-display text-xl font-semibold text-fg">Receipt {r.number}</h2>
          <p className="text-sm text-fg-muted">{r.studentName} ({r.registrationCode}) · {r.className} {r.sectionName} · {r.scheduleName}, {r.yearName}</p>
        </div>
        <div className="flex gap-2 print:hidden">
          {onPdf ? <Button variant="secondary" onClick={onPdf}><Download aria-hidden="true" className="size-4" /> PDF</Button> : null}
          <Button variant="secondary" onClick={() => window.print()}><Printer aria-hidden="true" className="size-4" /> Print</Button>
        </div>
      </div>
      <table className="w-full text-left text-sm">
        <tbody>
          {r.lines.map((l, i) => (
            <tr key={i} className="border-b border-line-subtle">
              <th scope="row" className="py-2 font-normal text-fg">{l.label}</th>
              <td className="py-2 text-right tabular-nums">{formatPaise(l.amount)}</td>
            </tr>
          ))}
          <tr>
            <th scope="row" className="py-2 font-semibold text-fg">Total paid</th>
            <td className="py-2 text-right font-semibold tabular-nums">{formatPaise(r.amount)}</td>
          </tr>
        </tbody>
      </table>
      <p className="text-sm text-fg-muted">
        Paid on {r.paidOn} by {METHODS.find((m) => m.value === r.method)?.label ?? r.method}{r.reference ? ` (${r.reference})` : ''}{r.collectedBy ? `, taken by ${r.collectedBy}` : ''}.
      </p>
      {onNext ? <Button className="print:hidden" onClick={onNext}>Next student</Button> : null}
    </Card>
  );
}

/** FEE-01 Fee collection at the counter: schedule, class, section, student, what they owe, payment, receipt. */
export function FeeCollectionPage() {
  const { session } = useAuth();
  const api = useMemo(() => createCollectionApi(session), [session]);
  const access = useAccessState();
  const canCollect = access.phase === 'ready' && access.access.can('fee.fee_collection.create');
  const [schedules, setSchedules] = useState<Opt[]>([]);
  const [classes, setClasses] = useState<Opt[]>([]);
  const [maps, setMaps] = useState<{ classId: string; sectionId: string; sectionName: string; yearId: string }[]>([]);
  const [scheduleYear, setScheduleYear] = useState<Record<string, string>>({});
  const [scheduleId, setScheduleId] = useState('');
  const [classId, setClassId] = useState('');
  const [sectionId, setSectionId] = useState('');
  const [roster, setRoster] = useState<RosterStudent[] | null>(null);
  const [dues, setDues] = useState<FeeDues | null>(null);
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<Method>('cash');
  const [reference, setReference] = useState('');
  const [note, setNote] = useState('');
  const [paidOn, setPaidOn] = useState(todayInIndia());
  const [key, setKey] = useState(newKey());
  const [receipt, setReceipt] = useState<FeeReceipt | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void Promise.all([api.options('/fee-schedules'), api.options('/classes'), api.options('/class-section-mappings')])
      .then(([s, c, m]) => {
        setSchedules(s.filter((x) => x.status === 'active').map((x) => ({ id: x.id, name: x.name })));
        setScheduleYear(Object.fromEntries(s.map((x) => [x.id, x.yearId])));
        setClasses(c.map((x) => ({ id: x.id, name: x.name })));
        setMaps(m.map((x) => ({ classId: x.classId, sectionId: x.sectionId, sectionName: x.sectionName, yearId: x.yearId })));
      })
      .catch(() => setError('The lists could not be loaded.'));
  }, [api]);

  const sections = maps.filter((m) => m.classId === classId && m.yearId === scheduleYear[scheduleId]);
  const loadRoster = async () => {
    setError('');
    try {
      setRoster(await api.roster(scheduleId, classId, sectionId));
    } catch (e) {
      setRoster(null);
      setError(e instanceof CollectionError ? e.message : 'The class could not be loaded.');
    }
  };
  useEffect(() => {
    setRoster(null);
    setDues(null);
    if (scheduleId && classId && sectionId) void loadRoster();
    // the roster follows the three choices only
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scheduleId, classId, sectionId]);

  const openStudent = async (studentId: string, on = paidOn) => {
    setReceipt(null);
    try {
      const d = await api.dues(scheduleId, studentId, on);
      setDues(d);
      setAmount(fromHundredths(d.totalDue));
      setKey(newKey());
    } catch (e) {
      toast.error(e instanceof CollectionError ? e.message : 'The dues could not be loaded.');
    }
  };
  const paise = toHundredths(amount);
  const problem = dues ? paymentProblem(paise, dues.totalDue, method, reference) : '';
  const pay = async () => {
    if (!dues) return;
    setBusy(true);
    try {
      const r = await api.pay(key, { studentId: dues.studentId, scheduleId, method, amount: paise, paidOn, reference: reference.trim() || null, note: note.trim() || null });
      setReceipt(r);
      setDues(null);
      setReference('');
      setNote('');
      toast.success(`Receipt ${r.number} issued.`);
      void loadRoster();
    } catch (e) {
      // an offline failure keeps the same key, so trying again cannot take the payment twice
      toast.error(e instanceof CollectionError ? e.message : 'Something went wrong. Please try again.');
      if (e instanceof CollectionError && e.kind === 'refused') setKey(newKey());
    } finally {
      setBusy(false);
    }
  };
  const pdf = async () => {
    if (!receipt) return;
    try {
      const url = URL.createObjectURL(await api.receiptPdf(receipt.id));
      const a = document.createElement('a');
      a.href = url;
      a.download = `receipt-${receipt.number}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (e) {
      toast.error(e instanceof CollectionError ? e.message : 'The PDF could not be made.');
    }
  };
  const select = (label: string, value: string, set: (v: string) => void, list: Opt[], disabled = false) => (
    <label className="flex flex-col gap-1 text-sm text-fg-muted">
      {label}
      <select className={CONTROL} value={value} disabled={disabled} onChange={(e) => set(e.target.value)}>
        <option value="">Choose…</option>
        {list.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
      </select>
    </label>
  );

  return (
    <section className="space-y-6">
      <PageHeader eyebrow="Fees" title="Fee collection" description="Take a payment at the counter and give a receipt." />
      <div className="flex flex-wrap items-end gap-3 print:hidden">
        {select('Fee schedule', scheduleId, (v) => { setScheduleId(v); setSectionId(''); }, schedules)}
        {select('Class', classId, (v) => { setClassId(v); setSectionId(''); }, classes)}
        {select('Section', sectionId, setSectionId, sections.map((m) => ({ id: m.sectionId, name: m.sectionName })), !classId || !scheduleId)}
      </div>
      {error ? <LoadError message={error} onRetry={() => void loadRoster()} /> : null}
      {!roster && !error ? <p className="text-sm text-fg-muted">Choose a fee schedule, class and section to see the students.</p> : null}
      {receipt ? <Receipt r={receipt} onPdf={() => void pdf()} onNext={() => setReceipt(null)} /> : null}
      {roster && !receipt ? (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card className="overflow-x-auto print:hidden">
            <table className="w-full text-left text-sm">
              <caption className="sr-only">Students and what they owe</caption>
              <thead className={THEAD}>
                <tr>
                  <th scope="col" className={TH}>Roll</th>
                  <th scope="col" className={TH}>Student</th>
                  <th scope="col" className={cx(TH, 'text-right')}>Paid</th>
                  <th scope="col" className={cx(TH, 'text-right')}>Due</th>
                  <th scope="col" className={TH}><span className="sr-only">Open</span></th>
                </tr>
              </thead>
              <tbody>
                {roster.length === 0 ? <EmptyRow cols={5} text="No students are enrolled in this section." /> : null}
                {roster.map((s) => (
                  <tr key={s.studentId} className={cx('border-b border-line-subtle last:border-0', dues?.studentId === s.studentId ? 'bg-accent-subtle' : '')}>
                    <td className="px-5 py-3 text-fg-muted">{s.rollNumber ?? '—'}</td>
                    <td className="px-5 py-3"><span className="font-medium text-fg">{s.name}</span> <span className="text-fg-muted">{s.registrationCode}</span></td>
                    <td className="px-5 py-3 text-right tabular-nums">{formatPaise(s.paid)}</td>
                    <td className={cx('px-5 py-3 text-right tabular-nums', s.totalDue > 0 ? 'font-medium text-fg' : 'text-fg-muted')}>{formatPaise(s.totalDue)}</td>
                    <td className="px-5 py-3"><Button size="sm" variant="secondary" onClick={() => void openStudent(s.studentId)}>{s.totalDue > 0 ? 'Collect' : 'View'}<span className="sr-only"> for {s.name}</span></Button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
          {dues ? (
            <Card className="space-y-4 p-6" role="region" aria-labelledby="dues-title">
              <div>
                <h2 id="dues-title" className="font-display text-lg font-semibold text-fg">{dues.studentName}</h2>
                <p className="text-sm text-fg-muted">{dues.className} {dues.sectionName} · {dues.scheduleName}, due {dues.dueDate}</p>
              </div>
              <table className="w-full text-left text-sm">
                <caption className="sr-only">What is owed, head by head</caption>
                <thead>
                  <tr className="border-b border-line text-fg-muted">
                    <th scope="col" className="py-2 font-medium">Fee</th>
                    <th scope="col" className="py-2 text-right font-medium">Amount</th>
                    <th scope="col" className="py-2 text-right font-medium">Concession</th>
                    <th scope="col" className="py-2 text-right font-medium">Paid</th>
                    <th scope="col" className="py-2 text-right font-medium">Due</th>
                  </tr>
                </thead>
                <tbody>
                  {dues.lateFees.map((l) => (
                    <tr key={l.ruleId} className="border-b border-line-subtle">
                      <th scope="row" className="py-2 font-normal text-warning">Late fee ({l.code})</th>
                      <td className="py-2 text-right tabular-nums">{formatPaise(l.amount)}</td>
                      <td className="py-2 text-right">—</td>
                      <td className="py-2 text-right tabular-nums">{formatPaise(l.paid)}</td>
                      <td className="py-2 text-right tabular-nums">{formatPaise(l.due)}</td>
                    </tr>
                  ))}
                  {dues.lines.map((l) => (
                    <tr key={l.feeTypeId} className="border-b border-line-subtle">
                      <th scope="row" className="py-2 font-normal text-fg">{l.name}</th>
                      <td className="py-2 text-right tabular-nums">{formatPaise(l.gross)}</td>
                      <td className="py-2 text-right tabular-nums">{l.concession ? `− ${formatPaise(l.concession)}` : '—'}</td>
                      <td className="py-2 text-right tabular-nums">{formatPaise(l.paid)}</td>
                      <td className="py-2 text-right tabular-nums">{formatPaise(l.due)}</td>
                    </tr>
                  ))}
                  <tr>
                    <th scope="row" colSpan={4} className="py-2 font-semibold text-fg">Total due</th>
                    <td className="py-2 text-right font-semibold tabular-nums">{formatPaise(dues.totalDue)}</td>
                  </tr>
                </tbody>
              </table>
              {dues.lines.length === 0 ? <p className="text-sm text-fg-muted">No fees are set up for this student&apos;s class in this schedule. Check Fee structures.</p> : null}
              {canCollect && dues.totalDue > 0 ? (
                <form className="grid gap-3 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); if (!problem) void pay(); }}>
                  <label className="flex flex-col gap-1 text-sm text-fg-muted">
                    Amount received (₹)
                    <input className={cx(CONTROL, 'text-right tabular-nums')} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
                  </label>
                  <label className="flex flex-col gap-1 text-sm text-fg-muted">
                    Paid on
                    <input type="date" className={CONTROL} value={paidOn} max={todayInIndia()} onChange={(e) => { setPaidOn(e.target.value); void openStudent(dues.studentId, e.target.value); }} />
                  </label>
                  <label className="flex flex-col gap-1 text-sm text-fg-muted">
                    Method
                    <select className={CONTROL} value={method} onChange={(e) => setMethod(e.target.value as Method)}>
                      {METHODS.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
                    </select>
                  </label>
                  <label className="flex flex-col gap-1 text-sm text-fg-muted">
                    {method === 'cheque' ? 'Cheque number' : 'Reference (optional)'}
                    <input className={CONTROL} value={reference} maxLength={100} onChange={(e) => setReference(e.target.value)} />
                  </label>
                  <label className="flex flex-col gap-1 text-sm text-fg-muted sm:col-span-2">
                    Note (optional)
                    <input className={CONTROL} value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} />
                  </label>
                  {problem ? <p role="alert" className="text-sm text-danger sm:col-span-2">{problem}</p> : null}
                  <div className="sm:col-span-2">
                    <Button type="submit" loading={busy} disabled={Boolean(problem)}>Take {Number.isFinite(paise) && paise > 0 ? formatPaise(paise) : 'payment'}</Button>
                  </div>
                </form>
              ) : null}
              {!canCollect ? <p className="text-sm text-fg-muted">You can see what is owed but not take payments.</p> : null}
              {canCollect && dues.totalDue === 0 && dues.lines.length > 0 ? <p className="text-sm text-success">Fully paid for this schedule.</p> : null}
            </Card>
          ) : <p className="text-sm text-fg-muted print:hidden">Choose a student to see what they owe.</p>}
        </div>
      ) : null}
    </section>
  );
}
