# Deep test and fix round 1.7.0 (2026-12-24)

Base: `release/1.7.0` at d2cfce4 plus the "Minimalist" name (decision 96, not yet committed). Comment tag `// 1.7.0 (BUG-NN)`. Bug numbers continue the 1.6.0 report (BUG-01 to BUG-19). Next bug id: BUG-88.

Found by a hands-on pass in the browser (375 × 812 touch, 320 × 568, 1024 px, light and dark, 5,000 tasks) and six code reviews, one per area. Every bug is reproduced before it is fixed, by a test or a script; a bug that does not reproduce is dropped and listed below.

New checks, in `npm run check`: `scripts/check-fixes-sync.mjs` (the sync group's server cases too), `check-fixes-meetings.mjs`, `check-fixes-data.mjs`, `check-fixes-notes.mjs`, `check-fixes-shell.mjs`; on the server, in `npm test`: `proxy/test/fixes-meetings.mjs`.

Report: [docs/testing/deep-testing-report-1.7.0.html](testing/deep-testing-report-1.7.0.html) (and `.md`).

## High

| Bug | Area | What is wrong | Where (first look) | Group |
|---|---|---|---|---|
| BUG-20 | App lock | A locked phone signed out from another device opens with any PIN and shows everything | lock.js:94,129; account.js:41 | sync |
| BUG-21 | App lock | "Forgot your PIN?" on the lock screen accepts any email: it signs in another account, unlocks, and uploads the data to it | ui/lockscreen.js:50; account.js:87-93; lock.js:128 | sync |
| BUG-22 | Sync | Signing back in with Merge overwrites newer edits from other devices and from other people on shared boards | sync.js:381,203,96,413-418 | sync |
| BUG-23 | Sync | An edit made while a sync request is out is undone by the answer and never sent | sync.js:249; store.js:1636 | sync |
| BUG-24 | Sync (server) | Two devices syncing at the same moment: one can skip the other's change for good | proxy/src/sync.js:109 | sync |
| BUG-25 | Sync | If the first download on a new device fails once, the next sync uploads the sample boards over the account | sync.js:381-390 | sync |
| BUG-26 | Deleted, sync | Another device's 30-day clean-up, run at launch before sync, deletes for good an item restored elsewhere | app.js:215; folders.js:31; sync.js:98-102; proxy/src/sync.js:66-69 | sync |
| BUG-27 | Text | A character code above U+10FFFF in a description or note (from a shared board or a backup) stops the board, its search or Notes from drawing | richtext.js:21,70-76 | notes |
| BUG-28 | Shared boards | Leaving or losing a shared board that is the only open board throws and breaks the board screen | store.js:1281; ui/board.js:168,198 | sync |
| BUG-29 | Meetings | Archiving or deleting a meeting while it is being transcribed throws away the transcript already paid for | ai.js:281-283; store.js:749 | meetings |
| BUG-30 | Meetings | A transcription waited on for more than 2 hours is marked "interrupted" although it is finished and paid | ai.js:24,126,268; proxy/src/jobs.js:6 | meetings |
| BUG-31 | Meetings | "Record again" wipes the old recording as the new take starts; a crash or an empty take leaves the wrong or no audio under the old transcript | ui/recorder.js:50,117; media.js:44; app.js:220 | meetings |
| BUG-32 | Storage | The "out of space, changes are not saved" warning is cut to one line on a phone, and shown once | app.js:155; components.css:272 | shell |

## Medium

| Bug | Area | What is wrong | Where (first look) | Group |
|---|---|---|---|---|
| BUG-33 | Import | Re-importing a JSON or XML export whose empty fields are left out duplicates every card | ui/importguide.js:161; importer.js:582-585 | data |
| BUG-34 | Import | An XML list written as `<task name="…" due="…"/>` is refused as "no list of items" | formats/xml.js:157-166 | data |
| BUG-35 | Shared boards | Deleting or renaming a priority or label in my Settings rewrites cards on boards shared with me, for everyone | store.js:1487-1519 | sync |
| BUG-36 | Notes | With the keyboard, a tag chip on a note row opens the note instead of filtering; rows are buttons in a list without list items | ui/notes.js:105,179,213 | notes |
| BUG-37 | Notes | Ticking a checklist item, removing a tag or opening Aa in a note sends keyboard focus to the top | ui/noteeditor.js:101,180,216,229,232 | notes |
| BUG-38 | Search | Searching "#work", as tags are shown, finds nothing | search.js:13-18 | notes |
| BUG-39 | Notes | Manual note order: a note can't be dropped after a row or at the end, and can't be moved without dragging | ui/board.js:552-562; store.js:679-687; ui/notes.js:115 | notes |
| BUG-40 | Shared boards | Dragging one card renumbers every card on the board, so a teammate's newer change can be overwritten | store.js:519-525 | sync |
| BUG-41 | Repeats | Monthly repeats on the 29th–31st and Feb 29 yearly repeats made before 1.7.0 still drift to the 28th | store.js:1167 | shell |
| BUG-42 | Kanban | Lanes, and tasks in manual order, can't be moved without dragging | ui/board.js:394; store.js:1365 | shell |
| BUG-43 | Shared boards | "Delete for everyone" on one of the owner's devices deletes the 30-day Deleted copy for good through the owner's other device | sync.js:212,249,254 | sync |
| BUG-44 | Sync | Cards of a board whose record arrives on a later page land on the first board, and stay there once edited | sync.js:312; backup.js:199-200 | sync |
| BUG-45 | Account | Delete account can't be done when the PIN is locked or forgotten; no email-code route | ui/account.js:243-248 | sync |
| BUG-46 | Plans | The tester plan is reset to Free at every launch and sync, so Transcribe and Summarise lock again | store.js:216; ui/paywall.js:33 | meetings |
| BUG-47 | Meetings | Changing the transcript while Summarise runs gives minutes for the old text, with no "edited since" chip | ai.js:175-178; store.js:786 | meetings |
| BUG-48 | Meetings (server) | Cancelling at "Uploading 100 %", or a summary over 150 s, can still use up allowance | proxy/src/index.js:171-211; summarise.js:24; ai.js:21 | meetings |
| BUG-49 | Meetings | If Regenerate finishes while an action card is being added, Save does nothing and the task is lost | store.js:788-793,879; ui/actioncards.js:91-93 | meetings |
| BUG-50 | Meetings | Delete recording is allowed during "Transcribing…", and Back can then drop the meeting and its paid result | ui/recorder.js:373-380; store.js:452 | meetings |
| BUG-51 | Navigation | Notes, Meetings, Archive & Bin and Settings in the menu and sidebar can't be reached with the keyboard or heard as buttons | ui/shell.js:221-242,338-355 | shell |
| BUG-52 | Onboarding | "I have an account" does the same as "Get started" | ui/shell.js:95-104 | shell |
| BUG-53 | Wording | Permission help on the iPhone says "Stack'd", which is now Finance's name in Settings | ui/recorder.js:163 (meetings); ui/schedule.js:39; speech.js:190; ui/approval.js:107 | shell |
| BUG-54 | Dialogs | Delete forever, Empty Deleted and other destructive confirmations open with the destructive button focused | ui/primitives.js:103 | shell |
| BUG-55 | Dialogs | Menus and sheets don't hold focus, don't hide the page behind, and don't give focus back when they close | ui/primitives.js:71-86; ui/addmenu.js; ui/addsheet.js | shell |
| BUG-56 | Settings | Every change in Settings sends keyboard focus back to the top of the page | app.js:131,144 | shell |
| BUG-87 | Meetings | When recordings can't be saved the message never shows: a leftover of the Android service throws first (1.6.0 BUG-12 came back) | ui/recorder.js:73 | meetings |
| BUG-57 | Legal | The Privacy Policy doesn't cover voice adding or the store age check, and the legal pages' links fail contrast | privacy.html:103-128; legal pages' --accent | shell |

## Low

| Bug | Area | What is wrong | Where (first look) | Group |
|---|---|---|---|---|
| BUG-58 | Import | A 12 MB CSV of millions of short rows takes about 1 GB of memory before it is refused | formats/csv.js:55; importer.js:85 | data |
| BUG-59 | Backup | A restore refused for lack of room still replaces Remembered imports | store.js:1671-1697 | data |
| BUG-60 | Export | A task's only label containing a comma or semicolon comes back as two labels | exporter.js:173; importer.js:369 | data |
| BUG-61 | Import | Undo of an import keeps the answers it taught the guide | ui/importguide.js:408; store.js undoImport | data |
| BUG-62 | Import | Cards on a deleted or archived board still count as "imported before" | ui/importguide.js:167 | data |
| BUG-63 | Import | A new label in a remembered layout never brings back the Labels step | ui/importguide.js:147,394 | data |
| BUG-64 | Import | "Import anyway" is remembered and becomes the default for that layout | ui/importguide.js:114,395 | data |
| BUG-65 | Import | Importing a remembered file again opens on "A new board" with a name already taken | ui/importguide.js | data |
| BUG-66 | Import | On the first step the back arrow and the X are both "Close the import" | ui/importguide.js | data |
| BUG-67 | Notes | Pasting a table runs the cells together | richtext.js:14 | notes |
| BUG-68 | Notes, Meetings | Leaving a note or a meeting from the sidebar keeps an empty note or meeting and blank checklist items, and keeps the recording playing | ui/notedetail.js:92-96; ui/meeting.js:102-118; ui/shell.js | shell |
| BUG-69 | Archive | Restoring a task from an archived board says "Board no longer exists" | store.js:1557; ui/actions.js:37 | notes |
| BUG-70 | Labels | Label dialogs count notes as tasks, and "#Work" merges without asking | ui/settings.js:284-292 | notes |
| BUG-71 | Notes | Selecting text and then opening Aa loses the selection | ui/noteeditor.js:166-183 | notes |
| BUG-72 | Kanban | A card dropped in another lane lands by creation order; a row can't be dropped after the last one | store.js:527-537; ui/board.js:262,307 | shell |
| BUG-73 | Sync | Board order does not sync between devices | sync.js:51; store.js:1636 | sync |
| BUG-74 | Keyboard | Backspace (Mac and iPad delete) does nothing on a list row or a lane | ui/board.js:315,521 | shell |
| BUG-75 | Meetings | Regenerate brings back actions already added or deleted | store.js:788-794 | meetings |
| BUG-76 | Meetings | Limit hints and error messages are wrong or technical ("1 of 0 summaries left", "7:50:00 of 8:00:00", raw server text) | ui/paywall.js:35-36,97; ai.js:55; proxy/src/summarise.js:42 | meetings |
| BUG-77 | Meetings | A Tab between name and time gives no speakers; a .docx is unpacked with no size limit | transcript.js:91,125; docx.js:86 | meetings |
| BUG-78 | App lock | Screen readers don't hear how many PIN digits are entered | ui/pinpad.js:16,37 | sync |
| BUG-79 | App lock | With a keyboard, digits typed in the reset sheet also go into the lock screen's pad | ui/pinpad.js:58 | sync |
| BUG-80 | Shared boards (server) | Re-inviting someone already invited or on the board is refused as "at most 10 people" | proxy/src/spaces.js:61-63 | sync |
| BUG-81 | Dialogs | Escape on a confirmation also closes the sheet underneath | ui/primitives.js:82,214 | shell |
| BUG-82 | Age check | On "Waiting for a parent", a swipe right slides the main menu across it | app.js:419-431 | shell |
| BUG-83 | Theme | The browser bar keeps the system's colour at launch when the saved theme is the opposite | theme.js:16 | shell |
| BUG-84 | Touch | Small tap areas: the Complete circle (22 px, 18 px on cards), the toast's Undo (32 px, taps pass through), Settings row buttons, transcript speaker and time buttons | components.css:273,564; screens.css | shell |
| BUG-85 | Contrast | In the wide table an empty cell's "—" is 1.5 : 1 and is read as "em dash" | .cell-muted | shell |
| BUG-86 | Offline | The Privacy Policy, Terms and account-deletion pages are not in the offline cache | sw.js | shell |

## Earlier bugs

- BUG-02 (1.6.0): the legal pages' owner details. Filled in 1.7.0 (decision 59): fixed.

## Not reproduced

None: every bug above was reproduced on d2cfce4 by a test or a script before it was fixed.

## Outcome (2026-12-25)

- All 68 fixed. BUG-84's last part, the transcript's speaker and time buttons, took the owner's choice of 22 px between transcript parts (PRD decision 98); the owner kept "Stack'd" beside the logo at launch (decision 97).
- Three reviewers who had not written the fixes re-read them and found 29 problems in the first version; 25 are corrected. Kept as known trade-offs:
  - an Excel export shows a single label containing a comma in quotes, so it reads back as one label;
  - two uploads at the same moment near the end of the audio allowance: the AI service may do one that is then refused (cost to the service);
  - Undo of an import restores the remembered layout as it was, losing a rename made in between; more than 500 labels bring the Labels step back each time;
  - an iPhone restored from a backup without its saved session opens on the lock screen (sign in again, or remove the data).
- Changes of course made during the review: a browser keeps its data when the server signs it out (AC-10.6, removing it when the account is deleted, stays open: the server does not say why it signed a device out); only links of 12 characters or more are matched across files (decision 17); a crashed "Record again" take becomes a meeting of its own; leaving the only open board makes a new empty board.
- New storage keys: `stackd-lockout` (BUG-20) and `stackd-sync-kept` (BUG-22); "Remove from this device" clears both.
- Server: BUG-24, 48, 76 and 80 need a deploy; PRIVACY_VERSION and TERMS_VERSION are now 2026-12-24.
