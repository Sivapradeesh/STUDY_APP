# Project progress

Last updated: 2 January 2027.

| Phase | Status |
|---|---|
| 1 Foundation (Next.js, design system, PWA shell) | Done |
| 2 Authentication and profiles | Done (Google sign-in needs setup) |
| 3 Dashboard | Done |
| 4 Subject workspace | Done |
| 6 Focus Room | Done |
| 5 Notes (typed and handwritten) | Done |
| 7 Documents · 8 PDF toolkit · 9 Scanner | Done (Office conversion needs a converter) |
| 10 AI assistant | Done (needs an AI key; generation untested without one) |
| 11 Planner | Done |
| 13 Analytics | Done |
| 12 Revision (flashcard decks, saved practice tests) | Done (saving from AI needs the AI key) |
| 14 Advanced features | Done (transcription needs the AI key; app lock needs a device with a fingerprint, face or PIN unlock) |
| 15 QA | Done (see "Phase 15" below) |
| 16 Vercel deployment | Done (every push to `main` deploys to https://pulsera-study.vercel.app) |

## Phase 17: Lasso and handwriting to text (2 January 2027)

- **Lasso tool** in handwritten notebooks (toolbar, or the L key): draw a loop around writing to
  select it. A stroke is taken when most of it is inside the loop. Then drag to move it (kept on
  the page), drag the corner to resize it (pen width scales too), or use the bar above it: To text,
  change colour, duplicate, delete, deselect. Arrow keys nudge (Shift for bigger steps), Delete
  removes, Escape deselects. Every change is one undo step and is saved like any other stroke,
  offline too. The lasso selects handwriting only; pictures keep their own Select tool.
- **Handwriting to text**: from the lasso bar, or "Convert page to text…" in a page's menu. The
  selected ink is drawn as a clean black-on-white picture (no paper lines, pictures or
  highlighter), sized so letters are about 44 px tall. Two readers:
  - **AI** (`POST /api/handwriting`), used when the server has an AI key and the student has agreed
    to AI use. Only that picture is sent: no page, note title or other details. It goes through the
    same sign-in, consent and rate-limit checks as the other AI routes, and nothing is stored.
  - **On this device** (the English text reader already used for OCR) otherwise, or on request.
    Nothing is uploaded. It reads neat print well and joined-up writing poorly, and the dialog says
    so.
  - The result can be corrected, copied, or saved as a typed note (title and subject/folder
    chosen). The notebook itself isn't changed.
- Checks (localhost, test account, strokes drawn with simulated pointer events and real mouse
  drags). The lasso selected exactly the 14 strokes of one word and left the word below alone.
  Move, resize, recolour and undo all worked and were saved. The on-device reader read "TILE"
  correctly. The made-up word "HELLI" came back as "HELLT". Saving gave a typed note with the same
  text. With no AI key, `/api/handwriting` answers 503 `not_configured`, and the dialog falls back
  to the device reader and says why. Fixed during the check: thin strokes at full size read badly
  ("1L"), so the picture is now scaled and strokes thickened; and a second reading in a row could
  hang in development (effect cleanup), which no longer happens.
- **Not tested:** the AI reader with a real key, since no key is set on this server or on
  production. It is built and guarded but unverified until a key is added.

## Verification (latest run)

| Check | Result |
|---|---|
| `npm run typecheck` | Pass |
| `npm run lint` | Pass, no warnings (vendored OCR and PDF.js files in `public/` are excluded) |
| `npm test` | 161 tests pass in 27 files (adds the lasso selection maths and handwriting-to-text helpers). Earlier: 147 tests pass in 26 files (adds the PDF report, dashboard layout, backup restore, card statistics, OCR, bookmarks, achievement announcements, app lock and notebook pictures). Earlier: 114 tests pass (adds spaced-repetition scheduling, card list import, practice test scoring and AI question conversion). Earlier: 103 tests pass (adds the analytics report: ranges, weeks, months, goals since sign-up, CSV). Earlier: 96 tests pass (adds AI material assembly, folder privacy, result clean-up, prompts; repeat rules, agenda, overdue and reminder re-arming) |
| `npm run build` | Pass (adds `/journal`, `/bookmarks`, `/recordings`, `/achievements`, `/settings/storage` and `/api/transcribe`). Earlier: pass (includes `/flashcards`, `/flashcards/study`, `/practice`, `/practice/take`); earlier 55 pages generated; `/api/ai`, `/api/ai/chat`, `/api/ai/generate` and `/api/convert` dynamic |
| Database test (rolled back), documents | A row for a file that was never uploaded is refused; the real stored size and type replace what the browser claims (quota can't be dodged); renaming works; changing a document's file fields is refused |
| Database test (rolled back), notes | Saves bump the version; an automatic version every 10 minutes; a stale save from another device keeps the replaced text as a 'conflict' version; restore works for text and handwritten pages; page count stays in sync; other users blocked |
| Database test (rolled back) | Focus functions: pause banks exact time, timed sessions capped at the plan with the true end time, one active session per user, other users blocked, statistics count the time |
| Browser check | Landing and sign-in pages render; protected pages redirect to sign-in and keep the return address |

Browser check with a throwaway test account (`pulsera.tester@example.com`; password in the git-ignored
`.env.test.local`): sign-in, onboarding, dashboard, creating a group, subject and folder, moving to
the recycle bin with Undo, restoring from the recycle bin page, a 1-minute countdown with pause,
reload while paused, resume and automatic completion (saved to history and today's totals), and
saving a timer setting. No console errors. Account deletion was tested in the database (rolled back).

Fixed during the check: Undo notice closed after 4 s (now 10 s); recycle bin page was promised but
missing (now built); 90-minute preset read "1.5h 30m"; sidebar timer could differ by a second from
the main timer; onboarding mentioned AI help, which isn't built yet.

## Phase 14: Advanced features (31 December 2026 – 2 January 2027)

- **Journal** (`/journal`): one entry per day (what helped, what got in the way, what's next) with
  mood, previous and next day arrows to look back, voice typing (the browser's own speech recognition, where the
  browser offers it) and permanent delete. Entries appear in global search.
- **Bookmarks** (`/bookmarks`): websites, YouTube videos from a chosen second (played with the
  privacy-enhanced youtube-nocookie player) and pages inside your PDFs (bookmark a page from the
  document viewer; a page that already has a bookmark is flagged). Filter by kind and subject.
- **Lecture recordings** (`/recordings`): record in the browser with pause and resume, an optional
  live transcript where the browser supports speech recognition, review, then save to a subject and
  folder. Recordings are private documents (so they count towards storage and appear in
  Documents). "Transcribe with AI" runs on the server with the configured AI provider and stores the
  words on the recording, so search and "Ask AI" can use them; files over 25 MB are refused with a
  clear message.
- **Text recognition (OCR)**: "Read text" on images and scanned PDFs in Documents and on scanner
  pages, run on the device with Tesseract (English). Nothing is uploaded. The text can be copied,
  corrected and saved as a note. The engine files are copied into `public/ocr/` by
  `scripts/copy-ocr-assets.mjs` before `dev` and `build`.
- **Read aloud** (notes, already built) and **voice typing** (journal, recordings): browser speech
  features, offered only where the browser has them.
- **Achievements and daily challenges** (`/achievements`): badges and three small challenges each
  day, computed by database functions from the user's own recorded rows only (users can't write
  these tables), with a notice when something new is earned.
- **Flashcards**: pictures on either side (private storage, with the files removed when the card is
  deleted), an explanation shown after flipping, shuffle, a difficulty label and right/wrong counts
  from each card's own review history, and a daily revision reminder when cards are due.
- **Analytics PDF report**: "Export PDF" next to "Export CSV", with the summary tiles, study-time
  charts, goal completion, subjects, time of day, day of week and the daily log for the chosen
  range. Made in the browser with pdf-lib, so the numbers never leave the device.
- **Custom dashboard**: "Customise" shows, hides and reorders dashboard sections; the layout is saved
  to the account, so it follows you to other devices.
- **Storage management** (Settings → Storage): storage used by documents, recordings and scans
  against the quota, the largest files, and offline copies kept on this device with a way to remove
  them.
- **Backup and restore** (Settings → Data & privacy): the existing data export can be restored. The
  file is checked first and a summary is shown; restoring only adds what is missing (nothing existing
  is changed or deleted), runs through `restore_backup_rows` with row-level security, and restoring
  the same file twice adds nothing. Card and notebook pictures come back only if their files are still
  in the account's storage.
- **App lock** (Settings → Sign-in and security): asks for the device's fingerprint, face or PIN
  (a WebAuthn platform authenticator with user verification) when Pulsera opens on this device and
  after a chosen time away, or straight away with "Lock now". It is a privacy screen for one device,
  not a replacement for the password: the rest of the page is made inert and the tab title is
  hidden while locked, and "Sign out" is offered if unlocking isn't possible (unsynced notes are
  flushed first, with a warning if some can't be).
- **Pictures in handwritten notebooks**: insert from a file, paste or drag and drop; move, resize
  (aspect kept) and delete with the new Select tool or the keyboard; write over them with the pen;
  undo and redo; saved offline like strokes; included in PNG and PDF exports (with a warning if a
  picture couldn't be loaded).

Already covered by earlier phases and re-checked: exam countdowns (Planner), global search, private
folders (left out of search and AI), recycle bin and restore, duplicate warnings on upload, data
export and multi-device sync (notes, focus timer, preferences).

Not built at the time (added later in Phase 17): handwriting-to-text and a lasso tool in notebooks.
Still not built: OCR for languages other than English.

Checks: each feature tried on localhost with the test account. App lock: turning on, locking,
cancelled and successful unlock, locking after switching away, locked on reload, a device response
without user verification refused, and the sign-out fallback. The WebAuthn prompt was simulated in
the test browser, so a real fingerprint or face reader has not been exercised. Notebook pictures:
insert, move, resize, draw over, undo and redo, reload, keyboard moves, paste and delete, PNG export
pixels checked and the PDF viewed, phone layout. Restore: run as the test user in rolled-back
transactions, including a backup whose notebook page pointed at a missing file and at another
account's folder (both entries dropped, the page restored). File pickers were driven by setting the
input's files in the test browser.

## Phase 15: QA (2 January 2027)

- Full lint, typecheck, 147 unit tests and a production build pass.
- Layout swept at phone (375 px), tablet (768 px) and desktop (1280 px) widths across every page.
  Fixed: at tablet width with the sidebar open, page-header actions squeezed the title (Analytics
  showed its description one word per line and pushed "Export PDF" off screen), the dashboard
  greeting was squeezed, and the Notes filters ran off the edge. Headers and filters now wrap.
- Supabase security advisors: no new findings beyond the expected ones listed under "Database
  changes".
- The test items made during these checks were deleted, and their files queued for removal.

## Phase 12: Flashcard decks and practice tests (31 December 2026)

- `/flashcards`: decks with new / due / total counts, filter, "Study all"; a deck page
  (`?deck=<id>`) lists cards with state and next due time, add one card or paste a list (tab, "::"
  or "|" between front and back), edit, suspend, reset progress, delete; edit the deck or move it
  to the recycle bin (with Undo).
- `/flashcards/study`: one deck or all decks; due cards first, then up to 20 new cards; flip with
  Space or a tap, rate Again / Hard / Good / Easy (keys 1–4) with the next interval shown on each
  button; cards still being learned come back in the same session; summary at the end. Each rating
  goes through the `review_flashcard` database function, which schedules with the database clock
  and records the review (the browser can't set its own due dates).
- `/practice`: tests with question count, marks, time limit and best score; a test page
  (`?test=<id>`) with attempt history (date, score, time); write and edit tests (multiple choice,
  short and long answers, marks, time limit, instructions).
- `/practice/take`: optional countdown that submits when time runs out; answers kept in this tab
  so a reload doesn't lose them; multiple choice marked automatically; written answers shown with
  the model answer and self-marked; the attempt is saved with score and duration.
- AI assistant: flashcard results get "Save as flashcard deck"; MCQ quizzes and practice tests get
  "Save as practice test". The saved item remembers the answer it came from, so the button becomes
  "Open" and the same answer isn't saved twice (enforced by a unique index).
- Dashboard quick action "Review flashcards"; search results for decks and cards open the deck.

Checks: scheduling rules tested in TypeScript and in the database (rolled back) with identical
results; browser check on localhost with the test account: deck created from a pasted list (bad line
skipped), study session with Again / Good / Easy (the Again card came back, the saved intervals were
1 day, 4 days with ease 2.65, and 1 day), practice test written with multiple choice and a written
answer, taken, reloaded mid-test (answers and timer kept), self-marked 2 of 3, score 3 / 4 saved in
attempt history; phone layout (375 px). The duplicate guard was tested in the database (second save
refused, a save after trashing the first deck allowed). Not testable yet: saving from real AI
answers (needs the AI key). The test deck and test were deleted afterwards.

## Phase 13: Analytics and dashboard additions (31 December 2026)

- `/analytics` (in the sidebar): range 7 days / 30 days / 90 days / 12 months; tiles for focus time,
  sessions (completed, stopped early, average), streak and best run, planner items completed;
  study time grouped daily, weekly or monthly (chart or table); goal completion for daily, weekly
  and monthly goals, counted only from the day the account was created; time spent per subject;
  time of day; day of week; sessions by timer type; CSV export (formula-like cells neutralised).
  Uses the existing `study_analytics` database function (RLS-bound to the signed-in user).
- Settings → Profile: weekly and monthly focus goals beside the daily goal.
- Dashboard: "Recent work" card with the five most recently edited notes and opened documents.

Checks: database call made as the test user in a rolled-back transaction (sees only their own
session); browser check on localhost with the test account: analytics loads with real numbers,
range and grouping switches, CSV contents checked, weekly goal saved and kept after reload, Recent
work card links, phone layout (375 px), no console errors. Fixed during the check: goal completion
counted days before the account existed; the daily average read "2s".

Supabase audit: RLS on all 32 public tables and each has policies; the 3 storage buckets are
private; the reminder, trash-purge and orphan-file jobs are scheduled. Advisors: two expected
warnings (`consume_rate_limit` and `delete_my_account` are callable by signed-in users and act only
on that user) and leaked-password protection is off (owner setting). No schema change was needed.

## Phase 1–2: foundation and authentication

- Next.js 16 app with Tailwind 4, shadcn/ui, Pulsera design tokens (teal and ember, light and dark).
- App shell: collapsible sidebar, top bar with search, notifications, theme and account menu;
  bottom navigation with a "More" sheet on mobile.
- Auth: email sign-up with confirmation, sign-in, password reset, Google button that turns on when
  configured, server proxy that refreshes sessions and protects routes, callback routes for OAuth
  and email links, onboarding form.
- PWA: manifest, icons (any and maskable), apple touch icon, favicon, service worker that never
  caches API or auth traffic and clears its caches on sign-out, offline page.
- Security headers: CSP, HSTS (production), frame blocking, permissions policy.

## Phase 3–4: dashboard and subjects

- Dashboard: greeting and date in the user's time zone, quick actions (only for built modules),
  subjects overview with real counts. Focus statistics, the weekly chart and the goal ring are built
  and switch on with the Focus Room.
- Subjects: groups (for example "MCA Semester 4"), subjects with colour, icon, code and description,
  favourites, archive, filter, sort, drag-and-drop ordering and moving between groups.
- Workspace: nested folders (for example "Cloud Computing → Unit 1"), folder tree, breadcrumbs,
  create, rename, colour, favourite, private, move (dialog or drag and drop), recycle bin with undo.
- Settings: profile and photo (resized to 512 px, private bucket), theme saved to the account, email
  change, password change with current-password check, sign out of other devices or everywhere, data
  export (JSON), account deletion.

## Phase 6: Focus Room

- `/focus`: Pomodoro (from settings), custom cycle, countdown and stopwatch; subject picker; up-next
  phase with skip; long break every N sessions; optional auto-start of breaks and focus.
- The database stamps every start, pause, resume and finish (`focus_*` functions), and the client
  derives the display from those timestamps and a measured clock offset. A session that runs out
  while the app is closed is finished on return with its true end time. Changes on another device
  arrive through realtime.
- Completion chime/bell/soft and background rain or noise made with Web Audio (no files), vibration,
  system notifications (permission button in settings), full screen, leave-page warning, Space key,
  interruption tracking (time away from the tab, 5 s minimum).
- History grouped by day with delete; Today card; weekly chart. Timer settings in a sheet on the page
  and under Settings → Preferences. The dashboard's study cards are now on.

## Phase 5: Notes

- `/notes`: all notes with filter, Typed / Handwritten / Favourites, sort, and a New note dialog
  (subject and folder, templates: blank, lecture, Cornell, lab, assignment). Each folder in a subject
  also lists its notes. A note opens at `/notes/open?id=…`, so the installed app can open any note
  it has cached while offline.
- Typed notes (TipTap): headings, text size, bold/italic/underline/strikethrough, text colour,
  highlight, alignment, bullet/numbered/check lists, quotes, code blocks with highlighting, links
  (Ctrl+K), tables (rows, columns, merge), maths with KaTeX (inline and block, live preview), images
  (paste, drop or pick; resized and stored in the private `note-assets` bucket, shown through
  short-lived signed links), dividers, word count.
- Saving: autosave 0.8 s after typing stops and when the tab is hidden or closed; status shows
  Saved / Saving / Offline / Retry. Edits are written to IndexedDB first, so they survive a closed
  tab or no connection and are sent when the connection returns. Each save checks the version; if
  another device saved first, the incoming text wins and the replaced text is kept in version
  history (nothing is lost). Sign-out sends pending edits first and warns if some can't be sent.
- Version history: a version every 10 minutes of editing, before each restore, on conflicts, and on
  demand; preview and restore; latest 50 kept.
- Handwritten notebooks: A4 pages with lined, grid, dotted, Cornell or blank paper; pen, pencil
  (grainy, tilt-shaded) and highlighter with pressure (perfect-freehand), colours and thickness;
  eraser by whole stroke or precise area; pen eraser button; palm rejection once a pen is used
  (fingers scroll and pinch-zoom), or let fingers draw; zoom 50–300 %; undo/redo (Ctrl+Z, Ctrl+Y)
  and P/B/H/E tool keys; add, insert, clear, delete pages and change paper. Each page saves on its
  own, offline too. Only pages near the screen are drawn.
- Exports: typed notes to print/PDF (browser print dialog), web page (.html, images included) and
  plain text; notebooks to a vector PDF and the current page as PNG. Read aloud for typed notes uses
  the device's speech voices. Favourite, move, and recycle bin with restore.

Browser check (test account): created a Lecture-template note in Cloud Computing › Unit 1; typed,
autosaved (version 2 in the database), inserted formulas, pasted an image (uploaded and shown),
reloaded with everything kept; saved a version, previewed and restored an older one; created a
notebook, drew with the mouse, undo/redo, erased, added a page, reloaded with ink kept, built the PDF;
found the note by its contents in Ctrl+K search and in its folder; recycle bin and restore; HTML
export. Fixed during the check: the formatting bar slid under the top bar when scrolling; a stroke
could fail to start if the browser refused pointer capture; dev-mode "instant navigation" warnings on
dashboard pages (each page now opts out, as the Next.js docs require).

Not in this release (stated in the app's docs, not promised in the UI): lasso select and move,
images or PDF pages inside a notebook, handwriting-to-text, audio recording (all but PDF pages were
added in later phases). Voice typing works
through the keyboard's dictation. New notes, new pages and image uploads need a connection; editing
existing notes works offline.

## Phases 7–9: Documents, PDF toolkit, Scanner

Documents (`/documents`, files section in every subject and folder, viewer at `/documents/view?id=`):
- Upload several files at once (drag and drop or picker) with a background queue, progress, cancel,
  retry and a duplicate warning (same content already stored). Files go straight to private storage
  with resumable uploads; type is checked by content, not just the extension; 50 MB per file, 500 MB
  per account.
- Text inside PDFs and text files is extracted on the device so Ctrl + K search finds it.
- Preview PDFs (zoom, lazy pages), images and text; Office files offer download and, once a converter
  is set up, Convert to PDF.
- Rename, move (any subject/folder or none), favourite, download, share (device share sheet or a
  signed link that expires after 1 hour, 1 day or 7 days, with a warning), keep offline (copy in
  IndexedDB on this device, cleared at sign-out, never in the service-worker cache), recycle bin.
- Filter by type, favourites and "on this device"; sort by newest, oldest, opened, name, size;
  recently opened; storage usage bar.

PDF toolkit (`/pdf-tools`), all in the browser: images to PDF, merge, split (ranges, every N, each
page), reorder/rotate/delete/extract pages (thumbnail organiser), compress (light lossless, or
balanced/smallest by re-saving pages as images; the original is kept if nothing is gained), watermark,
page numbers, annotate and highlight (rectangle highlight, highlighter, pen, text notes, eraser,
undo), PDF to images (ZIP), PDF to text. Results download (ZIP for several) or save into any
subject/folder; each run is recorded in the history with its result linked.

Server conversions (`/api/convert`): DOCX/PPTX/XLSX → PDF with Gotenberg or CloudConvert, PDF → DOCX
or PPTX with CloudConvert. Signed-in only, rate limited (30/hour, 100/day), reads the file from
storage under the user's permissions and saves the result as a new document. **Untested**: no
converter is configured, so it currently answers "isn't set up yet", and the tools say so.

Scanner (`/scan`): rear camera with switch, multi-page capture, or the phone camera app / image import
as fallbacks; clear messages for blocked, missing or busy cameras and insecure pages. Page edges are
found automatically and every corner can be dragged (or moved with arrow keys); perspective
correction, rotation, Enhanced (shadow removal), grey, black-and-white, brightness and contrast, "use
this look on all pages"; reorder and delete pages; save as PDF into a subject/folder or download.
Image work runs in a Web Worker.

Browser check: uploaded a PDF and a text file (stored with extracted text and page count), opened the
PDF viewer, moved the file into Cloud Computing › Unit 1 and saw it in the folder's Files section,
split it from "Open in PDF tools" and saved the three parts (history linked), rotated a page in the
organiser, imported a photo into the scanner (edges found and cropped, B & W preview), saved the scan
as a PDF in Cloud Computing. `/api/convert` answers 401 without sign-in and 503 while unconfigured.
Not checked in a browser: a live camera (none in the test browser), annotate saving, watermark/page
numbers output on real-world PDFs, offline copies.

Limits: annotations are drawn into a new copy (not editable PDF annotations) and highlights are
coloured areas, not text selection; no OCR for scanned PDFs (PDF to text says so); Office files can't
be previewed without the converter; password-protected PDFs can't be opened; watermark text must use
Latin characters.

## Phase 10: AI assistant

`/ai`, with "Ask AI" on the document viewer, a note's menu and every subject/folder.
- Tools: ask anything (chat), explain a concept, summarise, short notes, detailed notes, revision
  notes, important questions, MCQs, flashcards, practice test, study plan, explain an image.
- Study material: pick a subject (whole subject), folders (with subfolders), documents and notes. The
  text extracted from PDFs/text files and typed notes is read on the server under the user's own
  permissions (RLS), shared fairly within a 120,000-character budget and marked as untrusted material.
  Private folders are left out unless picked directly. Scanned PDFs with no text are listed as
  skipped. Answers cite sources as [n] with links back to the file or note.
- Privacy: a consent screen before first use (withdraw in Settings → Data); only questions, material
  text and titles are sent, never name, email or profile; images are resized on the device, used once
  and never stored. Keys stay on the server (OpenAI, Google Gemini or Vercel AI Gateway, chosen by
  environment variables).
- Answers stream with Stop; Markdown, tables and KaTeX maths; Copy, Download (.md), Save as note
  (becomes an editable typed note with tables and maths kept) and follow-up questions.
- MCQs are an interactive quiz with score and explanations; flashcards flip, shuffle and track
  "known"; practice tests mix MCQ, short and long answers with model answers; study plans list
  sessions by day and "Add to planner" creates tasks (marked as from an AI plan; a plan already added
  isn't offered twice).
- History: every conversation is saved to the account; rename, delete, delete all (Settings → Data).
  A request that fails before any answer leaves nothing behind.
- Limits: 20 requests per 5 minutes and 200 a day; image and structured requests 15 an hour and 60 a
  day (database rate limiter).

**Untested end to end: no AI key is configured.** Checked: 401 without sign-in, 503 "isn't set up"
from all three endpoints, `private, no-store` responses, the not-set-up screen; then, with a
placeholder key pointed at a closed local port (nothing left the machine; removed afterwards), the
consent screen, tool grid, material picker (scanned PDF flagged "No readable text"), the failure
message and clean-up, the quiz and study-plan screens and Add to planner (from saved test results),
Markdown/maths/table rendering and Save as note. The quality of real answers has not been seen.
Flashcards, quizzes and practice tests from the AI can be saved as decks and tests (phase 12).

## Phase 11: Planner

`/planner`, plus a "Today's plan" card on the dashboard.
- Tasks with type (task, assignment, project, study, revision, reading, lab, other), subject,
  priority, status (to do / in progress / done), due date and time, estimate and notes.
- Repeating tasks: daily, weekdays, weekly on chosen days, monthly, yearly, every N, ending never, on
  a date or after N times. Each date is ticked off on its own.
- Reminders: at the due time or 10 min – 1 week before (09:00 when there's no time), in the user's
  time zone, delivered by the existing database reminder job to the notification bell (and a device
  notification while Pulsera is open). Repeating tasks move their reminder to the next date while
  the app is open (checked every 30 minutes).
- Exams: type, subject, date, time, length, location, syllabus, countdown, reminders 2 weeks / 1 week
  / 3 days / the day before / on the day at 08:00; "Make a study plan" opens the AI planner.
- Views: List (coming-up exams, overdue, today, next 7 days, later, no date, completed), Day, Week,
  Month (drag a task to another day; its reminder moves with it), Assignments board (to do / in
  progress / done for assignments, projects and labs) and Exams. Filters by subject, type and
  priority. Links `?task=` and `?exam=` open the item (used by search).
- Focus Room: choose a task (or "Focus on this" from a task); the session is recorded against it.

Browser check: created an assignment with time and a 1-hour reminder (stored reminder 17:00 UTC for
23:30 India time, correct), ticked and unticked it, month and week views, a Mon/Wed/Fri repeating
task with one date ticked off (only that date), dragged a task to Sunday. Fixed during the check:
ticking a repeating date failed (the unique key had changed in a later migration), a drag could only
start from the chip's edge, the view tabs wrapped, the week columns were too narrow, a moved task kept
its old reminder, the dashboard card's exam and delete actions did nothing.

Limits: a repeating task's reminder is moved on only when Pulsera is opened, so if the app isn't
opened between two dates, the later reminder is not sent; repeating tasks are moved by editing, not
dragging; exams don't repeat.

## Recycle bin

- `/trash`: lists deleted items with days left, Restore, Delete forever, Empty recycle bin. Files of
  permanently deleted items are removed through the Storage API from the deletion queue.
- The nightly purge job (already scheduled) now runs, as its function exists.

## Database changes

| Migration | Status |
|---|---|
| 0001 core schema | Applied |
| 0002 study schema | Applied |
| 0003 workspace functions | Applied |
| 0004 restore, purge, account deletion, rate limiting | Applied (after 0007; file renamed to its applied version) |
| 0005 search, statistics, reminders job, realtime | Applied |
| 0006 subject summaries and ordering | Applied |
| 0007 focus timer functions | Applied |
| 0008 note saving, versions and restore (`20261226063148_notes_sync`) | Applied |
| 0009 Cornell paper for notebook pages (`20261226064119_note_page_cornell`) | Applied |
| 0010 document integrity: real size/type from storage, locked file fields, nightly orphan-file clean-up (`20261226072828_documents_integrity`) | Applied |
| 0011 planner reminders: `tasks.reminder_offset_minutes`, `tasks.source` (`20261226085638_planner_reminders`) | Applied |
| 0012 revision: `review_flashcard`, `flashcard_deck_summaries`, `source_message_id` on decks and tests (`20261231100201_revision_flashcards_tests`) | Applied |
| 0013 achievements and daily challenges from real data; journal entries and practice tests in search (`20261231165536_achievements_challenges_search`) | Applied |
| 0014 daily challenge pool fix (`20261231165626_daily_challenges_pool_fix`) | Applied |
| 0015 flashcard pictures kept inside the owner's folder, files queued for removal on delete (`20261231173124_flashcard_images`) | Applied |
| 0016 backup restore, `restore_backup_rows` (security invoker) (`20261231175925_restore_backup_rows`) | Applied |
| 0017 restore: missing optional parents, name clashes, card pictures (`20261231180204_restore_backup_rows_retry`) | Applied |
| 0018 restore: notebook pictures only if their files still exist (`20261231183154_restore_notebook_pictures`) | Applied |

Security advisor (expected): `consume_rate_limit`, `delete_my_account`, `refresh_achievements` and
`refresh_daily_challenges` run with elevated rights and are callable by signed-in users on purpose;
each acts only on the caller (`auth.uid()`). Leaked-password protection is off (owner setting).

Local migration files are named after the versions recorded in Supabase.

## Configuration still needed (owner actions)

- Supabase: Site URL and redirect URLs, custom SMTP, token-hash email templates (DEVELOPMENT.md).
- Google OAuth client, enabled in Supabase (optional).
- AI key for the AI assistant and for transcribing lecture recordings (optional `AI_TRANSCRIPTION_MODEL`): `OPENAI_API_KEY` or `GOOGLE_GENERATIVE_AI_API_KEY` or `AI_GATEWAY_API_KEY` (optional `AI_PROVIDER`, `AI_MODEL`, `AI_MODEL_FAST`), set on the server only (see `.env.example`). Paid per use by the provider.
- Office conversion: set `GOTENBERG_URL` (+ `GOTENBERG_BASIC_AUTH`) or `CLOUDCONVERT_API_KEY` on the server; only CloudConvert does PDF → Word/PowerPoint.
- Vercel: deployed at https://pulsera-study.vercel.app (`pulsera.vercel.app` belongs to another account). Supabase Site URL and redirect URLs must include this address for email links and Google sign-in.
- Supabase → Authentication → Passwords: turn on leaked password protection (flagged by the security
  advisor; may need a paid plan).
- Delete the test account (Authentication → Users) before launch.
