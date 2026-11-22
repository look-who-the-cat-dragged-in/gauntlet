import { fmtDuration } from '../../lib/format';
import { CardSection, Field, Input, NumberInput, Row, Stack, Switch } from '../../ui';
import { Callout, Stat, Stats } from '../shared/EditorKit';
import type { EditorProps } from '../types';
import type { ClickerPublic, ClickerSecret } from './index';
import { DEFAULT_SIZE } from './layout';

export default function ClickerEditor({ value, onChange }: EditorProps<ClickerPublic, ClickerSecret>) {
  const p = value.public;
  const size = { ...DEFAULT_SIZE, ...p.size };
  const set = (patch: Partial<ClickerPublic>) => onChange({ ...value, public: { ...p, ...patch } });
  const setSize = (patch: Partial<typeof size>) => set({ size: { ...size, ...patch } });
  // Chasing a target that moves every click: ~1.5–2.5 clicks per second.
  const slow = p.target / 1.5;
  const fast = p.target / 2.5;

  return (
    <Stack>
      <CardSection title="Clicks">
        <Stack>
          <Row>
            <Field label="Clicks needed">
              <NumberInput integer min={1} value={p.target} onChange={(v) => set({ target: v ?? 1 })} />
            </Field>
            <Field label="Button label" hint="Hidden when the button is smaller than 44px.">
              <Input value={p.label} onChange={(e) => set({ label: e.target.value })} placeholder="Click" />
            </Field>
          </Row>
          <Switch
            checked={p.persist}
            onCheckedChange={(persist) => set({ persist })}
            label="Keep progress if they leave"
            hint={p.persist ? 'Leaving and coming back resumes from their last count.' : 'Closing or reloading the page starts the count over at zero.'}
          />
        </Stack>
      </CardSection>

      <CardSection title="Button size" description="The button always stays fully on screen and jumps somewhere new after every click.">
        <Stack>
          <Switch checked={size.vary} onCheckedChange={(vary) => setSize({ vary })} label="Random size every click" hint="Each jump picks a new size between the limits below." />
          {size.vary ? (
            <Row>
              <Field label="Smallest">
                <NumberInput integer min={8} max={400} value={size.min} onChange={(v) => setSize({ min: v ?? 28 })} suffix="px" />
              </Field>
              <Field label="Largest">
                <NumberInput integer min={8} max={400} value={size.max} onChange={(v) => setSize({ max: v ?? 120 })} suffix="px" />
              </Field>
            </Row>
          ) : (
            <Field label="Size" hint="Diameter. Fingers are about 44px; 16px is genuinely mean on a phone.">
              <NumberInput integer min={8} max={400} value={size.base} onChange={(v) => setSize({ base: v ?? 72 })} suffix="px" />
            </Field>
          )}
          <SizePreview min={size.vary ? size.min : size.base} max={size.vary ? size.max : size.base} />
        </Stack>
      </CardSection>

      <CardSection title="Anti-cheat">
        <Stack>
          <Field label="Max clicks per second" hint="Batches faster than this (by server clock) are rejected. Humans top out around 10–14.">
            <NumberInput min={1} max={50} value={value.secret.maxClicksPerSecond} onChange={(v) => onChange({ ...value, secret: { maxClicksPerSecond: v ?? 15 } })} suffix="/ s" />
          </Field>
          <Callout>
            Each click is checked against where the server expects the button to be, and scripted or synthetic clicks are ignored — so the only way
            through is to actually click it.
          </Callout>
          <Stats>
            <Stat label="Steady pace" value={fmtDuration(slow)} sub="≈1.5 clicks/s" />
            <Stat label="Fast pace" value={fmtDuration(fast)} sub="≈2.5 clicks/s" />
          </Stats>
        </Stack>
      </CardSection>
    </Stack>
  );
}

function SizePreview({ min, max }: { min: number; max: number }) {
  const sizes = min === max ? [min] : [min, Math.round((min + max) / 2), max];
  return (
    <div style={{ display: 'flex', alignItems: 'flex-end', gap: 18, padding: '8px 4px' }}>
      {sizes.map((d, i) => (
        <div key={i} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
          <div
            style={{
              width: Math.min(d, 140),
              height: Math.min(d, 140),
              borderRadius: '50%',
              background: 'radial-gradient(circle at 35% 30%, #ffe0a6, #f2b45a 55%, #c98322)',
              boxShadow: '0 6px 14px -6px rgba(201,131,34,.6)',
            }}
          />
          <span style={{ fontSize: 12, color: 'var(--text-3)' }}>{d}px</span>
        </div>
      ))}
    </div>
  );
}
