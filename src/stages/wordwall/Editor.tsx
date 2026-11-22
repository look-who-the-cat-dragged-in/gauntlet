import { Dices, RefreshCw } from 'lucide-react';
import { useEffect, useMemo } from 'react';
import { normalizeAnswer } from '../../lib/answers';
import { fmtDuration, fmtInt } from '../../lib/format';
import { Button, CardSection, Field, Input, NumberInput, Row, Segmented, Stack, Switch, TextArea } from '../../ui';
import { AttemptLimitField, Callout, Stat, Stats } from '../shared/EditorKit';
import type { EditorProps } from '../types';
import { generateText, splitWords } from './generator';
import type { WordwallPublic, WordwallSecret } from './index';

const MAX_WORDS = 60000;

export default function WordwallEditor({ value, onChange }: EditorProps<WordwallPublic, WordwallSecret>) {
  const p = value.public;
  const sec = value.secret;
  const setSec = (patch: Partial<WordwallSecret>) => onChange({ ...value, secret: { ...sec, ...patch } });
  const words = useMemo(() => splitWords(sec.text), [sec.text]);

  const regenerate = (patch: Partial<WordwallSecret> = {}) => {
    const next = { ...sec, ...patch };
    const count = Math.max(10, Math.min(MAX_WORDS, next.words || 5000));
    setSec({ ...patch, words: count, text: generateText(count, next.seed, next.punctuation) });
  };

  // New stages arrive with an empty wall: build one straight away.
  useEffect(() => {
    if (!sec.text && sec.source !== 'custom') regenerate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const n = words.length;
  const distinct = useMemo(() => new Set(words.map((w) => normalizeAnswer(w, { ignorePunctuation: true }))).size, [words]);
  const target = Math.max(1, Math.min(sec.target || 1, Math.max(1, n)));
  const perMin = sec.attemptsPerMinute ?? 3;
  const answer = words[target - 1] ?? '';
  const context = words.slice(Math.max(0, target - 4), target + 3);

  return (
    <Stack>
      <CardSection title="The wall" description="Stored privately; players get it obfuscated and drawn on a canvas.">
        <Stack>
          <Segmented<'generated' | 'custom'>
            value={sec.source}
            onChange={(source) => setSec({ source })}
            options={[
              { value: 'generated', label: 'Random words' },
              { value: 'custom', label: 'My own text' },
            ]}
          />
          {sec.source === 'generated' ? (
            <>
              <Row>
                <Field label="Number of words" hint={`Up to ${fmtInt(MAX_WORDS)}.`}>
                  <NumberInput integer min={10} max={MAX_WORDS} value={sec.words} onChange={(v) => setSec({ words: v ?? 5000 })} onBlur={() => regenerate()} />
                </Field>
                <div style={{ alignSelf: 'end', display: 'flex', gap: 8 }}>
                  <Button icon={<RefreshCw />} onClick={() => regenerate({ seed: Math.floor(Math.random() * 2e9) + 1 })}>
                    New random wall
                  </Button>
                </div>
              </Row>
              <Switch
                checked={sec.punctuation}
                onCheckedChange={(punctuation) => regenerate({ punctuation })}
                label="Sentences & punctuation"
                hint="Capitals, commas and full stops so it reads like (nonsense) prose. Punctuation never splits a word."
              />
            </>
          ) : (
            <Field label="Text" hint="Words are separated by spaces and line breaks. Punctuation stays attached to its word.">
              <TextArea rows={10} value={sec.text} onChange={(e) => setSec({ text: e.target.value })} placeholder="Paste anything — a chapter, a manual, the terms of service…" />
            </Field>
          )}
          <Stats>
            <Stat label="Words" value={fmtInt(n)} />
            <Stat label="Characters" value={fmtInt(sec.text.length)} />
          </Stats>
        </Stack>
      </CardSection>

      <CardSection title="The question">
        <Stack>
          <Row>
            <Field label="Word to find" hint={n ? `Between 1 and ${fmtInt(n)}.` : undefined}>
              <NumberInput integer min={1} max={n || 1} value={sec.target} onChange={(v) => setSec({ target: v ?? 1 })} />
            </Field>
            <div style={{ alignSelf: 'end' }}>
              <Button icon={<Dices />} onClick={() => setSec({ target: Math.floor(n * 0.35 + Math.random() * n * 0.6) || 1 })} disabled={!n}>
                Pick a deep one
              </Button>
            </div>
          </Row>
          <Field label="Prompt" hint="{n} becomes the word number, e.g. “What is word #3,721?”">
            <Input value={p.prompt} onChange={(e) => onChange({ ...value, public: { ...p, prompt: e.target.value } })} placeholder="What is word #{n}?" />
          </Field>
          {answer && (
            <Callout tone="good">
              Word #{fmtInt(target)} is <strong>“{normalizeAnswer(answer, { ignorePunctuation: true })}”</strong>
              <br />
              <span style={{ opacity: 0.75 }}>
                …{context.map((w, i) => (Math.max(0, target - 4) + i + 1 === target ? `[${w}]` : w)).join(' ')}…
              </span>
            </Callout>
          )}
          <Stats>
            <Stat label="Counting it" value={fmtDuration(target / 1.5)} sub="at ~1.5 words per second" />
            <Stat label="Distinct words" value={fmtInt(distinct)} />
            <Stat
              label="Blind guessing"
              value={perMin > 0 ? fmtDuration(((distinct / 2) / perMin) * 60) : 'Unlimited'}
              sub={`on average at ${perMin}/min`}
            />
          </Stats>
          {perMin > 0 && ((distinct / 2) / perMin) * 60 < target / 1.5 && (
            <Callout tone="warn">
              Guessing words at random would beat counting. Lower the guesses-per-minute limit (or use a longer, more varied text).
            </Callout>
          )}
          <Callout>Answers ignore capitals and punctuation, so “Ember,” and “ember” both count.</Callout>
          <AttemptLimitField
            value={sec.attemptsPerMinute}
            onChange={(attemptsPerMinute) => setSec({ attemptsPerMinute })}
            hint="Keep this low — words repeat, so fast blind guessing can be a shortcut. 0 = unlimited."
          />
        </Stack>
      </CardSection>
    </Stack>
  );
}
