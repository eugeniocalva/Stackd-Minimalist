# Store listings (draft, 2027-01-01)

For H3 (Microsoft Store), H5 (App Store) and I5 (Mac App Store) in
[prd-1.7.0.md](prd-1.7.0.md). **Nothing here is agreed or entered anywhere
yet.** It is built from the website's Minimalist page, which the owner agreed.
Every claim is something 1.7.0 does. A line marked **plans** needs the plans to
be on sale (H4); without H4 it must go. Character limits are in brackets;
check them again in the store's own form.

## 1. To decide

| # | Question | Claude's suggestion |
|---|---|---|
| L-1 | The subtitle under the name on the App Store (30) | **A** "Tasks, boards and notes" · **B** "To-do boards, notes, meetings" · **C** "Everything to do, in one place". A: the plainest, and the words people search |
| L-2 | Category | Productivity in all three stores |
| L-3 | The first screenshot | All open tasks: the page the app opens on |
| L-4 | Publisher name in the Microsoft Store (H-6) | "Stack'd Development Studio", as on the website |
| L-5 | Transcription understands English only (H-4) | Say so in the listing, as below; other languages in an update |
| L-6 | Age rating: accounts are for 18 and over, the app without one is for everybody | Answer Apple's and Microsoft's questions as they are, and let the form give the rating; do not raise it by hand |

## 2. App Store, iPhone (and later the Mac)

**Name (30):** Stack'd Minimalist

**Subtitle (30):** see L-1

**Promotional text (170):** Everything you have to do, in one quiet place. Boards, tasks, notes and meetings, with widgets and voice. Works offline and without an account.

**Keywords (100):** `todo,list,kanban,planner,reminder,checklist,widget,voice,offline,shared,organizer,agenda,meeting`

**Description (4000):**

```text
Stack'd Minimalist keeps your boards, tasks, notes and meetings together. It opens on what is still open, day by day, and it works without a connection and without an account.

ALL OPEN TASKS
Every task that is not done, from every board, under the day it is due. What is overdue comes first.

BOARDS
See a board as a list or as columns you name yourself. Cards take a due date, a priority, labels, subtasks and a description with lists.

SAY IT, OR TYPE IT
"Add call the dentist to Personal for Friday at 3 pm." The app shows what it understood, and nothing changes until you agree. Your words are recognised on the iPhone.

WIDGETS
Today, one board, a button to add a task, one to say it, and what you finished this week. On the Home Screen and the Lock Screen, with iOS 17 or later.

NOTES AND MEETINGS
Notes with bold, bullets and numbers, sorted into folders. Record a meeting or bring a transcript you already have, and keep it next to the tasks that came out of it.

STATISTICS
What you finished this week, this month or in any period, and how long tasks took from start to done. No goals and no streaks.

SHARED BOARDS
Invite up to nine people to a board by email. Everyone edits its cards, and you decide who stays.

REPEATS, REMINDERS, IMPORT AND EXPORT
Finish a repeating task and the next one is ready. Bring tasks in from CSV, Excel, JSON or XML, and export to the same formats, to PDF or to Word.

PRIVATE
Without an account, everything stays on your iPhone. With one, your boards, tasks, notes and meetings are also kept on our server in the European Union, so your devices stay the same. Recordings never are. No ads, no analytics, no tracking. Lock the app with Face ID if you like.
```

**Added to the description, plans:**

```text
PLANS
Boards, tasks, notes, reminders, sync and shared boards are free. Plus, Pro and Max add two things to meetings: a transcript of a recording, and minutes with action items.
Plus: 8 hours of audio and 20 summaries a month. Pro: 16 hours and 50. Max: 24 hours and 100. Transcription understands English.
For a transcript, the recording you choose goes to AssemblyAI in the European Union. For minutes, the transcript you choose goes to Anthropic in the United States. Only when you press the button, and the app tells you before the first time.

Plans are monthly subscriptions, charged to your Apple Account when you confirm. They renew by themselves unless you cancel at least 24 hours before the month ends, in your App Store settings.

Terms: https://minimalist.stackdplatform.com/terms.html
Privacy: https://minimalist.stackdplatform.com/privacy.html
```

**Addresses:** privacy policy https://minimalist.stackdplatform.com/privacy.html ·
marketing https://stackdplatform.com/minimalist (only once the studio website is
live) · support: a page with a contact is required, and today `/support` is
Finance's, so the Minimalist page has to carry one.

**Subscriptions (H4),** one group, "Stack'd Minimalist plans", in this order of
level: Max €29.99, Pro €19.99, Plus €9.99, each a month. Display names "Max",
"Pro", "Plus"; descriptions "24 h of audio, 100 summaries a month", "16 h of
audio, 50 summaries a month", "8 h of audio, 20 summaries a month".

### Privacy answers (App Privacy)

Tracking: **no**. Used for app functionality only, everything linked to the
person because it belongs to an account or to the phone's random id.

| Apple's type | Collected | Why |
|---|---|---|
| Contact info › Email address | Yes | the account; the address of somebody you invite |
| User content › Other user content | Yes | boards, tasks, notes, meetings, with an account |
| User content › Audio data | Yes, **plans** | the recording you press Transcribe on; kept only until the text is fetched, a day at most on our server |
| Identifiers › User ID | Yes | the account's id, or the phone's random id |
| Purchases › Purchase history | Yes | which plan, through RevenueCat |
| Everything else (location, contacts, browsing, usage, health, diagnostics) | No | not collected |

To check in the form: voice commands are not collected (recognised on the
iPhone, not sent); the widgets' copy never leaves the phone.

### For the reviewer

```text
No account is needed for boards, tasks, notes, voice, widgets, recording, import and export.

To see sync, shared boards, Transcribe and Summarise, sign in under Settings > Account with the address and the six-digit code given in the sign-in fields of this form. That code always works for this one address; no email is sent. The account has an allowance for the paid features, so nothing has to be bought to see them.

To try a purchase, sign out first: Settings > Plan.

Transcribe sends the chosen recording to AssemblyAI (EU) and Summarise sends the chosen transcript to Anthropic (US). Both happen only on a tap, after a notice that names the company.

Deleting the account: Settings > Account > Delete account. It is immediate.
The microphone is used only while recording a meeting or adding by voice.
```

Before submitting: set the two review secrets on the server and put a few made-up
boards and one recording into that account.

## 3. Microsoft Store

**Name:** Stack'd Minimalist · **Category:** Productivity · **Price:** free ·
**Markets:** to decide with the submission (the iPhone starts in the EU, EEA and UK, decision 165)

**Short description (270):** Boards, tasks, notes and meetings in one quiet place. It opens on what is still open, day by day, works offline and without an account, and stays the same on your phone and PC if you sign in.

**Description:** the App Store text with these changes: no WIDGETS part; "Say
it, or type it" becomes "Press Ctrl+K and type it"; "Lock the app with Windows
Hello if you like"; reminders come from the phone, so the repeats line says
"Finish a repeating task and the next one is ready."; no PLANS part, because
plans are bought on the iPhone.

**Features (200 each):** All open tasks from every board, by day · Boards as a list or as columns · Type a sentence, check the card, add it (Ctrl+K) · Notes in folders, with lists · Record a meeting or bring a transcript · Shared boards, by email · Import from CSV, Excel, JSON and XML; export also to PDF and Word · Works offline, no account needed · Windows Hello lock

**Search terms (7, 40 each):** to-do list · kanban board · task planner · notes · checklist · shared lists · meeting notes

**Why it asks for full trust (`runFullTrust`):** It is a desktop program built with Tauri, which runs as an ordinary Win32 process and shows its pages with Microsoft Edge WebView2. It needs no administrator rights, installs no service and starts nothing with Windows.

**For the tester:** as for Apple, without the purchase paragraph.

## 4. Mac App Store (I5, after the iPhone)

The iPhone's store page and text. Differences: widgets are the iPhone's; the
lock is Touch ID or the Mac's password; "Say it, or type it" is Cmd+K.

## 5. Screenshots (shown as mock-ups before they are made)

Real screens with made-up tasks, in this order: 1 All open tasks · 2 a board in
columns · 3 a sentence and its card · 4 the widgets · 5 a task with subtasks and
a description · 6 Statistics · 7 a meeting · 8 dark. The Microsoft Store takes
1, 2, 3, 5, 6 and 8 from the PC app.
