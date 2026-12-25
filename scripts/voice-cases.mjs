/* The sentences Add by voice must read, and what each becomes (PRD 1.7.0
   §14.4). Used by scripts/check-voice.mjs, which asserts them, and by
   scripts/voice-table.mjs, which writes docs/voice-sentences.md for the
   owner. Made-up boards and names: the repository is public.

   Today is Sunday 29 November 2026, 10:00. The boards:
     Home (Backlog, In Progress, Done) · Work (Backlog, In Progress,
     Waiting, Done) · Side projects (Ideas, Doing, Done) · Family, shared
     (To do, Done). Priorities High, Medium, Low. Labels shopping, errands,
     health. */

const lanes = (...n) => n.map((name) => ({ id: name === 'Done' ? 'done' : name.toLowerCase().replace(/ /g, ''), name }));
export const CTX = {
  today: '2026-11-29', now: '10:00', currentListId: 'work',
  lists: [
    { id: 'home', name: 'Home', lanes: lanes('Backlog', 'In Progress', 'Done') },
    { id: 'work', name: 'Work', lanes: lanes('Backlog', 'In Progress', 'Waiting', 'Done') },
    { id: 'side', name: 'Side projects', lanes: lanes('Ideas', 'Doing', 'Done') },
    { id: 'fam', name: 'Family', lanes: lanes('To do', 'Done'), shared: true },
  ],
  priorities: [{ id: 'high', name: 'High' }, { id: 'medium', name: 'Medium' }, { id: 'low', name: 'Low' }],
  labels: ['shopping', 'errands', 'health'],
};

/* [group, sentence, expected]. Expected lists only what must be so;
   board / lane / priority by name, labels as names (a new one ends in *),
   needs as the list of what the card or modal must still ask. */
export const CASES = [
  ['Tasks', 'Add buy milk to Home with high priority for tomorrow', { kind: 'task', title: 'Buy milk', board: 'Home', priority: 'High', due: '2026-11-30', needs: [] }],
  ['Tasks', 'add buy milk to home with high priority for tomorrow', { title: 'Buy milk', board: 'Home', priority: 'High', due: '2026-11-30' }],
  ['Tasks', 'New task call the dentist on Friday at 3 pm', { title: 'Call the dentist', due: '2026-12-04', dueTime: '15:00', needs: ['board'] }],
  ['Tasks', 'Add pay rent to Work, in Backlog, due the 5th, every month', { title: 'Pay rent', board: 'Work', lane: 'Backlog', due: '2026-12-05', recur: 'monthly' }],
  ['Tasks', 'add pay rent to work in backlog due the 5th every month', { title: 'Pay rent', board: 'Work', lane: 'Backlog', due: '2026-12-05', recur: 'monthly' }],
  ['Tasks', 'Add buy milk', { title: 'Buy milk', board: null, needs: ['board'] }],
  ['Tasks', 'please add call mum at noon', { title: 'Call mum', due: '2026-11-29', dueTime: '12:00' }],
  ['Tasks', 'can you add pay the gas bill to work due December 20th', { title: 'Pay the gas bill', board: 'Work', due: '2026-12-20' }],
  ['Tasks', 'I need to book the car service on Wednesday', { title: 'Book the car service', due: '2026-12-02' }],
  ['Tasks', 'add send invoice to the family board due next week', { title: 'Send invoice', board: 'Family', due: '2026-12-06' }],

  ['Boards and columns', 'add call the bank in the Waiting column on Work', { title: 'Call the bank', board: 'Work', lane: 'Waiting' }],
  ['Boards and columns', 'add call the bank on work in waiting', { title: 'Call the bank', board: 'Work', lane: 'Waiting' }],
  ['Boards and columns', 'add buy milk to home in progress', { title: 'Buy milk', board: 'Home', lane: 'In Progress' }],
  ['Boards and columns', 'add plan the trip to side projects', { title: 'Plan the trip', board: 'Side projects' }],
  ['Boards and columns', 'add plan the trip to the side project board', { title: 'Plan the trip', board: 'Side projects' }],
  ['Boards and columns', 'add buy milk to Wrk', { title: 'Buy milk', board: 'Work' }],
  ['Boards and columns', 'Add buy milk to Hope', { title: 'Buy milk', board: 'Home' }],
  ['Boards and columns', 'add plan the trip on the Garden board', { title: 'Plan the trip', board: null, boardSaid: 'garden', needs: ['board'] }],
  ['Boards and columns', 'Add reply to Ana', { title: 'Reply to Ana', board: null, needs: ['board'] }],
  ['Boards and columns', 'add 3 eggs to the shopping list', { title: '3 eggs to the shopping list', board: null }],
  ['Boards and columns', 'add call the bank in waiting', { title: 'Call the bank', board: null, laneSaid: 'waiting', needs: ['board'] }],
  ['Boards and columns', 'add buy milk to Home in Waiting', { title: 'Buy milk', board: 'Home', lane: null, notes: ['Home has no column called "waiting".'] }],

  ['Priority', 'add buy milk priority high', { title: 'Buy milk', priority: 'High' }],
  ['Priority', 'add buy milk with a medium priority to home', { title: 'Buy milk', priority: 'Medium', board: 'Home' }],
  ['Priority', 'add buy milk with no priority', { title: 'Buy milk', priority: null }],
  ['Priority', 'add buy milk with purple priority', { title: 'Buy milk', priority: null, notes: ['There is no priority called "purple".'] }],

  ['Dates and times', 'add call the dentist next friday', { due: '2026-12-04' }],
  ['Dates and times', 'add call the dentist this weekend', { due: '2026-12-05' }],
  ['Dates and times', 'add call the dentist the day after tomorrow at half past 4', { due: '2026-12-01', dueTime: '16:30' }],
  ['Dates and times', 'add book flights in 2 weeks', { title: 'Book flights', due: '2026-12-13' }],
  ['Dates and times', 'add renew passport on December 5th', { due: '2026-12-05' }],
  ['Dates and times', 'add renew passport on the 5th of January 2027', { due: '2027-01-05' }],
  ['Dates and times', 'add call Ana at 3', { title: 'Call Ana', due: '2026-11-29', dueTime: '15:00' }],
  ['Dates and times', 'add call Ana at 9', { title: 'Call Ana', due: '2026-11-30', dueTime: '09:00' }],
  ['Dates and times', 'add review notes on Friday', { title: 'Review notes', due: '2026-12-04' }],
  ['Dates and times', "add review notes on friday's meeting", { title: "Review notes on friday's meeting", due: null }],
  ['Dates and times', 'add pay taxes by the end of the month', { title: 'Pay taxes by the end of the month', due: null }],

  ['Repeat, labels, reminders', 'Add water the plants every Monday', { title: 'Water the plants', due: '2026-11-30', recur: 'weekly' }],
  ['Repeat, labels, reminders', 'Add water the plants every day at 8 in the morning', { due: '2026-11-30', dueTime: '08:00', recur: 'daily' }],
  ['Repeat, labels, reminders', 'add buy batteries label shopping and errands', { title: 'Buy batteries', labels: ['shopping', 'errands'] }],
  ['Repeat, labels, reminders', 'add buy batteries #shopping', { title: 'Buy batteries', labels: ['shopping'] }],
  ['Repeat, labels, reminders', 'add buy batteries tagged groceries', { title: 'Buy batteries', labels: ['groceries*'] }],
  ['Repeat, labels, reminders', 'add fix the sink to Home tomorrow at 7 pm label health', { title: 'Fix the sink', board: 'Home', due: '2026-11-30', dueTime: '19:00', labels: ['health'] }],
  ['Repeat, labels, reminders', 'Remind me to call mum tomorrow at 6', { title: 'Call mum', due: '2026-11-30', dueTime: '18:00', reminder: 0 }],
  ['Repeat, labels, reminders', 'remind me to call mum', { title: 'Call mum', due: null, needs: ['board', 'date'] }],
  ['Repeat, labels, reminders', 'Add buy milk to Home and remind me the day before', { title: 'Buy milk', reminder: 1440, needs: ['date'] }],
  ['Repeat, labels, reminders', 'Add buy milk tomorrow and remind me 3 hours before', { reminder: null, notes: ['The app has reminders at the time, 10 minutes, 1 hour, 1 day or 2 days before. Pick one on the card.'] }],

  ['Notes', 'Add a note about the dentist: ask for the x-ray', { kind: 'note', title: 'The dentist', body: 'Ask for the x-ray' }],
  ['Notes', 'add a note about the dentist saying ask for the x-ray', { kind: 'note', title: 'The dentist', body: 'Ask for the x-ray' }],
  ['Notes', 'Add a note about parking on level 3', { kind: 'note', title: 'Parking on level 3', body: '' }],
  ['Notes', 'Take a note, parking is on level 3', { kind: 'note', title: 'Parking is on level 3', body: '' }],
  ['Notes', 'add a new note called shopping list saying eggs milk and bread', { kind: 'note', title: 'Shopping list', body: 'Eggs milk and bread' }],
  ['Notes', 'note that the wifi password is on the fridge', { kind: 'note', title: 'The wifi password is on the fridge' }],

  ['Boards', 'Add a board called Garden with columns Ideas, Buying and Planting', { kind: 'board', name: 'Garden', columns: ['Ideas', 'Buying', 'Planting'] }],
  ['Boards', 'add a board called garden with columns ideas buying and planting', { kind: 'board', name: 'Garden', columns: ['Ideas', 'Buying', 'Planting'] }],
  ['Boards', 'New board Trip', { kind: 'board', name: 'Trip', columns: [] }],
  ['Boards', 'add a board named House with columns to do and doing', { kind: 'board', name: 'House', columns: ['To do', 'Doing'] }],
  ['Boards', 'create a board for the wedding with lists venue, food, music', { kind: 'board', name: 'Wedding', columns: ['Venue', 'Food', 'Music'] }],
  ['Boards', 'add a board called Garden about plants with columns to do in progress and done', { kind: 'board', name: 'Garden', columns: ['To do', 'In progress'],
    notes: ['Boards have a name and columns only: the "about" part is left out.', 'Done is always the last column.'] }],
  ['Boards', 'add a board called Work', { kind: 'board', name: 'Work', nameTaken: true, notes: ['There is already a board called Work.'] }],

  /* no command word: a new task (decision 104) */
  ['No command word', 'buy milk tomorrow', { kind: 'task', title: 'Buy milk', due: '2026-11-30', needs: ['board'] }],
  ['No command word', 'call the dentist on Friday at 3 in Home', { kind: 'task', title: 'Call the dentist', board: 'Home', due: '2026-12-04', dueTime: '15:00' }],
  ['No command word', 'please water the plants every week', { kind: 'task', title: 'Water the plants', recur: 'weekly' }],
  ['Not understood', '', { kind: 'unknown' }],
  ['Not understood', 'please', { kind: 'unknown' }],
  ['Not understood', 'add task', { kind: 'task', title: '', needs: ['title', 'board'] }],
];
