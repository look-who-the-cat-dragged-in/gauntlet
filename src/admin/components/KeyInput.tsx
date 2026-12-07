import { Dices, ListOrdered, Plus, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { acrosticKey, acrosticWarnings, randomKey } from '../../lib/keygen';
import { Callout } from '../../stages/shared/EditorKit';
import { Button, Dialog, IconButton, Input, Stack } from '../../ui';

/**
 * The sign-in key field used wherever the game master sets a player's key.
 * Two helpers sit beside it:
 *   - Random: a fresh unambiguous key.
 *   - From a list: spell the key from the first letters of a list of words.
 * Nothing here knows about any particular puzzle.
 */
export function KeyInput({ value, onChange, autoFocus }: { value: string; onChange: (v: string) => void; autoFocus?: boolean }) {
  const [listOpen, setListOpen] = useState(false);
  return (
    <>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <div style={{ flex: '1 1 160px' }}>
          <Input
            value={value}
            onChange={(e) => onChange(e.target.value.toUpperCase())}
            mono
            placeholder="e.g. MAPLE7"
            spellCheck={false}
            autoComplete="off"
            autoFocus={autoFocus}
          />
        </div>
        <Button icon={<ListOrdered />} onClick={() => setListOpen(true)}>
          From a list
        </Button>
        <Button icon={<Dices />} onClick={() => onChange(randomKey())}>
          Random
        </Button>
      </div>
      <AcrosticKeyDialog open={listOpen} onOpenChange={setListOpen} onUse={onChange} />
    </>
  );
}

const MIN_ROWS = 3;
const MAX_ROWS = 24;
const START_ROWS = 6;

/**
 * Spell a key out of a list: type the words in order and the first letter of
 * each becomes the key. Flags words people might name differently.
 */
export function AcrosticKeyDialog({ open, onOpenChange, onUse }: { open: boolean; onOpenChange: (o: boolean) => void; onUse: (key: string) => void }) {
  const [words, setWords] = useState<string[]>(() => Array.from({ length: START_ROWS }, () => ''));
  const key = acrosticKey(words);
  const warnings = useMemo(() => acrosticWarnings(words), [words]);
  const setAt = (i: number, v: string) => setWords(words.map((w, j) => (j === i ? v : w)));

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Spell a key from a list"
      description="Type a list of words in order — the first letter of each spells the key (blank rows are skipped). Useful when the key is hidden in real things: colours, titles, labels."
      footer={
        <>
          <Button onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button
            variant="primary"
            disabled={key.length < 3}
            onClick={() => {
              onUse(key);
              onOpenChange(false);
            }}
          >
            Use {key || 'key'}
          </Button>
        </>
      }
    >
      <Stack gap={10}>
        {words.map((w, i) => (
          <div key={i} style={{ display: 'grid', gridTemplateColumns: '36px 1fr 34px 32px', gap: 8, alignItems: 'center' }}>
            <span style={{ fontSize: 13, color: 'var(--text-3)' }}>#{i + 1}</span>
            <Input value={w} onChange={(e) => setAt(i, e.target.value)} placeholder={i === 0 ? 'A word' : ''} />
            <b style={{ fontFamily: 'var(--font-mono)', textAlign: 'center' }}>{w.trim()[0]?.toUpperCase() ?? '·'}</b>
            <IconButton
              size="sm"
              label="Remove"
              icon={<Trash2 />}
              variant="ghost"
              disabled={words.length <= MIN_ROWS}
              onClick={() => setWords(words.filter((_, j) => j !== i))}
            />
          </div>
        ))}
        <div>
          <Button size="sm" variant="ghost" icon={<Plus />} onClick={() => setWords([...words, ''])} disabled={words.length >= MAX_ROWS}>
            Another word
          </Button>
        </div>
        <div style={{ fontFamily: 'var(--font-mono)', fontSize: 22, letterSpacing: '0.12em', padding: '6px 0' }}>{key || '—'}</div>
        {warnings.map((w) => (
          <Callout key={w} tone="warn">
            {w} Pick a clearer word, or make sure players know which name to use.
          </Callout>
        ))}
        <Callout>
          Splitting a key between two people? Give them the same key and hide half the list with each — neither can get in without the other. Each
          person still has their own username.
        </Callout>
      </Stack>
    </Dialog>
  );
}
