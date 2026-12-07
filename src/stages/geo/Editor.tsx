import { Crosshair, LocateFixed } from 'lucide-react';
import { useState } from 'react';
import { Button, CardSection, Field, Input, NumberInput, Row, Segmented, Stack, Switch } from '../../ui';
import { AttemptLimitField, Callout, ImageListEditor } from '../shared/EditorKit';
import type { EditorProps } from '../types';
import type { GeoPublic, GeoSecret } from './index';
import { MapView, type Pin, type Tiles } from '../../ui/map/MapView';
import { fmtDistance, parseLatLng, RADIUS_PRESETS, type Units } from './units';

export default function GeoEditor({ value, onChange }: EditorProps<GeoPublic, GeoSecret>) {
  const p = value.public;
  const sec = value.secret;
  const setPub = (patch: Partial<GeoPublic>) => onChange({ ...value, public: { ...p, ...patch } });
  const setSec = (patch: Partial<GeoSecret>) => onChange({ ...value, secret: { ...sec, ...patch } });
  const [view, setView] = useState<{ center: { lat: number; lng: number }; zoom: number }>({ center: p.center, zoom: p.zoom });
  const [paste, setPaste] = useState('');
  const [focus, setFocus] = useState<{ lat: number; lng: number; zoom?: number; key: number } | null>(null);
  const parsed = parseLatLng(paste);

  const pins: Pin[] = [{ ...p.center, kind: 'center', label: 'Where the map starts' }];
  if (sec.target) pins.push({ ...sec.target, kind: 'target', label: 'Target (secret)' });

  return (
    <Stack>
      <CardSection title="Photos" description="What they get to go on. Photos are stripped of location data when uploaded.">
        <ImageListEditor images={p.images ?? []} onChange={(images) => setPub({ images })} />
      </CardSection>

      <CardSection title="The spot" description="Click the map to set the secret target. Players never receive it.">
        <Stack>
          <MapView
            center={p.center}
            zoom={p.zoom}
            tiles={p.tiles}
            pins={pins}
            ring={sec.target ? { ...sec.target, meters: sec.radiusMeters } : null}
            onPick={(target) => setSec({ target: { lat: round6(target.lat), lng: round6(target.lng) } })}
            onView={(center, zoom) => setView({ center, zoom })}
            focus={focus}
          />
          <Row>
            <Field label="Or paste coordinates" hint="Right-click a spot in Google Maps and click the numbers to copy them.">
              <div style={{ display: 'flex', gap: 8 }}>
                <Input value={paste} onChange={(e) => setPaste(e.target.value)} placeholder="38.2668, -77.1830" mono invalid={!!paste.trim() && !parsed} />
                <Button
                  icon={<Crosshair />}
                  disabled={!parsed}
                  onClick={() => {
                    if (!parsed) return;
                    setSec({ target: { lat: round6(parsed.lat), lng: round6(parsed.lng) } });
                    setFocus({ ...parsed, zoom: 16, key: Date.now() });
                  }}
                >
                  Set target
                </Button>
              </div>
            </Field>
          </Row>
          <Field label="How close counts" hint={`Currently ${fmtDistance(sec.radiusMeters, p.units)} (${Math.round(sec.radiusMeters)} m).`}>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              {RADIUS_PRESETS.map((r) => (
                <Button key={r.label} size="sm" variant={Math.abs(r.m - sec.radiusMeters) < 1 ? 'primary' : 'secondary'} onClick={() => setSec({ radiusMeters: r.m })}>
                  {r.label}
                </Button>
              ))}
              <NumberInput min={1} max={500000} value={Math.round(sec.radiusMeters)} onChange={(v) => setSec({ radiusMeters: v ?? 402 })} suffix="m" />
            </div>
          </Field>
          <div>
            <Button icon={<LocateFixed />} onClick={() => setPub({ center: { lat: round6(view.center.lat), lng: round6(view.center.lng) }, zoom: view.zoom })}>
              Start players at this view
            </Button>
          </div>
          {!sec.target && <Callout tone="warn">No target yet — click the map where the spot is.</Callout>}
        </Stack>
      </CardSection>

      <CardSection title="What players see">
        <Stack gap={14}>
          <Row>
            <Field label="Map style to start with" hint="They can switch.">
              <Segmented<Tiles> value={p.tiles} onChange={(tiles) => setPub({ tiles })} options={[{ value: 'satellite', label: 'Satellite' }, { value: 'map', label: 'Map' }]} />
            </Field>
            <Field label="Units">
              <Segmented<Units> value={p.units} onChange={(units) => setPub({ units })} options={[{ value: 'imperial', label: 'Miles / feet' }, { value: 'metric', label: 'km / m' }]} />
            </Field>
          </Row>
          <Switch checked={p.showDistance} onCheckedChange={(showDistance) => setPub({ showDistance })} label="Tell them how far off each pin is" hint="Hot / cold. Much faster; turn off for pure detective work." />
          <Switch checked={p.showRadius} onCheckedChange={(showRadius) => setPub({ showRadius })} label="Tell them how close they need to be" />
          <AttemptLimitField value={sec.attemptsPerMinute} onChange={(attemptsPerMinute) => setSec({ attemptsPerMinute })} hint="Pins per minute for the whole team. Keeps them from carpet-bombing the map. 0 = unlimited." />
        </Stack>
      </CardSection>
    </Stack>
  );
}

const round6 = (v: number) => Math.round(v * 1e6) / 1e6;
