import { useState } from 'react';
import { checkAnswer, DEFAULT_ANSWER, formatDuration, parseDuration, type AnswerMode, type AnswerSpec } from '../../lib/answers';
import { CardSection, Field, Input, NumberInput, Row, Segmented, Stack, Switch } from '../../ui';
import { AttemptLimitField, Callout, ChipsInput, ImageListEditor } from '../shared/EditorKit';
import type { EditorProps } from '../types';
import type { AnswerPublic, AnswerSecret } from './index';

export default function AnswerEditor({ value, onChange }: EditorProps<AnswerPublic, AnswerSecret>) {
  const pub = value.public;
  const sec = value.secret;
  const answer: AnswerSpec = { ...DEFAULT_ANSWER, ...sec.answer };
  const setPub = (patch: Partial<AnswerPublic>) => onChange({ ...value, public: { ...pub, ...patch } });
  const setAnswer = (patch: Partial<AnswerSpec>) => onChange({ ...value, secret: { ...sec, answer: { ...answer, ...patch } } });

  return (
    <Stack>
      <CardSection title="Photos" description="Optional. Players can open each one full screen and zoom right in.">
        <ImageListEditor images={pub.images ?? []} onChange={(images) => setPub({ images })} />
      </CardSection>

      <CardSection title="Answer" description="Checked on the server. Players never receive it.">
        <Stack>
          <Segmented<AnswerMode>
            value={answer.mode}
            onChange={(mode) => setAnswer({ mode })}
            options={[
              { value: 'text', label: 'Text' },
              { value: 'number', label: 'Number' },
              { value: 'time', label: 'Time' },
            ]}
          />
          {answer.mode === 'text' && <TextAnswer answer={answer} setAnswer={setAnswer} />}
          {answer.mode === 'number' && <RangeAnswer answer={answer} setAnswer={setAnswer} kind="number" />}
          {answer.mode === 'time' && <RangeAnswer answer={answer} setAnswer={setAnswer} kind="time" />}
          <AnswerTester answer={answer} />
        </Stack>
      </CardSection>

      <CardSection title="Answer box">
        <Stack>
          <Row>
            <Field label="Placeholder" hint="Shown inside the empty answer box.">
              <Input value={pub.placeholder ?? ''} onChange={(e) => setPub({ placeholder: e.target.value })} placeholder="Your answer" />
            </Field>
            <Field label="Button label">
              <Input value={pub.submitLabel ?? ''} onChange={(e) => setPub({ submitLabel: e.target.value })} placeholder="Submit" />
            </Field>
          </Row>
          <AttemptLimitField value={sec.attemptsPerMinute} onChange={(attemptsPerMinute) => onChange({ ...value, secret: { ...sec, attemptsPerMinute } })} />
        </Stack>
      </CardSection>
    </Stack>
  );
}

function TextAnswer({ answer, setAnswer }: { answer: AnswerSpec; setAnswer: (p: Partial<AnswerSpec>) => void }) {
  return (
    <>
      <Field label="Accepted answers" hint="Press Enter after each. Any one of them solves the stage.">
        <ChipsInput values={answer.accepted ?? []} onChange={(accepted) => setAnswer({ accepted })} placeholder="e.g. ABCDE" />
      </Field>
      <Stack gap={14}>
        <Switch
          checked={!answer.caseSensitive}
          onCheckedChange={(v) => setAnswer({ caseSensitive: !v })}
          label="Ignore capitals"
          hint="“abcde” matches “ABCDE”."
        />
        <Switch
          checked={answer.ignoreSpaces ?? false}
          onCheckedChange={(ignoreSpaces) => setAnswer({ ignoreSpaces })}
          label="Ignore spaces"
          hint="“A B C D E” matches “ABCDE”."
        />
        <Switch
          checked={answer.ignorePunctuation ?? true}
          onCheckedChange={(ignorePunctuation) => setAnswer({ ignorePunctuation })}
          label="Ignore punctuation"
          hint="“Ocean’s Eleven!” matches “oceans eleven”."
        />
      </Stack>
    </>
  );
}

function RangeAnswer({ answer, setAnswer, kind }: { answer: AnswerSpec; setAnswer: (p: Partial<AnswerSpec>) => void; kind: 'number' | 'time' }) {
  const range = (kind === 'number' ? answer.number : answer.time) ?? { min: null, max: null };
  const set = (patch: Partial<typeof range>) => setAnswer({ [kind]: { ...range, ...patch } } as Partial<AnswerSpec>);
  return (
    <>
      <Row>
        <Field label={kind === 'number' ? 'Lowest accepted' : 'Fastest accepted'}>
          {kind === 'number' ? (
            <NumberInput value={range.min} onChange={(min) => set({ min })} placeholder="e.g. 5.10" />
          ) : (
            <TimeInput value={range.min} onChange={(min) => set({ min })} />
          )}
        </Field>
        <Field label={kind === 'number' ? 'Highest accepted' : 'Slowest accepted'} hint="Leave blank for an exact match.">
          {kind === 'number' ? (
            <NumberInput value={range.max} onChange={(max) => set({ max })} placeholder="optional" />
          ) : (
            <TimeInput value={range.max} onChange={(max) => set({ max })} />
          )}
        </Field>
      </Row>
      <Callout>
        {kind === 'number'
          ? 'Players can type extra characters (“5.12 mi”, “75,192”) — the first number in their answer is what counts.'
          : 'Players can answer as 7:32, 0:07:32 or 452 (seconds).'}
      </Callout>
    </>
  );
}

function TimeInput({ value, onChange }: { value: number | null; onChange: (v: number | null) => void }) {
  const [text, setText] = useState(value != null ? formatDuration(value) : '');
  const parsed = text.trim() ? parseDuration(text) : null;
  return (
    <Input
      value={text}
      placeholder="m:ss"
      inputMode="text"
      invalid={text.trim() !== '' && parsed == null}
      onChange={(e) => {
        setText(e.target.value);
        const v = e.target.value.trim() ? parseDuration(e.target.value) : null;
        if (v != null || !e.target.value.trim()) onChange(v);
      }}
      onBlur={() => value != null && setText(formatDuration(value))}
      mono
    />
  );
}

function AnswerTester({ answer }: { answer: AnswerSpec }) {
  const [probe, setProbe] = useState('');
  const ok = probe.trim() ? checkAnswer(answer, probe) : null;
  return (
    <Field label="Test an answer" hint="Uses exactly the same matching rules as the server.">
      <Input value={probe} onChange={(e) => setProbe(e.target.value)} placeholder="Type what a player might enter…" />
      {ok != null && <Callout tone={ok ? 'good' : 'bad'}>{ok ? 'This would be accepted.' : 'This would be rejected.'}</Callout>}
    </Field>
  );
}
