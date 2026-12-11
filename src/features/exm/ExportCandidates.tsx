import { useState } from 'react';
import { Download } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '../../design-system';
import { ApiError } from '../../crud/client';
import type { ListQuery } from '../../crud/descriptor';
import { useAccessState } from '../../shell/AccessProvider';
import { useAuth } from '../../shell/AuthProvider';
import { API_BASE } from '../../shell/web-session';
import { saveBlob } from '../onboarding/format';
import { EXPORT_PATH, exportFileName, exportMessage, exportParams } from './candidatesCsv';

async function failure(res: Response): Promise<ApiError> {
  const p = (await res.json().catch(() => ({}))) as { code?: string; detail?: string };
  const fallback = res.status === 403 ? 'You do not have permission to do this.' : 'Something went wrong. Please try again.';
  return new ApiError(res.status, p.code ?? 'error', {}, p.detail ?? fallback);
}

/**
 * "Export CSV": downloads the candidates the list shows, through the signed-in session (the token stays in the request
 * header, never in a URL). Shown to anyone who may view the candidates; the server checks the same permission.
 */
export function ExportCandidates({ list }: { list: ListQuery }) {
  const { session } = useAuth();
  const access = useAccessState();
  const [busy, setBusy] = useState(false);
  if (access.phase !== 'ready' || !access.access.can('exm.entrance_exam_registrations.view')) return null;

  const run = async () => {
    setBusy(true);
    try {
      let res: Response;
      try {
        res = await session.fetch(`${API_BASE}${EXPORT_PATH}?${exportParams(list).toString()}`);
      } catch {
        throw new ApiError(0, 'network', {}, 'Cannot reach the server. Check your connection.');
      }
      if (!res.ok) throw await failure(res);
      saveBlob(await res.blob(), exportFileName(res.headers.get('Content-Disposition')));
    } catch (err) {
      toast.error(exportMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Button type="button" variant="secondary" disabled={busy} aria-busy={busy} onClick={() => void run()}>
      <Download aria-hidden="true" className="size-4" />
      {busy ? 'Exporting…' : 'Export CSV'}
    </Button>
  );
}
