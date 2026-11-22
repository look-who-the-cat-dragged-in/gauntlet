import { AnswerBox } from '../shared/AnswerBox';
import { Gallery } from '../shared/Gallery';
import type { PlayerStageProps } from '../types';
import type { AnswerView } from './index';

export default function AnswerPlayer({ view, act, complete }: PlayerStageProps<AnswerView>) {
  return (
    <>
      <Gallery images={view.images ?? []} />
      <AnswerBox
        submit={(answer) => act('submit', { answer })}
        onSolved={complete}
        placeholder={view.placeholder}
        submitLabel={view.submitLabel}
        inputMode={view.inputMode}
        mono={view.inputMode !== 'text'}
      />
    </>
  );
}
