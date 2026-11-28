import { ArrowRight } from 'lucide-react';
import { useState } from 'react';
import { Button } from '../../ui';
import { Gallery } from '../shared/Gallery';
import type { PlayerStageProps } from '../types';
import type { PageView } from './index';

/** The host already renders the title and the markdown body; this adds photos and the button. */
export default function PagePlayer({ view, act, complete }: PlayerStageProps<PageView>) {
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true);
    try {
      const r = await act('continue');
      if (r.solved) complete();
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <Gallery images={view.images ?? []} />
      <div style={{ marginTop: 8 }}>
        <Button variant="primary" size="lg" iconRight={<ArrowRight />} loading={busy} onClick={go}>
          {view.buttonLabel || 'Continue'}
        </Button>
      </div>
    </>
  );
}
