import { Link } from 'react-router-dom';
import { ImageOff } from 'lucide-react';
import { Card } from '../../design-system';
import { useAccessState } from '../../shell/AccessProvider';
import { GALLERY_OFF } from './gallery';

export const GALLERY_SETTINGS_PATH = '/gallery-settings';

/** What every gallery screen says while the school has photos switched off (403 `gallery_disabled`). */
export function GalleryOff() {
  const access = useAccessState();
  const canSee = access.phase === 'ready' && access.access.can('iam.institute_settings.view');
  return (
    <Card className="px-5 py-16 text-center text-fg-muted">
      <ImageOff aria-hidden="true" className="mx-auto mb-3 size-6 text-fg-subtle" />
      <p role="status">{GALLERY_OFF}.</p>
      {canSee ? (
        <p className="mt-2">
          <Link to={GALLERY_SETTINGS_PATH} className="font-medium text-accent-fg hover:underline focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent-subtle">
            Open photo gallery settings
          </Link>
        </p>
      ) : null}
    </Card>
  );
}
