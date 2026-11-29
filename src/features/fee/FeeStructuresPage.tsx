import { useEffect, useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import { toast } from 'sonner';
import { Button, Card, PageHeader, cx } from '../../design-system';
import { useAccessState } from '../../shell/AccessProvider';
import { useAuth } from '../../shell/AuthProvider';
import { CONTROL, EmptyRow, LoadError, TH, THEAD } from '../stu/ElectiveParts';
import { formatPaise } from './money';
import { changedItems, createStructureApi, draftProblem, FREQUENCY_LABEL, shownAmount, structureCsv, StructureError, type Drafts, type FeeStructure } from './structures';

type Opt = { id: string; name: string };

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/** FEE-11 Fee structures: the amount of every fee type for one class in one year, edited as a whole class. */
export function FeeStructuresPage() {
  const { session } = useAuth();
  const api = useMemo(() => createStructureApi(session), [session]);
  const access = useAccessState();
  const canEdit = access.phase === 'ready' && access.access.can('fee.fee_structures.edit');
  const [years, setYears] = useState<Opt[]>([]);
  const [classes, setClasses] = useState<Opt[]>([]);
  const [yearId, setYearId] = useState('');
  const [classId, setClassId] = useState('');
  const [data, setData] = useState<FeeStructure | null>(null);
  const [drafts, setDrafts] = useState<Drafts>({});
  const [load, setLoad] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void Promise.all([api.options('/academic-years'), api.options('/classes')])
      .then(([y, c]) => {
        setYears(y);
        setClasses(c);
        if (y.length) setYearId((v) => v || y[0].id);
      })
      .catch(() => setError('The lists could not be loaded.'));
  }, [api]);

  const open = async () => {
    if (!yearId || !classId) return;
    setLoad('loading');
    try {
      setData(await api.get(yearId, classId));
      setDrafts({});
      setLoad('ready');
    } catch (e) {
      setData(null);
      setError(e instanceof StructureError ? e.message : 'The fee structure could not be loaded.');
      setLoad('error');
    }
  };
  useEffect(() => {
    void open();
    // open depends on the chosen year and class only
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [yearId, classId]);

  const items = useMemo(() => (data ? changedItems(data.rows, drafts) : []), [data, drafts]);
  const invalid = data ? data.rows.some((r) => draftProblem(shownAmount(r, drafts))) : false;
  const save = async () => {
    setBusy(true);
    try {
      const r = await api.save(yearId, classId, items);
      toast.success(`Fee structure saved: ${[r.created && `${r.created} added`, r.updated && `${r.updated} changed`, r.removed && `${r.removed} removed`].filter(Boolean).join(', ') || 'nothing changed'}.`);
      await open();
    } catch (e) {
      toast.error(e instanceof StructureError ? e.message : 'Something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="space-y-6">
      <PageHeader
        eyebrow="Fees"
        title="Fee structures"
        description="How much each fee costs for a class in an academic year."
        actions={<Button type="button" variant="secondary" disabled={!data} onClick={() => data && download(`fee-structure-${data.className}-${data.yearName}.csv`, structureCsv(data))}><Download aria-hidden="true" className="size-4" /> Export CSV</Button>}
      />
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-sm text-fg-muted">
          Academic year
          <select className={CONTROL} value={yearId} onChange={(e) => setYearId(e.target.value)}>
            {years.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm text-fg-muted">
          Class
          <select className={CONTROL} value={classId} onChange={(e) => setClassId(e.target.value)}>
            <option value="">Choose a class</option>
            {classes.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
          </select>
        </label>
      </div>
      {!classId ? <p className="text-sm text-fg-muted">Choose a class to see and set its fees.</p> : null}
      {load === 'error' ? <LoadError message={error} onRetry={() => void open()} /> : null}
      {data && classId ? (
        <>
          <Card className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <caption className="sr-only">{`Fees for ${data.className}, ${data.yearName}`}</caption>
              <thead className={THEAD}>
                <tr>
                  <th scope="col" className={TH}>Fee type</th>
                  <th scope="col" className={TH}>Category</th>
                  <th scope="col" className={TH}>Frequency</th>
                  <th scope="col" className={TH}>Amount (₹)</th>
                  <th scope="col" className={TH}>Set up</th>
                </tr>
              </thead>
              <tbody>
                {data.rows.length === 0 ? <EmptyRow cols={5} text="No active fee types yet. Add them under Fee types." /> : null}
                {data.rows.map((r) => {
                  const typed = shownAmount(r, drafts);
                  const problem = draftProblem(typed);
                  return (
                    <tr key={r.feeTypeId} className="border-b border-line-subtle last:border-0">
                      <th scope="row" className="px-5 py-3 font-medium text-fg">{r.feeTypeName} <span className="font-normal text-fg-muted">{r.feeTypeCode}{r.status === 'inactive' ? ' · inactive' : ''}</span></th>
                      <td className="px-5 py-3 text-fg-muted">{r.categoryName}</td>
                      <td className="px-5 py-3 text-fg-muted">{FREQUENCY_LABEL[r.frequency] ?? r.frequency}</td>
                      <td className="px-5 py-3">
                        {canEdit ? (
                          <>
                            <input
                              type="text"
                              inputMode="decimal"
                              aria-label={`Amount for ${r.feeTypeName}, in rupees`}
                              aria-invalid={problem ? true : undefined}
                              className={cx(CONTROL, 'w-36 text-right tabular-nums', problem ? 'border-danger' : '')}
                              value={typed}
                              placeholder="Not set"
                              onChange={(e) => setDrafts({ ...drafts, [r.feeTypeId]: e.target.value })}
                            />
                            {problem ? <span className="ml-2 text-xs text-danger">{problem}</span> : null}
                          </>
                        ) : <span className="tabular-nums">{formatPaise(r.amount)}</span>}
                      </td>
                      <td className="px-5 py-3 text-fg-muted">{r.amount === null ? 'No' : 'Yes'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </Card>
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-sm text-fg">Total of the amounts set: <strong className="tabular-nums">{formatPaise(data.total)}</strong></span>
            {canEdit ? (
              <>
                <Button loading={busy} disabled={items.length === 0 || invalid} onClick={() => void save()}>{items.length ? `Save ${items.length} ${items.length === 1 ? 'change' : 'changes'}` : 'Save changes'}</Button>
                {items.length === 0 ? <span className="text-sm text-fg-muted">Nothing has changed yet.</span> : null}
              </>
            ) : <span className="text-sm text-fg-muted">You can look at these fees but not change them.</span>}
          </div>
        </>
      ) : null}
    </section>
  );
}
