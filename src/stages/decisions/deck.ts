import type { DecisionCard, Meter } from './types';

/**
 * A starter deck for "The Manager": original, office-flavoured dilemmas to
 * keep or replace with the stories Dad tells at dinner. Effects are on a
 * 0–100 scale; every meter starts at 50.
 */
export const MANAGER_METERS: Meter[] = [
  { id: 'morale', label: 'Team morale', emoji: '😊', start: 50 },
  { id: 'budget', label: 'Budget', emoji: '💰', start: 50 },
  { id: 'output', label: 'Productivity', emoji: '📈', start: 50 },
  { id: 'boss', label: 'Your boss’s patience', emoji: '🧑‍💼', start: 50 },
];

const c = (id: string, who: string, emoji: string, text: string, a: [string, Record<string, number>, string], b: [string, Record<string, number>, string]): DecisionCard => ({
  id,
  who,
  emoji,
  look: null,
  text,
  choices: [
    { label: a[0], effects: a[1], reply: a[2] },
    { label: b[0], effects: b[1], reply: b[2] },
  ],
});

export const MANAGER_DECK: DecisionCard[] = [
  c('donuts', 'Gary from Accounting', '🍩', 'Boss, it’s Friday. Can we expense two dozen donuts?', ['Approve the donuts', { morale: 12, budget: -8 }, 'The team chants your name. Gary weeps.'], ['Budgets are budgets', { morale: -8, budget: 4, boss: 4 }, 'Gary eats a sad granola bar in silence.']),
  c('printer', 'The Printer', '🖨️', 'PC LOAD LETTER.', ['Call a technician', { budget: -10, output: 8 }, 'The technician says “huh” for 45 minutes and fixes it.'], ['Take it to a field', { morale: 10, output: -6 }, 'Very cathartic. Very illegal-feeling. Morale soars.']),
  c('meeting', 'Your boss', '🧑‍💼', 'I’d like a two-hour meeting about why we have too many meetings.', ['Book the big room', { boss: 10, output: -10, morale: -6 }, 'Six people learn nothing at length.'], ['Suggest an email', { boss: -10, output: 6, morale: 6 }, 'Your boss replies “per my last email”. Ominous.']),
  c('wfh', 'Priya', '🏡', 'Could the team work from home on Fridays?', ['Sure, try it', { morale: 14, output: -4, boss: -4 }, 'Productivity holds. Mostly. Somebody’s cat now attends stand-up.'], ['Office means office', { morale: -10, output: 4 }, 'The parking lot is full of quiet resentment.']),
  c('coffee', 'The Coffee Machine', '☕', '*makes a noise like a dying walrus*', ['Buy a proper espresso machine', { budget: -14, morale: 10, output: 6 }, 'Output up. Heart rates up. Everyone is vibrating.'], ['It still works, technically', { morale: -6, output: -4 }, 'The coffee now tastes faintly of pennies.']),
  c('intern', 'The intern', '🧑‍🎓', 'I accidentally replied-all to the whole company with my lunch order.', ['Laugh it off', { morale: 8, boss: -4 }, 'Three departments order the same sandwich in solidarity.'], ['A stern talk', { morale: -6, boss: 4 }, 'The intern now double-checks every email. Forever.']),
  c('client', 'A big client', '🤝', 'We need the whole project a week early. For no reason.', ['Crunch time!', { output: 12, morale: -12, boss: 8 }, 'You deliver. The team will not speak of this week.'], ['Push back politely', { boss: -8, morale: 6 }, 'The client sulks but signs off on the original date.']),
  c('party', 'Social committee', '🎉', 'Holiday party: fancy venue or the break room with a karaoke machine?', ['Fancy venue', { budget: -16, morale: 12 }, 'There are tiny sandwiches. Nobody knows how to eat them.'], ['Break-room karaoke', { budget: -2, morale: 6 }, 'Gary does “Bohemian Rhapsody”. Alone. All of it.']),
  c('fridge', 'Someone', '🧀', 'There is something in the office fridge that has started to move.', ['Clean it yourself', { morale: 6, boss: 2 }, 'You are a hero. You will never be the same.'], ['Send a passive-aggressive email', { morale: -6 }, 'The fridge thing is still there. It has read the email.']),
  c('raise', 'Your best worker', '💼', 'I’ve been offered more money elsewhere. Can you match it?', ['Match it', { budget: -14, morale: 6, output: 6 }, 'They stay, and bring donuts on Monday.'], ['Wish them well', { output: -10, morale: -6, budget: 6 }, 'Nobody knows how the spreadsheet works anymore.']),
  c('software', 'IT', '💻', 'There’s a big update. It will take all afternoon. Do it now?', ['Do it now', { output: -8, budget: 2 }, 'Everyone watches a progress bar at 99% for three hours.'], ['Hit “remind me tomorrow”', { output: 4, boss: -2 }, 'You will be hitting this button until the heat death of the universe.']),
  c('chair', 'Dave', '🪑', 'My chair squeaks every time I breathe. It’s affecting my art.', ['New chairs for everyone', { budget: -12, morale: 10 }, 'Silence. Glorious, ergonomic silence.'], ['WD-40 and a prayer', { morale: 2 }, 'It now squeaks in a lower key.']),
  c('teambuild', 'HR', '🧗', 'Team-building day: escape room or trust falls?', ['Escape room', { budget: -6, morale: 10, output: -2 }, 'You escape with four seconds to spare. Legendary.'], ['Trust falls', { morale: -4, budget: 2 }, 'Two people fall. Nobody catches them. Trust: zero.']),
  c('audit', 'The auditors', '🕵️', 'We’d like to see every receipt from the last three years.', ['Pull an all-nighter', { morale: -8, boss: 8, output: -4 }, 'You find a receipt for “22 donuts (emergency)”.'], ['Ask nicely for more time', { boss: -6 }, 'They give you a week and a very long stare.']),
  c('pet', 'Lisa', '🐶', 'Can I bring my dog in? He’s very well behaved.', ['Bring the dog!', { morale: 14, output: -4 }, 'The dog is now the most productive member of the team.'], ['Sorry, no pets', { morale: -6 }, 'Lisa sets her desktop to 40 photos of the dog.']),
  c('award', 'Your boss', '🏆', 'I’m nominating someone for Employee of the Month. Who?', ['Nominate the quiet hero', { morale: 10, boss: 2 }, 'They cry a little. You cry a little. Nobody mentions it.'], ['Nominate yourself', { morale: -12, boss: 6 }, 'You win. The trophy feels heavier than it should.']),
  c('budgetcut', 'Finance', '📉', 'We need to trim 10% from your budget this quarter.', ['Cut the snack budget', { budget: 10, morale: -10 }, 'The snack drawer echoes.'], ['Cut the consultants', { budget: 10, output: -6 }, 'The consultants leave behind 400 slides about synergy.']),
  c('idea', 'The new hire', '💡', 'What if we automated the reports nobody reads?', ['Go for it', { output: 10, budget: -4, boss: -2 }, 'It works. Nobody notices the reports stopped. Ever.'], ['Let’s not rock the boat', { morale: -4, boss: 4 }, 'The boat remains un-rocked. The reports remain unread.']),
];
