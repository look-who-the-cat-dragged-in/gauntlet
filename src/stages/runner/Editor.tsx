import { ChevronDown, ChevronUp } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { fmtDuration } from '../../lib/format';
import { Button, CardSection, Field, NumberInput, Segmented, Stack } from '../../ui';
import { Callout, Stat, Stats } from '../shared/EditorKit';
import type { EditorProps } from '../types';
import { DIFFICULTY_PRESETS, estimateSecondsToScore, normalizePhysics, PHYSICS_KEYS, PHYSICS_SPEC, type RunnerPhysics } from './engine/physics';
import { RunnerSim } from './engine/sim';
import type { RunnerPublic } from './index';
import { renderFrame } from './render/renderer';
import { THEMES } from './themes';
import { WORLD_H, WORLD_W, type RunnerTheme } from './themes/types';
import s from './runner.module.css';

export default function RunnerEditor({ value, onChange }: EditorProps<RunnerPublic, Record<string, never>>) {
  const p = value.public;
  const physics = normalizePhysics(p.physics);
  const set = (patch: Partial<RunnerPublic>) => onChange({ ...value, public: { ...p, ...patch } });
  const [advanced, setAdvanced] = useState(false);
  const seconds = estimateSecondsToScore(physics, p.targetScore);

  const applyPreset = (id: string) => {
    const preset = DIFFICULTY_PRESETS.find((d) => d.id === id);
    if (preset) set({ difficulty: id, physics: normalizePhysics(preset.physics) });
    else set({ difficulty: 'custom' });
  };
  const setPhys = (key: keyof RunnerPhysics, v: number | null) =>
    set({ difficulty: 'custom', physics: normalizePhysics({ ...physics, [key]: v ?? PHYSICS_SPEC[key][0] }) });

  return (
    <Stack>
      <CardSection title="Goal">
        <Stack>
          <Field label="Target score" hint="Reached in a single run. The score climbs faster as the game speeds up.">
            <NumberInput integer min={1} value={p.targetScore} onChange={(v) => set({ targetScore: v ?? 1000 })} />
          </Field>
          <Stats>
            <Stat label="Perfect run to target" value={fmtDuration(seconds)} sub="no mistakes, start to finish" />
            <Stat
              label="Top speed reached after"
              value={fmtDuration(Math.max(0, physics.maxSpeed - physics.startSpeed) * 1000 / Math.max(1, physics.acceleration) / 60)}
            />
          </Stats>
        </Stack>
      </CardSection>

      <CardSection title="Theme" description="Purely cosmetic — swapping themes never changes hitboxes, physics or scores.">
        <div className={s.themeGrid}>
          {THEMES.map((t) => (
            <button key={t.id} type="button" className={s.themeCard} aria-pressed={p.theme === t.id} onClick={() => set({ theme: t.id })}>
              <ThemePreview theme={t} physics={physics} />
              <div className={s.themeText}>
                <div className={s.themeName}>{t.name}</div>
                <div className={s.themeDesc}>{t.description}</div>
              </div>
            </button>
          ))}
        </div>
      </CardSection>

      <CardSection title="Difficulty">
        <Stack>
          <Segmented
            value={DIFFICULTY_PRESETS.some((d) => d.id === p.difficulty) ? p.difficulty : 'custom'}
            onChange={applyPreset}
            options={[...DIFFICULTY_PRESETS.map((d) => ({ value: d.id, label: d.label })), { value: 'custom', label: 'Custom' }]}
          />
          <p style={{ fontSize: 13, color: 'var(--text-3)' }}>
            {DIFFICULTY_PRESETS.find((d) => d.id === p.difficulty)?.description ?? 'Hand-tuned physics.'}
          </p>
          <div>
            <Button variant="ghost" size="sm" iconRight={advanced ? <ChevronUp /> : <ChevronDown />} onClick={() => setAdvanced((a) => !a)}>
              Fine-tune physics
            </Button>
          </div>
          {advanced && (
            <>
              <Callout>Distances are in hundredths of a pixel on an 800×260 world; times are in ticks (1/60 s). Small changes go a long way.</Callout>
              <div className={s.physGrid}>
                {PHYSICS_KEYS.map((k) => (
                  <Field key={k} label={PHYSICS_SPEC[k][3]} hint={`${PHYSICS_SPEC[k][1]}–${PHYSICS_SPEC[k][2]} · default ${PHYSICS_SPEC[k][0]}`}>
                    <NumberInput integer min={PHYSICS_SPEC[k][1]} max={PHYSICS_SPEC[k][2]} value={physics[k]} onChange={(v) => setPhys(k, v)} />
                  </Field>
                ))}
              </div>
            </>
          )}
        </Stack>
      </CardSection>

      <Callout>
        The browser only records which keys were pressed and when. When a run ends, the server replays those inputs through the exact same
        simulation and computes the score itself — so edited game code, fake scores and sped-up clocks all get rejected.
      </Callout>
    </Stack>
  );
}

function ThemePreview({ theme, physics }: { theme: RunnerTheme; physics: RunnerPhysics }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = canvas.clientWidth || 260;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(((w * WORLD_H) / WORLD_W) * dpr);
    const ctx = canvas.getContext('2d')!;
    ctx.setTransform((w / WORLD_W) * dpr, 0, 0, (w / WORLD_W) * dpr, 0, 0);
    const sim = new RunnerSim(424242, { ...physics, airFromScore: 0, airChance: 45 }, 10000);
    for (let i = 0; i < 70; i++) sim.step(i === 52 ? [1] : []);
    renderFrame(ctx, sim, physics, theme, { score: 1234, best: 4321, target: 10000 });
  }, [theme, physics]);
  return <canvas ref={ref} />;
}
