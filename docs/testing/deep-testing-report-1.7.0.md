# Stack'd Minimalist 1.7.0: deep testing report

A hands-on review of Stack'd Minimalist before 1.7.0, followed by a round of fixes. Six reviewers each read one area of the code and tried to break it, and the app was used by hand in a phone-sized and a desktop browser. Results are given for the code after the fixes.

- **Reviewed:** Tue 23 – Thu 24 Dec 2026
- **Build:** v1.7.0 (package still 1.5.0) · release/1.7.0 at commit d2cfce4 plus the fixes of this round (not yet committed)
- **Scope:** 70 criteria · 68 new bugs · 68 fixed · 0 open · 17 figures (in the HTML version)

## 1. About the application

- **App name:** Minimalist under the icon (store listing: Stack'd Minimalist)
- **Bundle ID:** com.stackd.minimalist
- **Version:** 1.7.0 in progress (package 1.5.0 until the release bump; TestFlight builds 21 and 22)
- **Supported OS:** iOS 15 or later (iPhone only since this round) · any current browser for the web app
- **Languages:** English
- **Pricing:** Free · Plus, Pro and Max for the AI steps on meetings

Stack'd Minimalist is a to-do app with boards, Kanban lanes, notes and meetings, kept on the device. An optional account syncs devices and shares boards; meetings can be transcribed and summarised by an AI service on a paid plan.
Version 1.7.0 adds import and export in six formats, backups inside the app, accounts and shared boards behind a switch, a new logo and opening, the name Minimalist under the icon, the first part of Add by voice, and drops Android.

### Build under test
- Web build from the project's own server in a phone-sized browser (375 × 812, touch), at 320 × 568 and at 1280 px, light and dark, plus 5,000 made-up tasks for speed.
- Accounts, sync and sharing run against the real server code on a local database, with two or three simulated devices.
- Meetings and the AI steps against a stand-in server; the real AI service refuses local addresses.
- Made-up data only. The iPhone itself was not tested here: TestFlight builds 21 and 22 wait for the owner's check.


## 2. Executive summary

| Criteria | Passed | Failed | Blocked | Skipped | Pass rate |
|---|---|---|---|---|---|
| 70 | 66 | 0 | 4 | 0 | 100% of 66 executed |

Bugs: 68 new (13 high, 26 medium, 29 low); 68 fixed, 0 open.

### Headline findings

1. Thirteen serious bugs, all fixed. A locked phone signed out from another device opened with any PIN (BUG-20), and "Forgot your PIN?" could hand the data to another account (BUG-21). Merge, an edit during a sync, another device's 30-day clean-up and a new phone's first sync could each lose or overwrite work (BUG-22 to BUG-26). One odd character from a shared board could stop the app opening (BUG-27).
2. Meetings could lose paid work. Archiving during a transcription, waiting more than 2 hours, or Record again threw away a paid transcript or the old recording (BUG-29, BUG-30, BUG-31). All three keep the work now.
3. 55 smaller bugs are fixed too. They range from re-imports that doubled every card (BUG-33) to menus, sheets and Settings that could not be used with a keyboard (BUG-51, BUG-55, BUG-56).
4. A 1.6.0 fix had come back. Removing Android left a line that stopped the "Recordings can't be saved" message (BUG-87); it shows again.
5. Nothing is left open in the code. The last part of BUG-84, the transcript's small buttons, was settled by the owner's choice of more space between transcript parts. Four criteria wait for the iPhone or a real purchase.

**Recommendation:** No open bug blocks 1.7.0. Check it on the iPhone and run the security review, then release. All 13 High and 26 Medium bugs are fixed, and each fix has a test that failed before it or was replayed on screen. Three reviewers who had not written the fixes re-read them and ran their own scripts; what they found was fixed or is listed as a known trade-off. Before the stores: the owner's TestFlight check, the security review and the version bump.

### 2.2 Coverage by category

| Category | Pass rate | Passed / executed | Blocked |
|---|---|---|---|
| 3.1 First run, boards and navigation | 100% | 7/7 | 0 |
| 3.2 Tasks | 100% | 10/10 | 0 |
| 3.3 Notes | 100% | 5/5 | 0 |
| 3.4 Meetings and the AI steps | 100% | 8/8 | 2 |
| 3.5 Settings, wording and legal pages | 100% | 6/6 | 0 |
| 3.6 Import, export and backup | 100% | 7/7 | 0 |
| 3.7 Accounts, sync, sharing and the app lock | 100% | 11/11 | 0 |
| 3.8 Platform, accessibility, performance and privacy | 100% | 9/9 | 0 |
| 3.9 New in 1.7.0 | 100% | 3/3 | 2 |

## 3. Quality criteria

Seventy criteria in nine areas. P1 is what users rely on every day or what protects their data; P2 is the rest. Notes say how each was checked.

### 3.1 First run, boards and navigation

| ID | Criterion | Priority | Outcome | Reviewer notes |
|---|---|---|---|---|
| C-01 | First run: the welcome screen, Get started with the sample boards, and "I have an account" leading to sign-in. | P1 | Pass | **By hand.** Welcome, samples and the opening fade at 375 and 1280 px, no console errors. Found and fixed: BUG-52 |
| C-02 | Boards: create, rename, reorder, archive, delete and restore; names stay unique; long names fit at 320 px. | P1 | Pass | **By hand and by the store checks.** An 80-character unbroken name wraps at 320 px; a taken name is refused with a message. |
| C-03 | Kanban lanes: add, rename, move and delete (cards go to the lane chosen); Done is always kept. | P2 | Pass | **By hand and by code review.** Add, rename and delete with heir lane work. Found and fixed: BUG-42 |
| C-04 | Drag and drop of cards and rows lands where dropped, in List and in Kanban. | P2 | Pass | **By hand and by code review.**  Found and fixed: BUG-72 |
| C-05 | Main menu and sidebar: every destination can be reached by touch, keyboard and screen reader. | P1 | Pass | **By hand with the keyboard and the accessibility tree.**  Found and fixed: BUG-51 |
| C-06 | Swipes: right opens the menu, left returns with the scroll kept; both are refused on the lock and approval screens. | P2 | Pass | **By hand at 375 px touch.** Swipe left restores the list scroll. Found and fixed: BUG-82 |
| C-07 | Bottom bar and the "+" menu open the right screens. | P2 | Pass | **By hand.** Add task, note, meeting and board each open their own sheet. |

### 3.2 Tasks

| ID | Criterion | Priority | Outcome | Reviewer notes |
|---|---|---|---|---|
| C-08 | Add a task with title, board, lane, due date, time, priority, labels and description. | P1 | Pass | **By hand and by the store checks.** Quick add and the full sheet both keep every field. |
| C-09 | Complete and reopen: circle, double tap, Undo, and the Done lane. | P1 | Pass | **By hand.** Double tap, circle and Undo all work; a done task moves to Done in Kanban. |
| C-10 | Dates, times and reminders: chips, calendar, date format, reminder choices. | P1 | Pass | **By the date and reminder checks.** Chips keep Today, Tomorrow and weekdays; typed dates follow the chosen format. |
| C-11 | Repeats roll forward correctly, month-end days included, for new and existing tasks. | P1 | Pass | **By the date checks and by code review.**  Found and fixed: BUG-41 |
| C-12 | Priorities: add, rename, recolour, reorder and delete, with the right counts. | P2 | Pass | **By hand.** Counts in the delete dialog match the tasks. |
| C-13 | Labels: add, rename, merge and delete, with the right counts and a question before merging. | P2 | Pass | **By hand.**  Found and fixed: BUG-70 |
| C-14 | Subtasks and descriptions: add, tick, reorder, format, and keep them through sync and backup. | P2 | Pass | **By hand and by the backup checks.**  |
| C-15 | Sort by manual order, due date, priority or date added; manual order can be changed without dragging. | P2 | Pass | **By hand.**  |
| C-16 | Archive, delete and restore tasks, with Undo, back to the right board and lane. | P1 | Pass | **By hand.**  Found and fixed: BUG-69 |
| C-17 | Search finds tasks and notes by title, text and label, with accents and symbols. | P2 | Pass | **By hand and with a script.** Accents, "c++" and "&" are found. Found and fixed: BUG-38 |

### 3.3 Notes

| ID | Criterion | Priority | Outcome | Reviewer notes |
|---|---|---|---|---|
| C-18 | Note composer and detail: title, text, checklist, colour and tags; empty notes are not kept, whichever way the note is left. | P1 | Pass | **By hand.** The composer keeps a draft and drops an empty note on Back. Found and fixed: BUG-68 |
| C-19 | Note editor: formatting keeps the selection; ticks and tag removal keep the keyboard focus. | P2 | Pass | **By hand and by code review.**  Found and fixed: BUG-37, BUG-71 |
| C-20 | Text safety: pasted HTML is cleaned, scripts show as text, tables keep their cells, and no character can stop the app. | P1 | Pass | **By the text checks and with scripts.** A pasted script shows as text and nothing runs. Found and fixed: BUG-27, BUG-67 |
| C-21 | Notes list: the sort modes, manual order, and tag chips that filter. | P2 | Pass | **By hand.**  Found and fixed: BUG-36, BUG-39 |
| C-22 | Archive & Bin for notes and meetings: archive, delete, restore and empty. | P2 | Pass | **By hand.** All four kinds (tasks, notes, meetings, boards) restore from their own tab. |

### 3.4 Meetings and the AI steps

| ID | Criterion | Priority | Outcome | Reviewer notes |
|---|---|---|---|---|
| C-23 | Record: start, pause, stop, the 30-minute stop, and the help when the microphone is refused. | P1 | Pass | **By code review; the recording itself needs a phone.** Recording controls checked in the browser with a stand-in microphone. Found and fixed: BUG-87 |
| C-24 | Record again and Delete recording keep the right audio and never drop paid work. | P1 | Pass | **By code review and with scripts.**  Found and fixed: BUG-31, BUG-50 |
| C-25 | Paste or import a transcript: speakers, times, Word files. | P2 | Pass | **By hand and by the transcript checks.** Four speakers and their times are read from a pasted transcript. Found and fixed: BUG-77 |
| C-26 | Transcribe: the job survives closing the app, long waits, and archiving the meeting. | P1 | Pass | **With scripts against a stand-in server.**  Found and fixed: BUG-29, BUG-30 |
| C-27 | Summarise: the minutes match the transcript they came from, and say when it was edited since. | P1 | Pass | **With scripts.**  Found and fixed: BUG-47 |
| C-28 | Action cards: add to a board, dismiss, restore, and Regenerate without losing or repeating work. | P2 | Pass | **With scripts.**  Found and fixed: BUG-49, BUG-75 |
| C-29 | Cancel and failures: nothing is charged for work not received; errors are in plain words. | P1 | Pass | **By code review and server tests.**  Found and fixed: BUG-48 |
| C-30 | Plans and allowance: tiers, tester, hints and Refresh. | P1 | Pass | **By hand and with scripts.**  Found and fixed: BUG-46, BUG-76 |
| C-31 | The AI steps against the real service. | P1 | Blocked | **Blocked.** The service refuses requests from a local address, so a real transcription and summary could not be run. |
| C-32 | Buying a plan in the App Store. | P1 | Blocked | **Blocked.** Needs a TestFlight build and a sandbox purchase on the owner's iPhone. |

### 3.5 Settings, wording and legal pages

| ID | Criterion | Priority | Outcome | Reviewer notes |
|---|---|---|---|---|
| C-33 | Theme Light, Dark or System is kept after a restart, and the browser bar matches it. | P2 | Pass | **By hand.** Theme and date format survive a reload. Found and fixed: BUG-83 |
| C-34 | Date format is kept and used wherever a full date is written. | P2 | Pass | **By hand.** Checked in lists, cards, the date sheet and exports. |
| C-35 | Settings with the keyboard: focus stays on the control just used. | P2 | Pass | **By hand with the keyboard.**  Found and fixed: BUG-56 |
| C-36 | Legal pages are current, linked from the app and readable. | P1 | Pass | **By reading them against the PRD.** Owner details filled in (BUG-02 of 1.6.0, fixed). Found and fixed: BUG-57 |
| C-37 | Wording names the app the way the phone shows it. | P2 | Pass | **By search of the code.**  Found and fixed: BUG-53 |
| C-38 | Out of space: the user is told, in full, that changes are not saved. | P1 | Pass | **By hand with storage made full.**  Found and fixed: BUG-32 |

### 3.6 Import, export and backup

| ID | Criterion | Priority | Outcome | Reviewer notes |
|---|---|---|---|---|
| C-39 | Import guide for CSV and Excel: columns, dates, labels, checklists; the steps are clear. | P1 | Pass | **By hand and by the import checks.** A CSV with a byte-order mark, semicolons, a quoted line break, day-first dates and HTML imported as expected. Found and fixed: BUG-66 |
| C-40 | Import JSON and XML in the shapes other tools write. | P1 | Pass | **With scripts.**  Found and fixed: BUG-34 |
| C-41 | Importing again skips cards already imported, and only those. | P1 | Pass | **By hand and with scripts.**  Found and fixed: BUG-33, BUG-62, BUG-65 |
| C-42 | Remembered imports: what is learned, when steps come back, and Undo. | P2 | Pass | **By code review and with scripts.**  Found and fixed: BUG-61, BUG-63, BUG-64 |
| C-43 | Large and broken files are refused quickly with a clear message. | P2 | Pass | **With scripts.** Blank trailing rows and a 6,000-row file are refused properly. Found and fixed: BUG-58 |
| C-44 | Export in six formats; the app reads its own export back unchanged. | P1 | Pass | **By hand and with scripts.** 6 boards, 19 tasks, 10 fields, six formats; the file is named by date. Found and fixed: BUG-60 |
| C-45 | Backup and restore are exact; a refused restore changes nothing. | P1 | Pass | **By hand and with scripts.** Backup then restore gives back every record; the confirm dialog focuses Cancel. Found and fixed: BUG-59 |

### 3.7 Accounts, sync, sharing and the app lock

| ID | Criterion | Priority | Outcome | Reviewer notes |
|---|---|---|---|---|
| C-46 | Sign in with an email code, sign out, and the devices list. | P1 | Pass | **With scripts against the real server code.** Run on the Worker with a local database; accounts are not switched on in the app yet. |
| C-47 | Sync keeps the newest change from every device, whatever the timing. | P1 | Pass | **With scripts.**  Found and fixed: BUG-23, BUG-24 |
| C-48 | Signing in again: Merge and Keep a copy keep newer work. | P1 | Pass | **With scripts.**  Found and fixed: BUG-22 |
| C-49 | A new device downloads the account before sending anything, even after a failure or a large first sync. | P1 | Pass | **With scripts.**  Found and fixed: BUG-25, BUG-44 |
| C-50 | Deleted items and the 30-day clean-up agree across devices. | P1 | Pass | **With scripts.**  Found and fixed: BUG-26, BUG-43 |
| C-51 | Board order is the same on every device. | P2 | Pass | **With scripts.**  Found and fixed: BUG-73 |
| C-52 | Shared boards: invite, join, leave and remove; the limits are counted right. | P1 | Pass | **With scripts.**  Found and fixed: BUG-28, BUG-80 |
| C-53 | Shared boards: members' changes are kept, and personal settings stay personal. | P1 | Pass | **With scripts.**  Found and fixed: BUG-35, BUG-40 |
| C-54 | App lock: PIN, wrong-PIN limit, lock on return, and remote sign-out. | P1 | Pass | **With scripts and by code review.**  Found and fixed: BUG-20 |
| C-55 | Forgot your PIN: reset with an email code for the same account only. | P1 | Pass | **With scripts.**  Found and fixed: BUG-21, BUG-79 |
| C-56 | Delete account from the app, PIN locked or not. | P1 | Pass | **By code review and server tests.**  Found and fixed: BUG-45 |

### 3.8 Platform, accessibility, performance and privacy

| ID | Criterion | Priority | Outcome | Reviewer notes |
|---|---|---|---|---|
| C-57 | Layout at 320, 375 and 1280 px and in landscape; long titles wrap. | P1 | Pass | **By hand.** No sideways scroll at 320 px, long unbroken titles included. |
| C-58 | Contrast in light and dark. | P2 | Pass | **Measured on every screen.** Text and controls pass except the case below. Found and fixed: BUG-85 |
| C-59 | Tap areas of at least 44 × 44 px. | P2 | Pass | **Measured.**  Found and fixed: BUG-84 |
| C-60 | Screen readers hear names, states and changes. | P2 | Pass | **With the accessibility tree.**  Found and fixed: BUG-78 |
| C-61 | Dialogs and sheets: focus held inside, Cancel first on destructive ones, Escape closes only the top one. | P1 | Pass | **By hand with the keyboard.**  Found and fixed: BUG-54, BUG-55, BUG-81 |
| C-62 | Everything can be done with a keyboard, without dragging. | P2 | Pass | **By hand with the keyboard.**  Found and fixed: BUG-74 |
| C-63 | Offline: the app and its legal pages open without a connection. | P2 | Pass | **By reading the offline cache list.** The browser pane would not register the service worker, so this was checked in the code. Found and fixed: BUG-86 |
| C-64 | Speed with 5,000 tasks. | P2 | Pass | **Measured.** List 31 ms, tick 34 ms, search 5–9 ms, Kanban 44–82 ms after the first switch (about 1 s, the browser's first layout); 2.47 MB stored. |
| C-65 | Privacy: nothing leaves the device without an account; strict content policy; no secrets in the app. | P1 | Pass | **By code review and the origin checks.** Only the opt-in AI steps and sync talk to the server. |

### 3.9 New in 1.7.0

| ID | Criterion | Priority | Outcome | Reviewer notes |
|---|---|---|---|---|
| C-66 | The new logo, launch screen and web opening; the name "Minimalist" under the icon. | P2 | Pass | **By hand in the browser and by the brand check.** Light and dark web opening, the mark in the sidebar and onboarding, the TestFlight build checks the name. |
| C-67 | The icon, its Dark and Tinted versions, and the launch screen on an iPhone. | P2 | Blocked | **Blocked.** TestFlight build 22 is waiting for the owner's check. |
| C-68 | Voice: the speech adapter, the Voice test page, and the sentence reader (63 sentences). | P2 | Pass | **By the speech and voice checks and by hand.** With no offline speech in the test browser the page offers typing, as designed. |
| C-69 | Voice on the iPhone, offline. | P2 | Blocked | **Blocked.** TestFlight build 21 is waiting for the owner's check. |
| C-70 | Android removed: nothing left that builds, mentions or accepts the Android app. | P2 | Pass | **By search and the origin checks.** The server refuses the old Android origins; the legal pages name only the App Store. |

## 4. Bugs captured

Severity follows the effect on users: High loses or exposes data or makes the app unusable; Medium breaks a feature with a workaround; Low is polish. Bug numbers continue the 1.6.0 report (BUG-01 to BUG-19).

### 4.1 New bugs

| ID | Title | Severity | Area | Status |
|---|---|---|---|---|
| BUG-20 | A locked phone signed out from another device opens with any PIN | High | App lock › Remote sign-out | Fixed |
| BUG-21 | "Forgot your PIN?" accepts any email and gives the data to that account | High | App lock › Forgot your PIN? | Fixed |
| BUG-22 | Signing back in with Merge overwrites newer edits from other devices and people | High | Sync › Sign in again | Fixed |
| BUG-23 | An edit made while a sync is on its way is undone and never sent | High | Sync › Timing | Fixed |
| BUG-24 | Two devices syncing at the same moment: one can miss the other's change for good | High | Sync › Server | Fixed |
| BUG-25 | If the first download on a new device fails once, the sample boards are uploaded over the account | High | Sync › New device | Fixed |
| BUG-26 | Another device's 30-day clean-up deletes for good an item restored elsewhere | High | Deleted › 30-day clean-up | Fixed |
| BUG-27 | One unusual character code in a description stops the app from opening | High | Text › Descriptions and notes | Fixed |
| BUG-28 | Leaving a shared board that is the only open board breaks the board screen | High | Shared boards › Leave | Fixed |
| BUG-29 | Archiving or deleting a meeting while it is transcribed throws away the paid transcript | High | Meetings › Transcribe | Fixed |
| BUG-30 | A transcription waited on for more than 2 hours is marked "interrupted" although it is done | High | Meetings › Transcribe | Fixed |
| BUG-31 | "Record again" wipes the old recording before the new one is kept | High | Meetings › Record again | Fixed |
| BUG-32 | The "out of space, changes are not saved" warning is cut to one line | High | Storage › Out of space | Fixed |
| BUG-33 | Re-importing a JSON or XML export that leaves out empty fields duplicates every card | Medium | Import › Imported before | Fixed |
| BUG-34 | An XML list written as <task name="…" due="…"/> is refused | Medium | Import › XML | Fixed |
| BUG-35 | Deleting or renaming my priority or label rewrites cards on boards shared with me | Medium | Shared boards › Priorities and labels | Fixed |
| BUG-36 | With the keyboard, a tag on a note row opens the note instead of filtering | Medium | Notes › List | Fixed |
| BUG-37 | Ticking a checklist item or opening Aa sends keyboard focus to the top | Medium | Notes › Editor | Fixed |
| BUG-38 | Searching "#work", the way tags are shown, finds nothing | Medium | Search | Fixed |
| BUG-39 | Manual note order: a note can't go after a row or last, or be moved without dragging | Medium | Notes › Manual order | Fixed |
| BUG-40 | Dragging one card renumbers every card, overwriting a teammate's newer change | Medium | Shared boards › Reorder | Fixed |
| BUG-41 | Monthly repeats on the 29th–31st made before 1.7.0 still drift to the 28th | Medium | Tasks › Repeats | Fixed |
| BUG-42 | Lanes, and tasks in manual order, can only be moved by dragging | Medium | Kanban › Lanes | Fixed |
| BUG-43 | "Delete for everyone" on one owner device deletes the 30-day copy for good via the other | Medium | Shared boards › Delete for everyone | Fixed |
| BUG-44 | Cards whose board arrives later in a sync land on the first board | Medium | Sync › Large accounts | Fixed |
| BUG-45 | Delete account can't be done when the PIN is locked or forgotten | Medium | Account › Delete | Fixed |
| BUG-46 | The tester plan is reset to Free at every launch | Medium | Plans › Tester | Fixed |
| BUG-47 | Changing the transcript while Summarise runs gives minutes for the old text | Medium | Meetings › Summarise | Fixed |
| BUG-48 | Cancelling at "Uploading 100 %", or a slow summary, can still use up allowance | Medium | Meetings › Cancel and limits | Fixed |
| BUG-49 | If Regenerate finishes while an action card is being added, the task is lost | Medium | Meetings › Action cards | Fixed |
| BUG-50 | Delete recording is allowed while a transcription runs | Medium | Meetings › Recording | Fixed |
| BUG-51 | Notes, Meetings, Archive & Bin and Settings can't be reached with the keyboard | Medium | Navigation › Menu and sidebar | Fixed |
| BUG-52 | "I have an account" on the welcome screen does the same as "Get started" | Medium | First run | Fixed |
| BUG-53 | Permission help on the iPhone says "Stack'd", which is now Finance's name | Medium | Wording › Permissions | Fixed |
| BUG-54 | Delete forever and Empty Deleted open with the destructive button focused | Medium | Dialogs › Confirmations | Fixed |
| BUG-55 | Menus and sheets don't hold focus or hide the page behind them | Medium | Dialogs › Focus | Fixed |
| BUG-56 | Every change in Settings sends keyboard focus back to the top | Medium | Settings › Keyboard | Fixed |
| BUG-57 | The Privacy Policy misses voice adding and the age check, and its links are faint | Medium | Legal pages | Fixed |
| BUG-58 | A 12 MB CSV of millions of short rows takes about 1 GB of memory before it is refused | Low | Import › Large files | Fixed |
| BUG-59 | A restore refused for lack of room still replaces Remembered imports | Low | Backup › Restore | Fixed |
| BUG-60 | A task's only label containing a comma comes back as two labels | Low | Export › Labels | Fixed |
| BUG-61 | Undo of an import keeps the answers it taught the guide | Low | Import › Undo | Fixed |
| BUG-62 | Cards on a deleted or archived board still count as "imported before" | Low | Import › Imported before | Fixed |
| BUG-63 | A new label in a remembered layout never brings back the Labels step | Low | Import › Remembered imports | Fixed |
| BUG-64 | "Import anyway" is remembered and becomes the default | Low | Import › Repeats | Fixed |
| BUG-65 | Importing a remembered file again opens on "A new board" with a name already taken | Low | Import › Board step | Fixed |
| BUG-66 | On the first import step, the back arrow and the X are both "Close the import" | Low | Import › Step 1 | Fixed |
| BUG-67 | Pasting a table into a note runs the cells together | Low | Notes › Paste | Fixed |
| BUG-68 | Leaving a note or meeting from the sidebar keeps empty items and the audio playing | Low | Notes and Meetings › Leaving | Fixed |
| BUG-69 | Restoring a task from an archived board says the board no longer exists | Low | Archive › Restore | Fixed |
| BUG-70 | Label dialogs count notes as tasks, and "#Work" merges without asking | Low | Settings › Labels | Fixed |
| BUG-71 | Selecting text and then opening Aa loses the selection | Low | Notes › Formatting | Fixed |
| BUG-72 | A card dropped in another lane lands by age; a row can't be dropped last | Low | Kanban › Drag and drop | Fixed |
| BUG-73 | Board order does not sync between devices | Low | Sync › Board order | Fixed |
| BUG-74 | Backspace does nothing on a list row or a lane | Low | Keyboard › Delete | Fixed |
| BUG-75 | Regenerate brings back actions already added or deleted | Low | Meetings › Action cards | Fixed |
| BUG-76 | Plan hints and error messages are wrong or technical | Low | Plans › Hints and messages | Fixed |
| BUG-77 | A Tab between name and time gives no speakers; a .docx is unpacked with no size limit | Low | Meetings › Transcript files | Fixed |
| BUG-78 | Screen readers don't hear how many PIN digits are entered | Low | App lock › PIN pad | Fixed |
| BUG-79 | Digits typed in the reset sheet also go into the lock screen's pad | Low | App lock › PIN pad | Fixed |
| BUG-80 | Re-inviting someone already invited is refused as "at most 10 people" | Low | Shared boards › Invite | Fixed |
| BUG-81 | Escape on a confirmation also closes the sheet underneath | Low | Dialogs › Escape | Fixed |
| BUG-82 | On "Waiting for a parent", a swipe right slides the main menu across it | Low | Age check › Approval screen | Fixed |
| BUG-83 | The browser bar keeps the system colour when the saved theme is the opposite | Low | Theme › Browser bar | Fixed |
| BUG-84 | Small tap areas: the Complete circle, the message's Undo and some buttons | Low | Touch › Tap areas | Fixed |
| BUG-85 | An empty cell's "—" in the wide table is faint and read as "em dash" | Low | Contrast › Wide table | Fixed |
| BUG-86 | The Privacy Policy, Terms and account-deletion pages don't open offline | Low | Offline | Fixed |
| BUG-87 | When recordings can't be saved, the message never shows (1.6.0 BUG-12 came back) | Medium | Meetings › Record | Fixed |

### 4.2 Earlier bugs

The 1.6.0 report found BUG-01 to BUG-19 and fixed all but one. That one, BUG-02 (the owner details missing from the legal pages), was filled in during 1.7.0 (decision 59) and is now fixed. None of the 18 earlier fixes came back.

### 4.3 Bug pages

#### BUG-20 · A locked phone signed out from another device opens with any PIN

High · Fixed · App lock › Remote sign-out · C-54

**Observation.** When another device signs this one out (Devices › Sign out, Sign out everywhere, or a PIN reset), the server answers the locked phone with "signed out". The lock screen treated that answer as a correct PIN: any four digits opened the app and showed every board, note and meeting.

**Steps to reproduce**

1. Sign in on phone A and phone B, turn on the app lock on A and lock it.
2. On B open Settings › Account › Devices and sign A out.
3. On A type any PIN, for example 0000.

**Expected.** A stays locked. Only the right PIN, or signing in again as the same account, opens it; the browser removes the data, as AC-10.6 says.

**Actual.** A opens with 0000 and shows all the data that stayed on the phone.

**Impact.** The app lock is the protection for a lost or shared phone. Signing a lost phone out from another device is exactly what the owner would do, and it removed the lock instead.

**What was changed.** A phone signed out by the server while locked stays locked to that account, even after a restart. The lock screen then offers only "Sign in again" with the same email, or "Remove the data from this device". Data on the device, unsynced changes included, is kept.

Where: `src/lock.js · src/account.js · src/ui/lockscreen.js · src/ui/account.js`

#### BUG-21 · "Forgot your PIN?" accepts any email and gives the data to that account

High · Fixed · App lock › Forgot your PIN? · C-55

**Observation.** The lock screen's "Forgot your PIN?" opened the general sign-in, where any email can be typed. Signing in to a different account replaced the account on the phone, removed the lock, and the next sync uploaded the owner's boards and notes to the other account.

**Steps to reproduce**

1. Lock the app on a phone signed in as ana@example.com.
2. Tap "Forgot your PIN?" and sign in with an email code for ben@example.com.
3. Wait for the next sync and open the app as Ben on another device.

**Expected.** The reset only works for the account already on the phone; its email is fixed.

**Actual.** The app unlocks for Ben, and Ana's data appears in Ben's account.

**Impact.** Anyone holding the phone could unlock it with their own email and copy everything to their own account.

**What was changed.** From the lock screen the email is fixed to the locked account, and while locked the app refuses any other email, or a different account with the same email, before contacting the server.

Where: `src/account.js · src/lock.js · src/ui/signin.js · src/ui/lockscreen.js`

#### BUG-22 · Signing back in with Merge overwrites newer edits from other devices and people

High · Fixed · Sync › Sign in again · C-48

**Observation.** After signing out and in again with Merge, the phone started from an empty record of what the server had, so it stamped every card on the phone as changed now. Each one then won over the server's copy, including newer edits made on other devices and by other people on shared boards.

**Steps to reproduce**

1. Sign in on phones A and B. On A sign out and keep the data.
2. On B rename a card to "Call the dentist at 9", and let a member tick a card on a shared board.
3. On A sign in again and choose Merge.

**Expected.** The newer rename and the member's tick are kept; A only sends what the account lacks or what really changed on A.

**Actual.** Both are undone everywhere by A's older copies.

**Impact.** Silent loss of other people's work on shared boards, and of the user's own edits on other devices.

**What was changed.** Merge now downloads everything first and starts from the account's copies. On a conflict, a record the account did not change since keeps the device's version, and one the device did not change keeps the account's; when both changed, tasks, notes and meetings keep the later edit and boards and settings are combined. "Keep a copy" sets aside what the device last synced, as architecture §29 intended.

Where: `src/sync.js · src/ui/account.js`

#### BUG-23 · An edit made while a sync is on its way is undone and never sent

High · Fixed · Sync › Timing · C-47

**Observation.** While a sync request was out, the answer brought back this device's own records as the server had them a moment before. The app wrote them over the records, so an edit typed during those seconds disappeared, and since the record then matched the server, it was never sent either.

**Steps to reproduce**

1. Signed in, rename a card and let the sync start.
2. Before it finishes (a slow connection makes it easy), rename the same card again.
3. Wait for the sync to end and reopen the card.

**Expected.** The second name stays and is sent with the next sync.

**Actual.** The first name comes back, and the second is gone on every device.

**Impact.** Edits vanish at random on slow connections, which is when people notice and stop trusting sync.

**What was changed.** A record edited while a request is out is not overwritten by the answer; the device's version goes in the next request, so every device ends with the same copy, even after a change made and undone meanwhile.

Where: `src/sync.js applyInbound`

#### BUG-24 · Two devices syncing at the same moment: one can miss the other's change for good

High · Fixed · Sync › Server · C-47

**Observation.** The server gave each device a bookmark ("you have everything up to here") read after it had collected the changes. A change saved by another device between those two steps fell behind the bookmark and was never sent to this device.

**Steps to reproduce**

1. Two devices push changes at the same moment (the test runs both requests together).
2. Each device pulls.
3. Compare both devices with the server.

**Expected.** Both devices end with both changes.

**Actual.** One device never receives the other's change, now or later.

**Impact.** Devices drift apart quietly; nothing tells the user that a card differs between phone and computer.

**What was changed.** The server's bookmark is now the highest change it actually returned, not a counter read afterwards.

Where: `proxy/src/sync.js pull`

#### BUG-25 · If the first download on a new device fails once, the sample boards are uploaded over the account

High · Fixed · Sync › New device · C-49

**Observation.** On a new device the app installed its sync record before the first download. If that download failed (no signal, a timeout), the record stayed, and the next sync treated the sample boards on the new phone as edits to upload. Boards of the same name in the account were overwritten by the samples.

**Steps to reproduce**

1. Sign in on a new phone with no connection during the first download.
2. Reconnect and let the next sync run.
3. Open the account on the first device.

**Expected.** The next sync downloads the account first and leaves it as it was.

**Actual.** Renamed boards and lanes come back as the samples ("Work", "Personal") on every device.

**Impact.** A failed first sign-in on a new phone damages the account on every other device.

**What was changed.** The first sync is put in place only after its downloads succeed; after a failure the next try starts over instead of uploading the samples.

Where: `src/sync.js`

#### BUG-26 · Another device's 30-day clean-up deletes for good an item restored elsewhere

High · Fixed · Deleted › 30-day clean-up · C-50

**Observation.** Each device empties items that have been in Deleted for 30 days when it starts, before its first sync. A device that had been off for a while still saw an old deleted note, removed it, and sent the removal to the server, which always accepts it, even though the note had been restored on another device in the meantime.

**Steps to reproduce**

1. Delete a note on phone A and wait 30 days (the test moves the clock).
2. Restore it on phone B.
3. Open the app on A.

**Expected.** A learns the note was restored and keeps it.

**Actual.** The note is deleted for good on every device.

**Impact.** Restoring something from Deleted is a deliberate rescue; losing it afterwards is the worst kind of data loss.

**What was changed.** Signed in, the 30-day clean-up runs only after a successful sync, and only removes what the account still holds as deleted and unchanged. Signed out, nothing changes.

Where: `src/sync.js · src/store.js purgeDeleted · app.js · src/ui/folders.js`

#### BUG-27 · One unusual character code in a description stops the app from opening

High · Fixed · Text › Descriptions and notes · C-20

**Observation.** A description or note containing a character reference above the last Unicode code point, such as "&#x110000;", passes the text cleaner and is saved. Drawing it throws an error, so the board stops drawing at once, and after a restart the app stays on its opening screen. It can arrive from a member of a shared board or from a restored backup.

**Steps to reproduce**

1. Give a task the description "Ask about &#x110000; later" (a shared-board member, a crafted backup, or a paste).
2. Look at the board, then close and reopen the app.

**Expected.** The odd character shows as a replacement mark and everything else works.

**Actual.** The board stops drawing ("Invalid code point 1114112"), and after reopening the app never gets past the opening screen.

**Impact.** Anyone on a shared board, or one bad backup, can make the app unusable for everyone with that board, with no way out but clearing the data.

**What was changed.** A character reference that names no character (above U+10FFFF, a surrogate half, or zero) now reads as the replacement mark �. The text cleaner rewrites it as it arrives, so shared cards and restored backups are cleaned too, and text saved before the fix also draws.

Where: `src/richtext.js decode, sanitize`

*Fig. 27a: Reopening the app after the description was saved, before the fix — The opening screen never fades: the first screen throws while drawing.* (picture in the HTML version)

*Fig. 27b: Reopening the app with the same description, after the fix — The board draws; the odd character is shown as a replacement mark.* (picture in the HTML version)

#### BUG-28 · Leaving a shared board that is the only open board breaks the board screen

High · Fixed · Shared boards › Leave · C-52

**Observation.** When the shared board was the only board not archived or deleted, leaving it (or being removed by the owner) left the app with no current board. The code picked "the first open board", found none, and threw; every later sync threw at the same place.

**Steps to reproduce**

1. Archive all your own boards, so only a board shared with you is open.
2. Leave it, or let the owner remove you.
3. Open the board screen and wait for a sync.

**Expected.** The app brings back a board (or makes an empty one) and carries on.

**Actual.** The board screen does not draw and sync stops working.

**Impact.** Rare, but it leaves the user stuck with an app that neither shows nor syncs anything.

**What was changed.** When the shared board that leaves was the only open one, a new empty board is made.

Where: `src/store.js removeSharedBoard`

#### BUG-29 · Archiving or deleting a meeting while it is transcribed throws away the paid transcript

High · Fixed · Meetings › Transcribe · C-26

**Observation.** The transcript is stored when it arrives, but only for a meeting that is still active. If the user archived or deleted the meeting while it was being transcribed, the arriving transcript was dropped, after the audio minutes had already been charged.

**Steps to reproduce**

1. Record a meeting and tap Transcribe.
2. While it says "Transcribing…", archive the meeting.
3. When the job ends, open the meeting from Archived.

**Expected.** The transcript is in the archived meeting.

**Actual.** No transcript, and the minutes are used up.

**Impact.** The user pays for nothing, and the only fix is to transcribe again and pay twice.

**What was changed.** A transcript that arrives after the meeting was archived or deleted is stored on it and is there after Restore. The "delete the recording?" question only shows for an open meeting.

Where: `src/store.js setTranscript · src/ai.js`

#### BUG-30 · A transcription waited on for more than 2 hours is marked "interrupted" although it is done

High · Fixed · Meetings › Transcribe · C-26

**Observation.** The app gave up on a transcription job after 2 hours and marked it interrupted, while the server keeps jobs for 24 hours and had already charged for it. A long recording or a phone left closed overnight lost a finished, paid transcript.

**Steps to reproduce**

1. Start a transcription and close the app.
2. Open it again after more than 2 hours (the test moves the clock).

**Expected.** The app asks the server and shows the finished transcript.

**Actual.** "Transcription was interrupted", and the transcript is never fetched.

**Impact.** Paid work is thrown away for the users with the longest meetings.

**What was changed.** The app waits up to 24 hours, like the server. A job the server knows is always asked about, however old; if the server no longer has it, the app says "This transcription expired on the server. Try again." A job the server reports as failed ends at once.

Where: `src/ai.js JOB_TTL_MS, resumeJobs, poll loop`

#### BUG-31 · "Record again" wipes the old recording before the new one is kept

High · Fixed · Meetings › Record again · C-24

**Observation.** Record again reused the meeting's storage slot, so the old audio was erased the moment the new take began. If the new take was empty, or the app closed during it, the meeting kept its old transcript with no audio, or with audio of something else.

**Steps to reproduce**

1. Record and transcribe a meeting.
2. Tap Record again, then stop at once without speaking (or close the app while recording).
3. Play the recording.

**Expected.** The old recording stays until a new one is saved.

**Actual.** The old recording is gone; the transcript no longer matches what plays.

**Impact.** The original recording of a meeting cannot be recovered.

**What was changed.** Each take is recorded under its own key. The old audio is removed only once the new take is saved, so an empty or interrupted take leaves the old recording in place. A take cut off by a crash is kept as a meeting of its own ("… · recovered take").

Where: `src/media.js keyFor · src/ui/recorder.js`

#### BUG-32 · The "out of space, changes are not saved" warning is cut to one line

High · Fixed · Storage › Out of space · C-38

**Observation.** When the phone has no room left for the app's data, every change after that is lost. The only warning came as a one-line message at the bottom that showed about 38% of the sentence, and only once.

**Steps to reproduce**

1. Fill the app's storage (about 5 MB in a browser).
2. Tick a task.
3. Read the message at the bottom of a 375 px screen.

**Expected.** A dialog with the whole sentence, as decision 42 says for refusals.

**Actual.** "Stack'd has run out of space on this device…" (307 of 798 px visible) for 12 seconds, then nothing.

**Impact.** The user keeps working without knowing that nothing is being saved, and loses it all at the next restart.

**What was changed.** The warning is a dialog, "Changes are not saved", with the whole sentence. The dialog itself takes the focus, so typing does not dismiss it, and it comes back at most every 5 minutes. Messages at the bottom can now wrap to three lines.

Where: `src/store.js setSaveFailed · app.js · styles/components.css`

*Fig. 32a: Ticking a task with storage full, before the fix — The warning is cut after "on this device"; the part saying changes are not saved is hidden.* (picture in the HTML version)

*Fig. 32b: Ticking a task with storage full, after the fix — The whole sentence, in a dialog.* (picture in the HTML version)

#### BUG-33 · Re-importing a JSON or XML export that leaves out empty fields duplicates every card

Medium · Fixed · Import › Imported before · C-41

**Observation.** The guide recognises cards it imported before by a key that included the list of all columns in the file. JSON and XML exports often leave out empty fields, so the columns differ from one export to the next, and every card looked new.

**Steps to reproduce**

1. Import a JSON export where some cards have no due date (the field is missing, not empty).
2. Import a newer export of the same board, where one more card has a due date.

**Expected.** Cards already imported are skipped (decision 17); only new ones are added.

**Actual.** Every card is imported a second time.

**Impact.** People who move data across regularly end up with doubled boards and have to clean them by hand.

**What was changed.** A link long enough to be unique (12 characters or more) is now recognised by its column's name alone, so the varying columns of JSON and XML exports no longer matter. Short numbers such as 1, 2, 3 still belong to their kind of file, as §06.1 says. Cards imported before the fix are still recognised. An export with ids shorter than 12 characters whose columns change still comes in again; Review shows the count first.

Where: `src/importer.js importKey · src/ui/importguide.js`

#### BUG-34 · An XML list written as <task name="…" due="…"/> is refused

Medium · Fixed · Import › XML · C-40

**Observation.** When every element has a name attribute, the reader took the file for a list of name and value pairs and ignored the other attributes, so a common way of writing tasks in XML was refused as "no list of items".

**Steps to reproduce**

1. Import ….

**Expected.** Each  becomes a card with its name, due date and list.

**Actual.** "There is no list of items in this file."

**Impact.** A whole family of exports from other tools cannot be imported at all.

**What was changed.** An element with a name and other attributes but no text is a record, so <task name="…" due="…"/> imports as a list; so does <task name="…">text</task>. Name and value pairs (<field name="title">A</field>, <property name="x" value="y"/>) are read as before.

Where: `src/formats/xml.js`

#### BUG-35 · Deleting or renaming my priority or label rewrites cards on boards shared with me

Medium · Fixed · Shared boards › Priorities and labels · C-53

**Observation.** Priorities and labels are personal settings, but deleting or renaming one also changed the cards on shared boards and sent those changes to every member.

**Steps to reproduce**

1. Join a board shared by someone else whose cards use the priority "Later".
2. In Settings delete your own priority "Later".
3. Look at the card on another member's phone.

**Expected.** Cards on shared boards are left alone (AC-12.10) and are not counted in the delete dialog.

**Actual.** The card loses its priority for every member.

**Impact.** One person tidying their settings changes other people's boards.

**What was changed.** Deleting a priority, or renaming or deleting a label, no longer touches cards on boards shared with me, and those cards are left out of the counts. Settings lists only my own labels.

Where: `src/store.js deletePriority, renameLabel, deleteLabel`

#### BUG-36 · With the keyboard, a tag on a note row opens the note instead of filtering

Medium · Fixed · Notes › List · C-21

**Observation.** Enter or Space anywhere inside a note row opened the note, so a tag chip pressed with the keyboard never filtered by its tag (AC-03.6). The rows were also announced as buttons in a list that had no list items.

**Steps to reproduce**

1. On a computer, Tab to a tag chip on a note row.
2. Press Enter.

**Expected.** The list filters by that tag.

**Actual.** The note opens.

**Impact.** Keyboard and screen-reader users cannot filter notes by tag.

**What was changed.** Each note row is a list item with its own buttons: the title opens the note, the tags filter, and the grip moves the note. Enter on a tag filters.

Where: `src/ui/notes.js · styles/screens.css`

#### BUG-37 · Ticking a checklist item or opening Aa sends keyboard focus to the top

Medium · Fixed · Notes › Editor · C-19

**Observation.** Ticking a checklist item, removing a tag or opening the formatting row redrew the note and put focus nowhere, so the next Tab started again from the top of the page.

**Steps to reproduce**

1. Open a note with a checklist and Tab to its first item.
2. Press Space, then Tab.

**Expected.** Focus stays on the item (now in its new place) and Tab moves to the next one.

**Actual.** Focus jumps to the start of the page.

**Impact.** Working through a checklist with the keyboard or VoiceOver means finding your place again after every tick.

**What was changed.** After a tick, focus returns to the ticked item in its new place; after removing a tag, to the next tag (or the Tags button); and Aa no longer redraws the note.

Where: `src/ui/noteeditor.js · src/ui/tagpicker.js`

#### BUG-38 · Searching "#work", the way tags are shown, finds nothing

Medium · Fixed · Search · C-17

**Observation.** Tags are shown with a "#" but stored without it, and search compared the typed text as it was, so "#work" matched nothing while "work" matched.

**Steps to reproduce**

1. Give two notes the tag work.
2. Open Notes, tap Search and type #work.

**Expected.** Both notes are found.

**Actual.** "No notes match "#work"." Typing work finds them.

**Impact.** People type what they see; the search looks broken.

**What was changed.** A leading "#" is removed from each search word, so "#work" finds what is tagged work.

Where: `src/search.js`

*Fig. 38a: Notes searched for #work, before the fix — Two notes carry #work, yet none match.* (picture in the HTML version)

*Fig. 38b: Notes searched for #work, after the fix — Both notes tagged work are found.* (picture in the HTML version)

#### BUG-39 · Manual note order: a note can't go after a row or last, or be moved without dragging

Medium · Fixed · Notes › Manual order · C-21

**Observation.** In manual order a dropped note always landed above the row under the finger, so dragging A onto B changed nothing and no note could be put last. Dragging was the only way, and the handle was hidden from assistive technology.

**Steps to reproduce**

1. Set Notes › Sort to Manual.
2. Drag the first note onto the second, then try to drag a note below the last one.

**Expected.** The note lands after a row when moved down, and can go last; Move up / Move down also work.

**Actual.** Nothing changes, and there is no other way to move a note.

**Impact.** Manual order, a feature people choose on purpose, half works and not at all without a mouse or finger.

**What was changed.** A note dropped on a row below goes after it, so it can go last; dropped on a row above, before it. The grip opens Move up / Move down, and Alt+↑ / Alt+↓ moves a focused note.

Where: `src/ui/notes.js dropNote, stepNote · styles/screens.css`

#### BUG-40 · Dragging one card renumbers every card, overwriting a teammate's newer change

Medium · Fixed · Shared boards › Reorder · C-53

**Observation.** Moving one card gave every card on the board a new position number. All of them were then sent as changed, so a teammate who had just ticked another card lost the tick.

**Steps to reproduce**

1. On a shared board, member B ticks card X.
2. Before syncing, member A drags card Y to the top.
3. Both sync.

**Expected.** Only Y's position is sent; X stays ticked.

**Actual.** X is unticked again on every device.

**Impact.** Busy shared boards lose changes in a way nobody can explain.

**What was changed.** Dragging changes only the moved card's position, a value between its neighbours; the board is renumbered only when there is no room.

Where: `src/store.js reorderTask`

#### BUG-41 · Monthly repeats on the 29th–31st made before 1.7.0 still drift to the 28th

Medium · Fixed · Tasks › Repeats · C-11

**Observation.** 1.7.0 remembers the day a monthly repeat belongs to, so 31 January goes to 28 February and back to 31 March. Repeats made earlier, older backups and older devices have no such day, and they still drifted to the 28th for good.

**Steps to reproduce**

1. Restore a backup from 1.6 with a task due 31 January repeating monthly.
2. Complete it twice.

**Expected.** 28 February, then 31 March.

**Actual.** 28 February, then 28 March, and the 28th from then on.

**Impact.** Monthly bills and rent reminders slowly move to the wrong day for existing users.

**What was changed.** A repeat with no remembered day takes it from its due date (31 January keeps the 31st) and keeps it from then on.

Where: `src/store.js rollForward`

#### BUG-42 · Lanes, and tasks in manual order, can only be moved by dragging

Medium · Fixed · Kanban › Lanes · C-03

**Observation.** A lane's hold bar offered only Remove lane; the code for moving lanes existed but was never offered. Tasks in manual order had no keyboard way to move either, although boards do.

**Steps to reproduce**

1. On a computer, Tab to a lane name on Kanban.
2. Look for a way to move it left without the mouse.

**Expected.** Move left / Move right on the lane and Alt+arrows, as board rows have.

**Actual.** No way without dragging.

**Impact.** Keyboard and switch users cannot arrange their own board.

**What was changed.** The lane hold bar has Move left and Move right, Alt+← / Alt+→ moves a focused lane, and Alt+↑ / Alt+↓ moves a task in manual order, in lists, the desktop table and Kanban cards.

Where: `src/ui/board.js`

#### BUG-43 · "Delete for everyone" on one owner device deletes the 30-day copy for good via the other

Medium · Fixed · Shared boards › Delete for everyone · C-50

**Observation.** Deleting a shared board for everyone keeps the owner's copy in Deleted for 30 days. The owner's second device received that personal copy and then the "board gone" notice, and the notice removed the copy, which was then sent as deleted for good.

**Steps to reproduce**

1. Own a shared board on two devices.
2. On one, delete it for everyone.
3. Let the other device sync, then look in Deleted on both.

**Expected.** The board stays in Deleted for 30 days on both devices.

**Actual.** It is gone for good on both.

**Impact.** The safety net promised in the delete dialog does not hold for owners with two devices.

**What was changed.** A shared board that is gone is removed only if it is still shared on this device, so the owner's 30-day copy in Deleted survives on their other device.

Where: `src/sync.js spaceGone`

#### BUG-44 · Cards whose board arrives later in a sync land on the first board

Medium · Fixed · Sync › Large accounts · C-49

**Observation.** A sync arrives in pages of 500 changes. Cards that came before their board was on the device were moved to the first board, and once edited there they stayed there.

**Steps to reproduce**

1. An account with more than 500 recent changes, including a new board and its cards.
2. Sign in on a new device and wait for the sync.

**Expected.** The cards wait for their board and appear on it.

**Actual.** They appear on the first board, and stay there once touched.

**Impact.** Heavy users signing in on a new device find their boards scrambled.

**What was changed.** A card whose board has not arrived yet waits for it; cards from the server are never moved to another board.

Where: `src/sync.js`

#### BUG-45 · Delete account can't be done when the PIN is locked or forgotten

Medium · Fixed · Account › Delete · C-56

**Observation.** Delete account asked only for the app PIN. With the PIN locked after wrong tries, or forgotten, there was no other way, although the server already accepts an email code for it.

**Steps to reproduce**

1. Turn on the app lock and enter wrong PINs until it locks.
2. Open Settings › Account › Delete account.

**Expected.** An email code can be used instead of the PIN.

**Actual.** The PIN is the only route, and it is locked.

**Impact.** The store rules require that people can delete their account from the app; this blocked it.

**What was changed.** The delete sheet checks the PIN before asking to type DELETE and offers "Forgot your PIN? Use an email code"; a locked PIN switches to the email-code route. Both routes were run on screen against a stand-in server, which received the deletion with the code's ticket.

Where: `src/ui/account.js`

*Fig. 45a: Delete account with the PIN locked, after the fix — An email code takes the place of the PIN.* (picture in the HTML version)

#### BUG-46 · The tester plan is reset to Free at every launch

Medium · Fixed · Plans › Tester · C-30

**Observation.** The list of known plans did not include tester, so at every launch and sync a saved tester plan became Free. Transcribe and Summarise were locked again until Settings › Refresh, and the locked button never asked the server.

**Steps to reproduce**

1. Get the tester plan (Settings › Refresh on a tester account).
2. Close and reopen the app.
3. Open a meeting.

**Expected.** Tester stays, with its daily allowance.

**Actual.** Summarise and Transcribe show the Plus price as if on Free.

**Impact.** Testers, the people checking the AI steps before release, are locked out at every start.

**What was changed.** The tester plan is kept between launches. A locked Transcribe or Summarise asks the server first when the Free answer is more than 10 minutes old.

Where: `src/store.js PLAN_TIERS · src/ui/paywall.js · src/ui/minutesview.js · src/ui/recorder.js`

#### BUG-47 · Changing the transcript while Summarise runs gives minutes for the old text

Medium · Fixed · Meetings › Summarise · C-27

**Observation.** The summary was applied to whatever transcript the meeting had when it arrived, and stamped as matching it. An edit made during the wait was neither summarised nor flagged.

**Steps to reproduce**

1. Tap Summarise on a meeting.
2. While it runs, rename a speaker or edit a line.
3. Read the minutes when they arrive.

**Expected.** The minutes show "Transcript edited since", or are dropped if the transcript was replaced.

**Actual.** Minutes for the old text, shown as up to date.

**Impact.** Minutes that disagree with the transcript look like a quality problem of the AI.

**What was changed.** The minutes are stamped with the transcript version that was sent, so a transcript edited or replaced meanwhile shows "Transcript edited since". The minutes are kept either way, since the summary is paid for.

Where: `src/ai.js · src/store.js setMinutes`

#### BUG-48 · Cancelling at "Uploading 100 %", or a slow summary, can still use up allowance

Medium · Fixed · Meetings › Cancel and limits · C-29

**Observation.** The server took the allowance before calling the AI service and gave it back only if the call failed while the request was still open. A cancel at the last moment, or the app giving up after 150 s while the server retried for up to 330 s, left the allowance taken.

**Steps to reproduce**

1. Tap Transcribe and cancel when the bar reaches 100 %.
2. Or Summarise a very long transcript on a slow day.
3. Open Settings › Plan.

**Expected.** Nothing is taken for work the user did not receive.

**Actual.** A transcription or summary is counted as used.

**Impact.** Paying users lose allowance they paid for.

**What was changed.** The server takes allowance only once the AI service has accepted the work, and refuses a used-up allowance before calling it. A summary, retries included, now has a 120-second limit, under the app's 150 seconds.

Where: `proxy/src/index.js · proxy/src/summarise.js DEADLINE_MS`

#### BUG-49 · If Regenerate finishes while an action card is being added, the task is lost

Medium · Fixed · Meetings › Action cards · C-28

**Observation.** Regenerate gave every proposed action a new identity. If it finished while the "Add to a board" sheet was open, Save looked for the old action, found none, and did nothing.

**Steps to reproduce**

1. Tap Regenerate on the minutes.
2. At once open "Add to a board" on an action and fill it in.
3. Tap Save after the new minutes arrive.

**Expected.** The task is created.

**Actual.** The sheet closes and no task exists.

**Impact.** A task the user typed in is silently lost.

**What was changed.** Regenerate keeps the identity of an action with the same title. If the action is gone, Save still creates the task.

Where: `src/store.js setMinutes, addActionToBoard · src/ui/actioncards.js`

#### BUG-50 · Delete recording is allowed while a transcription runs

Medium · Fixed · Meetings › Recording · C-24

**Observation.** Record again was blocked during "Transcribing…", but Delete recording was not. After deleting, the meeting counted as empty, so Back could drop it together with the transcript still on its way.

**Steps to reproduce**

1. Tap Transcribe.
2. Open the recording menu and tap Delete recording.
3. Tap Back.

**Expected.** Delete recording waits until the transcription ends.

**Actual.** The meeting is dropped and its paid transcript with it.

**Impact.** Paid work lost through an ordinary menu choice.

**What was changed.** Delete recording waits until the transcription ends ("Wait for the transcription to finish"), and a meeting with a job running is never counted as empty.

Where: `src/ui/recorder.js · src/store.js meetingIsEmpty`

#### BUG-51 · Notes, Meetings, Archive & Bin and Settings can't be reached with the keyboard

Medium · Fixed · Navigation › Menu and sidebar · C-05

**Observation.** In the main menu and the desktop sidebar these rows were plain blocks with a click handler: not in the Tab order and not announced as buttons. Only the boards and New board could be reached.

**Steps to reproduce**

1. On a computer at 900 px or wider, press Tab through the sidebar.

**Expected.** Every row can be focused and opened with Enter.

**Actual.** Tab skips Notes, Meetings, Archived, Deleted and Settings.

**Impact.** A keyboard user cannot open Settings at all.

**What was changed.** Notes, Meetings, Archived, Deleted and Settings are buttons in the menu and the sidebar, reachable with Tab and opened with Enter or Space.

Where: `src/ui/shell.js`

#### BUG-52 · "I have an account" on the welcome screen does the same as "Get started"

Medium · Fixed · First run · C-01

**Observation.** Both buttons only marked the welcome as seen and opened the sample board. The second button dates from before accounts existed.

**Steps to reproduce**

1. Fresh install.
2. Tap "I have an account".

**Expected.** The sign-in sheet opens at the email step.

**Actual.** The sample board opens, and sign-in has to be found in Settings.

**Impact.** Returning users on a new phone see sample data instead of their own and may start working in it.

**What was changed.** "I have an account" opens the sign-in at the email step, and is not shown where accounts are not available.

Where: `src/ui/shell.js`

#### BUG-53 · Permission help on the iPhone says "Stack'd", which is now Finance's name

Medium · Fixed · Wording › Permissions · C-37

**Observation.** Since decision 96 the app is called Minimalist under its icon and in iPhone Settings, and "Stack'd" is Stack'd Finance. The messages for a refused microphone, refused notifications, voice adding and the age approval still sent people to "Stack'd".

**Steps to reproduce**

1. In the iPhone app refuse the microphone, then tap Record.

**Expected.** "Allow the microphone for Minimalist in the phone's Settings."

**Actual.** "…for Stack'd…", and Stack'd in Settings is the other app.

**Impact.** People change the wrong app's permission and the feature still does not work.

**What was changed.** One shared name, "Minimalist" in the iPhone app and "Stack'd" on the web, is used in the microphone, notification, voice, age approval and Face ID texts. The plans sheet on the web says "Subscribe in the Minimalist app on iPhone".

Where: `src/legal.js appName · src/speech.js · src/ui/schedule.js · src/ui/approval.js · src/ui/recorder.js · src/lock.js · src/ui/paywall.js`

#### BUG-54 · Delete forever and Empty Deleted open with the destructive button focused

Medium · Fixed · Dialogs › Confirmations · C-61

**Observation.** Every confirmation focused its confirm button, even the destructive ones. One key press, or an Enter still held from the button that opened it, deleted for good. Decision 40 says Cancel takes the focus.

**Steps to reproduce**

1. On a computer open Deleted and press Enter on Empty Deleted.
2. Look at which button has the focus ring.

**Expected.** Cancel is focused.

**Actual.** "Empty Deleted" is focused.

**Impact.** Permanent deletion one key press away.

**What was changed.** A destructive confirmation opens with Cancel focused.

Where: `src/ui/primitives.js confirmFocusTarget`

*Fig. 54a: Empty Deleted opened with the keyboard, before the fix — The focus ring is on the destructive button.* (picture in the HTML version)

*Fig. 54b: Empty Deleted opened with the keyboard, after the fix — Cancel has the focus.* (picture in the HTML version)

#### BUG-55 · Menus and sheets don't hold focus or hide the page behind them

Medium · Fixed · Dialogs › Focus · C-61

**Observation.** The shared code for menus, sheets and dialogs did not keep Tab inside, did not hide the page behind from screen readers and did not give focus back on closing. From the "+" menu, six Tabs reached the Search button behind the blur.

**Steps to reproduce**

1. At phone width tap "+".
2. Press Tab six times, then Escape.

**Expected.** Focus stays in the menu; after Escape it returns to "+".

**Actual.** Focus goes to Search behind the menu; after Escape, to the top of the page.

**Impact.** VoiceOver users wander into a blurred page they cannot see.

**What was changed.** Menus, sheets and dialogs mark themselves as modal, keep Tab inside, hide the page behind from screen readers while open, and give focus back to what opened them once the key that closed them is over. Desktop pop-up menus take the focus too.

Where: `src/ui/primitives.js makeModal, overlay · src/ui/addsheet.js · app.js`

#### BUG-56 · Every change in Settings sends keyboard focus back to the top

Medium · Fixed · Settings › Keyboard · C-35

**Observation.** Settings redraws the whole screen after a change, and only one kind of field got its focus back. Choosing a theme or renaming a priority left focus on the page itself.

**Steps to reproduce**

1. With the keyboard, Tab to Theme › Dark and press Enter.
2. Press Tab.

**Expected.** Focus stays on Dark, and Tab goes on to the next control.

**Actual.** Focus restarts from the sidebar.

**Impact.** Settings is tiring to use with a keyboard or screen reader.

**What was changed.** Before a redraw the app remembers the control that had focus, and where its caret was, and puts both back; a renamed priority or label keeps the focus after Enter or Tab.

Where: `app.js render · src/ui/primitives.js`

#### BUG-57 · The Privacy Policy misses voice adding and the age check, and its links are faint

Medium · Fixed · Legal pages · C-36

**Observation.** privacy.html said the microphone is used "only while you are recording", which stopped being true with the Voice test and Add by voice, and said nothing about the age range the store shares. The links on all three legal pages were 3.9 : 1 against the background.

**Steps to reproduce**

1. Open privacy.html and read Recording and Age.

**Expected.** Voice adding (on the device, nothing kept) and the age range (kept on the phone) are described; links reach 4.5 : 1.

**Actual.** Neither is mentioned; links are 3.9 : 1.

**Impact.** Apple reviews the policy against what the app does; a gap can hold up the release.

**What was changed.** The Privacy Policy describes adding by voice (on the device, nothing kept) and the App Store age range (kept on the phone), and the Terms mention the age range; both have a new effective date (24 December 2026). Links are darker red on the light page (5.4 : 1).

Where: `privacy.html · terms.html · account-deletion.html · src/legal.js · proxy/wrangler.dev.toml`

#### BUG-58 · A 12 MB CSV of millions of short rows takes about 1 GB of memory before it is refused

Low · Fixed · Import › Large files · C-43

**Observation.** The CSV reader built every row before the 5,000-row limit was checked. A file of about 3 million one-character rows grew the app to about 1 GB before the refusal.

**Steps to reproduce**

1. Import a 12 MB CSV with about 3 million short rows.

**Expected.** The refusal comes quickly, with the number of rows.

**Actual.** About 1 GB of memory first; on a phone the app may be closed by the system.

**Impact.** Rare, but a phone can crash on an ordinary-sized file.

**What was changed.** Past 5,001 rows the CSV reader only counts, so the refusal still gives the number of rows. The 12 MB file now takes 82 MB instead of about 1 GB.

Where: `src/formats/csv.js · src/importer.js`

#### BUG-59 · A restore refused for lack of room still replaces Remembered imports

Low · Fixed · Backup › Restore · C-45

**Observation.** A refused restore put everything back except the remembered import layouts, which stayed replaced and were saved by the next change.

**Steps to reproduce**

1. Fill storage almost to the limit.
2. Restore a large backup and see it refused.
3. Open Settings › Remembered imports.

**Expected.** Nothing has changed.

**Actual.** The backup's remembered imports have replaced the device's.

**Impact.** Small, but "nothing changed" should mean nothing.

**What was changed.** The rollback of a refused restore now includes Remembered imports.

Where: `src/store.js replaceRecords`

#### BUG-60 · A task's only label containing a comma comes back as two labels

Low · Fixed · Export › Labels · C-44

**Observation.** A single label is written as it is; reading the file back splits labels at commas, so "Q3, review" returned as "Q3" and "review" after export and import.

**Steps to reproduce**

1. Give a task the single label "Q3, review".
2. Export to CSV and import the file.

**Expected.** One label, "Q3, review".

**Actual.** Two labels.

**Impact.** The app cannot read its own export back unchanged.

**What was changed.** CSV and Excel write a lone label containing a comma or semicolon in quotes, and the importer reads a quoted cell as one label. Columns that JSON and XML write as lists are split only at line breaks.

Where: `src/exporter.js · src/importer.js parseLabels`

#### BUG-61 · Undo of an import keeps the answers it taught the guide

Low · Fixed · Import › Undo · C-42

**Observation.** The guide remembered the layout before the Undo message appeared, and Undo left it in place.

**Steps to reproduce**

1. Import a file, mapping a column by hand.
2. Tap Undo.
3. Import the same file again.

**Expected.** The guide asks again, as before the first import.

**Actual.** It reuses the answers from the undone import.

**Impact.** A mistake made in the guide survives the Undo.

**What was changed.** Undo puts the remembered layout back as it was before the import, or removes it if the import created it.

Where: `src/store.js rememberImport, undoImport · src/ui/importguide.js`

#### BUG-62 · Cards on a deleted or archived board still count as "imported before"

Low · Fixed · Import › Imported before · C-41

**Observation.** Cards keep their status when their board is archived or deleted, so the guide skipped them as already imported.

**Steps to reproduce**

1. Import a file into a new board, then delete that board.
2. Import the same file again.

**Expected.** The cards are imported.

**Actual.** "Already imported", and nothing is added.

**Impact.** Starting over after a bad import does not work.

**What was changed.** Only cards on live boards count as imported before.

Where: `src/ui/importguide.js`

#### BUG-63 · A new label in a remembered layout never brings back the Labels step

Low · Fixed · Import › Remembered imports · C-42

**Observation.** Only labels the user changed were remembered, so the guide could not tell a new label from one seen and kept, and skipped the step.

**Steps to reproduce**

1. Import a file and keep its labels.
2. Import a newer file of the same layout with a new label.

**Expected.** The Labels step returns for the new label, as it does for new lists (§06.4).

**Actual.** It is skipped and the new label is imported as it is.

**Impact.** Unwanted labels creep in unnoticed.

**What was changed.** Every label seen is remembered, kept ones included, and a label the layout has not seen brings the Labels step back.

Where: `src/ui/importguide.js`

#### BUG-64 · "Import anyway" is remembered and becomes the default

Low · Fixed · Import › Repeats · C-42

**Observation.** Choosing Import anyway for cards imported before was saved with the layout and applied next time.

**Steps to reproduce**

1. Import a file twice, choosing Import anyway the second time.
2. Import it a third time.

**Expected.** Each import starts at Skip.

**Actual.** It starts at Import anyway.

**Impact.** A one-off choice becomes duplicates later.

**What was changed.** "Import anyway" is no longer remembered; every import starts at Skip.

Where: `src/ui/importguide.js`

#### BUG-65 · Importing a remembered file again opens on "A new board" with a name already taken

Low · Fixed · Import › Board step · C-41

**Observation.** The board step always suggested a new board named after the file; when that board existed, Continue only showed "That name is taken".

**Steps to reproduce**

1. Import tasks.csv into a new board "tasks".
2. Import tasks.csv again.

**Expected.** The step starts on "One of my boards" with "tasks" chosen.

**Actual.** "A new board: tasks", and Continue says the name is taken.

**Impact.** An extra, puzzling step on every repeat import.

**What was changed.** When one of my boards has the name the file gives and already holds imported cards, the guide starts on "One of my boards" with that board chosen. A first import still offers a new board named after the file (§06.1).

Where: `src/ui/importguide.js`

#### BUG-66 · On the first import step, the back arrow and the X are both "Close the import"

Low · Fixed · Import › Step 1 · C-39

**Observation.** Two controls in the header carried the same name, so a screen-reader user hears the same thing twice and cannot tell them apart.

**Steps to reproduce**

1. Open Settings › Import and read the header with VoiceOver.

**Expected.** The back arrow says where it goes.

**Actual.** "Close the import", twice.

**Impact.** Minor confusion for screen-reader users.

**What was changed.** On step 1 the back arrow is named "Back to Settings".

Where: `src/ui/importguide.js`

#### BUG-67 · Pasting a table into a note runs the cells together

Low · Fixed · Notes › Paste · C-20

**Observation.** The text cleaner turned table rows into lines but joined cells with nothing between them.

**Steps to reproduce**

1. Copy a two-column table (Milk | 2) from a web page and paste it into a note.

**Expected.** "Milk 2" on each line.

**Actual.** "Milk2".

**Impact.** Pasted lists from spreadsheets and pages need retyping.

**What was changed.** Table cells are separated by a space when pasted, so each row reads "Milk 2".

Where: `src/richtext.js sanitize, toText`

#### BUG-68 · Leaving a note or meeting from the sidebar keeps empty items and the audio playing

Low · Fixed · Notes and Meetings › Leaving · C-18

**Observation.** The tidy-up that runs when Back is pressed (dropping an emptied note or an untouched meeting, blank checklist lines, stopping playback) did not run when the sidebar or menu was used to leave.

**Steps to reproduce**

1. On a computer, empty a note's text.
2. Click Work in the sidebar.
3. Open Notes.

**Expected.** The empty note is gone, as after Back.

**Actual.** An "Untitled" note stays; a meeting left this way keeps playing.

**Impact.** Clutter, and audio with no visible control to stop it.

**What was changed.** The tidy-up runs whenever a note or meeting screen is left, by any route; it never acts on a meeting that is recording.

Where: `src/ui/notedetail.js noteLeft · src/ui/meeting.js meetingLeft · app.js draw`

#### BUG-69 · Restoring a task from an archived board says the board no longer exists

Low · Fixed · Archive › Restore · C-16

**Observation.** Restore treated an archived board like a deleted one: the task was moved to another board, with a message that the board no longer exists.

**Steps to reproduce**

1. Archive a task, then archive its board (Work).
2. In Archived, restore the task.

**Expected.** The task goes back to Work and the message says Work is archived.

**Actual.** "Board no longer exists — restored to Personal · Backlog".

**Impact.** The task ends up on the wrong board with a message that is not true.

**What was changed.** A task restored while its board is archived goes back onto that board. The message says "Restored to Work · Backlog. The board is archived." and offers Restore board.

Where: `src/store.js restoreTask · src/ui/actions.js restoreWithToast`

*Fig. 69a: Restoring a task whose board is archived, before the fix — The message says the board no longer exists and the task went to Personal.* (picture in the HTML version)

*Fig. 69b: Restoring a task whose board is archived, after the fix — The task goes back to Work, and the board can be restored from the message.* (picture in the HTML version)

#### BUG-70 · Label dialogs count notes as tasks, and "#Work" merges without asking

Low · Fixed · Settings › Labels · C-13

**Observation.** The delete dialog counted notes as tasks, the merge text mentioned only tasks, and renaming a label to "#Work" when Work existed merged at once because the check compared the name with its "#".

**Steps to reproduce**

1. Give two tasks and three notes the label home.
2. In Settings tap Delete on home.

**Expected.** "It is removed from 2 tasks and 3 notes."

**Actual.** "It is removed from 5 tasks."

**Impact.** Misleading counts before a change that cannot be undone.

**What was changed.** The dialogs count tasks and notes apart, and a new name is read the way it will be saved ("#Work" is "Work"), so the Merge question is asked, with Enter as with Tab.

Where: `src/ui/settings.js labelUseText · src/store.js labelMergeTarget`

*Fig. 70a: Deleting a label used by 2 tasks and 3 notes, before the fix — The dialog says 5 tasks.* (picture in the HTML version)

*Fig. 70b: Deleting a label used by 2 tasks and 3 notes, after the fix — Tasks and notes are counted apart.* (picture in the HTML version)

#### BUG-71 · Selecting text and then opening Aa loses the selection

Low · Fixed · Notes › Formatting · C-19

**Observation.** Opening the formatting row redrew the editor, so the selection was lost and B was applied at the end instead.

**Steps to reproduce**

1. Select a word in a note.
2. Tap Aa, then B.

**Expected.** The word turns bold.

**Actual.** Nothing is bold; typing continues in bold at the end.

**Impact.** Formatting needs a second try every time.

**What was changed.** Aa shows or hides the formatting row without redrawing the note, and B, I, U and S apply to the selection made before.

Where: `src/ui/noteeditor.js`

#### BUG-72 · A card dropped in another lane lands by age; a row can't be dropped last

Low · Fixed · Kanban › Drag and drop · C-04

**Observation.** A card moved to another lane kept its old position number and appeared in the middle of the lane. In List, a drop always meant "before this row", so nothing could be dropped after the last row.

**Steps to reproduce**

1. Drag a card from Backlog to the end of Doing.
2. In List, drag a row below the last one.

**Expected.** The card lands where it was dropped; the row goes last.

**Actual.** The card appears mid-lane; the row cannot go last.

**Impact.** Drag and drop feels unreliable.

**What was changed.** A card dropped into another lane goes to its end; a task dropped on the lower half of a row lands after it, so it can go last.

Where: `src/store.js moveToLane · src/ui/board.js bindReorder`

#### BUG-73 · Board order does not sync between devices

Low · Fixed · Sync › Board order · C-51

**Observation.** Board order lived only in the order of the list on each device and was never sent.

**Steps to reproduce**

1. On the phone move Shopping to the top.
2. Look at the computer.

**Expected.** Shopping is at the top there too.

**Actual.** The old order.

**Impact.** Small, but visible every day for people with two devices.

**What was changed.** Each board carries a position that syncs; boards are sorted by it, a new board goes last, and a download takes the account's order.

Where: `src/store.js · src/sync.js · src/backup.js cleanBoard`

#### BUG-74 · Backspace does nothing on a list row or a lane

Low · Fixed · Keyboard › Delete · C-62

**Observation.** Only the Delete key was accepted; Mac and iPad keyboards send Backspace for their delete key.

**Steps to reproduce**

1. On a Mac, focus a task row and press the delete key.

**Expected.** The same as Delete: the task goes to Deleted with Undo.

**Actual.** Nothing happens.

**Impact.** Keyboard deletion does not work on Apple keyboards.

**What was changed.** Backspace works like Delete on a focused row or lane.

Where: `src/ui/board.js`

#### BUG-75 · Regenerate brings back actions already added or deleted

Low · Fixed · Meetings › Action cards · C-28

**Observation.** New minutes replaced the action list, so actions already turned into tasks, or dismissed, came back as new suggestions.

**Steps to reproduce**

1. Add one action to a board and dismiss another.
2. Tap Regenerate.

**Expected.** Neither comes back.

**Actual.** Both are offered again, and adding the first makes a duplicate task.

**Impact.** Duplicate tasks and repeated clean-up.

**What was changed.** Regenerate leaves out actions whose title matches one already added or deleted (or the title it was first proposed with), ignoring case and spacing.

Where: `src/store.js setMinutes`

#### BUG-76 · Plan hints and error messages are wrong or technical

Low · Fixed · Plans › Hints and messages · C-30

**Observation.** At zero the hint read "1 of 0 summaries left"; Settings showed audio as "7:50:00 of 8:00:00"; and server texts such as "Origin not allowed." or an AI provider's error reached the user as they were.

**Steps to reproduce**

1. Use up the month's summaries and open a meeting.
2. Open Settings › Plan.

**Expected.** "No summaries left this month"; "7 h 50 min of 8 h"; the app's own wording for errors.

**Actual.** "1 of 0 summaries left"; "7:50:00 of 8:00:00"; raw server text.

**Impact.** Confusing at the moment the user is deciding whether to pay.

**What was changed.** At zero the hints say "No summaries left" or "No audio left"; audio is written as "7 h 50 min of 8 h"; the app uses its own words for setup, request, sign-out and service errors, and the server no longer passes on the AI service's text.

Where: `src/ui/paywall.js · src/ui/recorder.js · src/ai.js MESSAGES · proxy/src/summarise.js`

*Fig. 76a: Settings › Plan with 7 h 50 min of audio left, before the fix — Audio is written as a clock time.* (picture in the HTML version)

*Fig. 76b: Settings › Plan, after the fix — Audio in hours and minutes.* (picture in the HTML version)

#### BUG-77 · A Tab between name and time gives no speakers; a .docx is unpacked with no size limit

Low · Fixed · Meetings › Transcript files · C-25

**Observation.** Speaker lines needed two spaces between the name and the time, but Word writes a Tab. Separately, a .docx was unpacked without a size limit.

**Steps to reproduce**

1. Import a Word transcript written as "Ana⇥00:01:05".

**Expected.** Speakers and times are read.

**Actual.** One block of text with no speakers.

**Impact.** Transcripts from Word need cleaning before they can be used.

**What was changed.** A single Tab between a name and a time gives a speaker, Word files included. A Word file that unpacks to more than 32 MB is refused as too large.

Where: `src/transcript.js · src/docx.js · src/ui/sourcesheet.js`

#### BUG-78 · Screen readers don't hear how many PIN digits are entered

Low · Fixed · App lock › PIN pad · C-60

**Observation.** The count was written into a label that changes silently instead of into the announced status text.

**Steps to reproduce**

1. With VoiceOver, type two digits on the lock screen.

**Expected.** "2 of 4 digits".

**Actual.** Nothing is said.

**Impact.** Blind users cannot tell how far they are.

**What was changed.** The digit count is hidden text inside the announced status, so VoiceOver reads "2 of 4 digits".

Where: `src/ui/pinpad.js`

#### BUG-79 · Digits typed in the reset sheet also go into the lock screen's pad

Low · Fixed · App lock › PIN pad · C-55

**Observation.** Both PIN pads listened to the whole page, so with a keyboard each digit typed for the new PIN also counted as a wrong try on the lock screen underneath.

**Steps to reproduce**

1. On the lock screen with a keyboard, open "Forgot your PIN?" and reach the new-PIN step.
2. Type four digits.

**Expected.** Only the reset sheet takes them.

**Actual.** The lock screen also counts a wrong PIN.

**Impact.** Can lock the app while resetting the PIN.

**What was changed.** Only the PIN pad in the topmost sheet takes keyboard digits.

Where: `src/ui/pinpad.js`

#### BUG-80 · Re-inviting someone already invited is refused as "at most 10 people"

Low · Fixed · Shared boards › Invite · C-52

**Observation.** The server counted the addresses typed before removing those already invited or on the board.

**Steps to reproduce**

1. Share a board with 10 people.
2. Invite one of them again.

**Expected.** Nothing changes, or the invite is sent again.

**Actual.** "A board can have at most 10 people."

**Impact.** A misleading refusal at the limit.

**What was changed.** Only addresses not already on the board or invited count towards the ten.

Where: `proxy/src/spaces.js`

#### BUG-81 · Escape on a confirmation also closes the sheet underneath

Low · Fixed · Dialogs › Escape · C-61

**Observation.** Every open sheet and dialog listened for Escape, so one press closed all of them.

**Steps to reproduce**

1. Open a shared board's People sheet and tap Remove on a person.
2. Press Escape.

**Expected.** Only the confirmation closes.

**Actual.** Both close and focus is lost.

**Impact.** Users lose their place in the sheet.

**What was changed.** Only the topmost sheet, dialog or menu handles Escape.

Where: `src/ui/primitives.js`

#### BUG-82 · On "Waiting for a parent", a swipe right slides the main menu across it

Low · Fixed · Age check › Approval screen · C-06

**Observation.** The swipe check knew about the app lock but not about the approval screen, so the menu with board names and counts followed the finger over it.

**Steps to reproduce**

1. An account the store reports as a minor with approval pending.
2. Swipe right on the approval screen.

**Expected.** Nothing moves.

**Actual.** The menu with board names and counts slides over the screen.

**Impact.** Shows content the screen is meant to hide (AC-05).

**What was changed.** Both swipes are refused while the approval screen shows.

Where: `app.js`

#### BUG-83 · The browser bar keeps the system colour when the saved theme is the opposite

Low · Fixed · Theme › Browser bar · C-33

**Observation.** The bar colour was updated only when the theme changed, but the early start script had already set the theme, so the update never ran at launch.

**Steps to reproduce**

1. Phone in Dark mode, app set to Light.
2. Reopen the web app.

**Expected.** A light bar around a light app.

**Actual.** A dark bar until the theme is toggled.

**Impact.** Looks unfinished at every start.

**What was changed.** The bar colour is set at every theme change, the first one at launch included.

Where: `src/theme.js applyTheme`

#### BUG-84 · Small tap areas: the Complete circle, the message's Undo and some buttons

Low · Fixed · Touch › Tap areas · C-59

**Observation.** The Complete circle reacted on 40 × 40 px, not the 44 px meant by the 1.6.0 fix (BUG-15), because its extra margin was counted from inside the ring. The message's Undo was 32 px tall, and taps just outside it went to the list underneath. The priority colour button was 36 px, and some Settings and transcript buttons were 33 to 42 px.

**Steps to reproduce**

1. On a phone, delete a task.
2. Tap a few pixels above "Undo".

**Expected.** At least 44 × 44 px for each, without changing the look.

**Actual.** The tap opens the task underneath, and the task stays deleted.

**Impact.** The most used controls are the easiest to miss, and a missed Undo is a lost task.

**What was changed.** The Complete circle now reacts on 44 × 44 px in lists and on cards, stopping short of a card's title; Undo on 79 × 48 px; the priority colour button on 44 × 44 px; the Settings move and delete buttons on 36 × 44 px, the most their spacing allows. Transcript parts are 22 px apart instead of 12 (decision 98), so the speaker's name and the time reach 44 px without covering the text.

Where: `styles/components.css · styles/screens.css`

#### BUG-85 · An empty cell's "—" in the wide table is faint and read as "em dash"

Low · Fixed · Contrast › Wide table · C-58

**Observation.** Empty Due, Priority and Subtasks cells showed a dash at 1.48 : 1 in light and 2.20 : 1 in dark, and screen readers read it as "em dash".

**Steps to reproduce**

1. On a computer, open a board in List with tasks that have no due date.

**Expected.** Readable, and announced as "none".

**Actual.** Barely visible, and read as "em dash".

**Impact.** Hard to read for low vision; odd for screen readers.

**What was changed.** An empty cell shows a dash hidden from screen readers plus a hidden "No due date", "No priority" or "No subtasks", in a darker grey (5.9 : 1 light, 5.5 : 1 dark).

Where: `src/ui/board.js · styles/screens.css`

*Fig. 85a: The wide table at 1280 px, before the fix — An empty Due cell: the dash is almost invisible. Empty Subtasks cells.* (picture in the HTML version)

*Fig. 85b: The wide table at 1280 px, after the fix — Empty cells are readable and announced as "No due date", "No priority", "No subtasks".* (picture in the HTML version)

#### BUG-86 · The Privacy Policy, Terms and account-deletion pages don't open offline

Low · Fixed · Offline · C-63

**Observation.** The three legal pages were not in the offline cache.

**Steps to reproduce**

1. Open the app once, go offline, tap Privacy Policy in Settings.

**Expected.** The page opens.

**Actual.** The browser's offline error.

**Impact.** The policy the app links to is missing when there is no signal.

**What was changed.** The three legal pages are in the offline cache.

Where: `sw.js SHELL`

#### BUG-87 · When recordings can't be saved, the message never shows (1.6.0 BUG-12 came back)

Medium · Fixed · Meetings › Record · C-23

**Observation.** Removing Android left one line in the recorder that refers to the Android recording service, which no longer exists. When the recording store cannot be opened (a damaged profile, some private modes) that line throws, so the message added for 1.6.0 BUG-12 never appears and Record seems to do nothing.

**Steps to reproduce**

1. Open the app where the recording store is refused (a private window in some browsers).
2. Open a meeting and tap Record.

**Expected.** "Recordings can't be saved on this device right now."

**Actual.** Nothing happens; the console shows "svc is not defined".

**Impact.** A fixed bug comes back: the user gets no reason why recording does not start.

**What was changed.** The leftover line is removed, so the message shows again when recordings cannot be saved.

Where: `src/ui/recorder.js startRecording`

## 5. Visual evidence

17 figures, in the HTML version of this report.

## 6. Our recommendation

**No open bug blocks 1.7.0. Check it on the iPhone and run the security review, then release.**

Release 1.7.0 once it has been checked on the iPhone and has passed the security review. The serious bugs in the app lock, sync and meetings are fixed, each with a test that failed before the fix.

The risk is the size of the round: 68 bugs fixed at once, many of them in the parts that hold data (sync, backup, import). All 23 app checks pass, six of them new, and so do the server tests. Three reviewers who had not written the fixes then re-read them and ran their own scripts. They found 29 problems in the first fixes; 25 are corrected, and 4 are kept as known trade-offs:

In an Excel export, a single label that contains a comma is shown in quotes ("Q3, 2026"), so the app reads it back as one label.Two uploads at the same moment near the end of the audio allowance: the AI service may transcribe one that is then refused. It costs the service, not the user.Undo of an import puts the remembered layout back as it was, losing a rename made in between; a file with more than 500 labels shows the Labels step every time.An iPhone restored from a backup, without its saved session, opens on the lock screen and asks to sign in again or remove the data.Accounts and sharing are still switched off in the app, so the sync fixes will first be used for real when the accounts setup resumes.

### Before the release, outside the code

- Install a TestFlight build with these fixes (the next is build 23) and check what only the iPhone shows: the icon, the opening, the lock screen and Face ID wording, the Voice test, and the three-line messages.
- Run the security review before the version bump and record it in docs/qa-report.md; it should cover the new lock, sign-out and Merge code and the server changes.
- When accounts go live: deploy the server (BUG-24, BUG-48, BUG-76 and BUG-80 are server fixes) and set PRIVACY_VERSION and TERMS_VERSION to 2026-12-24 in its settings; signed-in users will be asked to accept the new documents.
- Have the lawyer read the new Privacy and Terms paragraphs on the age range and on adding by voice (prd-age-signals AC-07).
- Bump sw.js VERSION with the release, so phones take the new files and keep the legal pages offline.

### What this review could not cover

- The iPhone itself: the home-screen icon, the launch screen, Face ID, speech, notifications and recording with the screen locked. TestFlight builds 21 and 22 are waiting for the owner's check.
- The real AI service and App Store purchases: the service refuses local addresses, and purchases need a sandbox account.
- Accounts against the deployed server and email service: sync, sharing and the lock were run against the server code on a local database.
- VoiceOver on a phone: screen-reader checks used the browser's accessibility tree.
- The service worker in the browser pane: offline was checked by reading the cache list.

**Method.** Six reviewers each read one area of the code (data, notes, boards, meetings, accounts and the shell) and tried to break it with scripts, while the app was used by hand in a phone-sized and a desktop browser. Every bug was reproduced on commit d2cfce4 first, by a test or a script. Five agents then fixed them, one area each, every fix with a test that failed before it. Three more reviewers, who had not written the fixes, re-read them and ran their own scripts; the 29 problems they found are corrected or listed in §6. The visible fixes were replayed in a headless browser for the "after the fix" pictures. Bug numbers continue the 1.6.0 report: BUG-01 to BUG-19 before this round, BUG-20 to BUG-87 in it.

---

Stack'd Minimalist 1.7.0 deep testing report · 24 December 2026 · previous report: 1.6.0.
