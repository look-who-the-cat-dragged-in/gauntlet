import { ChevronLeft } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { stageModulesByCategory } from '../../stages/registry';
import type { StageModule, StageTemplate } from '../../stages/types';
import { Button, Dialog, Input, Spinner, useToast } from '../../ui';
import { adminApi, describeError } from '../api';
import { PluginIcon } from './bits';
import s from '../admin.module.css';

/**
 * Add a stage, in two short steps: pick a puzzle type (a compact grid,
 * grouped by category, with a filter), then one of its templates. The full
 * descriptions of every type live in the Library, not here.
 *
 * `campaignId`: the puzzle the new stage goes into.
 */
export function AddStageDialog({
  open,
  onOpenChange,
  onCreated,
  campaignId,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  onCreated: (id: string) => void;
  campaignId?: string | null;
}) {
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const [picked, setPicked] = useState<StageModule | null>(null);
  const [filter, setFilter] = useState('');

  // Every opening starts at step one.
  useEffect(() => {
    if (open) {
      setPicked(null);
      setFilter('');
    }
  }, [open]);

  const groups = useMemo(() => {
    const q = filter.trim().toLowerCase();
    return stageModulesByCategory()
      .map((g) => ({ ...g, modules: g.modules.filter((m) => !q || `${m.label} ${m.description} ${m.type}`.toLowerCase().includes(q)) }))
      .filter((g) => g.modules.length);
  }, [filter]);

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
      title={picked ? picked.label : 'Add a stage'}
      description={picked ? picked.description : 'It’s added to the end as a draft. Configure it, preview it, then switch it live.'}
      width={680}
    >
      {!picked ? (
        <div className={s.templateGroups}>
          <Input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Filter puzzle types" aria-label="Filter puzzle types" autoFocus />
          {groups.map((g) => (
            <section key={g.category}>
              <div className={s.groupTitle} style={{ marginBottom: 8 }}>
                {g.label}
              </div>
              <div className={s.typePickGrid}>
                {g.modules.map((m) => (
                  <button key={m.type} type="button" className={s.typePick} onClick={() => setPicked(m)} title={m.description}>
                    <PluginIcon icon={m.icon} hue={m.hue} size="sm" />
                    <span>{m.label}</span>
                  </button>
                ))}
              </div>
            </section>
          ))}
          {!groups.length && <p style={{ color: 'var(--text-3)' }}>No puzzle type matches “{filter}”.</p>}
        </div>
      ) : (
        <div className={s.templateGroups}>
          <div>
            <Button size="sm" variant="ghost" icon={<ChevronLeft />} onClick={() => setPicked(null)}>
              All puzzle types
            </Button>
          </div>
          <div className={s.templateGrid}>
            {picked.templates.map((t) => (
              <button key={t.id} className={s.template} onClick={() => create(picked, t)} disabled={!!busy}>
                <span className={s.templateName} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  {t.label}
                  {busy === `${picked.type}:${t.id}` && <Spinner size={13} />}
                </span>
                <span className={s.templateDesc}>{t.description}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </Dialog>
  );
}
