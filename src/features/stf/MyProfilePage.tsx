import { useCallback, useEffect, useId, useMemo, useState, type FormEvent } from 'react';
import { Plus, RefreshCw, Trash2, UserRound } from 'lucide-react';
import { toast } from 'sonner';
import { Button, Card, Input, PageHeader } from '../../design-system';
import { useAccessState } from '../../shell/AccessProvider';
import { useAuth } from '../../shell/AuthProvider';
import { NotAvailablePage } from '../../shell/pages';
import { formatDate } from '../adm/dates';
import { createStaffApi, StaffApiError, type StaffApi, type StaffProfile } from './api';
import { blankContact, contactProblems, MAX_EMERGENCY_CONTACTS, profilePatch, profileToForm, recorded, type ProfileForm } from './profile';
import { StaffDocuments } from './StaffDocuments';

type State = { phase: 'loading' } | { phase: 'missing' } | { phase: 'error'; message: string } | { phase: 'ready'; profile: StaffProfile };

/** STF-02 My profile: what the school records about me (read-only), the details I own, and my documents. */
export function MyProfilePage() {
  const a = useAccessState();
  if (a.phase !== 'ready') return null;
  if (!a.access.can('stf.my_profile.view')) return <NotAvailablePage />;
  return <Profile canEdit={a.access.can('stf.my_profile.edit')} canUpload={a.access.can('stf.my_profile.create')} canDelete={a.access.can('stf.my_profile.delete')} />;
}

function Profile({ canEdit, canUpload, canDelete }: { canEdit: boolean; canUpload: boolean; canDelete: boolean }) {
  const { session } = useAuth();
  const api = useMemo(() => createStaffApi(session), [session]);
  const [state, setState] = useState<State>({ phase: 'loading' });
  const load = useCallback(() => {
    let live = true;
    setState({ phase: 'loading' });
    api.profile().then(
      (profile) => live && setState({ phase: 'ready', profile }),
      (e: unknown) => {
        if (!live) return;
        if (e instanceof StaffApiError && e.status === 404) setState({ phase: 'missing' });
        else setState({ phase: 'error', message: e instanceof Error ? e.message : 'Something went wrong.' });
      },
    );
    return () => {
      live = false;
    };
  }, [api]);
  useEffect(load, [load]);

  return (
    <section className="space-y-8">
      <PageHeader eyebrow="Your account" title="My profile" description="What the school records about you, the details you keep up to date, and your documents." />
      {state.phase === 'loading' ? (
        <div role="status" className="h-48 animate-pulse rounded-lg bg-subtle">
          <span className="sr-only">Loading your profile…</span>
        </div>
      ) : state.phase === 'error' ? (
        <div role="alert" className="max-w-2xl space-y-3 rounded-lg border border-danger-line bg-surface p-6 shadow-soft">
          <p className="text-fg">Your profile could not be loaded. {state.message}</p>
          <Button variant="secondary" onClick={load}>
            <RefreshCw aria-hidden="true" className="size-4" /> Try again
          </Button>
        </div>
      ) : state.phase === 'missing' ? (
        <Card role="alert" className="max-w-2xl px-6 py-12 text-center">
          <UserRound aria-hidden="true" className="mx-auto size-6 text-fg-subtle" />
          <p className="mt-3 font-display text-lg font-semibold text-fg">No staff profile yet</p>
          <p className="mt-1 text-sm text-fg-muted">Staff profiles are not turned on for your school. Ask your school office.</p>
        </Card>
      ) : (
        <>
          <Facts p={state.profile} />
          <Details api={api} profile={state.profile} canEdit={canEdit} onSaved={(profile) => setState({ phase: 'ready', profile })} />
          <StaffDocuments api={api} canUpload={canUpload} canDelete={canDelete} />
        </>
      )}
    </section>
  );
}

function Facts({ p }: { p: StaffProfile }) {
  const rows: [string, string][] = [
    ['Legal name', recorded(p.legalName)],
    ['Login email', recorded(p.loginEmail)],
    ['Roles', p.roles.length ? p.roles.join(', ') : 'Not recorded'],
    ['Staff type', recorded(p.staffType)],
    ['Employee code', recorded(p.employeeCode)],
    ['Joined on', p.joinedOn ? formatDate(p.joinedOn) : 'Not recorded'],
  ];
  return (
    <Card className="max-w-3xl p-6">
      <h2 className="font-display text-lg font-semibold text-fg">Kept by the school</h2>
      <p className="text-sm text-fg-muted">Only the school office can change these. Ask them if something is wrong.</p>
      <dl className="mt-4 grid gap-x-8 gap-y-3 sm:grid-cols-2">
        {rows.map(([k, v]) => (
          <div key={k}>
            <dt className="text-xs font-semibold uppercase tracking-[0.08em] text-fg-muted">{k}</dt>
            <dd className={v === 'Not recorded' ? 'text-fg-muted' : 'break-words text-fg'}>{v}</dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}

const AREA = 'min-h-24 w-full rounded-md border border-line bg-surface px-3 py-2 text-md text-fg shadow-soft hover:border-line-strong focus-visible:border-accent focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent-subtle';

function Details({ api, profile, canEdit, onSaved }: { api: StaffApi; profile: StaffProfile; canEdit: boolean; onSaved: (p: StaffProfile) => void }) {
  const [form, setForm] = useState<ProfileForm>(() => profileToForm(profile));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [rowErrors, setRowErrors] = useState<Record<number, string>>({});
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const addressId = useId();
  const set = (k: keyof Omit<ProfileForm, 'contacts'>, v: string) => setForm((f) => ({ ...f, [k]: v }));
  const setContact = (i: number, k: 'name' | 'relation' | 'phone', v: string) => setForm((f) => ({ ...f, contacts: f.contacts.map((c, j) => (j === i ? { ...c, [k]: v } : c)) }));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const rows = contactProblems(form.contacts);
    setRowErrors(rows);
    setErrors({});
    setFormError('');
    if (Object.keys(rows).length > 0) return;
    setSaving(true);
    try {
      const saved = await api.updateProfile(profilePatch(form));
      setForm(profileToForm(saved));
      onSaved(saved);
      setNotice('Profile saved.');
      toast.success('Profile saved.');
    } catch (err) {
      if (err instanceof StaffApiError && err.code === 'read_only_field') setFormError('Some of these details can only be changed by the school office.');
      else if (err instanceof StaffApiError && Object.keys(err.fields).length > 0) {
        const known = ['preferredName', 'personalPhone', 'personalEmail', 'address'];
        setErrors(err.fields);
        const other = Object.entries(err.fields).filter(([k]) => !known.includes(k));
        if (other.length) setFormError(other.map(([, m]) => m).join(' '));
      } else setFormError(err instanceof Error ? err.message : 'Something went wrong.');
    } finally {
      setSaving(false);
    }
  };

  if (!canEdit) {
    const rows: [string, string][] = [
      ['Preferred name', recorded(profile.preferredName)],
      ['Personal phone', recorded(profile.personalPhone)],
      ['Personal email', recorded(profile.personalEmail)],
      ['Home address', recorded(profile.address)],
    ];
    return (
      <Card className="max-w-3xl p-6">
        <h2 className="font-display text-lg font-semibold text-fg">Your details</h2>
        <dl className="mt-4 grid gap-x-8 gap-y-3 sm:grid-cols-2">
          {rows.map(([k, v]) => (
            <div key={k}>
              <dt className="text-xs font-semibold uppercase tracking-[0.08em] text-fg-muted">{k}</dt>
              <dd className="break-words text-fg">{v}</dd>
            </div>
          ))}
        </dl>
      </Card>
    );
  }

  return (
    <Card className="max-w-3xl p-6">
      <form onSubmit={(e) => void submit(e)} noValidate className="space-y-5">
        <div>
          <h2 className="font-display text-lg font-semibold text-fg">Your details</h2>
          <p className="text-sm text-fg-muted">Keep these up to date so the school can reach you and your family.</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="Preferred name" value={form.preferredName} maxLength={100} error={errors.preferredName} hint="What colleagues call you." onChange={(e) => set('preferredName', e.target.value)} />
          <Input label="Personal phone" type="tel" autoComplete="tel" value={form.personalPhone} maxLength={20} error={errors.personalPhone} onChange={(e) => set('personalPhone', e.target.value)} />
          <Input label="Personal email" type="email" autoComplete="email" value={form.personalEmail} maxLength={254} error={errors.personalEmail} onChange={(e) => set('personalEmail', e.target.value)} />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor={addressId} className="text-sm font-medium text-fg">
            Home address
          </label>
          <textarea id={addressId} className={AREA} value={form.address} maxLength={500} autoComplete="street-address" aria-invalid={errors.address ? true : undefined} aria-describedby={errors.address ? `${addressId}-e` : undefined} onChange={(e) => set('address', e.target.value)} />
          {errors.address ? (
            <p id={`${addressId}-e`} className="text-sm text-danger">
              {errors.address}
            </p>
          ) : null}
        </div>
        <fieldset className="space-y-3">
          <legend className="text-sm font-medium text-fg">Emergency contacts</legend>
          <p className="text-sm text-fg-muted">Up to {MAX_EMERGENCY_CONTACTS} people the school may call if something happens to you.</p>
          {form.contacts.map((c, i) => (
            <div key={i} className="space-y-3 rounded-md border border-line-subtle bg-canvas p-4">
              <div className="grid gap-3 sm:grid-cols-3">
                <Input label={`Contact ${i + 1} name`} value={c.name} maxLength={100} onChange={(e) => setContact(i, 'name', e.target.value)} />
                <Input label="Relation" value={c.relation} maxLength={40} hint="For example, spouse." onChange={(e) => setContact(i, 'relation', e.target.value)} />
                <Input label="Phone" type="tel" value={c.phone} maxLength={20} onChange={(e) => setContact(i, 'phone', e.target.value)} />
              </div>
              {rowErrors[i] ? <p className="text-sm text-danger">{rowErrors[i]}</p> : null}
              <Button type="button" size="sm" variant="ghost" className="hover:text-danger" aria-label={`Remove contact ${i + 1}`} onClick={() => setForm((f) => ({ ...f, contacts: f.contacts.filter((_, j) => j !== i) }))}>
                <Trash2 aria-hidden="true" className="size-4" /> Remove
              </Button>
            </div>
          ))}
          {form.contacts.length < MAX_EMERGENCY_CONTACTS ? (
            <Button type="button" size="sm" variant="secondary" onClick={() => setForm((f) => ({ ...f, contacts: [...f.contacts, blankContact()] }))}>
              <Plus aria-hidden="true" className="size-4" /> Add a contact
            </Button>
          ) : null}
        </fieldset>
        {formError ? (
          <p role="alert" className="text-sm text-danger">
            {formError}
          </p>
        ) : null}
        <div className="flex justify-end">
          <Button type="submit" loading={saving}>
            Save details
          </Button>
        </div>
        <p role="status" className="sr-only">
          {notice}
        </p>
      </form>
    </Card>
  );
}
