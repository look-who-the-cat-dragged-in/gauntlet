import { DEFAULT_ANSWER } from '../../lib/answers';
import type { QuizPublic, QuizQuestion, QuizSecret } from './index';

/**
 * A starter Marvel (MCU) round. Edit freely — swap in the deep cuts only your
 * brother would know. Each entry: the question, and either the options with
 * the right one's index, or the accepted typed answers.
 */
type Seed = { prompt: string } & ({ options: string[]; correct: number } | { accept: string[] });

const SEED: Seed[] = [
  { prompt: 'What is the name of Thor’s hammer?', accept: ['Mjolnir', 'Mjölnir'] },
  { prompt: 'What metal is Captain America’s shield made of?', options: ['Adamantium', 'Vibranium', 'Uru', 'Titanium'], correct: 1 },
  { prompt: 'Which Infinity Stone was hidden on Vormir?', options: ['Mind', 'Time', 'Soul', 'Reality'], correct: 2 },
  { prompt: 'Which film started the MCU?', options: ['The Incredible Hulk', 'Iron Man', 'Thor', 'Captain America: The First Avenger'], correct: 1 },
  { prompt: 'What is the name of Black Panther’s home nation?', accept: ['Wakanda'] },
  { prompt: 'Which AI does Tony Stark use after J.A.R.V.I.S.?', options: ['E.D.I.T.H.', 'K.A.R.E.N.', 'F.R.I.D.A.Y.', 'U.L.T.R.O.N.'], correct: 2 },
  { prompt: 'Who turns out to be Peter Quill’s father?', options: ['Yondu', 'Ego', 'The Collector', 'Thanos'], correct: 1 },
  { prompt: 'How many Infinity Stones are there?', options: ['4', '5', '6', '7'], correct: 2 },
  { prompt: 'What is the real name of Paul Rudd’s Ant-Man?', accept: ['Scott Lang'] },
  { prompt: 'What is the rainbow bridge to Asgard called?', accept: ['Bifrost', 'Bifröst', 'The Bifrost'] },
  { prompt: 'Who is the Winter Soldier?', accept: ['Bucky Barnes', 'Bucky', 'James Buchanan Barnes', 'James Barnes'] },
  { prompt: 'In which city is Doctor Strange’s Sanctum Sanctorum?', options: ['London', 'Hong Kong', 'New York', 'Kathmandu'], correct: 2 },
];

export function marvelQuiz(): { public: QuizPublic; secret: QuizSecret } {
  const questions: QuizQuestion[] = [];
  const answers: QuizSecret['answers'] = {};
  SEED.forEach((q, i) => {
    const id = `m${i + 1}`;
    if ('options' in q) {
      questions.push({ id, prompt: q.prompt, kind: 'choice', options: q.options, image: null });
      answers[id] = { choice: q.correct };
    } else {
      questions.push({ id, prompt: q.prompt, kind: 'text', options: [], image: null });
      answers[id] = { text: { ...DEFAULT_ANSWER, mode: 'text', accepted: q.accept } };
    }
  });
  return {
    public: { body: 'Assemble. You need **10 out of 12**. You’ll only be told your score.', questions, passMark: 10, feedback: 'score' },
    secret: { answers, attemptsPerMinute: 3 },
  };
}
