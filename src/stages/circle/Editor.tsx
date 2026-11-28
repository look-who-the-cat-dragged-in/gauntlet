import { useState } from 'react';
import { fmtDuration } from '../../lib/format';
import { CardSection, Field, NumberInput, Stack } from '../../ui';
import { AttemptLimitField, Callout } from '../shared/EditorKit';
import type { EditorProps } from '../types';
import { circleMinutes, type CirclePublic, type CircleSecret } from './index';
import { Pad } from './Pad';
import { REASON_COPY, verdict, type CircleScore } from './score';

export default function CircleEditor({ value, onChange }: EditorProps<CirclePublic, CircleSecret>) {
  const p = value.public;
  const sec = value.secret;
  const [mine, setMine] = useState<CircleScore | null>(null);
  return (
    <Stack>
      <CardSection title="Target" description="The score they need, as worked out on the server.">
        <Stack>
          <Field label="Score needed" hint={`Typical time to reach it: about ${fmtDuration(circleMinutes(p.targetScore) * 60)}. 90% is a fair challenge; 95% takes real patience; 98%+ is cruel.`}>
            <NumberInput min={1} max={100} value={p.targetScore} onChange={(v) => onChange({ ...value, public: { ...p, targetScore: v ?? 90 } })} suffix="%" />
          </Field>
          <AttemptLimitField value={sec.attemptsPerMinute} onChange={(attemptsPerMinute) => onChange({ ...value, secret: { ...sec, attemptsPerMinute } })} hint="Each try is one drawing. 20/min is plenty for honest drawing. 0 = unlimited." />
        </Stack>
      </CardSection>
      <CardSection title="Try it yourself" description="Scored in your browser with the same formula the server uses.">
        <div style={{ maxWidth: 360 }}>
          <Pad onStroke={() => undefined} onLive={setMine} />
        </div>
        {mine && <Callout tone={mine.reason ? 'warn' : mine.score >= p.targetScore ? 'good' : 'info'}>{mine.reason ? REASON_COPY[mine.reason] : `${mine.score.toFixed(1)}% — ${verdict(mine.score)}`}</Callout>}
      </CardSection>
    </Stack>
  );
}
