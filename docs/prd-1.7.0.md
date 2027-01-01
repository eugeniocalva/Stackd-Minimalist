# PRD: Stack'd Minimalist 1.7.0 — swipe back, a tidier Settings, import and export

Status: **in progress, 2026-11-29.** Phases 1 to 7 are done and
agreed; phase 8 (the release) is under way, with the accounts setup on hold
at the owner's request. On 2026-11-29 the owner added part E, Add by voice
(§14): a draft, nothing built, phases 9 to 12, done before phase 8 ends.
One hundred and eighty-three decisions taken by the owner (§02). On 2026-12-23 the owner
added part F, a new logo and a Finance-style opening (§15). On 2026-12-28 the
owner added part G, a Windows app connected to the phone, with the Mac prepared
(§16). On 2026-12-30 the owner added part H, the launch on the web, the
Microsoft Store and the App Store (§17), and part I, the Mac app in the Mac App
Store (§18): a plan, nothing built. The decisions
still to take are listed by phase in §11 and are
asked when their phase starts; each answer is recorded in §02. Branch:
`release/1.7.0`, cut from `release/1.6.0` at `602b94c`.

Rule for this work, set by the owner: nothing is assumed. Every design is
shown with options before it is built, and shown again before it counts as
done (§12). Device checks (the swipe on the iPhone, saving a file, opening
the exported files) are done by the owner on one TestFlight build at the end.

---

## 01. What changes

| # | Change | Size |
|---|---|---|
| A | A swipe left on the main menu returns to the page you came from | Small |
| B | Settings: the Theme and Date format toggles look the same; three text sizes; even spacing | Small |
| C | Tasks get a description | Medium |
| D | Settings › Data: Import and export, Backup, Remembered imports | Large |
| E | Add by voice: say a sentence to add a task, a note or a board, to change a task, or to delete one. On the device, offline (§14) | Large |
| F | A new logo in Stack'd Finance's style, and Finance's opening: the logo and name held until the app is ready, then a fade (§15) | Medium |
| G | A Windows app connected to the phone through accounts and sync; the Mac app prepared (§16) | Large |
| H | The launch: the web, the Microsoft Store and the App Store (§17) | Large |
| I | The Mac app, in the Mac App Store (§18) | Large |
| J | The time a card takes, a Statistics page, iPhone widgets (§19) | Large |

## 02. Decisions taken (owner, 2026-11-26)

| # | Question | Decision |
|---|---|---|
| 1 | Where an imported card's description goes | Tasks get a description field |
| 2 | Formats Import accepts | CSV, Excel, JSON, XML. PDF and Word are export only |
| 3 | What an import does to existing data | The guide asks each time: a new board, or add to an existing board. Nothing existing changes |
| 4 | Backup | Save and restore one Stack'd file, by hand. No automatic backups |
| 5 | Import automation | Remembers the answers given in the guide, per file layout. No hand-written rules |
| 6 | Export scope | Tasks only, with a picker: boards, fields, format |
| 7 | PDF | Hand-written, no library. Western European letters and € only |
| 8 | Release | A new 1.7.0 branch; 1.6.0 stays as tested |
| 9 | Toggles in Settings | Own line under the title, full width, equal segments, in both cards |
| 10 | When swipe left works | However the menu was opened (swipe right or the Boards button) |
| 11 | Where swipe left starts | Anywhere on the menu, rows included |
| 12 | Text sizes | Settings only: 16, 14 and 12 px, plus the page title |
| 13 | Saving files on iPhone and Android | Add the Capacitor Filesystem and Share plugins |
| 14 | Price | Import and export are free for everyone, always, with no limit |
| 15 | Description format | Formatted like notes (bold, italic, underline, strikethrough, line breaks). A card shows a small mark when it has one |
| 16 | Restore a backup while signed in | Refused, as today, and the page says why |
| 17 | The same file imported twice | Cards already imported are skipped |
| 18 | Other tools | None recognised by name. Import and export work by logic: the file's columns and the answers in the guide, whatever tool wrote it |
| 19 | Import automation | Synced with the account |
| 20 | Word and PDF layout | Group by list, and checklists as boxes. No cover page, no accent colour, no title field |
| 21 | Export | A page to pick the type of file, as in the power-up |
| 22 | Phase 1, Settings as built | Agreed from the before and after pictures |
| 23 | Toggle labels | Stay 12 px bold. At 14 px the three date formats do not fit side by side under 375 px |
| 24 | Plan cards in the paywall sheet | Same look as in Settings |
| 25 | Toggles on wide screens | Full width of the card, as on the phone |
| 26 | Phase 2, the swipe left as built | Agreed from the pictures and the tested cases. The feel on the iPhone is checked on TestFlight |
| 27 | Where the description sits in an open task | Its own card, between the fields and Subtasks |
| 28 | The mark on a row or card with a description | Three short lines, at the end of the line with the date, priority and labels |
| 29 | Devices still on 1.6.0 | Protected: 1.7.0 keeps the description such a device left out and sends it back |
| 30 | The New task sheet | No description field; it is written in the open task |
| 31 | Phase 3, the task description as built | Agreed from the pictures of the app, with the short empty card and, in the wide table, the mark after the title. The iPhone keyboard is checked on TestFlight |
| 32 | Where Backup opens | A page of its own under Settings, with a back arrow, as in Stack'd Finance. The third row opens a page of the same kind |
| 33 | The third Data row's name | "Remembered imports", not "Import automation": it sat one line above the unrelated section "Automations". Replaces the name in decisions 5 and 19; what it does is unchanged |
| 34 | Shared boards in a backup | Left out, with their cards, and the Backup page says so. No other person's e-mail address goes into a file |
| 35 | Import file and Export file until phases 5 to 7 | The Data card and the sheet are built in phase 4; the two buttons are shown switched off until their phase. Remembered imports shows its empty page |
| 36 | Restore while signed in | The button is switched off; the page gives the reason and the way round in words (sign out and keep a copy, restore, sign in again) and what Merge and Use my account then do |
| 37 | The old github.io address | No Data section there. The banner and "Download my data" stay, and their words point to Settings › Backup at the new address |
| 38 | The backup file's name | `stackd-backup-2026-11-26-1405.json`: date and time. Files made under the old name still restore |
| 39 | The signed-in Account card labelled "Your data" | Renamed "Account data". Its rows are unchanged |
| 40 | The restore confirmation | Shows when the backup was made and both counts, says archived and deleted items are counted, and Cancel has the focus |
| 41 | Last backup | The Backup page shows "Last backup file made" with date and time, or that none was made on this device yet |
| 42 | Results and refusals | A success is a short message at the bottom; every refusal is a dialog with the full sentence |
| 43 | Icons of the Data rows | Three new ones: opposed arrows, a shield with a tick, a list with dots |
| 44 | Phase 4, the Data section and Backup as built | Agreed from the pictures of the app, with the check before a backup is handed over and the stand-in board when only shared boards are in use. A real file picker, a real download, a signed-in account and the iPhone app are checked on TestFlight |
| 45 | The shape of the import guide | Full pages under Settings, one step per page, with Continue at the bottom, a back arrow that keeps the answers and a close button |
| 46 | A file that is not a flat list (several parts inside one file) | The guide shows the parts it found and asks which holds the tasks; other parts supply names and checklists through their ids. No tool is named |
| 47 | Recognising a card imported before, in a file with no link or number per card | Same title in the lane its list maps to. Review shows how many and offers to import them anyway |
| 48 | Remembered imports in a backup file | Included, with priorities and labels, and restored with them |
| 49 | Phase 5, the import guide and Remembered imports as built | Agreed on 2026-11-27 from the pictures of the app, with a Priority field, a new board that gets only the lanes its lists ask for, the limits (5,000 rows, 12 MB, 50 new lanes), the link tied to the file's layout, and no import into a shared board. The owner's real files, a real file picker, a signed-in account and the iPhone are checked on TestFlight |
| 50 | An Excel file with several sheets | Asked on 2026-11-27 when phase 6 started: the guide asks which sheet, on a page like Which part, with the first sheet chosen. A file with one sheet that has rows is not asked |
| 51 | Phase 6, import of Excel and XML as built | Agreed on 2026-11-27 from the pictures of the app, with: a remembered import that also applies to a sheet; a sheet of more than 5,000 rows listed and refused only when chosen; a file with no extension judged by its first characters; the limits (96 MB unpacked a workbook, 1.5 million elements an XML file); and the two things known and left (ZIP64 workbooks, a single item beside other things in XML). The owner's real files are checked on TestFlight |
| 52 | Word file | Asked on 2026-11-27 when phase 7 started: a true `.docx`, so Word, Pages and Google Docs open it as one |
| 53 | Fields ticked at first in the export | Board, list, title, description, labels, priority, due date, start date, done, subtasks. Archived, repeat, reminder, created on and completed on are there to tick. Reset goes back to these ten |
| 54 | Boards shared with the person | Offered in the export, marked "shared with you" and not ticked at first. Export only reads |
| 55 | Name of the exported file | One board: its name and the day, "Work 2026-11-27.xlsx". Several: "stackd-tasks 2026-11-27.xlsx" |
| 56 | Phase 7, export as built | Agreed on 2026-11-27 from the pictures of the pages and one file of each format, with: Excel chosen at first and the last choices kept until the app closes; the import and export pages' button bar fixed to the foot of the window on wide screens; a ' in front of a CSV cell that would run as a formula, taken off again on import; and the things known and left (a due time of 00:00, a comma CSV in a semicolon language). Numbers, Pages, Google Sheets and Docs and Preview are checked by the owner on TestFlight |
| 57 | 1.6.0 and 1.7.0 | Asked on 2026-11-27 when phase 8 started: one release, 1.7.0, which holds all of 1.6.0 (accounts and sync). One security review, one version bump, one set of release notes. `release/1.6.0` is left as it is |
| 58 | Order of phase 8 | TestFlight first: saving in the native apps, then a TestFlight build of `release/1.7.0` (still numbered 1.5.0, a new build number) for the owner's phone test of phases 1 to 7. The email provider, the security review, version 1.7.0 and the release notes come after, with a final build. Claude starts the builds with `gh`: a dry run, then the upload |
| 59 | The legal pages' gaps | As Stack'd Finance: the controller is Stack'd Development Studio, contact hi@stackdplatform.com, with no postal address; the data protection authority is not named ("the one where you live"); no copyright agent line |
| 60 | Email for sign-in codes | Stack'd Finance sends no email to its users, so there was none to reuse. Brevo, for the whole Stack'd family: a French company, data kept in the EU, a free plan of 300 emails a day. Added to the server before the version bump; the owner creates the account and sets its key in the Cloudflare dashboard |
| 61 | The account emails' sender and foot | From "Stack'd <account@stackdplatform.com>", replies to hi@stackdplatform.com; the foot of each message says "Stack'd Development Studio · hi@stackdplatform.com" |
| 62 | Adding by voice | Asked for on 2026-11-29: part of 1.7.0, as part E (§14). The accounts setup of phase 8 waits meanwhile |
| 63 | How a spoken sentence is understood | Rules written into the app. No language model, no download, no server. The same on every device, offline. A sentence the rules cannot read is never guessed at |
| 64 | Where speech becomes text | The device's own recognition, and only when it stays on the device. Where a device has none that works offline, the same box takes typing. No speech model is shipped in the app and no audio goes to a server |
| 65 | Languages | English only in 1.7.0, like the app's own text |
| 66 | Before anything is saved | A card shows what was understood, each part can be corrected, and Add or Cancel decides. Nothing is created, changed or deleted from the sentence alone |
| 67 | What voice can do | Add (a task, a note, a board with its columns), simple changes to a task, and delete |
| 68 | The tile's name | "Add by voice", the fifth tile of the "+" menu. Not "AI": there is no language model behind it |
| 69 | Price | Free for everyone, signed in or not, with no allowance |
| 70 | "A board about …" | Boards keep a name and columns only. The "about" part is not supported for boards in 1.7.0 |
| 71 | Which devices matter for voice | All: the iPhone app, the website on a computer, and Android |
| 72 | Android | Written now, with the iPhone part. Tried on a phone when the Android app is taken up again; 1.7.0 does not wait for it. **Replaced by decision 95: there is no Android app** |
| 73 | The plugin for speech on the phones | One from outside (Capgo's speech recognition plugin, for Capacitor 8, iPhone and Android), at one exact version, its source read first to be sure it never falls back to a server. If it cannot promise that, a plugin is written here instead and the owner is told |
| 74 | "A note about X" | Title, then text: "a note about the dentist: ask for the x-ray" gives the title "The dentist" and the text "Ask for the x-ray". With nothing after it, X is the title and the text is empty |
| 75 | More parts of a task by voice | A time, repeating, labels and a reminder, as well as board, column, priority and date |
| 76 | No board said, or a board that does not exist | A modal asks for it: the person's boards to pick from, the closest names first (the open board first when none was said). It does not offer to create a board |
| 77 | Changes to a task | Done and reopen; move to a column or to a board; date, time, repeating, priority, labels, reminder; rename. Notes and boards are not edited by voice |
| 78 | What can be deleted | Tasks, notes and boards |
| 79 | Tasks on shared boards | Included, for adding, changing and deleting |
| 80 | The fifth tile | Under the four, across the full width, as one horizontal tile |
| 81 | The text box in the panel | Always shown |
| 82 | When listening stops | After a pause of 1.5 seconds, or at once on a tap. The phase 9 test page lets the owner try 0.5, 1 and 1.5 seconds on the phone and choose. It waits about 5 seconds for the first word. (0.5 s is the usual value for assistants that answer aloud; dictation waits 1 s or more) |
| 83 | Feedback | A buzz when listening starts and when the item is saved. No sound |
| 84 | A "What can I say?" list | Yes, in the panel |
| 85 | The name, now that voice also changes and deletes | Stays "Add by voice" |
| 86 | After saving | The panel closes, with the Undo message at the bottom |
| 87 | A long press on "+" | Goes straight to listening, without the menu. The "What can I say?" list mentions it |
| 88 | The new logo's mark | Asked on 2026-12-23 from four options drawn in Finance's style, in the canvas "Stack'd Minimalist logo and opening": **A, layers and a check**. Finance's three layers, with a check rising where Finance has its arrow |
| 89 | The app icon's colours | **White on red** (#ec3013, Minimalist's brand red today). Both apps are labelled Stack'd on the home screen; the colour tells them apart |
| 90 | The page behind the logo at launch | **Black, like Finance**: the white logo and name on pure black, in every mode |
| 91 | The name beside the logo at launch | **Stack'd**, as Finance's lockup and the label under the icon |
| 92 | iPhone Dark and Tinted icons | **Yes, like Finance**: Dark is the red mark on iPhone's own dark background, Tinted a grey mark the phone recolours |
| 93 | The mark inside the app (top bar, sidebar) | **The new mark, in red**, about 18 px wide, beside STACK'D, in place of the red square |
| 94 | The web version's opening | **Like Finance's web version**: the lockup on the app's own background (dark on light in Light theme, white on dark in Dark theme), then a 0.3 s fade |
| 95 | Android | **Removed completely: Stack'd Minimalist is an iPhone-only app** (asked about the Android icon on 2026-12-23). The Android project, its workflow, its dependency and the Android-only code paths go. Replaces "Android on hold" and decision 72 |
| 96 | The name under the icon | Asked for on 2026-12-24, from a home screen where Stack'd Finance and Stack'd Minimalist both read "Stack'd": **Minimalist**, on the iPhone (`appName`, `CFBundleDisplayName`, set and checked by the TestFlight build) and for the web app on a home screen (`short_name`, `apple-mobile-web-app-title`). The App Store name stays Stack'd Minimalist; the bundle id is unchanged |
| 97 | The name beside the logo at launch, now that the icon reads Minimalist | Asked on 2026-12-25: **Stack'd** stays (decision 91 confirmed), the family brand as in Finance's opening; the logo tells the two apps apart |
| 98 | Tap areas in a transcript (deep test BUG-84) | Asked on 2026-12-25: **22 px between transcript parts** (was 12), so the speaker's name and the time reach 44 px without covering the text |
| 99 | Add by voice: the fifth tile (E-19) | Chosen from mock-ups on 2026-12-25: **A, the same white style as the other four, across the full width, with "Say what to add, change or delete" under the name** |
| 100 | Add by voice: the listening panel (E-19) | **A, a sheet from the bottom** like the New task sheet: the privacy line, the words as heard above the microphone, the text box and "What can I say?" below. The card replaces it in the same sheet |
| 101 | Add by voice: the card (E-19) | **A, one line per part**: the title on top, then Board, Column, Priority and Due as tappable rows; repeat, labels and a reminder only when said, otherwise under More. "You said: …" under them; Cancel and Add; Edit in full. Change and delete use the same sheet (before → after; Delete in red with Cancel focused) |
| 102 | Add by voice: "Which board?" (E-19) | **A, a list in a sheet**: one row per board, closest names first, the open board marked "Open now", shared boards marked; a tap picks it and goes back to the card |
| 103 | "Next Friday" | **The coming Friday** (the first after today, as "Friday") |
| 104 | A sentence with no command word ("buy milk tomorrow") | **Read as a new task**: the whole sentence is the title, less the parts found. The card still asks before saving |
| 105 | A time without am or pm ("at 3") | **Daytime**: 1 to 6 is the afternoon, 7 to 12 the morning (and 12 noon) |
| 106 | The "What can I say?" list (E-20) | **As in the mock-up**: Add buy milk to Home for tomorrow · Add a note about parking: level 3, row B · Add a board called Garden with columns Ideas and Planting · Mark buy milk as done · Set call the dentist for Friday at 3 pm · Delete buy milk; and the tip "Press and hold + to start talking straight away" |
| 107 | "Remind me to …" with no date | **The card asks for a date**: Due is marked missing and Add waits until one is picked |
| 108 | A shared board itself, by voice (E-18) | Asked on 2026-12-25: **nothing; by hand only**. "Delete the board Family" on a shared board says shared boards are deleted or left from the board's menu. Its tasks are changed and deleted by voice as by hand |
| 109 | "Label buy milk shopping" on a task with labels | **Added** to the labels it has; "remove the label shopping from buy milk" takes one off |
| 110 | "Move buy milk to Work" (another board) | **As Move by hand**: the column the Move sheet would choose; the card shows it |
| 111 | Several changes in one sentence | **Read, on one card**: a before → after line each, one Undo for all. Still one task per sentence |
| 112 | Tester ids (security review) | **A Worker secret**, never in `proxy/wrangler.toml`; the two published ids are replaced. "New subscriber id" sits in Settings › Developer, signed out only |
| 113 | New id with a paid plan | **Off**, with "Your plan is tied to this id"; also off while a meeting is being transcribed or summarised, so its job isn't lost |
| 114 | Asking first | **Yes**: "Get a new subscriber id?", Cancel and New id. New ids, and those of new installs, come from the secure random source |
| 115 | The check in the logo (owner's review of build 25: too thin and tall) | **A classic 2 : 1 check**, 18 thick, short arm at 45°, long arm at 55°, square ends; chosen from proposals A to E as E |
| 116 | The check and the layers | **Overlapping (G2)**: the check's start sinks into the middle layer and its short arm crosses the lower one, with a 5-wide gap all round it like the gaps between the layers; the gap's corner sits in the gap between the middle and lower layers, so no small piece is left. The app icon (Light, Dark, Tinted), web icons, launch screen, web opening and the mark beside STACK'D all use it |
| 117 | All open tasks: which date | **The due date**, as an agenda (Todoist's Upcoming, Microsoft To Do's Planned, Apple Reminders' Scheduled) |
| 118 | Layout | **Day groups as in Stack'd Finance's transactions**: a small header per day with the number of cards, above its own card of rows (mock-up A) |
| 119 | Overdue and undated cards | **"Overdue" first, "No date" last**; a card due today at a time already past shows its time in red |
| 120 | Order | **Soonest first** (Overdue, Today, Tomorrow, later days); **Latest first** puts the furthest day first, then Today, then Overdue; No date stays last. Switched with a Sort button as on a board; kept on this device |
| 121 | Name and place | **"All open tasks"**, the first row of Boards in the menu and in the sidebar, with the number of open cards |
| 122 | Rows | **Title, then board, time (date in Overdue), repeat, priority, labels.** A tap opens the card and Back returns to the view; the circle completes it, with Undo (a repeating card moves to its next date, as everywhere) |
| 123 | Day headers | **"Today · Fri 26 Dec", "Tomorrow · Sat 27 Dec", then "Mon 29 Dec"** (month first for month-first date settings); the year on every header when the list spans years, as in Finance |
| 124 | Which cards | **Every open card on every board in Boards, shared ones too**; archived and deleted boards are left out |
| 125 | An empty Today | **Always shown**, with "Nothing due today" |
| 126 | Board rows glitching on hold (owner's review of build 26) | A touch on a board row in the menu no longer builds the page under the menu for the swipe back; that waits for a sideways move. Layers built ahead have no layer of their own while they wait. Holding a row lifted it while that full-screen copy was made and dropped, and the iPhone redrew all its text |
| 127 | The glitch after tapping away from a held row (owner's review of build 27) | Layers built ahead for a swipe are **out of the drawing** (display: none) until the swipe takes them, wherever the touch lands; the page under the menu gets its scroll back when shown. Even hidden, a full-screen layer over the page made the iPhone redraw all text |
| 128 | Animations, from a motion guide the owner shared (five rules: ease-out, stagger lists, press feedback, 200–300 ms, menus from their button) | **Only press feedback**: rows get a light tint across their card while pressed (after 70 ms, so a scroll does not flash it); Kanban cards, Sort and List/Kanban shrink to 96 % and spring back; bottom-bar icons to 90 %. The other four were offered and not chosen |
| 129 | Save out of reach in the Dates sheet (owner's review of build 28) | **B: the action bar is pinned** to the bottom of the sheet, always on screen, while the calendar and fields scroll above it: Remove and Save in Dates, Add task in New task. Mock-ups A (✓ by the X), B and C were shown |
| 130 | Which entry the menu marks | Opened from **All open tasks**, the menu marks All open tasks and no board |
| 131 | Coloured counts | The count beside each board and beside All open tasks, in the menu and the sidebar: **red** when one of its open cards is overdue (past its day, or past its time today), else **amber** when one is due today, in the pastel red and amber of the High and Medium priorities. The number stays the number of open cards |
| 132 | Tags in New task | **The selected board's own tags first** (any tag on a card of that board), then "Other tags ›" as plain text, which shows the rest in place and becomes "Fewer tags". A chosen tag always shows; changing the board changes the list; "+ Add tag" stays last |
| 133 | Grey Low looked unselected | **Low is blue by default**; on a device where Low still has the default grey it turns blue once; a colour chosen later stays |
| 134 | Archived and Deleted | **The title opens a small menu**: Archived, Deleted, and Main menu |
| 135 | How Windows and the phone connect (2026-12-28) | **Accounts and sync**: the accounts setup paused on 2026-11-29 resumes; sign in with the same email on both |
| 136 | Kind of Windows app | **A native app built with Tauri**, using the Edge engine already in Windows; the same project builds the Mac app |
| 137 | Who installs it | **The owner only, for now**: each build is a download from its GitHub run, not signed, so Windows warns once per install (More info → Run anyway). The Microsoft Store can come with the launch |
| 138 | The Mac | **Prepared, outside the Store**: a .dmg signed with a Developer ID and notarized by Apple, built on GitHub's Mac; it runs once the owner has made a Developer ID certificate |
| 139 | Reminders | **The phone only**: Windows shows the tasks but never notifies, so nothing rings twice |
| 140 | Updates on Windows | **Download each build**; running it updates the installed app and keeps its data |
| 141 | App lock on Windows | **The PIN only**; Windows Hello can come later. *Replaced by decision 155: Windows Hello, and no PIN* |
| 142 | Add by voice on Windows | **Typed commands**: "Say or type" in the sidebar and Ctrl+K open the same sheet; the microphone shows only where the device can listen offline |
| 143 | The Windows app's name | **"Stack'd Minimalist"** in the Start menu, the taskbar and the window title |
| 144 | Where the iPhone keeps the session token | **The Keychain, through a small plugin of our own** in this repository; no outside code holds the token |
| 145 | Where Windows keeps the session token | **Windows Credential Manager**, through a few lines in the app's own Rust code |
| 146 | The Windows icon (G-1) | **A: the red tile as on the iPhone**, white mark, with Windows' rounder corners |
| 147 | Uninstalling on Windows (G-3) | **The data is kept**, with Windows' "Delete the application data" box unticked; ticking it wipes the PC's copy |
| 148 | Claude's choices for the Windows app (G-2) | **All agreed**: installs for the current Windows user, no administrator rights; one window (opening it again brings it forward); it keeps its size and place; closing it quits; links open in the browser; smallest window 400 × 600 (the phone layout below 900 px wide) |
| 149 | The page the app opens on (2026-12-30) | **All open tasks**, on every device; it was the last open board. A card opened from there and archived or deleted leads back there |
| 150 | The bottom bar with that page | **A: Tasks is All open tasks**, lit there and one tap away from anywhere; a board is opened from Boards, which is lit while one is open. Chosen from a mock-up; the other option kept Tasks on the last board |
| 151 | Coming back to an app the iPhone kept alive | **All open tasks after 30 minutes or more away**; sooner, the page you left. Not while a sheet or a dialog is open, a recording runs, something is being typed, or an import or export is under way. A wide window (Windows, the website) stays as it was left |
| 152 | The PIN's hash on the server | **10 000 rounds instead of 100 000**: Cloudflare's free plan stops a request after 10 ms of computing, and the old number took 16 to 28 ms, so creating an account could be refused at the PIN. Changed while there was no account; deployed on 2026-12-30 |
| 153 | The wording of the code email (first sign-in on build 32) | **"Your Stack'd verification code: 123456"**, and in the text the code alone on its line. The iPhone did not offer the code above the keyboard: it had arrived in Gmail, whose codes iOS takes from the notification since iOS 26, by rules Apple does not publish. The app's field is marked as it should be. A button in the email that opens the app signed in would not depend on that; left for after 1.7.0 |
| 154 | The PIN (2026-12-30; replaces PRD-accounts US-03, and decision 141) | **Removed completely**: a device signs in with the email code alone. Whoever reads the mailbox could already reset the PIN, so it added little. An email still tells of every new sign-in |
| 155 | App lock (replaces PRD-accounts US-07) | **Off until it is switched on, on each device**: Immediately, After 5 minutes, After 1 hour or Off. Face ID, Touch ID or the iPhone's passcode opens it; on the PC, Windows Hello. A browser has no lock |
| 156 | "Say or type" on a wide window (G4) | **A: a field at the top of the sidebar**, and Ctrl+K anywhere |
| 157 | Lists (owner's request, with Trello as the example) | **Bullets and numbers in descriptions and in notes**: two buttons after B I U S; "- " or "1. " starts one; Tab and Shift+Tab change the level; a pasted list stays a list. Word, PDF and Markdown exports keep them |
| 158 | Meetings on Windows (G-5) | **Recorded there too**, with the PC's microphone; the recording stays on that PC |
| 159 | The Plans page on Windows (G-4) | **The current plan with what is left, the plans with prices and no buttons**, and "Plans are bought in the iPhone app. They belong to your account, so they work on this PC too." |
| 160 | Changing a subtask's text (asked 2026-12-30; it was never possible, on any device) | **As a task's title:** tap the text, change it, Enter or a tap elsewhere saves, Escape cancels, and an emptied one keeps its text |
| 161 | Tags on an open task (asked 2026-12-30) | **As in New task (132):** the board's own tags and the task's, then "Other tags ›", which shows the rest in place and becomes "Fewer tags". The same on the voice card. A note has no board and keeps showing all |
| 162 | The order of the launch (asked 2026-12-30) | **The web first**, at minimalist.stackdplatform.com, as soon as 1.7.0 passes its security review, with sign-in and sync. The plans stay hidden there until the iPhone app is on the App Store. The old github.io address then shows the "Stack'd has moved" banner |
| 163 | The first App Store version | **With the paid plans**, so transcripts, minutes and action cards work from day one. Offered and not chosen: a free launch, with or without Apple's on-device transcription |
| 164 | The Microsoft Store | **Public straight away**, from the first submission |
| 165 | Countries for the iPhone app | **EU, EEA and UK first**; wider later |
| 166 | A lawyer's read of the privacy policy and terms | **None: the owner takes that risk knowingly.** Claude checks both pages against what the app does; that is not legal advice. Replaces the lawyer steps in the earlier plans |
| 167 | How a store reviewer signs in | **One review account with a fixed code**, kept as a secret on the server and removed after each review; sample boards only, with a plan so the paid features show |
| 168 | Where recordings go to become text (H-3, asked 2026-12-30) | **AssemblyAI's EU address, deleted after use**, never the US one, where audio may train its models. Once the device has the transcript, our server deletes its copy and has AssemblyAI delete the recording and the text. The notice before the first Transcribe names AssemblyAI, the one before the first Summarise names Anthropic; each is shown once |
| 169 | Who the privacy page and terms name (H-1, asked 2026-12-30) | **The person behind Stack'd Development Studio, with city and country**, not the street |
| 170 | The review account's address (H-2, asked 2026-12-30) | **One at our own domain, without a mailbox.** The address and its code are server secrets, not in this public repository |
| 171 | The website, stackdplatform.com (asked 2026-12-30) | **The studio's own site, with both apps:** a home page that shows one app after the other and then what the studio can do, and a page each for Finance (`/finance`, today's home) and Minimalist (`/minimalist`). Offered and not chosen: two cards side by side, a short index |
| 172 | When the new website goes live | **The day Minimalist opens on the web**, with "Open the web app", and "Coming soon" for the iPhone and Windows |
| 173 | Minimalist's web address | **minimalist.stackdplatform.com**, not app.stackdplatform.com: Finance's bank connection already expects its own web version there |
| 174 | Who the website speaks to | **People who use the apps.** No offer to build apps for clients |
| 175 | The studio's logo on the website | **The three layers alone**, which both app logos share |
| 176 | The website's languages | **All five**, Minimalist's page included, with a line that the app is in English for now |
| 177 | The exact words for decision 169 (given by the owner, 2026-12-30) | **Eugenio Maria Calvaresi, Stack'd Development Studio, Ermesinde, Portugal**, on the privacy page and in the terms |
| 178 | How people get the Mac app (in place of 138) | **The Mac App Store**, on the iPhone app's store page, with the same subscriptions. Not a download, and not the iPhone app in a small window |
| 179 | Trying it before it is public | The owner has **a Mac with an Apple chip** and tries each build through TestFlight |
| 180 | When the Mac app comes out | **Right after the iPhone app is approved**; prepared and tried before |
| 181 | Which Macs | **Apple chips only**, macOS 13 or later |
| 182 | How it behaves | As Windows, with the Mac's own ways: Cmd+K; closing keeps it in the Dock and Cmd+Q quits; Touch ID or the Mac's password, off until turned on; reminders stay on the phone; recording; exports ask where to save; "Stack'd Minimalist" and the red tile in the Mac's icon shape |
| 183 | The Mac icon (I-1), from a picture of three | **The iPhone's red tile, in the Mac's shape**: the same mark at the same size |

---

## 03. A — Swipe left from the menu

**Today.** A swipe right on Board, List, Notes, Meetings, Archived, Deleted
or Settings slides the menu in (`app.js`, `peekMenu`). The only way back is
to tap something in the menu. The page you were on is forgotten.

**Wanted.** The menu remembers the page it was opened from. A swipe left
puts that page back, exactly as it was.

- **A-1** Opening the menu, by swipe or by the Boards button, records where
  you were: the screen, and with it the board and its view (List or
  Kanban), or the folder (Archived or Deleted).
- **A-2** On the menu, a swipe left that starts anywhere follows the finger:
  the menu slides off to the left and the remembered page shows under it.
  Letting go past the same distance or speed the swipe right uses completes
  it; otherwise the menu springs back.
- **A-3** The page returns with its scroll position, as it was left.
- **A-4** A tap on a menu row still opens it. Holding a row still works as
  now. A mostly vertical drag scrolls the menu.
- **A-5** If the remembered page is gone (its board was deleted or archived
  from the menu), the swipe goes to the current board instead.
- **A-6** The memory lasts until the app is closed. Opened cold on the
  menu, a swipe left does nothing.
- **A-7** After swiping back, a swipe right opens the menu again, and so on.
- **A-8** No change on wide screens, where the menu is a sidebar.

Built with the same finger-following code as the swipe right
(`src/ui/gestures.js`), mirrored, so the two feel alike.

**Built and agreed, 2026-11-26** (`app.js`, `src/ui/gestures.js`,
`styles/screens.css`; decision 26). Checked at 375 px with simulated
touches:

| Case | Result |
|---|---|
| Settings scrolled 600 px, menu by the Boards tab, swipe left from a board row | Back on Settings at 600 px (A-1, A-2, A-3) |
| Kanban scrolled to the third lane, menu by a swipe right, swipe left | Back on the board at the same lane |
| Swipe right again, swipe left again | Menu, then the page, each time (A-7) |
| A short slow swipe | Springs back to the menu |
| A short fast flick | Completes |
| A tap on a board row | Opens the board (A-4) |
| A press of 450 ms, then a drag | Lifts the row to reorder; no swipe (A-4) |
| Out and back to where the finger started, on a board row | Stays on the menu; opens nothing |
| A mostly vertical drag | Not a swipe (A-4) |
| The board it came from is no longer the current one | Goes to the current board, from the top (A-5) |
| Swipe right on the menu; swipe left on a page; a sheet open | Nothing |

One change to existing behaviour, needed for "rows included": the release
that ends a swipe is never a tap on the row under the finger. Not checked
here: how it feels under a real finger, and A-6 after the app is closed and
reopened. Both are for the TestFlight build.

## 04. B — Settings

### B1. Toggles (decision 9)

Theme's toggle sits to the right of its title; Date format's is too wide
for that, wraps, and ends up pushed right. In both cards the toggle moves
to its own line under the title and spans the card, with three equal
segments. The same rule applies to any later toggle in Settings.

### B2. Text sizes (decision 12)

Measured on the page today: 6 sizes in 10 size-and-weight combinations.

| Today | Where | Becomes |
|---|---|---|
| 24 px / 800 | Page title | unchanged |
| 18 px / 800 | Plan names (Free, Plus, Pro, Max) | 16 / 700 |
| 16 px / 700 | Row titles, prices, name fields | 16 / 700 |
| 14 px / 400 | Row sub-lines | 14 / 400 |
| 14 px / 600 | Plan allowance lines | 14 / 400 |
| 14 px / 700 | Buttons | 14 / 700 |
| 12 px / 700 | Toggle segments | 12 / 700 (decision 23) |
| 12 px / 700 caps | Section labels, "Stack'd" kicker | 12 / 700 caps |
| 12 px / 400 | Footnotes, usage bar lines | 12 / 400 |
| 11 px / 700 | The "On" tag | 12 / 700 |

Result: 16 for names and prices, 14 for secondary text and buttons, 12
for labels, toggles and footnotes. Two weights, 700 and 400. Only Settings
changes, and the plan cards in the paywall sheet with it (decision 24).

**Built and agreed, 2026-11-26** (`styles/screens.css`). Measured at 375
and 1280 px, light and dark: six size-and-weight pairs under the title
(16/700, 14/400, 14/700, 12/700, 12/700 capitals, 12/400); both toggles
303 px wide with 17 px each side and three 98 px parts; every gap 12, 8 or
24 px; the plan footnote 8 px under the Max card, where it was 8 px over
it. Not seen: the signed-in Account rows and the Face ID toggle, which
need an account and a phone; they use the same rules.

### B3. Spacing

The footnote under the plan cards sits against the Max card because
footnotes pull themselves up by 8 px, which is right under a card with a
bottom margin and wrong under the plan grid, which has none. One rule for
the whole page:

- section label → its card: 12 px
- card → card inside a section: 12 px
- card or grid → its footnote: 8 px
- footnote or last card → next section label: 24 px

Checked by measuring every gap on the page, phone and wide.

## 05. C — Task description (decision 1)

- **C-1** A task has a description, formatted like a note (decision 15):
  bold, italic, underline, strikethrough and line breaks, through the same
  cleaning notes use (`src/richtext.js`). No lists, links or headings,
  because notes have none.
- **C-2** It is edited in the open task, in a card of its own between the
  fields and Subtasks (decision 27), with the notes formatting row (bold,
  italic, underline, strikethrough) and a Done button, shown while the
  caret is in the text. An empty one shows as "Add a description…". The
  New task sheet has no description field (decision 30).
- **C-3** Search finds text in descriptions.
- **C-4** It is in the Stack'd file, in sync, in copy and move, and in every
  export format.
- **C-5** Board cards and list rows show a small mark, three short lines,
  when the task has a description, never the text. It sits at the end of
  the line with the date, priority and labels (decision 28). The wide
  table has no such line: there the mark follows the title.
- **C-6** At most 20,000 characters. An archived or deleted task shows its
  description as text, not editable.

**Built and agreed, 2026-11-26** (decision 31). Checked in the browser at
375 and 1280 px: typing saves by itself half a second after the
last key without moving the caret; a redraw while typing (a subtask
ticked) loses nothing; bold from the row and from Ctrl+B; pasted markup is
cleaned; Escape and Done leave the text; the mark shows in List, Kanban
and the table; search finds a word that is only in the description; a copy
carries it; an archived task shows it read-only. New automated checks in
`npm run check` cover cleaning, the 20,000 limit, copy, quiet saving,
search, the Stack'd file and the 1.6.0 protection below.

**Devices still on 1.6.0** (checked in `src/sync.js`, 2026-11-26). An old
device drops the field when a task arrives, and does not send the task back
by itself, so nothing is lost while it only reads. But when it edits that
task (ticks it, renames it), it sends the whole task without the
description, and the account takes that as the newest copy. Protection,
agreed as decision 29 and built, with no server change: once a task has
had a description, 1.7.0 always writes the field, even emptied; a task
that arrives with no such field at all came from an old device, so 1.7.0
keeps the description it has and sends the task back in the same sync,
with the old device's edit. A description emptied on purpose on a 1.7.0
device stays empty. Tasks from before 1.7.0 are not given the field on
load, so the update does not send every task of an account again. Covered
end to end against the real server code in `scripts/check-sync.mjs`; the
check fails when the protection is switched off. The same applies to
Remembered imports in the settings record (§06.4).

## 06. D — Settings › Data

The "Your data" card and its "Import a Stack'd file" row go. The
"Developer" fold stays where it is and holds only the server address, as
now. A new section takes the card's place, as in Stack'd Finance:

```
DATA
┌──────────────────────────────────────────────┐
│ (⇄) Import and export                      › │
│     Bring in a file or send your tasks to    │
│     another app.                             │
├──────────────────────────────────────────────┤
│ (shield) Backup                            › │
│     Save everything in one file, or restore  │
│     one.                                     │
├──────────────────────────────────────────────┤
│ (list) Remembered imports                  › │
│     What Stack'd remembers from your imports.│
└──────────────────────────────────────────────┘
```

Each row is a button with its own new icon (decision 43). The third row is
called "Remembered imports" (decision 33). The section is shown signed in
and signed out, and not at all on the old github.io address, which is for
leaving (decision 37).

**Import and export** opens a sheet, as in Finance: the title, the line
"Bring tasks in from a file, or send them to another app.", and three equal
buttons, **Import file**, **Export file**, **Cancel**. Until phases 5 and 7
are built the first two are shown switched off, with a line under them that
says so (decision 35); both go before release (§10, phase 8).

**Backup** and **Remembered imports** open pages of their own under
Settings, with a back arrow that returns to Settings where it was left
(decision 32). A swipe right on such a page opens the menu, as on
Settings, and the swipe left on the menu comes back to the page.

**Built and agreed, 2026-11-26** (decision 44): `src/ui/data.js`
(the section, the sheet, the two pages), `src/files.js` (the one place
that hands a file over), `src/backup.js`, `src/ui/settings.js`,
`src/ui/shell.js`, `src/ui/primitives.js` (a dialog with one button, for
what must be read in full). Checked in the browser at 375 and 1280 px and
on the old-address test server. One independent review of the change
found one gap (no backup possible when only shared boards are in use) and
five small points (focus after a dialog closes, a silent press after a
sign-in in another tab, one misleading sentence, two weak checks); all six
are fixed and covered by `scripts/check-backup.mjs` or re-tested in the
browser.

### 06.1 Import: the guide

**Built 2026-11-26 and agreed 2026-11-27** (decision 49) for CSV and JSON.
Excel and XML were built and agreed on 2026-11-27 (phase 6, decisions 50
and 51). As built:

- **Starting.** Import file in the sheet opens the system's file picker;
  the file is read on the device. A file over 12 MB, an empty one, one with
  no rows or one that is not CSV, Excel, JSON or XML gets a dialog that
  says so and ends "Nothing was changed."
- **Pages** (decision 45), each with "Step n of m", a back arrow that keeps
  the answers, a close button and one button at the bottom. A step that
  does not apply is not shown, so a plain list of tasks can be three steps.
  1. **Which part**, only for a file made of several lists of things
     (decision 46): the guide lists the parts with their sizes, suggests
     the one that holds the tasks, and uses the others to turn ids into
     names: a task's list, its people, its checklists. For an Excel file
     with several sheets that have rows the page is **Which sheet**
     (decision 50): each sheet with its number of rows and first column
     names, the first one chosen. Hidden sheets and sheets with no rows
     under their column names are not listed.
  2. **Columns.** Eleven fields: Title, List, Description, Labels,
     Priority, Due date, Start date, Done, Archived, Checklist, Link or
     number. Each shows the column Stack'd placed on it and a sample value;
     a tap changes it. Placing is by the columns' names (many spellings
     known, compared without capitals or punctuation) and, among fitting
     names, by which column has values. A title is required.
  3. **Where.** A new board, named after the file, or one of the person's
     own boards. Shared boards are not offered. A name already in use is
     refused with the reason.
  4. **Lists.** Each list of the file with its number of tasks: a new lane
     of its name, one of the board's lanes, or Done. A list called Done
     goes to Done. A new board gets exactly the lanes its lists ask for.
  5. **Labels.** Each label: keep, turn into one of the priorities, or
     leave out. A colour written after a name, as in `home (blue_light)`,
     is dropped.
  6. **Dates**, only when a date such as 03/04/2026 can be read two ways:
     day first or month first, each shown on a date from the file.
  7. **Review.** How many tasks go where, how many new lanes and labels,
     how many are marked complete; the cards imported before, with Skip or
     Import anyway (decisions 17 and 47); the archived cards, with Leave
     out, Import as archived or Import as open; the first three tasks as
     they will look; and what is not imported, by column and number of
     rows. The button says "Import 253 tasks".
- **After.** The board opens with "Imported 253 tasks into Work" and
  **Undo**, which takes back exactly what was added: the tasks, the lanes
  it made if nothing else is in them, the board it made if it is empty.
- **What a value becomes.** Text other tools keep as Markdown becomes a
  description: bold, italic and struck text are formatting, a link is its
  text and address, anything in angle brackets is text. Dates are read as
  2026-12-01, 03/04/2026, 28 Nov 2026 or December 5, 2026, with a time if
  there is one; a moment with a time zone is read in the device's zone. A
  checklist is one item a line, ticked when it starts `[x]` or ends
  "(done)". Yes and no are TRUE, yes, 1, x, done and the like.
- **Imported before.** A task made by an import keeps the file's link or
  number out of sight, to recognise the card next time. It is kept with
  the file's layout, so the numbers 1, 2, 3 of one kind of file are not
  those of another, and a column is only taken as the link when none of
  its values comes twice. With no such column, a card counts as imported
  before when a task of the same title is in the lane its list goes to.
  Devices still on 1.6.0 are handled as for descriptions (§05).
- **Limits.** 5,000 rows, 200 columns and 12 MB a file, 50 new lanes an
  import; Stack'd as a whole holds 20,000 tasks, notes and meetings, which
  is what an account holds. An import that would pass that, or that the
  device has no room for, is refused with the reason, adds nothing and
  leaves the guide open.
- **Excel** (phase 6). A `.xlsx` file is read without a library: it is a
  zip of XML, unpacked on the device. Every cell becomes text, as a CSV
  would have it: a date cell is read as 2026-12-01 or 2026-12-01 09:00
  whatever format the sheet shows it in, a time of day as 09:00, a ticked
  cell as TRUE or FALSE, a formula as its last result, a number as it was
  typed (0.3, not 0.30000000000000004). Amounts of money and lengths of
  time stay numbers. A sheet with more than 5,000 rows is listed with its
  size and refused when chosen; the other sheets can still be imported.
  An older `.xls` file, or one protected with a password, is refused with
  what to do: open it in Excel and save it as `.xlsx`.
- **XML** (phase 6). A list of records: each task an element, each field
  an element or an attribute inside it, whatever the names. Values padded
  with spaces and line breaks are trimmed. An element that only wraps
  others of one name (`<cards>` around each `<card>`, `<labels>` around
  each `<label>`) is read as that list, so a file with one task reads
  like a file with many. A file with several lists of records gets the
  Which part page, as a JSON file does. Excel's older "XML Spreadsheet
  2003" is refused with what to do.
- **Files are not trusted.** Nothing in a file is run, fetched or
  expanded: a zip's parts are unpacked up to a limit each and 96 MB for
  the whole workbook, so a small file cannot fill the device's memory;
  XML entities a file declares are never looked up; an XML file holds up
  to 1.5 million elements; reading takes time in proportion to the file's
  size.
- **Other files.** Anything that is not CSV, Excel, JSON or XML is refused
  by name. A file written in UTF-16 or Windows-1252, as some spreadsheets
  do, is read as such.

Checked in the browser at 375 and 1280 px on made-up files: a table as a
board tool exports it, a file of several parts, dates read two ways, the
refusals, Undo, a second and a third import of the same file, a device
with no room. Automated in `scripts/check-import.mjs`, `check-store.mjs`,
`check-sync.mjs` and `check-backup.mjs`. No real export is in the
repository.

One independent review of the code found no way for a file to put markup
on the page, and six defects that were fixed before the owner saw the
result, each now covered by a check: an import the device had no room for
was reported as done; a crafted cell could keep the page busy for minutes;
answering Dates could skip to Review; a number that happened to equal an
id was taken for a pointer in a file of several parts; a column of
repeating numbers was taken for the link; and several ways of writing a
date and time were misread (a.m. and p.m., written time zones, midnight
with a zone, two-digit years). Known and left: when the same list is
forgotten on one device while a 1.6.0 device and a third device are in
play, it can come back; and a file's separator is judged on its first six
rows.

Phase 6 was checked in the browser at 375 and 1280 px on a made-up
workbook of two sheets and the same cards as XML: the Which sheet page,
the columns placed, the import, Undo, a second import that skips what is
there, and the refusals. One independent review of the two readers found
no way for a file to put markup on the page or to change how records
behave, and these defects, fixed before the owner saw the result and
covered by checks: a long tag with no value in it kept the page busy for
minutes; a 3 MB workbook could hold 3 GB of memory; a wide XML file took
time that grew with the square of its size; fields written as attributes,
lists inside a wrapper, a single subtask and name and value pairs were
lost or misread; amounts in some currencies and lengths of time were
taken for dates, and a time of day for a day in 1899; numbers kept the
long tail a computer stores; a workbook whose parts are not at the usual
places lost its text; one sheet too long refused the whole file. Known
and left: a workbook written in the ZIP64 form is refused as not a
workbook; in an XML file, a single item inside an element that also holds
other things is read as a field, not as a list of one. The owner's own
files were no longer on the computer when phase 6 was built, so they are
checked on TestFlight (decision 49).

Formats: CSV, Excel (.xlsx), JSON, XML (decision 2). All read on the
device; nothing is uploaded. A file is untrusted: every value is rebuilt
through the same cleaning the Stack'd file import uses.

| Step | What the user sees | Skipped when |
|---|---|---|
| 1 File | Pick a file. Stack'd says what it found: "A table with 35 columns, 265 rows", and which columns it could place by itself | never |
| 2 Columns | Which column is the title, list, description, labels, due date, start date, done, archived, checklist. Columns are placed by their names and by what is in them (decision 18), not by the tool. A layout seen before arrives filled in (§06.4) | every needed column was placed and nothing is ambiguous |
| 3 Where | A new board (name it) or one of my boards (decision 3) | never |
| 4 Lists → lanes | Each list in the file: a new lane, or one of the board's lanes. A list called Done goes to Done | new board, and the file has lists |
| 5 Labels | Keep as labels (default). Optionally, a label becomes a priority, or is dropped | file has no labels |
| 6 Dates | Day-first or month-first, asked only when the file leaves it unclear (03/04/2026) | dates are unambiguous |
| 7 Review | Counts, the first rows as they will look, how many are skipped because they were imported before (decision 17), and a plain list of what will not come in. **Import** | never |

After Import: "Imported 265 tasks into Personal", with **Undo**, which
removes exactly what was added.

**What a Trello card becomes**, as the worked example (from the six sample
files; the power-up writes 35 columns). The guide reaches this by the
columns' names, not because the file says Trello:

| Trello | Stack'd |
|---|---|
| Name | Title |
| List Name | Lane (step 4) |
| Desc | Description. Trello writes Markdown: `**bold**`, `_italic_` and `~~struck~~` become formatting; a link `[text](address)` becomes its text and address; list and heading marks stay as typed |
| Labels, written `name (colour)` | Labels; the colour is dropped |
| Due, Start | Due date and time, start date |
| Due Complete | Done (moves to the Done lane) |
| Closed | Archived, or left out: asked in step 7 |
| Check Lists / Check Items | Subtasks |
| Pos | Order within the lane |
| Url / Short Link | Kept unseen, to skip a card that was imported before (decision 17). A file with no such column: §11, phase 5 |
| Date Last Activity | Edited date |
| Members, comments, attachments, votes, location, cover, reminder | Not imported; step 7 says how many cards have them |

Notes on the six samples, all read on 2026-11-26:

- **CSV.** Quoted cells that run over several lines; `TRUE`/`FALSE`.
- **JSON.** Empty fields are left out; names have spaces.
- **XML.** `<base><element>`, names with hyphens, values padded with
  line breaks and spaces.
- **Excel.** Two sheets, Cards and Summary; the guide reads the first and
  offers the others. The headings differ from the CSV's for the same
  columns (List / List Name, Description / Desc, Archived / Closed, Due
  complete, Last activity), two headings appear twice (Comments,
  Description), yes and no are `Yes`/`No`, and dates are Excel day numbers
  with a date style. So one tool writes three spellings of the same
  layout, which is why columns are placed by logic and not by name alone.
- **Word.** Not a Word document: a web page saved with the `.doc` ending.
  Export only, so only its layout matters (§06.2).
- **PDF.** Nine pages: a cover, then one block per card under its list.
- The PDF and Word files show a due date on every card (28 Nov to 20 Dec
  2026). The CSV, JSON, XML and Excel files of the same export have the
  Due column empty. The power-up loses it; the guide can only import what
  the file holds.
- The files hold 10 of 265 cards (the power-up's free limit), all in one
  list, and none has a checklist, a member, a comment, an attachment or a
  start date. How those are written is still not known (§13).

### 06.2 Export (decisions 6, 21 and 52 to 55)

**Built and agreed 2026-11-27** (decision 56). Tasks only. Export file in the
Import and export sheet opens three pages under Settings, laid out as the
import guide's (Step n of 3, back, close, one button at the foot):

1. **Boards and tasks.** Each live board with a box to tick and its number
   of tasks; the person's own boards are ticked at first, a board shared
   with them is offered, marked "shared with you", not ticked (decision
   54). Done tasks: Include or Leave out (Include at first); Archived
   tasks: Include or Leave out (Leave out at first), as two-way toggles
   like those in Settings. The foot says "189 tasks selected". Deleted
   tasks are never in the file; notes and meetings are not exported.
2. **Fields.** Fifteen fields with a box each, ten ticked at first
   (decision 53). Title is always in the file. **Reset** goes back to the
   ten. The foot says how many fields each row has.
3. **Type of file** (decision 21). Excel, CSV, PDF, Word, JSON and XML,
   each with a line saying what it is for; Excel is chosen at first. For
   PDF and Word, two toggles (decision 20): Group by list (By list, One
   list) and Subtasks (As boxes, As a list). The first three tasks as they
   will look. For PDF, a line when some tasks hold letters it cannot show.
   The button says "Export 189 tasks".

After **Export**, the file is made on the device and handed over (a
download in a browser); Settings comes back with "Exported 189 tasks as
PDF". The choices are kept for the next export until the app is closed.
The file is named after the board, or "stackd-tasks" for several, and the
day (decision 55).

Free for everyone, with no limit on tasks or exports (decision 14).

| Format | Made how | As built |
|---|---|---|
| CSV | Hand-written | UTF-8 with a mark so Excel reads accents; one row a task, the field names on the first row; a description with **bold**, *italic* and ~~struck~~ marks, a checklist one item a line with [x] or [ ], dates as 2026-12-01 09:00, Yes and No. A cell that starts with = + - or @ is written with a ' in front, so no spreadsheet runs it as a formula; the import guide takes it off again |
| JSON | Hand-written | An array of tasks, the field names as keys; labels a list, subtasks a list of { title, done }, true and false |
| XML | Hand-written | `<tasks>` with a `<task>` each, fields as elements named like the fields (`due-date`), `<labels><label>` and `<subtasks><subtask>` |
| Excel (.xlsx) | Hand-written zip + sheet XML (`src/formats/xlsx-write.js`) | One sheet, "Tasks"; the field names in bold on a first row that stays in place; a filter on every column; dates as real dates in the person's date format; a description keeps its bold, italic, underline and strike; text cells are never formulas |
| Word | A true `.docx` (decision 52; `src/formats/docx-write.js`) | A4. Word's own Heading 1 for each board and Heading 2 for each list, so the navigation pane lists them; each task a bold title, a grey line of what is known about it (labels, priority, due, start, done, repeat, reminder, created, completed: the fields ticked), its description with its formatting, its subtasks as boxes or a list |
| PDF | Hand-written (decision 7; `src/formats/pdf.js`) | A4, the same layout as Word in Helvetica, laid out and wrapped here; a page number at each foot. Letters outside Western European languages print as "?"; the Type of file page says so when it happens |

A file Stack'd exported as CSV, Excel, JSON or XML imports back through
the guide with every column it has a field for placed in step 1, and the
same tasks: titles, lists, labels, priority, dates and times, done,
subtasks and, except from Excel, the description's formatting (Excel's
formatted text comes back as plain text). Underline is kept only in Word,
PDF and Excel: other tools write no mark for it.

Checked on made-up boards: every format written and read back
(`scripts/check-export.mjs`, in `npm run check`); 5,000 tasks in all six
formats in about a second. The Excel file opened in Excel on Windows with
no repair, real dates in the person's format, the filter, the bold first
row and the formatted descriptions; a CSV cell starting with = shown as
text. The Word file opened in Word on Windows as a current document, not
in Compatibility Mode, with its headings. The PDF opened in the browser's
viewer. Numbers, Pages, Google Sheets and Docs, and Preview are checked
by the owner (§09).

One independent review of the export found no way for a task's text to
break a file, run as a formula or reach the page unescaped, and these
defects, fixed before the owner saw the result and covered by checks: a
task's title could be left alone at the foot of a PDF page; a ' the
person typed before = + - or @ was lost on the way back; *, _ and ~ typed
as text came back as formatting, and italic inside a word was lost; a
label with a comma in it came back as two; a subtask ending "(done)" came
back ticked; text like _x0041_ turned into a letter in Excel; a board
deleted while the pages were open was still exported; the PDF's title
and some letter widths were wrong; a day that does not exist, or one
before 1900, became another day in Excel; broken old data stopped the
Type of file page. The fix for the wide-screen button bar also applies to
the import guide, whose long pages ran under it (phase 5). Known and
left: a task due at exactly 00:00 comes back with no time; a list called
Done, Completed or Closed comes back as done (decision 17 reads it so); a
comma-separated CSV opens in one column in Excel set to a language that
separates with semicolons, where the Excel export is the one to use.

On iPhone and Android the file goes to the share sheet (Save to Files,
Mail, AirDrop), through the Filesystem and Share plugins (decision 13). In
a browser it downloads.

### 06.3 Backup (decision 4)

A page under Settings with two cards.

**Back up now** writes one file, `stackd-backup-2026-11-26-1405.json`
(decision 38): boards, tasks, notes, meetings with transcripts and minutes,
priorities, labels. Not in it, and the page says so:

- recordings;
- boards shared with other people, and their cards (decision 34): no other
  person's e-mail address goes into a file, and a shared board stays what
  it is, a board in its owner's account. The sentence shows only on a
  device that has a shared board.

A backup that could not be restored is not made: before the file is handed
over it is checked against everything a restore checks (size, number of
items), and a dialog says why when it fails. One case needs help to
restore: a device whose only boards in use are shared ones, with notes,
meetings or archived boards of its own. A restore needs one board in use,
so the file then carries an empty board called "Board" to stand in. Under the
card: "Last backup file made on 26/11/2026 at 14:05.", or "No backup file
made on this device yet." (decision 41). The time is noted only when a
file really was handed over; it belongs to the device, is not in the file,
is not synced, and a restore leaves it alone. A short message confirms:
"Backup file made".

**Restore a backup** replaces what is on the device with what is in a
backup file. The file is read and checked first; then one question,
"Replace what is on this device?", shows when the backup was made, what it
holds and what it replaces, says that archived and deleted items are
counted and how many recordings would go, with Cancel in focus (decision
40). Then "Backup restored".

Every refusal is a dialog titled "The backup was not restored", with the
whole sentence, and each ends "Nothing was changed." (decision 42):

| The file is | The dialog says |
|---|---|
| not a backup, or not readable | This is not a Stack'd Minimalist backup. |
| the file from Account › Export my data | This is the file from Export my data. It holds the account as the server keeps it and cannot be restored here. |
| a Stack'd Finance backup | This is a backup of Stack'd Finance, not of Stack'd Minimalist. |
| from a newer version | This backup comes from a newer version of Stack'd. Update the app, then restore it. |
| damaged | This file is damaged (what is wrong). |
| too large | This file is too large to be a Stack'd Minimalist backup. |
| too big for this device's storage | There is not enough room on this device for the backup. |

**Signed in** (decisions 16 and 36): Back up now works as above. Restore is
switched off, with "Not while signed in: your account is the copy of your
data." and, under the card, the way round: "To restore a file anyway: sign
out and choose Keep a copy, restore the file, then sign in again. At
sign-in, Merge sends the restored versions to your account and your other
devices; Use my account discards them." The signed-in Account card that
was also labelled "Your data" is now "Account data" (decision 39).

**The old address** (decision 37): the banner's "Download my data" writes
the same backup file, and a dialog says where it goes: "Open
minimalist.stackdplatform.com, go to Settings › Backup, press Restore a backup
and choose that file."

**Inside the iPhone and Android apps** a file cannot be saved until phase
8 (decision 13). Until then Back up now says so in a dialog and notes no
time: the app never claims a file it did not hand over.

### 06.4 Remembered imports (decisions 5 and 33)

**Built 2026-11-26 and agreed 2026-11-27** (decision 49). After every import
the guide keeps the answers for that file layout (its columns), by itself.
The next file with the same columns opens at Where, says that Stack'd
remembers it, and goes straight to Review; "Check the answers" walks
through every step again. A list or a label the file did not have before
brings its step back. The page lists one row per layout: its name, how
many columns, how often and when it was last used, and where each field
came from; the row's menu has Rename and Forget, and Forget can be undone.
Lanes are remembered by name, so the answers fit another board. Saved with
the account (decision 19) and in a backup (decision 48); whatever arrives
from the account or from a file is rebuilt field by field.

A page that lists what the guide has learned, one row per file layout,
named after its columns or by the owner: "35 columns: List Name, Name,
Desc… · used 3 times · last 26 Nov 2026". A row opens to show the
remembered answers (columns, lists → lanes, label choices, date order) and
can be renamed or deleted. On the next import of a file with the same
columns the guide arrives filled in and stops only at Where and Review.

Synced with the account (decision 19): the layouts travel in the settings
record, next to priorities and labels, so an import set up on the laptop is
remembered on the phone. Only the answers are kept, never the file or its
rows. A device still on 1.6.0 is handled as in §05.

## 07. Out of scope

- Importing PDF or Word. Exporting notes or meetings.
- Automatic or scheduled backups. Hand-written import rules.
- Reading a board straight from another tool's account.
- Readers written for one named tool (decision 18).
- Label colours. Card members, comments and attachments.
- Lists, links and headings inside a description (notes have none).
- A cover page, an accent colour or a title field in Word and PDF.
- Text sizes outside Settings.

## 08. Engineering notes

- No new JavaScript libraries. New modules, each testable under Node like
  `src/backup.js`: `src/formats/csv.js`, `xlsx.js`, `xml.js`, `docx-write.js`,
  `pdf.js`, `zip.js` (the reader in `src/docx.js` grows a writer), and
  `src/importer.js` (recognise, map, clean), `src/exporter.js`.
- New checks in `npm run check`: each format written then read back; the
  importer against made-up fixtures in the six sample layouts. The owner's
  real files are not committed: the repository is public.
- The service worker's file list grows; `app.bundle.js` is rebuilt.
- Import is new untrusted input: `/security-review` before the version
  bump, as for every release.

## 09. Risks

| Risk | What is done about it |
|---|---|
| Saving a file from inside the iPhone app | Today's download link does not work in the app's web view. Needs two official Capacitor plugins (Filesystem, Share). Cannot be verified without a device: a TestFlight build, then the owner's check |
| How the swipe left feels on the iPhone | Same code as the swipe right, which took several builds to get right. Checked in the test browser, then on the owner's phone |
| Description or automation lost when a 1.6.0 device edits (§05) | Checked: it can happen. 1.7.0 keeps and re-sends what an old device left out; agreed in phase 3 |
| Hand-written Excel, Word and PDF opening everywhere | Each is opened in Excel, Word, Pages, Numbers, Preview and a browser's PDF viewer before it is called done; the owner opens them too |
| Columns never seen with a value: checklists, start date, members (§06.1) | Not blocking, since columns are placed by logic and the guide asks when unsure. A file with those filled in would still let the checklist reading be tested on real data (§13) |
| Long boards: importing 5,000 cards | Import in one commit, measured; the board already pages at 100 |

## 10. Order of work

Each phase: options shown → owner agrees → built → shown → owner agrees.

| Phase | What | Shown for agreement as |
|---|---|---|
| 1 | B: Settings toggles, sizes, spacing. **Done and agreed** (decisions 22 to 25) | Before and after screenshots, phone and wide, light and dark |
| 2 | A: swipe left. **Done and agreed** (decision 26) | Pictures of the swipe half way in the test browser, then TestFlight |
| 3 | C: task description. **Done and agreed** (decisions 27 to 31) | Mock-ups of the task detail, three options; then the built screens |
| 4 | D: Data section, the sheet, Backup. **Done and agreed** (decisions 32 to 44) | Mock-ups, then the working pages |
| 5 | D: Import guide for CSV and JSON, files made of several parts, Remembered imports. **Done and agreed** (decisions 45 to 49) | The guide, step by step, on made-up files |
| 6 | D: Import of Excel and XML. **Done and agreed** (decisions 50 and 51) | The same files in those formats |
| 7 | D: Export, six formats. **Done and agreed** (decisions 52 to 56) | The pages, and one file of each format to open |
| 8 | iPhone saving, QA, security review, version, release notes. QA includes: no switched-off button and no "being built" line left in the Import and export sheet (done in phase 7). **Under way** (decisions 57 to 60): saving in the native apps and the legal pages are done; TestFlight build 20 (1.5.0) is uploaded for the phone test; Brevo is in the server (decision 61), waiting for the owner's Brevo account, DNS and key; then turning accounts on, the security review, version 1.7.0 and the release notes | TestFlight build |
| 9 | E: speech on the iPhone, tried first because it is the least certain part. **Built, waiting for a TestFlight build**: the plugin's source is read (§14.7), `src/speech.js` and its check are in, and Settings had a temporary "Voice test" row (**removed on 2026-12-26, before the release**; the pause stays at 1.5 s, decision 82). The plugin's source is read first (decision 73). Then a bare test page that shows the words heard, with a switch for the pause (0.5, 1, 1.5 s), on a TestFlight build | The owner speaks ten sentences on the phone, says what came out and picks the pause |
| 10 | E: reading the sentence. Adding a task, a note, a board (§14.4), finding names (§14.5), dates. **Built, shown for agreement**: `src/voice/` (match, when, parse), 63 sentences in `scripts/voice-cases.mjs` asserted by `check-voice` and written out in `docs/voice-sentences.md` | A table of sentences and what each one becomes; the owner adds their own sentences |
| 11 | E: the tile, the listening panel, the card (§14.3, §14.6) | Mock-ups with options, then the working screens, typed and spoken |
| 12 | E: changes and delete (§14.4), the privacy page, QA | The working screens; a TestFlight build |

Phases 9 to 12 come before the rest of phase 8: the security review, the
version and the release notes cover part E too.

## 11. Still to decide, asked when the phase starts

The nine questions of the first draft (O-1 to O-9) were answered on
2026-11-26 and are decisions 13 to 21. What is left is asked as a question
when its phase starts, and the answer goes into §02.

All of them are answered (decisions 50 to 55 for phases 6 and 7). Anything
phase 8 brings up is asked the same way. Part E's questions E-1 to E-16
are answered too (decisions 71 to 87); the few left are in §14.11.

## 12. Agreement points

Nothing reaches `main` without the owner. Commit and push only when asked.
A design the owner has not seen is not built; a build the owner has not
seen is not done.

## 13. Confidence

| Part | Confidence | What it rests on |
|---|---|---|
| B Settings | 95% | Measured in the browser; a matter of taste, shown first |
| A Swipe left | 85% | Logic is certain; the feel on the iPhone is not |
| C Description | 85% | The old-device question in §05 |
| D Import: CSV, JSON, XML | 90% | Sample files read; some columns never seen with a value |
| D Import and export: Excel | 85% | Hand-written; the sample is now read (two sheets, day-number dates) |
| D Export: Word, PDF | 80% | Hand-written; both samples now read, layout known; must open cleanly in several apps |
| D Saving files on the iPhone | 65% | Plugins agreed; cannot run on a device here |
| **Overall, A to D** | **about 85%** | |
| E Add by voice | about 75% | Broken down in §14.12 |

Where the six points of the first draft stand (2026-11-26):

1. The three missing samples: **received and read.**
2. A full board export: **not received.** The six files sent the second
   time are the same 10-card export as the first (written 10:55 to 10:57).
   No card in them has a checklist, a start date, a comment or an
   attachment, and none is archived. Not blocking: checklists and the rest
   are tested on made-up files, and on a real one if it arrives.
3. The nine answers: **done**, decisions 13 to 21.
4. Agreement on each design: asked phase by phase (§11).
5. and 6. The iPhone checks and opening the exported files: **the owner,
   on one TestFlight build at the end.** Until then those two parts stay
   at the confidence above.

---

## 14. E — Add by voice (decisions 62 to 87)

Added on 2026-11-29. **A draft for the owner. Nothing is built.**

### 14.1 What it is

A fifth tile in the "+" menu, **Add by voice**. The person says one
sentence. The device turns the speech into text, the app reads the
sentence with rules written into it, and a card shows what was understood.
Nothing is saved, changed or deleted until the card is confirmed.

No audio and no text leave the device. It needs no connection, no account
and no plan. No recording is kept: the sound is gone when listening stops,
and the sentence is dropped when the card closes.

What it is not: a language model, or a conversation. It reads the kinds of
sentence listed in §14.4, in many wordings. A sentence outside them gets
"I did not understand that", the words heard, and a way to try again or to
open the usual form. It never guesses.

    speech ──(the device)──▶ text ──(rules in the app)──▶ card ──(Add)──▶ saved

### 14.2 Why rules and not a model (decision 63)

A language model that runs on a phone is a download of 1 to 2 GB, is slow
or missing on most phones, and gives answers that cannot be tested one by
one. Rules work on every device, answer at once, add nothing to download,
and each sentence can be checked in `npm run check`. The cost is that only
the sentence kinds below are understood.

### 14.3 The tile and the listening panel

- The "+" menu gets a fifth tile with a microphone icon: under the four,
  across the full width, as one horizontal tile (decision 80).
- A tap opens the listening panel over the blurred page. A long press on
  "+" opens it directly, without the menu (decision 87). First use: the
  device asks for the microphone and, on the phones, for speech
  recognition. The panel says first, in one line, that the words stay on
  the device.
- A buzz when listening starts (decision 83). The words appear as they are
  heard. Listening ends after a pause of 1.5 seconds or at once on a tap;
  the pause is tuned on the phone in phase 9 (decision 82).
- The panel always has a text box (decision 81): where the device has no
  offline speech, it is the only way in; elsewhere it corrects a misheard
  word.
- "What can I say?" opens a short list of example sentences, one or two
  for each kind in §14.4 (decision 84).
- Refused permission: the panel says where to switch it on, and typing
  still works.

### 14.4 What can be said

A sentence starts with what to do. The other parts can come in any order.
A part is only taken out of the sentence when it matches something real: a
board, a column or a priority that exists, or a date. "Add reply to Ana"
stays one title when no board is called Ana.

| Kind | Examples | Becomes |
|---|---|---|
| Add a task | "Add buy milk to Home with high priority for tomorrow" · "New task call the dentist, Friday" · "Add pay rent on Work, in Backlog, due the 5th" | A task: title, board, column, priority, due date |
| Add a note | "Add a note about the dentist: ask for the x-ray" · "Add a note about parking on level 3" | A note: the title, then the text. With nothing after the title, the text is empty (decision 74) |
| Add a board | "Add a board called Garden with columns Ideas, Buying and Planting" · "New board Trip" | A personal board. Done is always the last column; with no columns said, the usual three |
| Change a task (decision 77) | "Mark buy milk as done" · "Reopen buy milk" · "Move buy milk to In Progress" · "Move buy milk to Work" · "Set buy milk for Friday at 3 pm" · "Make buy milk high priority" · "Repeat buy milk every week" · "Label buy milk shopping" · "Remind me about buy milk the day before" · "Rename buy milk to buy oat milk" | One change to one task |
| Delete (decision 78) | "Delete buy milk" · "Delete the note about parking" · "Delete the board Garden" | The task, note or board goes to Deleted, where it can be restored, as when deleted by hand. For a board, the card says how many tasks go with it |

Notes and boards are added and deleted by voice, not edited.

Words for the parts of a task (decision 75):

- Board: "to", "in", "on" and a board's name. None said, or a name that
  matches no board: a modal asks which board (§14.5).
- Column: "in" and a column's name, on the board chosen.
- Priority: the person's own priority names, as in Settings ("high
  priority", "priority high", "with high priority").
- Date: today, tomorrow, a weekday, "next Friday", "next week", "in 3
  days", "the 5th", "5 December", "December 5th".
- Time: "at 3 pm", "at 15:30", "at noon".
- Repeating: the app's own choices ("every day", "every week", "every
  month", "every year").
- Labels: "label shopping", "tagged shopping and home": existing labels
  are matched; a new one is shown as new on the card.
- Reminder: the choices the schedule sheet offers ("remind me the day
  before", "remind me at 9").

One thing per sentence. "Add milk and add bread" is not split in 1.7.0.

### 14.5 Finding names

Speech mishears names. A spoken name is compared with the real ones
without capitals, accents or punctuation, then by how close the letters
are, so "wrk" or "works" finds Work.

- One clear match: used, and shown on the card.
- Several close ones (two boards, or three tasks called "call Ana"): the
  card lists them and the person taps one. Nothing is picked for them.
- No board said, or a board that does not exist: a modal asks for it, with
  the person's boards to pick from, the closest names first, and the open
  board first when none was said. It does not offer to create a board
  (decision 76). The same modal asks for anything else the action cannot
  do without, such as which task when none matches.
- Changes and delete look among tasks that are not archived or deleted,
  on personal and shared boards alike (decision 79). On a shared board,
  voice may do what the person may do there by hand, and no more.

### 14.6 The card (decision 66)

- Adding: the card shows each part on its own line (what, board, column,
  priority, due). A tap on a part opens the same picker the New task sheet
  uses. **Add** saves, **Cancel** drops it. "Edit in full" opens the usual
  sheet, filled in.
- Changing: the card names the task and its board, and the change as
  before → after ("Due: none → Friday 4 December").
- Deleting: the card names the task and its board and says it can be
  restored from Deleted. The button says **Delete**; Cancel has the focus.
- After any of them: the panel closes, with a buzz and a short message at
  the bottom with **Undo** (decisions 83 and 86).
- Not understood: the words heard, "Try again", and "Open the form".

### 14.7 Speech, device by device (decision 64)

| Where | Speech to text | Offline |
|---|---|---|
| iPhone app | Apple's recognition through a native plugin, told to stay on the phone | Yes, when the phone has English dictation on it (it does when English is one of its languages). Otherwise typing |
| Android app | Android's on-device recognition through the same plugin | Yes, when the phone has the English speech pack. Otherwise typing. Written now, tried when the Android app returns (decision 72) |
| Chrome and Edge on a computer | The browser's on-device recognition, where its English pack is there | Yes, there. Otherwise typing |
| Safari, Firefox, other browsers | None that is sure to stay on the device | Typing |

Checked on 2026-11-29: the browser's speech feature exists inside the
iPhone app's web view but does not work there, so the iPhone needs the
native plugin. Chrome has offered on-device recognition since version 139.
Neither has been tried on a real device for this app: that is phase 9.

The iPhone asks one more permission than today (speech recognition, next
to the microphone the meeting recorder already uses); the build adds its
sentence.

The plugin (decision 73): Capgo's speech recognition plugin, at one exact
version. Before it goes in, its source is read for three things: that its
on-device switch really keeps the audio on the phone, that the app can ask
whether on-device recognition is there, and that nothing else in it calls
out. The app only ever starts it with the on-device switch on, and shows
typing when on-device is not available. If the source cannot promise that,
a plugin is written here, like the recording one, and the owner is told.

Read on 2026-11-29, version 8.6.0 (published 2026-11-17, MPL-2.0, needs
only Capacitor itself): the plugin has no network code. With
`useOnDeviceRecognition: true`, iOS 26 and later use SpeechAnalyzer, which
runs on the phone (the first use may download Apple's English model, which
is a download only: no audio goes out); older iOS sets
`requiresOnDeviceRecognition`, or refuses with
`ON_DEVICE_RECOGNITION_UNAVAILABLE`; Android uses its on-device recognizer,
or refuses. No path falls back to a server. The iPhone keeps listening
through pauses, so the pause that ends listening is timed by the app
(`src/speech.js`), the same on every device.

### 14.8 Privacy and safety

- Nothing is sent anywhere: no new address in `check-origins`, no new
  processor on the privacy page. The page gets a paragraph saying voice
  adding happens on the device and keeps no recording.
- The words heard are input like any other: escaped before they are shown,
  trimmed to the title's usual length.
- Changes and delete act on one item, after the card, with Undo. No
  sentence touches more than one task, note or board. A board is deleted
  only by a sentence that names it, and the card says how many tasks go
  with it.
- The plugin is outside code with the microphone: one exact version, read
  before use, and part of the security review.

### 14.9 Out of scope

- A language model, a conversation, follow-up questions by voice.
- Languages other than English (decision 65). Spoken answers from the app.
- Several things in one sentence. A wake word, hands-free use.
- Meetings by voice. Board descriptions (decision 70). Shared boards
  created by voice (they need e-mail addresses). Editing a note or a
  board by voice. Creating a board from the "which board" modal.
- Sending audio to any server, ever, for this feature.

### 14.10 Engineering notes

- No new JavaScript library. `src/voice/parse.js` (text and the person's
  boards, columns, priorities → what to do), `src/voice/match.js` (names),
  `src/voice/when.js` (spoken dates): pure, tested under Node.
  `src/speech.js`: one adapter (native plugin, browser, none).
  `src/ui/voice.js`: the panel and the card. The saving goes through the
  store's existing functions (`addTask`, `addNote`, `addList`, `moveTask`,
  `setSchedule`, `setPriority`, `toggleDone`, `softDelete`).
- New check `scripts/check-voice.mjs`: a list of sentences with the result
  each must give, the owner's own among them, and sentences that must be
  refused.
- The phones: `@capgo/capacitor-speech-recognition` at one exact version
  (decision 73), the first outside plugin that is not from Capacitor,
  Capawesome or RevenueCat. iPhone: the
  `NSSpeechRecognitionUsageDescription` line, set in `ios-testflight.yml`
  beside the microphone's. Android: the `RECORD_AUDIO` permission is
  already there for the recorder.
- The buzz uses `src/haptics.js`; the long press is added to the "+"
  button in `src/ui/shell.js`.
- The service worker's list grows; `app.bundle.js` is rebuilt.

### 14.11 Still to decide

E-1 to E-16 of the first draft were answered on 2026-11-29 and are
decisions 71 to 87. What is left is small and is asked when its phase
starts; the answer goes to §02.

| # | Question | Phase |
|---|---|---|
| E-17 | The final pause length, chosen by the owner on the phone (decision 82) | 9 |
| E-18 | A shared board itself: can voice delete or leave it, or only its tasks | 12 · **answered: decision 108** |
| E-19 | The look of the tile, the panel, the card and the "which board" modal, from mock-ups with options | 11 · **answered: decisions 99 to 102** |
| E-20 | The sentences in the "What can I say?" list | 11 · **answered: decision 106** |

### 14.12 Confidence

| Part | Confidence | What it rests on |
|---|---|---|
| Reading the sentence: add | 90% | Pure code, tested sentence by sentence |
| Names and dates | 85% | Depends on what speech really returns for the owner's board names |
| The panel and the card | 85% | Built from parts the app has; a matter of design, shown first |
| Changes and delete | 80% | Finding the right task by a spoken name |
| Speech on the iPhone | 60% | A native plugin built on GitHub's Mac, never run here; only a phone shows whether it hears well and stays offline |
| Speech in browsers | 50% | Few browsers do it offline; the microphone cannot be tried in the test browser |
| **Overall** | **about 75%** | |

What would bring it to 100%:

1. The answers to E-1 to E-16: **given**, decisions 71 to 87.
2. Phase 9 first: a TestFlight build with a bare test page, and the owner
   saying what the phone heard. It settles the two least certain rows.
3. Thirty to fifty sentences in the owner's own words, with their real
   board and priority names, for the check.
4. An Android phone to try it on, when the Android app returns
   (decision 72). Until then the Android part is written but not tried.
5. The owner's agreement on each design before and after it is built (§12).

### 14.13 Risks

| Risk | What is done about it |
|---|---|
| The iPhone hears badly, or not offline | Phase 9 comes first. If it fails, the feature still works typed, and the owner decides how to go on |
| A misheard word changes the wrong task | The card before every action, a pick list when names are close, Undo after |
| Board names that speech cannot spell ("Stack'd", initials) | Matching by closeness; the card to correct; the owner's real names in the check |
| "AI" expected, rules delivered | The name (decision 68), and the "What can I say?" list (decision 84) |
| A fifth tile crowds the menu | One wide tile under the four (decision 80), shown as mock-ups first |
| Outside code with the microphone | One exact version, its source read before use, the on-device switch always on, and the security review |
| Android written but not tried | Said in the release notes; tried when the Android app returns (decision 72) |
| A long press on "+" starts listening by accident | The buzz and the panel make it plain; closing it saves nothing |

---

## 15. F — Logo and opening (decisions 88 to 91)

Asked for on 2026-12-23: a logo for Stack'd Minimalist inspired by Stack'd
Finance, and the same opening as Finance. (The plant-themed logo the request
also named is Stack'd Flora's, made in Flora's own project.)

### 15.1 What Finance does (read in its project on 2026-12-23)

- **Icon** (Finance 1.4.0, AI): black logo on white, the logo's ink 58% of
  the tile's width; iPhone Light, Dark (see-through) and Tinted versions;
  Android adaptive and Themed layers.
- **Opening** (Finance 1.4.0, LS): the one-line lockup, logo left of
  "Stack'd", white on pure black in every mode. The logo is 1.45 × the
  name's letters high, 0.3 × its own height from them, and the lockup is 44%
  of an iPhone 16 Pro's width. The phone's launch screen shows it at once;
  the splash plugin holds it until the app has drawn its first screen, then
  fades it in 0.3 s. The clock is white while it shows. No other motion.

### 15.2 Agreed

| Part | Choice |
|---|---|
| Mark | A: Finance's three layers, and a check rising where Finance has its arrow (decision 88) |
| Icon | White mark on red, the ink 58% of the tile, as Finance's (decision 89) |
| Launch page | Pure black, the white lockup, every mode (decision 90) |
| Name | "Stack'd" (decision 91) |
| Motion | As Finance: the still lockup, held until ready, then a 0.3 s fade. A version where the layers stack in was shown in the canvas and not chosen |
| Clock | White while the black launch page shows, then as the phone has it: Finance's L5 |
| Dark, Tinted | Yes (decision 92) |
| Inside the app | The new mark in red beside STACK'D (decision 93) |
| Web | Finance's web opening, on the app's own light or dark background (decision 94) |
| Android | None: the app is iPhone-only (decision 95) |


### 15.3 As built (2026-12-23), waiting for the owner's look

- **One drawing**, `src/brandmark.js`: Finance's layers at Finance's size, the
  check where Finance has its arrow, the whole moved 3 left so the ink is
  centred (it is 61% of the tile's width; Finance's arrow makes 58%).
- **Icons**, `node scripts/brand.mjs`: `assets/icon.png` (white on red, 1024 px,
  no alpha), `assets/icon-dark.png` (the red mark, see-through gaps),
  `assets/icon-tinted.png` (white on black, grey, opaque, as Finance's), and
  the web's `icons/` (apple-touch, 192, 512, maskable, `favicon.svg`). The
  TestFlight build adds Dark and Tinted to the icon set with
  `scripts/ios/app-icon.mjs`, in the format of Finance's `Contents.json`.
- **Launch screen**, `node scripts/brand.mjs splash` (drawn in a browser, for
  the Manrope font): `assets/splash.png` and `splash-dark.png`, the same black
  2732 px square, the lockup 568 px wide (Finance's 553, with the same letter
  size; the check is a little wider than the arrow).
- **Held, then a fade**: `@capacitor/splash-screen` 8 (`launchAutoHide: false`,
  black); `src/launch.js` hides it with a 0.3 s fade right after the first
  `render()` in `app.js`. `src/pretheme.js` marks the iPhone app
  (`html.native-boot`) and takes everything away after 8 s if the app never
  gets there.
- **White clock**: `UIStatusBarStyleLightContent` in `Info.plist` (the
  TestFlight build), back to the phone's own with `@capacitor/status-bar` 8
  when the launch screen fades.
- **Web**: `#splash` in `index.html`, the same lockup on the app's own page
  colour, faded by `src/launch.js`; Manrope preloaded; the tab icon is
  `icons/favicon.svg`.
- **Inside the app**: the red mark beside STACK'D in onboarding and the
  sidebar, its gaps in the colour behind it.
- **Checks**: `scripts/check-brand.mjs` in `npm run check` makes every icon
  again from the drawing and compares, and checks the launch image and the
  wiring in the app, the page and the build.
- **Seen here**: the icons and the launch image; the web opening in Light and
  Dark and the mark in onboarding and the sidebar, in the test browser. **On
  the phone only** (next TestFlight build): the icon in Light, Dark and
  Tinted, the held launch screen, the white clock and the fade.

### 15.4 Android removed (decision 95)

Gone: `android/` (77 files), `.github/workflows/android-play.yml`, the
`@capacitor/android` dependency and `npm run android`, and the local
`plugins/recording-service/` (an Android foreground service that did nothing
on iOS, where the audio background mode keeps a recording going; the
recorder now tells that from being in the iPhone app). The Android-only code
paths went with them: the Play age reading in `src/agesignal.js`, Google
Family Link, the Google Play purchase key and store names, the Android
device label. The terms, the privacy page, the account-deletion page and the
account-deleted email name only the App Store. The server no longer takes an
Android client or the two origins only the Android app sent
(`https://localhost`, `http://localhost`); this takes effect at its next
deploy. Kept: the website still opens in any browser, Android phones
included, and the older documents (`docs/prd-*.md`, `docs/architecture.md`)
stay as the record of what was decided then. Outside the repository, for the
owner: the four `ANDROID_*` and any `PLAY_SERVICE_ACCOUNT_JSON` secrets in
GitHub, a Play Console app if one was made, and the Android app in RevenueCat.

## 16. G — A Windows app connected to the phone; the Mac prepared (decisions 135 to 145)

Asked for on 2026-12-28: "the proper app for Windows (only Windows for now,
but prepare also all the needed stuff for Mac), so that I can run a proper
app on Windows connected to my phone". A plan; nothing is built.

### 16.1 What has to be true for the phone and Windows to connect

1. **The accounts server is live.** Built in 1.6.0 and switched off: it
   answers "misconfigured" until the owner's setup (Brevo, the D1 database,
   three secrets) is done. Paused on 2026-11-29; resumed by decision 135.
2. **The iPhone app can sign in.** Found on 2026-12-28: it cannot yet. Its
   sign-in waits for protected storage for the session token
   (`src/secure.js`), and no Keychain plugin was ever added, so the app
   offers no sign-in rather than keep the token in plain storage. Decision
   144: a small plugin of our own.
3. **The Windows app can sign in.** It keeps the token in Windows Credential
   Manager (decision 145), and the server lets its origin in.

Once all three hold: sign in with the same email on both, and changes follow
within seconds. The plan follows the account (RevenueCat logs the account
in), to be checked in G4.

### 16.2 Phases

| Phase | What | Whose |
|---|---|---|
| G1 | **Accounts live.** The owner: Brevo account, domain and sender, API key; D1 database `stackd` in the EU; secrets `BREVO_API_KEY`, `PIN_PEPPER` (not used since decision 154), `CODE_PEPPER` (and `TESTERS`, pending since build 26). Claude: the D1 id and versions in `proxy/wrangler.toml`, the desktop origins, then the Deploy proxy workflow on the owner's go | Owner, then Claude |
| G2 | **The iPhone signs in.** `plugins/secure-storage`: Swift, Keychain, this app only, this device only (no iCloud Keychain); `src/secure.js` reaches it; a TestFlight build; the owner signs in on the phone | Claude, then owner |
| G3 | **The Windows app.** A Tauri project in `desktop/` that loads the same `www/` build; a manual workflow on GitHub's Windows machines that makes the installer; see 16.3. The owner installs it, signs in, and sees the phone's boards | Claude, then owner |
| G4 | **Windows, finished.** "Say or type" and Ctrl+K (decision 142); the Plans page on Windows; meetings: recording with the PC's microphone, checked; files: import, export and backups saved where Windows asks | Claude, then owner |
| G5 | *Replaced by part I (§18), decision 178.* **The Mac, prepared.** A Mac job in the same workflow: one .dmg for Apple-chip and Intel Macs, signed with a Developer ID and notarized with the App Store Connect key the iPhone workflow already has; the Mac's own origin and microphone sentence; skipped until the certificate is in GitHub | Claude; the certificate is the owner's |

The security review before the version bump covers all of G.

### 16.3 How the Windows app works (G3)

- **One app, three places.** The same files as the iPhone app and the
  website; the app tells it is on Windows and behaves as below.
- **Settled by the owner:** reminders stay on the phone (139); the lock is
  Windows Hello (155, in place of 141's PIN); no store, no signing, updates by running the next build (137,
  140); the name is "Stack'd Minimalist" (143).
- **Chosen by Claude, to be confirmed** (§16.5): an installer for the
  current Windows user, so no administrator rights are needed; one window
  (opening the app again brings it forward); the window keeps its size and
  place; closing it quits the app (nothing has to keep running, decision
  139); links to the privacy and terms pages open in the default browser;
  the app's id `com.eugeniocalva.stackd.desktop` (not the iPhone app's);
  no service worker (the files are inside the app); the server is told the
  client is `windows` (and `macos`).
- **The server** lets in the Windows origin (`http://tauri.localhost`, or
  `https://` if the app is set to it) and the Mac's (`tauri://localhost`);
  `scripts/check-origins.mjs` is updated with them.
- **Outside code:** Tauri 2 and its window-state, single-instance, opener
  and dialog plugins, and `keyring` for Credential Manager, each pinned
  to one version after reading what it does.

### 16.3a What G2 and G3 put in place (2026-12-28)

- **G2:** `plugins/secure-storage` (Swift, about 100 lines): generic-password
  items under `com.eugeniocalva.stackd.secure`, after first unlock, this
  device only, never in iCloud Keychain; keys and sizes checked. A `file:`
  dependency; the TestFlight workflow stops without it.
- **Server:** `windows` and `macos` clients (a token in the body, never a
  cookie); `https://tauri.localhost` and `tauri://localhost` let in; a
  Windows sign-in in the server tests; `check-origins` requires both.
- **App:** `src/desktop.js` recognises the desktop app; `src/secure.js`
  uses the Rust commands; the server is told `windows`/`macos`; Devices
  shows "Windows PC"/"Mac"; reminders say "on your phone" and never fire on
  the PC; no service worker inside the app; outside links open in the browser.
- **`desktop/`:** Tauri 2.13.1 with single-instance, window-state and
  opener, and keyring 3.6.3 for Credential Manager, all pinned; three
  commands only; the website's Content-Security-Policy plus Tauri's bridge;
  installer for the current user; icons from `src/brandmark.js`
  (`scripts/desktop-icons.mjs`).
- **Workflow:** `.github/workflows/desktop.yml`, manual, on GitHub's
  Windows machines: every check, then the installer as a download named with
  the build number.
- **Checks:** `scripts/check-secure.mjs` covers the plugin, the Rust
  commands, the window and installer settings, the CSP against the
  website's, and the opener's limits.

### 16.3b G1 done, and the first sign-in (2026-12-29 and 30)

- **Accounts are live since 2026-12-29:** Brevo (domain, sender, a key for
  transactional email only), the D1 database in the EU jurisdiction, the
  secrets, the server. The deploy runs from the owner's PC: GitHub has no
  Cloudflare key. The first real code email arrived on 2026-12-30.
- **The first sign-in on the iPhone froze** (builds 30 and 31): two faults,
  both fixed for build 32, in `docs/qa-report.md`.
- **Tried here with stand-ins for the iPhone and Windows, against the server
  code on this PC:** the whole sign-up, the PIN lock, Windows signing in to
  the same account ("Use my account" replaces its sample boards), and a
  change made on each reaching the other. A device looks for changes when it
  is opened or comes to the front, and every 30 seconds while open.

### 16.3c The PIN removed, the new lock, lists and G4 (2026-12-30)

- **Signing in (154):** age, email, code; or email, code. If the connection
  drops after the code was accepted, "Almost there" offers Try again, so no
  new code is needed. Deleting the account takes a fresh code. An installed
  app from before still opens with its PIN (its own check on the device) and
  keeps syncing until it is updated; updated, it opens straight away, still
  signed in, and what the PIN left on the device is deleted.
- **Putting it live, in this order:** `npx wrangler deploy`, then
  `npx wrangler d1 migrations apply DB --remote` straight after. The other
  way round the running server would ask for columns that are gone.
  `PIN_PEPPER` can then be deleted in the Cloudflare dashboard.
- **The app lock (155):** `src/lock.js`, one setting per device, never
  synced. Turning it on, off or to another delay asks the device first, so a
  lock nobody can open is never set. A device whose passcode or Windows Hello
  was removed opens and says the lock was taken off. On the PC, with a delay,
  time in another window counts as away; "Immediately" locks when the window
  is minimised or closed, not at every Alt+Tab.
- **Lists (157):** one canonical form for bullets and numbers in
  `src/richtext.js`, up to five levels, so what is typed, pasted, synced,
  exported and imported is the same text.
- **Say or type (156):** the sidebar's field and Ctrl+K open the voice sheet
  with the keyboard first; the microphone shows only where the PC can listen
  offline.
- **Files:** in the Windows app every export and backup asks where with
  Windows' Save dialog. "Export my data" used a download link, which does
  nothing on the iPhone; it now opens the share sheet there.
- **Recording (158):** a No to the microphone is not kept for good: pressing
  Record asks again.
- **The sidebar scrolls** when there are more boards than fit.

### 16.4 The owner's steps

- **G1:** the Brevo and Cloudflare steps saved on 2026-11-29 (about 30 to 45
  minutes), with the screenshots of Brevo's DNS records and the existing TXT
  records before anything goes into Cloudflare DNS.
- **G2:** install the TestFlight build and sign in.
- **G3:** download the installer from the GitHub run page, run it, choose
  More info → Run anyway once, sign in.
- **G5, when the Mac is wanted:** a Developer ID Application certificate
  from the Apple Developer account, exported with its password and added to
  GitHub as two secrets. Claude gives the steps then.

### 16.5 Still to decide, asked when the phase starts

| # | Question | Phase |
|---|---|---|
| G-1 | The Windows icon: the red tile as on the iPhone, or the mark alone (mock-ups first) | G3 · **answered: decision 146** |
| G-2 | The choices Claude made in 16.3 (installer, one window, closing quits, links, id) | G3 · **answered: decision 148** |
| G-3 | Uninstalling: keep the app's data for a reinstall, or remove it | G3 · **answered: decision 147** |
| G-4 | The Plans page on Windows: what it says and where to buy (the iPhone) | G4 · **answered: decision 159** |
| G-5 | Meetings on Windows: offer recording, or only typing and pasting | G4 · **answered: decision 158** |
| G-6 | The privacy page and terms: a paragraph on the Windows app (the lawyer reads it with the others) | G4 |

### 16.6 Risks

- **The Edge engine inside apps** may handle downloads, the microphone and
  file saving differently from the Edge browser: each is tried in G3 and G4
  on a real build, and this PC can run the built app.
- **Signing in from the app** relies on the server taking a token in a
  header from a new origin; tested with the local server before any deploy.
- **The plan following the account** across devices is checked in G4.
- **Windows' warning** on an unsigned app stays until the app is signed or in
  the Store (decision 137).
- **The Mac** can only be built, not run, until the certificate exists, and
  only the owner can try it on a Mac.

### 16.7 Confidence

About 80% overall. G1 and G3 are well understood (the server is built and
tested; Tauri is the standard way). The least certain parts are G2's
Keychain plugin, written without an iPhone here (TestFlight shows it), and
the Edge engine's handling of exports and the microphone (G4). To reach
100%: the owner's G1 setup, one TestFlight round for G2, and the owner's
check of each Windows build.

## 17. H — The launch: web, Microsoft Store, App Store (decisions 162 to 177)

Asked by the owner on 2026-12-30: the PC app in the Microsoft Store, the
iPhone app prepared for the App Store, and the app on the web.

### 17.1 Where things stand (checked 2026-12-30)

| | Today | Missing |
|---|---|---|
| Web | 1.5.0 on github.io, no accounts there. minimalist.stackdplatform.com does not exist, so the privacy, terms and account deletion links in every app lead nowhere | A Cloudflare Pages project next to the studio site's (`stackd-site`), the address, the 1.7.0 release |
| Windows | An unsigned installer, for the owner | A free Microsoft developer account (ID and selfie), an MSIX package, a listing |
| iPhone | TestFlight build 33. The Apple agreements, bank, tax and trader declaration belong to the owner's account and were done for Finance (its launch plan) | Subscriptions, RevenueCat, speech-to-text, a listing, privacy answers, a way in for the reviewer |

Found while checking, to fix in H1:

- **The iPhone build says it is an iPad app too** (Capacitor's default). Apple
  would review it on an iPad and ask for iPad screenshots. Decision 95 says
  iPhone only, so the build is set to that. iPad can be added later.
- **The privacy page names only "Stack'd Development Studio"** as the
  controller. European law expects to see who that is (H-1).
- **Transcripts go to AssemblyAI's US address.** It has an EU one at the same
  price (H-3).

### 17.2 Phases

| Phase | What | Who | Done when |
|---|---|---|---|
| **H1** Release candidate | The review account (decision 167). A switch on the server that says whether plans are on sale: until it is on, the web and Windows show no plans and no AI buttons, except to testers and subscribers; the iPhone always shows them. iPhone only. Claude's read of the legal pages against the app. Security review, version 1.7.0 | Claude; the owner answers H-1 and H-2 | All checks pass and the review has no open finding |
| **H2** Web | Create the Pages project, put 1.7.0 there, connect minimalist.stackdplatform.com, try sign-in and sync on the real address, then `main`. The new website goes live the same day (§17.5) | Claude, on the owner's go; the owner connects the address in Cloudflare | The owner signs in on the web and sees their boards; the legal links open from every app |
| **H3** Microsoft Store | Pack the Tauri app as MSIX (the Store signs it), try it here under a test name, listing text and screenshots, the reviewer's notes | The owner opens the account, reserves the name, submits; Claude prepares everything else | It installs from the Store, signs in, locks with Windows Hello |
| **H4** Plans | Three subscriptions, RevenueCat, speech-to-text; connect, then test purchases on TestFlight: buy, restore, upgrade, cancel, the plan showing on the PC | The owner opens the accounts and enters the keys; Claude connects and tests the server side | A test purchase on the iPhone unlocks a transcript and minutes, also on the PC |
| **H5** App Store | Listing, screenshots, privacy answers, age rating, review notes; submitted with the three subscriptions, released by hand | Claude prepares; the owner submits and releases | Live in the EU, EEA and UK. Then the plans switch is turned on for the web and Windows |

H3 and H4 do not wait for each other; both need H2, because the stores ask
for a privacy page that opens.

#### H1 as built (2026-12-30)

- **Review account** (`proxy/src/auth/review.js`): two server secrets,
  `REVIEW_EMAIL` and `REVIEW_CODE` (six digits). That address signs in with
  that code and gets no email; five tries, ten minutes and the hourly limits
  hold as for everybody. It gets the tester allowance, so the paid features
  can be seen; buying is tried signed out. Without `REVIEW_CODE` nobody can
  sign in with it and its open sessions end.
- **Plans switch**: `PLANS_ON_SALE` in `proxy/wrangler.toml`, "0" today, sent
  with the allowance. The web and the Windows app show plans, Transcribe and
  Summarise only to somebody with a plan, or once it is "1". They ask only
  when signed in, because a signed-out app contacts nobody; so on those two a
  signed-out person sees plans only after signing in. The iPhone always shows
  them.
- **iPhone only**: the build sets the device family to iPhone and refuses an
  archive that says anything else.
- **Legal pages** (version 2026-12-30), what did not match the app: AssemblyAI
  and Anthropic were not named where the data is sent; Summarise also sends
  the meeting's date and the priority names; the transcript stays on our
  server until the device has it (it said never); the random device id, linked
  to an account at sign-in, was not listed; RevenueCat is contacted when the
  iPhone app opens; the year of birth was not explained; the deletion page
  missed the Windows app.
- **Export my data** left out the device ids, shared boards and invitations.
  It has them now: all of a board you share, and on somebody else's the cards
  you changed last.
- **Server logs**: Cloudflare's request log, which holds network addresses,
  is off, as the page and architecture §34 always said.
- **Order of release:** the installed builds (33 and 3) accept documents of
  2026-12-24 only. New builds go out first, then the server with the new
  versions, or sync stops on the old ones until they are updated.

#### H2 so far (2026-12-31)

- **The site is a Cloudflare Worker with files only** (`stackd-minimalist-web`,
  `web/wrangler.toml`), not a Pages project as planned: Cloudflare now steers
  new sites there. It has no code, data or keys. `scripts/check-origins.mjs`
  refuses the server's name, address or data in its settings.
- 1.7.0 is published there, but its test address has no working certificate
  (the whole `eugenio-calvaresi.workers.dev` domain has none, the server's too),
  so it was tried on this PC under the same rules: every page, on a computer and
  a phone, online and offline, no errors.
- `/privacy.html` stays `/privacy.html`: Cloudflare's usual redirect to
  `/privacy` would break the page once kept for offline use.
- **A mistake on the way:** a website command run in `proxy/` published a copy
  of the server without keys and took the server's address (14:58 UTC). Sign-in
  and sync failed for under two minutes; the address was put back with
  `wrangler triggers deploy --name stackd-proxy`, and the copy deleted.
- **Connected 2026-12-31:** https://minimalist.stackdplatform.com serves 1.7.0
  with a valid certificate; tried there as a visitor on a computer and a phone,
  online and offline, no errors. The legal links in the apps open. Nothing
  public links to it yet, and `workers.dev` is switched off for it.
- **Server updated 2026-12-31** (version `c3952962`, before it `620a5711`): it
  takes the web address and the documents of 2026-12-30. Checked from the
  addresses of the web, iPhone, Windows and Mac apps; an unknown one is refused.
- **The owner signed in on the web and sees their boards (2026-12-31).** The
  first try showed the samples: the documents had changed, the server refused
  the first sync, and the app only said so in a toast. It now asks, with links
  to both texts, and then syncs (`askAccept` in `src/ui/signin.js`; a check in
  `check-fixes-sync.mjs`). Live on the web; iPhone build 34 and Windows build 4
  ask only in Settings until their next builds.
- **Still to do:** the owner switches on Cloudflare's "Always Use HTTPS" (plain http answers there
  instead of being sent on); then `main` and the studio website, on the
  owner's go.

#### H3 and H5, prepared (2027-01-01)

- **Store package:** `scripts/desktop-msix.mjs` packs the Windows program for
  the Microsoft Store. Tried here with a test identity: it packs, and
  Microsoft's tool accepts the manifest. **Not installed or started yet**; that
  needs the owner at the PC. The three real identity values come from Partner
  Center once the name is reserved; then a job is added to `desktop.yml`.
- **Store texts, privacy answers and reviewer's notes:** a draft in
  [store-listing.md](store-listing.md), with six questions (L-1 to L-6) for the
  owner. Nothing is entered anywhere.

### 17.3 The owner's steps

Claude gives each one click by click when its phase starts. Accounts,
agreements, identity checks, keys and the final Submit are the owner's.

- **H2:** connect `minimalist.stackdplatform.com` to the new Pages project; say yes to the website's push.
- **H3:** the individual Microsoft developer account at
  storedeveloper.microsoft.com (free; it cannot become a company account
  later), then reserve "Stack'd Minimalist".
- **H4:** three subscriptions in App Store Connect; an In-App Purchase key for
  RevenueCat; a RevenueCat project; an AssemblyAI account. Three server
  secrets: `ASSEMBLYAI_API_KEY`, `RC_SECRET_KEY`, `RC_WEBHOOK_AUTH`.
- **H5:** check the trader contact details Apple shows in the EU, submit,
  press Release.

### 17.4 What it costs

- Microsoft: nothing. Apple: the membership already paid.
- RevenueCat: nothing under $2,500 of monthly sales, then 1%.
- AssemblyAI: $0.21 an hour of audio plus $0.02 for speaker names, with $50
  free at the start. That is well inside the $0.45 the plans were priced for
  (PRD-meetings §11).
- Prices read on the providers' own pages on 2026-12-30.

### 17.5 The website (decisions 171 to 176)

Built on 2026-12-30 on a branch `studio-site` in two other repositories, not
live: the generators and texts in Stack'd Finance (`tools/site/`), the pages
in stackd-site. Pushing stackd-site's `main` is what publishes it.

- **What it may say** follows what a visitor can do that day. It names no
  plans, prices or AI steps until they are on sale, and says the lock is a
  thing of the phone and Windows apps, because a browser has none.
- **When the stores open** (H3, H5), `minimalist.soon` in the five text files
  gives way to the store buttons; when the plans go on sale, so does the
  answer to "What does it cost?".
- **Screens** are real captures with made-up tasks
  (`tools/site/minimalist-screens.cjs`); take them again after a visible
  change to the app.
- `/support`, `/privacy` and `/terms` stay Finance's: its store listings
  point there. Minimalist's are at its own address.

### 17.6 Still to decide, asked when the phase starts

| # | Question | Phase |
|---|---|---|
| H-1 | ~~The name and contact address shown as responsible~~ Decisions 169 and 177 | H1 |
| H-2 | ~~The review account's email address~~ Decision 170 | H1 |
| H-3 | ~~Transcripts through AssemblyAI's EU address~~ Decision 168 | H4 |
| H-4 | Transcription understands English only today: add other languages before selling it, or say so in the listing | H4 |
| H-5 | How long the old github.io address stays: **answered, decision 205** | H2 |
| H-6 | The publisher name in the Microsoft Store | H3 |
| H-7 | Listing text, category, and the screenshots, shown as mock-ups first. Text drafted in [store-listing.md](store-listing.md), questions L-1 to L-6 | H3, H5 |

### 17.6 Risks

- **No lawyer has read the legal pages** (decision 166), and the app takes
  payments, accounts and other people's voices.
- **Public in the Microsoft Store at once** (decision 164): the first
  Store-installed copy is tried by strangers and the owner at the same time.
  Claude tries the package here first. A public app cannot go back to private.
- **The Store version is a separate install** on the PC. The owner's data is
  in the account, so signing in brings it back; whether the Store copy also
  finds the old copy's local data is tested in H3, before the old one is removed.
- **Microsoft and Apple can refuse a version.** Microsoft reviews the
  permission every packaged desktop program needs (`runFullTrust`). Apple
  looks at the subscriptions, the AI consent and the sign-in.
- **The fixed review code is a way in without an email.** It opens one
  account only, that account holds nothing real, and it is covered by the
  security review.
- **github.io data does not move by itself.** The banner offers the file;
  recordings cannot travel in it.

### 17.7 Confidence

About 75% overall: the web 90%, the Microsoft Store 80%, the plans 75%, the
App Store on the first try 65%. To reach 100%: the answer to H-1; one
Store-packed build tried on this PC; one full test purchase on TestFlight;
and the reviewers' own answers, which nobody can promise.

### 17.8 Sources (read 2026-12-30)

Microsoft: [accounts](https://learn.microsoft.com/en-us/windows/apps/publish/partner-center/open-a-developer-account),
[MSIX packages](https://learn.microsoft.com/en-us/windows/apps/publish/publish-your-app/msix/app-package-requirements),
[Store policies](https://learn.microsoft.com/en-us/windows/apps/publish/store-policies),
[visibility](https://learn.microsoft.com/en-us/windows/apps/publish/publish-your-app/msix/visibility-options).
Apple: [review guidelines](https://developer.apple.com/app-store/review/guidelines/),
[subscriptions](https://developer.apple.com/app-store/subscriptions/),
[trader status](https://developer.apple.com/help/app-store-connect/manage-compliance-information/manage-european-union-digital-services-act-trader-requirements/),
[screenshots](https://developer.apple.com/help/app-store-connect/reference/screenshot-specifications/).
Prices: [AssemblyAI](https://www.assemblyai.com/pricing), [RevenueCat](https://www.revenuecat.com/pricing).

---

## 18. I — The Mac app, in the Mac App Store (decisions 178 to 183)

Asked by the owner on 2026-12-30: "let's prepare launch on Mac". I1 is
written (§18.8) and I2 builds, signs and tries it (§18.9); the rest is a plan. It takes the place of phase G5 (§16) and of decision 138.

### 18.1 What is already there

The desktop project (`desktop/`) was written for both systems. The Mac's
origin is let in by the server, the server knows a `macos` client, the session
token has a Mac Keychain store, and the Mac icon file exists. Nobody has
compiled or run it on a Mac yet.

### 18.2 What Apple asks, and what follows

| Apple's rule | What it means here |
|---|---|
| Mac App Store apps run in the sandbox (2.4.5) | The app asks for three permissions and no more: the network, the microphone, and the files the person picks. The single-instance add-on writes where the sandbox does not allow, and a Mac opens one copy by itself: it is left out on the Mac |
| Updates only through the store (2.4.5) | Nothing to build |
| A plan bought on another platform may be used, if it is also sold inside the app (3.1.3(b)) | The Mac app sells Plus, Pro and Max itself. On Windows and the web the plan is only recognised |
| Same app record and bundle id as the iPhone: one page, one subscription for both | The Mac build uses `com.eugeniocalva.stackd`; Windows keeps its own id. Once both are approved, one of the two can no longer be taken out of the record |
| An app must be more than a repackaged website (4.2) | The files are inside the app, it works offline, and it has Touch ID, the microphone, the Keychain and the save window. Said in the reviewer's notes |

### 18.3 Phases

| Phase | What | Who | Done when |
|---|---|---|---|
| **I1** The Mac side | Cmd+K; closing keeps the app in the Dock; Touch ID or the Mac's password for the lock; Mac's save window; the microphone sentence; "Mac" where the app says "PC"; the icon in the Mac's shape, shown as a picture first | Claude | The Rust side compiles on GitHub's Mac, and all checks pass |
| **I2** Build and sign | A Mac job on GitHub, manual like the others: builds for Apple chips, signs the way the iPhone build does, starts the app there and keeps a picture of it, then uploads to TestFlight only when asked | Claude; the owner adds the macOS platform to the app in App Store Connect | A dry run gives a signed package |
| **I3** On the owner's Mac | TestFlight on the Mac: sign in, sync with the phone, the lock, a recording, an export, a restart | The owner, with one list | Nothing on the list fails |
| **I4** Plans | Buying, restoring and changing a plan on the Mac, with the iPhone's three subscriptions. Needs H4 | Claude; the owner makes the test purchases | A plan bought on either shows on the other |
| **I5** Review | Mac description, screenshots, reviewer's notes; submitted after the iPhone app is approved | Claude prepares; the owner submits and releases | Live in the same countries as the iPhone |

I1 to I3 need nothing from the web or store launches and can start now. I4
waits for H4, I5 for H5.

### 18.4 The owner's steps

- **I2:** App Store Connect › the app › Add Platform › macOS, before the first
  upload. No certificates to make: the dry run showed that Apple signs the Mac
  package with the key the iPhone build uses (18.9).
- **I3:** install TestFlight on the Mac.
- **H5:** Apple offers iPhone apps on Macs with an Apple chip by default. It is
  switched off for this app, so nobody gets the phone-sized window before the
  Mac app is out.

### 18.5 Still to decide, asked when the phase starts

| # | Question | Phase |
|---|---|---|
| I-1 | The icon in the Mac's shape, from a picture | I1 · **answered: decision 183** |
| I-2 | What talks to Apple's store on the Mac: RevenueCat's own kit (the service the iPhone uses) or a smaller outside add-on, after reading both | I4 |
| I-3 | The Mac description and screenshots, shown as mock-ups first | I5 |

### 18.6 Risks

- **No Mac here.** Claude builds and starts the app on GitHub's Macs, which
  have no Touch ID, microphone or store account. Those are tried by the owner,
  so expect two to four TestFlight rounds.
- **Signing without certificates** works for the iPhone; for a Mac package it is
  not confirmed anywhere Claude could find. The certificates are the way out.
- **Safari's engine, not Edge's.** The website was made to work in it, and the
  iPhone app runs on it, but the wide layout inside a Mac app has not been seen.
- **Selling on the Mac** needs a part written in Swift, joined to the Rust side.
  It is the least known piece.

### 18.7 Confidence

About 70% overall: I1 80%, I2 70%, I3 75%, I4 60%, I5 65% on the first try. To
reach 100%: one signed dry run, one round on the owner's Mac, one test purchase
there, and the reviewers' answer, which nobody can promise. Cost: nothing new;
the Apple membership covers the Mac.

### 18.8 I1 as built (2026-12-30)

- `desktop/src/mac.rs`, only in the Mac app: Touch ID with the Mac's password
  as the way round it; the Save window, on the app's own window; closing hides
  the window (a full-screen window first leaves full screen), and the Dock or
  Window › Main Window (Cmd+0) brings it back, as Apple asks of apps with one
  window; Cmd+Q quits.
- `desktop/tauri.macos.conf.json`: the iPhone app's id, macOS 13, only the app
  itself is made. `desktop/mac/`: the sandbox and its three permissions, and
  the sentences macOS shows for the microphone and for speech.
- The single-instance add-on is now Windows' only. One new crate,
  `objc2-local-authentication` 0.3.2 (Touch ID), the sister of the ones Tauri
  already uses.
- "Immediately" locks when the window is minimised, closed or hidden (Cmd+H),
  not when another window covers it: a Mac calls a covered page hidden, so the
  window itself is asked.
- The app says "Mac" where it said "PC", ⌘ + K, and System Settings where it
  names Windows' settings. The plans page still says that plans are bought on
  the iPhone: I4 changes that before the review.
- The privacy page names the Keychain, Face ID and Windows Hello for the iPhone
  and the PC. The Mac's Keychain and Touch ID are added before the review (I5).
- **Not known until it runs on a Mac:** whether Safari's engine gives an app's
  own page the microphone, how the wide layout looks, and Touch ID, the Save
  window and full screen in practice (I2 for the first two, I3 for the rest).

### 18.9 I2 as built (2026-12-30)

- `.github/workflows/desktop.yml` has three more choices beside the Windows
  installer. **mac-try** builds the app and uses it; **mac-sign** signs it for
  the store, checks the package and sends nothing; **mac-upload** does the same
  and sends it to App Store Connect. Only the upload needs GitHub's scarce
  Xcode 27 machines; the other two take a common one.
- `scripts/mac/build.sh` builds for Apple chips, adds what Xcode would have
  written about itself, and checks the id, version, sandbox, chips and the
  sentences macOS shows. `archive.sh` puts the app in the form Xcode signs from;
  `check-package.sh` checks the signed package.
- `scripts/mac/try.swift` uses the app as a person would, through macOS's
  accessibility, and takes a picture at each step. Nothing is added to the app
  for it.
- **Signing works without certificates of our own.** Apple made and keeps them
  ("cloud-managed"), as for the iPhone: the app is signed with Apple
  Distribution, the package with the Mac installer certificate, both in the
  owner's name, and the package belongs to the iPhone app's page.
- **What the first run on a Mac found**, all three fixed:
  1. A board row and a Kanban card did not open for a screen reader or Voice
     Control, on any device: they send a bare click, and both rows listened only
     for a finger or a mouse.
  2. On a small screen the window opened partly off the left edge.
  3. The sidebar showed the system's thick scroll bar instead of the app's own.
- **The second run: all 26 steps work** (macOS 26.7, a 1024 × 768 screen): the
  three fixes, the Save window and a whole backup on the disk, closing to the
  Dock and back, full screen, a restart with the boards still there, ⌘ + K, and
  a recording after macOS's microphone question. The sandbox refused nothing
  and nothing crashed. So Safari's engine does give the app's page the
  microphone, the first open point of 18.8.
- **Still for the owner's Mac (I3):** Touch ID, signing in and the Keychain,
  sync with the phone, how a recording sounds, and the app as TestFlight
  installs it.

**I3 is waiting for the owner's Mac.** Mac build 1 of 1.7.0 was uploaded to
App Store Connect on 2026-12-31. The owner has no Mac at hand and tries it in
the first days of January 2027: sign-in, sync with the iPhone, the lock, a
recording played back, an export, a restart. Nothing else waits for it. For the
next Mac build: put the dSYM in the archive, so Apple's crash reports are
readable.

### 18.10 Sources (read 2026-12-30)

Apple: [review guidelines](https://developer.apple.com/app-store/review/guidelines/),
[adding a platform](https://developer.apple.com/help/app-store-connect/create-an-app-record/add-platforms/).
Tauri: [Mac App Store](https://v2.tauri.app/distribute/app-store/),
[signing](https://v2.tauri.app/distribute/sign/macos/).
RevenueCat: [macOS](https://revenuecat.com/docs/macos).

---

## 19. J — Card times, Statistics, widgets (decisions 184 to 195)

Asked by the owner on 2026-12-31; researched, drawn and decided the same day.
**Not built. It starts on the owner's go.**

### 19.1 What similar apps do, and what we take

| Topic | What they do | For us |
|---|---|---|
| Widgets | Todoist, Things and TickTick: a task list with circles to tick, an add button, Lock Screen widgets; one list per widget. Trello's makes cards and ticks them | All of it, plus the week's count |
| Statistics | Todoist and TickTick: completed per day and week, goals, points, streaks. TickTick: done against planned | Counts and the on-time share. No goals, points or streaks: critics report that people pick easy tasks and feel punished for a day off |
| Time | Jira shows lead or cycle time. The Kanban Guide measures from the start of the work: cycle time once done, age while in progress. Medians and the 85th percentile rather than averages | Cycle time and age, in plain words |

### 19.2 Decisions (owner, 2026-12-31)

| # | Question | Decision |
|---|---|---|
| 184 | When the clock starts | When work starts: the card leaves the first column, or its Start date arrives, whichever is first. Not when it was added: a task due in a year is not work yet (the owner's point, which replaced "added to done"). The app says "Time to finish" |
| 185 | A card ticked straight from the first column | Counts as done, without a time |
| 186 | Where a card shows it | Inside: Added and Started; In progress for; once done, the days and whether it was on time. On the board: "In progress 21 days" from the 14th day, not while its due date is still ahead |
| 187 | The Statistics page | Completed against the period before, the on-time share, by board, Time to finish (half within, 85% within, four groups), in progress the longest. Week, Month, Year. No goals or streaks |
| 188 | Shared boards | Only what I finish; the card keeps who finished it |
| 189 | Deleted cards | Leave the statistics. Archived ones stay |
| 190 | Where it opens from | A row in the menu and the sidebar, below Notes and Meetings |
| 191 | Widgets | Today (small, medium, large), One board, Add, Done this week, and for the Lock Screen: count, add, next task |
| 192 | Widgets and the app lock | A switch, "Show task names in widgets", under App lock. Off when the lock is on, until changed; without the lock they show |
| 193 | Counting | Reopened: out of the count, the first start is kept. Back to the first column: the start is cleared. A repeating task: one per completion, no time. On time: by the due day, only cards with a due date |
| 194 | Page details | Weeks start on Monday; all boards or one; the page says since when it counts, as older cards have no finish date |
| 195 | Version, and how fresh widgets are | All in 1.7.0. A tick in a widget is saved at once and synced when the app next opens; changes from other devices show after the app was opened |
| 196 | How the widgets look | As drawn on 2026-12-31, in the iPhone's own font, light and dark |
| 197 | A task ticked in a widget | Stays crossed out for about 6 seconds, a second tap takes the tick back; then it goes and the next one moves up |
| 198 | The Add widget | One button; New task or Add by voice is chosen in Edit Widget, New task to start with |
| 199 | Which iPhones have widgets | iOS 17 and newer; none on older ones, where the app itself still runs |
| 200 | Moving through the dates in Statistics | As Stack'd Finance's Analytics: ‹ the period › under the title; an arrow goes one period back or on, a tap on the name opens Week, Month or Year and "Custom range…", and "This week" brings you back. Not into the future, where nothing can be finished yet. "In progress the longest" shows only for a period with today in it, because it is about today (asked 2027-01-01) |
| 201 | Adding by voice from the Home Screen | Its own widget, "Add by voice", for the Home Screen and the Lock Screen; the choice inside the Add widget (198) stays (asked 2027-01-01) |
| 202 | How a shared card says who finished it | A one-way code made from the account, never the account's id: the others on the board receive it, and a plan is tied to the id (found in J5, 2027-01-01) |
| 203 | The name on the privacy page and in the terms (the owner, 2027-01-01; replaces decisions 169 and 177) | **Stack'd Development Studio, Ermesinde, Portugal**: no person's name on either page. The terms take the date 2027-01-01 too, so both are accepted once |
| 204 | The store listings (L-1 to L-6, answered 2027-01-01; H-6 and H-7 in part) | Subtitle "Tasks, boards and notes"; Productivity in all three stores; the first screenshot is All open tasks; publisher "Stack'd Development Studio"; the listing says transcription understands English, other languages in an update; the stores' own forms give the age rating |
| 205 | When the studio website goes live, and the old github.io address (the owner, 2027-01-01; replaces decision 172's day) | **Just after the app is out in all three stores:** App Store, Microsoft Store and Mac App Store. github.io stays as it is until then |
| 206 | A support page for Minimalist (the owner, 2027-01-01) | Its own, at minimalist.stackdplatform.com/support.html, because the stores ask for one before the studio website goes live |

### 19.3 How it is built

- **The card** gets `startedAt`, `doneAt`, `doneBy` (shared boards only) and, for
  a series, the dates of its completions. A Start date needs no timer: the
  start is worked out when it is read. All pass through `cleanTask`, the backup,
  sync and every way a card moves (tick, drag, Move, voice, undo, import). A
  copy starts clean. An older app leaves the fields out; they must be kept and
  sent again, as a board's `position` is.
- **Statistics** are worked out on the device from the cards, in a module of
  their own with checks. Nothing new is sent or stored elsewhere.
- **Widgets** are a small native iPhone program (SwiftUI, WidgetKit) beside the
  app. They cannot run the app's code: the app writes what they show into an
  App Group, and a tick is queued there until the app takes it in. Days turn at
  midnight without the app. Ticking inside a widget needs iOS 17; on iOS 16 a
  tap opens the app. The iPhone project is made afresh on every build, so the
  workflow adds the widget to it.
- **Privacy page:** `doneBy` tells the members of a shared board who finished a
  card. If the page does not cover that yet, its text changes, and every
  account is asked to accept it again.

### 19.4 Order of work

1. **J1, the dates on a card.** First, and on the web as soon as it is agreed,
   so that history starts to collect.
2. **J2, the time in the card and on the board.** Shown before it is done.
3. **J3, Statistics.** Shown on phone and computer sizes, light and dark.
4. **J4, widgets.** Drawn on GitHub's Mac first and shown as pictures; then
   TestFlight. The owner may have to add an App Group and the widget's App ID
   in the Apple Developer account; the steps are written then.
5. **J5,** all checks, a security review, the QA report, builds for every app.
   Done on 2027-01-01 except the builds, which wait for the owner's go: see
   [qa-report.md](qa-report.md). The new iPhone build and the web app go out
   before the server, because the privacy version changed.

The App Store and Microsoft Store submissions wait for J. The studio website
does not depend on it.

### 19.5 Confidence

J1 to J3: 90%. J4: 75%, because widgets can only be tried on the owner's iPhone,
and their signing is new here. What would raise it: the App Group in place, and
one early TestFlight build with only the Today widget.

### 19.6 Progress

**J1 is built and released (2026-12-31): the web, and iPhone build 36.** `stampWork` in `src/store.js` writes
`startedAt` and `doneAt` wherever a card changes place: tick, drag, Move, voice
and its Undo, restore, copy. Repeating cards keep `completions` (the last 400).
Nothing is made up: a card already in progress before this version has no start,
an imported or copied finished card has no finish, and a card finished on a
device with an older version has none either. So history starts per device, when
that device has the new version. An older device that edits a card does not wipe
the dates. Checked in `check-store`, `check-backup`, `check-sync` and by
dragging a card in a browser.

**Who finished a card (`doneBy`)** was off until the privacy page covered it.
On since J5 (2027-01-01), with the privacy page of that date: a one-way code
(`finisherCode` in `src/sync.js`, decision 202). Cards finished on a shared
board before that say nobody, and are not counted.

**J2 is built and agreed (2026-12-31).** `src/worktime.js`
works out the time from the card's dates. In the card: a Time part, last on the
page, also on archived and deleted cards. On boards: "In progress 21 days", in
the list, Kanban and the computer's table, not in All open tasks. "Not recorded"
stands where a card moved on or was finished before the app kept the dates.

**J3 is built and agreed (2026-12-31).** The numbers are in
`src/stats.js` (checked by `check-stats`), the page in `src/ui/stats.js`. "The
week before" shows only when something was recorded back then, and "85% within"
only from five tasks with a start. The longest in progress takes every board in
Boards, shared ones too. Since J5 you can go back in time (decision 200):
`src/ui/periodsheet.js`, and "moving through time" in `src/stats.js`.

**J4, the widgets: the design is agreed (2026-12-31, decisions 196 to 199).** The whole app compiles with them on GitHub's Mac. The widgets are in
`widgets/ios` (SwiftUI), the app's side in `src/widgets.js` and
`plugins/widgets`, checked by `check-widgets`. `scripts/ios/add-widgets.rb` adds
them to the iPhone project. "iOS to TestFlight" has a "widget pictures" option:
it draws them with their own code in the iPhone simulator and compiles the app
with them, without signing. For the signing,
the owner made the App Group
`group.com.eugeniocalva.stackd` and the App ID `com.eugeniocalva.stackd.widgets`
and turned the group on for both App IDs (2027-01-01). **In TestFlight since build 37**
(uploaded 2027-01-01, signed with the group on both parts); to be tried on the
owner's iPhone.

### 19.7 Sources (read 2026-12-31)

[Todoist widgets](https://www.todoist.com/help/articles/use-a-todoist-widget-on-an-apple-device-ptRdme),
[Things on the Lock Screen](https://culturedcode.com/things/blog/2022/09/lock-screen-widgets-for-ios-16),
[TickTick widgets](https://lifestack.ai/blog/ticktick-widgets),
[Trello widgets](https://support.atlassian.com/trello/docs/trello-widgets-for-ios/),
[Apple on widgets](https://developer.apple.com/design/human-interface-guidelines/widgets.md),
[how often they refresh](https://developer.apple.com/documentation/widgetkit/keeping-a-widget-up-to-date.md),
[Todoist productivity](https://www.todoist.com/help/articles/use-the-productivity-view-in-todoist-6S63uAa9),
[TickTick statistics](https://help.ticktick.com/articles/7082302534169133056),
[against statistics](https://heute.today/en/blog/no-statistics),
[against streaks](https://www.acrosaas.com/journal/why-we-took-streaks-out-of-logbook),
[Kanban Guide](https://kanbanguides.org/english/),
[Jira's control chart](https://confluence.atlassian.com/jirasoftwareserver/control-chart-938845628.html),
[lead time from the commitment](https://www.kanbanize.com/kanban-resources/kanban-software/kanban-lead-cycle-time),
[medians](https://www.metabase.com/metrics/lead-time/).
