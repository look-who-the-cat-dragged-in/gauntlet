import { ArrowRight } from 'lucide-react';
import { useState } from 'react';
import { mediaUrl } from '../../lib/backend';
import { Button, Markdown } from '../../ui';
import type { PlayerStageProps } from '../types';
import type { InterstitialView } from './index';
import s from './interstitial.module.css';

export default function InterstitialPlayer({ stage, view, act, complete }: PlayerStageProps<InterstitialView>) {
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
    <div className={[s.wrap, s[view.tone]].join(' ')}>
      <div className={s.inner}>
        <div className={s.eyebrow}>{stage.title}</div>
        {view.heading && <h1 className={s.heading}>{view.heading}</h1>}
        {view.body && <Markdown className={s.body} text={view.body} />}
        {view.image?.path && <img className={s.image} src={mediaUrl(view.image.path)} alt="" />}
        <div className={s.actions}>
          <Button variant="primary" size="lg" iconRight={<ArrowRight />} loading={busy} onClick={go} autoFocus>
            {view.buttonLabel || 'Continue'}
          </Button>
        </div>
      </div>
    </div>
  );
}
