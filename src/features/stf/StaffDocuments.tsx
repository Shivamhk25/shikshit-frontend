import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Download, FileText, Image as ImageIcon, RefreshCw, Trash2, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { Button, Card, ConfirmDialog, Input } from '../../design-system';
import { formatDateTime } from '../adm/dates';
import type { StaffApi, StaffDocument } from './api';
import { formatSize, STAFF_DOCUMENT_ACCEPT, staffDocumentProblem } from './profile';

/** Opens a short-lived link in a new tab: a PDF downloads, an image opens. */
function openLink(url: string) {
  const a = document.createElement('a');
  a.href = url;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  document.body.appendChild(a);
  a.click();
  a.remove();
}

const message = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong.');

/**
 * STF-02 my documents. Upload: the file is checked here (type, 5 MB), the server hands out a signed link, the bytes go
 * straight to storage, then the server reads them back and keeps the document. Links to open a file last 5 minutes.
 */
export function StaffDocuments({ api, canUpload, canDelete, uploadFetch = (...a) => fetch(...a) }: { api: StaffApi; canUpload: boolean; canDelete: boolean; uploadFetch?: typeof fetch }) {
  const [items, setItems] = useState<StaffDocument[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [errors, setErrors] = useState<{ title?: string; file?: string }>({});
  const [confirming, setConfirming] = useState<StaffDocument | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const fileId = useId();

  const load = useCallback(async () => {
    try {
      setItems(await api.documents());
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [api]);
  useEffect(() => void load(), [load]);

  const upload = async () => {
    const next: { title?: string; file?: string } = {};
    if (!title.trim()) next.title = 'Give the document a title.';
    const problem = file ? staffDocumentProblem(file) : 'Choose a file.';
    if (problem) next.file = problem;
    setErrors(next);
    if (next.title || next.file || !file) return;
    setBusy('upload');
    try {
      const ticket = await api.beginUpload(file.type, file.size);
      // straight to storage: no Authorization header, only the signed link and the headers it was signed with
      const put = await uploadFetch(ticket.uploadUrl, { method: 'PUT', headers: ticket.headers, body: file });
      if (!put.ok) throw new Error('The upload did not go through. Check your connection and try again.');
      await api.confirmUpload(ticket.fileId, title.trim());
      toast.success('Document saved.');
      setTitle('');
      setFile(null);
      if (input.current) input.current.value = '';
      await load();
    } catch (e) {
      toast.error(message(e));
    } finally {
      setBusy(null);
    }
  };

  const open = async (d: StaffDocument) => {
    setBusy(d.id);
    try {
      openLink((await api.downloadLink(d.id)).url);
    } catch (e) {
      toast.error(message(e));
    } finally {
      setBusy(null);
    }
  };

  const remove = async (d: StaffDocument) => {
    setBusy(d.id);
    try {
      await api.remove(d.id);
      toast.success('Document removed.');
      setConfirming(null);
      await load();
    } catch (e) {
      toast.error(message(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <Card className="max-w-3xl space-y-4 p-6">
      <div>
        <h2 className="font-display text-lg font-semibold text-fg">My documents</h2>
        <p className="text-sm text-fg-muted">Certificates, ID proof and the like. PDF, JPEG or PNG, up to 5 MB. Only you and the school office can open them.</p>
      </div>
      {failed ? (
        <div role="alert" className="flex flex-wrap items-center gap-3">
          <p className="text-sm text-danger">Your documents could not be loaded.</p>
          <Button size="sm" variant="secondary" onClick={() => void load()}>
            <RefreshCw aria-hidden="true" className="size-4" /> Try again
          </Button>
        </div>
      ) : items === null ? (
        <p role="status" className="text-sm text-fg-muted">
          Loading documents…
        </p>
      ) : items.length === 0 ? (
        <div className="rounded-md border border-dashed border-line px-4 py-6 text-center">
          <FileText aria-hidden="true" className="mx-auto mb-2 size-6 text-fg-subtle" />
          <p className="text-sm font-medium text-fg">No documents yet</p>
          <p className="text-sm text-fg-muted">{canUpload ? 'Add your first one below.' : 'Nothing has been uploaded.'}</p>
        </div>
      ) : (
        <ul className="space-y-2">
          {items.map((d) => {
            const Icon = d.contentType === 'application/pdf' ? FileText : ImageIcon;
            return (
              <li key={d.id} className="flex flex-col gap-3 rounded-md border border-line-subtle bg-canvas p-3 sm:flex-row sm:items-center">
                <div className="flex min-w-0 flex-1 items-start gap-3">
                  <Icon aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-fg-subtle" />
                  <div className="min-w-0">
                    <p className="break-words text-sm font-medium text-fg">{d.title}</p>
                    <p className="text-xs text-fg-muted">
                      {formatSize(d.sizeBytes)} · added {formatDateTime(d.uploadedAt)}
                      {d.uploadedBy ? ` by ${d.uploadedBy}` : ''}
                    </p>
                  </div>
                </div>
                <div className="flex gap-2">
                  <Button size="sm" variant="secondary" loading={busy === d.id} aria-label={`Open ${d.title}`} onClick={() => void open(d)}>
                    <Download aria-hidden="true" className="size-4" /> Open
                  </Button>
                  {canDelete ? (
                    <Button size="sm" variant="ghost" className="hover:text-danger" disabled={busy !== null} aria-label={`Delete ${d.title}`} onClick={() => setConfirming(d)}>
                      <Trash2 aria-hidden="true" className="size-4" /> Delete
                    </Button>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {canUpload ? (
        <div className="space-y-3 border-t border-line-subtle pt-4">
          <p className="text-sm font-medium text-fg">Add a document</p>
          <Input label="Title" value={title} maxLength={120} error={errors.title} hint="For example, B.Ed. certificate." onChange={(e) => setTitle(e.target.value)} />
          <div className="flex flex-col gap-1.5">
            <label htmlFor={fileId} className="text-sm font-medium text-fg">
              File
            </label>
            <input
              ref={input}
              id={fileId}
              type="file"
              accept={STAFF_DOCUMENT_ACCEPT}
              className="block w-full text-sm text-fg file:mr-3 file:min-h-10 file:rounded-md file:border file:border-line file:bg-surface file:px-3 file:py-2 file:text-sm file:font-medium file:text-fg"
              aria-invalid={errors.file ? true : undefined}
              aria-describedby={errors.file ? `${fileId}-e` : undefined}
              onChange={(e) => {
                setFile(e.target.files?.[0] ?? null);
                setErrors((x) => ({ ...x, file: undefined }));
              }}
            />
            {errors.file ? (
              <p id={`${fileId}-e`} className="text-sm text-danger">
                {errors.file}
              </p>
            ) : null}
          </div>
          <Button size="sm" loading={busy === 'upload'} disabled={busy !== null && busy !== 'upload'} onClick={() => void upload()}>
            <Upload aria-hidden="true" className="size-4" /> Upload document
          </Button>
        </div>
      ) : null}

      <ConfirmDialog open={confirming !== null} onClose={() => setConfirming(null)} title="Delete this document?">
        <p className="text-sm text-fg-muted">{confirming ? `“${confirming.title}” will be deleted from storage. This cannot be undone.` : ''}</p>
        <div className="mt-4 flex justify-end gap-2">
          <Button size="sm" variant="secondary" onClick={() => setConfirming(null)}>
            Keep it
          </Button>
          <Button size="sm" variant="destructive" loading={confirming !== null && busy === confirming.id} onClick={() => confirming && void remove(confirming)}>
            Delete document
          </Button>
        </div>
      </ConfirmDialog>
    </Card>
  );
}
