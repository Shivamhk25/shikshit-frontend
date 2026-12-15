import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Ban, Download, FileX2, Lock, Printer } from 'lucide-react';
import { toast } from 'sonner';
import { FieldControl } from '../../crud/CrudPage';
import { Button, Card, ConfirmDialog, PageHeader, Pill } from '../../design-system';
import { useAccessState } from '../../shell/AccessProvider';
import { useAuth } from '../../shell/AuthProvider';
import { formatDate, formatDateTime } from '../adm/dates';
import { CertificateError, canPrint, createCertificatesApi, parseCopies, MAX_REASON, type CertificateDetail } from './certificates';

type Load = { phase: 'loading' } | { phase: 'ready'; data: CertificateDetail } | { phase: 'denied' } | { phase: 'missing' } | { phase: 'error'; message: string };
type Dialog = null | 'print' | 'revoke';

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-sm text-fg-muted">{label}</dt>
      <dd className="mt-0.5 text-fg">{children}</dd>
    </div>
  );
}

/** One issued certificate: the saved text (plain text only), its print history, download, record a print, revoke. */
export function CertificateDetailPage() {
  const { certificateId = '' } = useParams();
  const { session } = useAuth();
  const access = useAccessState();
  const api = useMemo(() => createCertificatesApi(session), [session]);
  const can = (code: string) => access.phase === 'ready' && access.access.can(code);
  const [load, setLoad] = useState<Load>({ phase: 'loading' });
  const [dialog, setDialog] = useState<Dialog>(null);
  const [copies, setCopies] = useState<string | number | boolean>(1);
  const [reason, setReason] = useState<string | number | boolean>('');
  const [fieldError, setFieldError] = useState('');
  const [dialogError, setDialogError] = useState('');
  const [busy, setBusy] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [pdfError, setPdfError] = useState('');

  const read = useCallback(async () => {
    setLoad({ phase: 'loading' });
    try {
      setLoad({ phase: 'ready', data: await api.get(certificateId) });
    } catch (err) {
      if (err instanceof CertificateError && err.status === 403) setLoad({ phase: 'denied' });
      else if (err instanceof CertificateError && err.status === 404) setLoad({ phase: 'missing' });
      else setLoad({ phase: 'error', message: err instanceof CertificateError ? err.message : 'Something went wrong. Please try again.' });
    }
  }, [api, certificateId]);
  useEffect(() => {
    void read();
  }, [read]);

  const open = (d: Exclude<Dialog, null>) => {
    setFieldError('');
    setDialogError('');
    setCopies(1);
    setReason('');
    setDialog(d);
  };

  const download = async (c: CertificateDetail) => {
    setDownloading(true);
    setPdfError('');
    try {
      const url = URL.createObjectURL(await api.pdf(c.id));
      const a = document.createElement('a');
      a.href = url;
      a.download = `certificate-${c.number}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      const message = err instanceof CertificateError ? err.message : 'The PDF could not be made.';
      setPdfError(message);
      if (err instanceof CertificateError && err.code === 'revoked') void read();
    } finally {
      setDownloading(false);
    }
  };

  const submit = async (e: FormEvent, c: CertificateDetail) => {
    e.preventDefault();
    setFieldError('');
    setDialogError('');
    try {
      if (dialog === 'print') {
        const n = parseCopies(copies);
        if ('error' in n) return setFieldError(n.error);
        setBusy(true);
        await api.recordPrint(c.id, n.copies);
        toast.success('Print recorded.');
      } else {
        const r = String(reason).trim();
        if (!r) return setFieldError('Enter the reason.');
        setBusy(true);
        await api.revoke(c.id, r);
        toast.success('Certificate revoked.');
      }
      setDialog(null);
      await read();
    } catch (err) {
      setDialogError(err instanceof CertificateError ? err.message : 'Something went wrong.');
      if (err instanceof CertificateError && (err.code === 'revoked' || err.code === 'already_revoked')) void read();
    } finally {
      setBusy(false);
    }
  };

  const back = (
    <Link to="/certificates" className="inline-flex items-center gap-1.5 text-sm font-medium text-accent-fg hover:underline focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent-subtle">
      <ArrowLeft aria-hidden="true" className="size-4" />
      All certificates
    </Link>
  );

  if (load.phase === 'loading') return <p role="status" className="py-16 text-center text-fg-muted">Loading…</p>;
  if (load.phase !== 'ready') {
    const [title, message, Icon] =
      load.phase === 'denied' ? ['Not permitted', 'You do not have permission to view certificates.', Lock] : load.phase === 'missing' ? ['Certificate not found', 'It may have been issued by another school, or the link is wrong.', FileX2] : ['Could not load the certificate', load.message, FileX2];
    return (
      <section className="space-y-4">
        {back}
        <Card className="p-10 text-center">
          <Icon aria-hidden="true" className="mx-auto mb-3 size-6 text-fg-subtle" />
          <h1 className="font-display text-xl font-semibold text-fg">{title}</h1>
          <p role="alert" className="mt-1 text-sm text-fg-muted">{message}</p>
          {load.phase === 'error' ? <Button className="mt-4" variant="secondary" onClick={() => void read()}>Try again</Button> : null}
        </Card>
      </section>
    );
  }

  const c = load.data;
  const live = canPrint(c);
  const paragraphs = c.body.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  return (
    <section className="space-y-6">
      {back}
      <PageHeader
        eyebrow="Certificate"
        title={c.number}
        description={`${c.template.title} for ${c.student.name} (${c.student.code})`}
        actions={
          <div className="flex flex-wrap gap-2">
            {can('crt.certificates.view') && live ? (
              <Button variant="secondary" onClick={() => void download(c)} loading={downloading}>
                <Download aria-hidden="true" className="size-4" />
                Download PDF
              </Button>
            ) : null}
            {can('crt.certificates.edit') && live ? (
              <Button variant="secondary" onClick={() => open('print')}>
                <Printer aria-hidden="true" className="size-4" />
                Record print
              </Button>
            ) : null}
            {can('crt.certificates.delete') && live ? (
              <Button variant="destructive" onClick={() => open('revoke')}>
                <Ban aria-hidden="true" className="size-4" />
                Revoke
              </Button>
            ) : null}
          </div>
        }
      />

      {pdfError ? (
        <p role="alert" className="rounded-md border border-warning-line bg-warning-bg px-4 py-3 text-sm text-warning">{pdfError}</p>
      ) : null}
      {!live ? (
        <p role="status" className="rounded-md border border-danger-line bg-danger-bg px-4 py-3 text-sm text-danger">
          Revoked on {formatDate(c.revokedAt)}. Reason: {c.revokeReason ?? '—'}. It can no longer be printed or downloaded.
        </p>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
        <Card className="p-6 sm:p-8">
          <article aria-label={`Text of certificate ${c.number}`} className="space-y-4">
            <h2 className="font-display text-2xl font-semibold text-fg">{c.template.title}</h2>
            {c.salutation ? <p className="whitespace-pre-line text-fg">{c.salutation}</p> : null}
            {paragraphs.map((p, i) => (
              <p key={i} className="whitespace-pre-line leading-relaxed text-fg">{p}</p>
            ))}
            {c.signedBy ? <p className="pt-6 text-sm font-medium text-fg-muted">{c.signedBy}</p> : null}
          </article>
        </Card>
        <Card className="p-6">
          <dl className="space-y-4 text-sm">
            <Fact label="Status">{live ? <Pill tone="success">Issued</Pill> : <Pill tone="danger">Revoked</Pill>}</Fact>
            <Fact label="Date of issue">{formatDate(c.issuedOn)}</Fact>
            <Fact label="Prints">{c.printCount === 0 ? 'Not printed yet' : `${c.printCount} (${c.copiesPrinted} ${c.copiesPrinted === 1 ? 'copy' : 'copies'}), last ${formatDateTime(c.lastPrintedAt)}`}</Fact>
            <Fact label="Internal note">{c.remarks ?? '—'}</Fact>
          </dl>
        </Card>
      </div>

      {dialog ? (
        <ConfirmDialog open title={dialog === 'print' ? `Record a print of ${c.number}?` : `Revoke ${c.number}?`} onClose={() => setDialog(null)}>
          <form noValidate onSubmit={(e) => void submit(e, c)}>
            <p className="text-sm text-fg-muted">
              {dialog === 'print' ? 'This adds one print to the certificate.' : 'It stays on file with its number and your reason, but cannot be printed or downloaded again. This cannot be undone.'}
            </p>
            <div className="mt-4">
              {dialog === 'print' ? (
                <FieldControl field={{ key: 'copies', label: 'Copies', kind: 'number', required: true, min: 1, max: 50 }} value={copies} error={fieldError} onChange={setCopies} />
              ) : (
                <FieldControl field={{ key: 'reason', label: 'Reason', kind: 'textarea', required: true, maxLength: MAX_REASON }} value={reason} error={fieldError} onChange={setReason} />
              )}
            </div>
            {dialogError ? <p role="alert" className="mt-3 text-sm text-danger">{dialogError}</p> : null}
            <div className="mt-5 flex gap-2">
              <Button type="submit" variant={dialog === 'revoke' ? 'destructive' : 'primary'} loading={busy}>
                {dialog === 'print' ? 'Record print' : 'Revoke'}
              </Button>
              <Button type="button" variant="secondary" onClick={() => setDialog(null)}>Cancel</Button>
            </div>
          </form>
        </ConfirmDialog>
      ) : null}
    </section>
  );
}
