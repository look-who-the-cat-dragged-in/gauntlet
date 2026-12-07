import { Field, Input, type PlacementEditorProps } from '../../sdk';
import type { SkeletonConfig, SkeletonPlacement } from './types';

/** Shown on each stage's editor: where this stage sits in the style. */
export default function SkeletonPlacementEditor({ value, onChange }: PlacementEditorProps<SkeletonConfig>) {
  const p = value as SkeletonPlacement;
  return (
    <Field label="Note pinned next to it">
      <Input value={p.note ?? ''} onChange={(e) => onChange({ ...p, note: e.target.value })} placeholder="Found under the door" />
    </Field>
  );
}
