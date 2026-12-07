import { AttemptLimitField, CardSection, Field, Input, NumberInput, Row, Stack, type EditorProps } from '../../sdk';
import type { SkeletonPublic, SkeletonSecret } from './index';

/**
 * The control-panel form. Edit `value.public` (sent to players) and
 * `value.secret` (server only) and hand the whole thing back to `onChange`.
 * The host saves it, previews it and shows `issues()` above the form.
 */
export default function SkeletonEditor({ value, onChange }: EditorProps<SkeletonPublic, SkeletonSecret>) {
  const p = value.public;
  const sec = value.secret;
  const setPublic = (patch: Partial<SkeletonPublic>) => onChange({ ...value, public: { ...p, ...patch } });
  const setSecret = (patch: Partial<SkeletonSecret>) => onChange({ ...value, secret: { ...sec, ...patch } });
  return (
    <Stack>
      <CardSection title="Puzzle">
        <Stack>
          <Field label="Prompt" hint="Tokens like {player} work here.">
            <Input value={p.prompt} onChange={(e) => setPublic({ prompt: e.target.value })} />
          </Field>
          <Field label="Answer" hint="Not case-sensitive; spaces at the ends are ignored.">
            <Input value={sec.answer} onChange={(e) => setSecret({ answer: e.target.value })} mono />
          </Field>
        </Stack>
      </CardSection>
      <CardSection title="Hint">
        <Row>
          <Field label="Hint">
            <Input value={p.hint} onChange={(e) => setPublic({ hint: e.target.value })} />
          </Field>
          <Field label="Show after" hint="Wrong guesses by the team.">
            <NumberInput integer min={0} max={50} value={p.hintAfter} onChange={(v) => setPublic({ hintAfter: v ?? 3 })} />
          </Field>
        </Row>
      </CardSection>
      <CardSection title="Guessing">
        <AttemptLimitField value={sec.attemptsPerMinute} onChange={(attemptsPerMinute) => setSecret({ attemptsPerMinute })} />
      </CardSection>
    </Stack>
  );
}
