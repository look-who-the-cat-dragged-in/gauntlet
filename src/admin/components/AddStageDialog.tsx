import { useState } from 'react';
import { STAGE_MODULES } from '../../stages/registry';
import type { StageModule, StageTemplate } from '../../stages/types';
import { Dialog, Spinner, useToast } from '../../ui';
import { adminApi, describeError } from '../api';
import { StageIcon } from './bits';
import s from '../admin.module.css';

/** `campaignId`: the puzzle the new stage goes into (v3). */
export function AddStageDialog({ open, onOpenChange, onCreated, campaignId }: { open: boolean; onOpenChange: (o: boolean) => void; onCreated: (id: string) => void; campaignId?: string | null }) {
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);

  const create = async (mod: StageModule, t: StageTemplate) => {
    setBusy(`${mod.type}:${t.id}`);
    try {
      const cfg = t.config();
      const st = await adminApi.createStage(mod.type, t.title, cfg.public, cfg.secret, undefined, campaignId ?? null);
      onOpenChange(false);
      onCreated(st.id);
    } catch (err) {
      toast({ title: 'Couldn’t create the stage', body: describeError(err), tone: 'error' });
    } finally {
      setBusy(null);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Add a stage"
      description="It’s added to the end as a draft. Configure it, preview it, then switch it live and drag it where you want."
      width={760}
    >
      <div className={s.templateGroups}>
        {STAGE_MODULES.map((mod) => (
          <section key={mod.type}>
            <div className={s.groupHead}>
              <StageIcon type={mod.type} />
              <div>
                <div className={s.groupTitle}>{mod.label}</div>
                <div className={s.groupDesc}>{mod.description}</div>
              </div>
            </div>
            <div className={s.templateGrid}>
              {mod.templates.map((t) => (
                <button key={t.id} className={s.template} onClick={() => create(mod, t)} disabled={!!busy}>
                  <span className={s.templateName} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    {t.label}
                    {busy === `${mod.type}:${t.id}` && <Spinner size={13} />}
                  </span>
                  <span className={s.templateDesc}>{t.description}</span>
                </button>
              ))}
            </div>
          </section>
        ))}
      </div>
    </Dialog>
  );
}
