import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Button, Card } from '../../design-system';
import { CONTROL } from '../stu/ElectiveParts';
import { CaptureError, type CaptureApi } from './capture';

/** When a day of attendance locks. Only a school-wide role can change it; the server refuses a teacher. */
export function LockSettings({ api }: { api: CaptureApi }) {
  const [time, setTime] = useState('23:59');
  const [days, setDays] = useState('0');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    void api.settings().then((s) => {
      setTime(s.cutoffTime);
      setDays(String(s.lockAfterDays));
    }).catch(() => undefined);
  }, [api]);
  const save = async () => {
    setBusy(true);
    try {
      const s = await api.saveSettings({ cutoffTime: time, lockAfterDays: Number(days) });
      toast.success(`Attendance now locks at ${s.cutoffTime}, ${s.lockAfterDays === 0 ? 'the same day' : `${s.lockAfterDays} ${s.lockAfterDays === 1 ? 'day' : 'days'} later`}.`);
    } catch (e) {
      toast.error(e instanceof CaptureError ? e.message : 'Something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Card className="space-y-3 p-5">
      <h2 className="text-base font-semibold text-fg">When attendance locks</h2>
      <p className="text-sm text-fg-muted">After this time, only the principal or an admin can change a day&apos;s marks. India time.</p>
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-sm text-fg">
          Cut-off time
          <input type="time" className={CONTROL} value={time} onChange={(e) => setTime(e.target.value)} />
        </label>
        <label className="flex flex-col gap-1 text-sm text-fg">
          Days after the day
          <input type="number" min={0} max={60} className={CONTROL} value={days} onChange={(e) => setDays(e.target.value)} />
        </label>
        <Button variant="secondary" loading={busy} onClick={() => void save()}>Save lock time</Button>
      </div>
    </Card>
  );
}
