# 05 — Feature Breakdown

Status: **Proposed — awaiting approval**. Each module lists *what ships*, *how it works*,
and *done when* (acceptance criteria tested before the phase closes).

---

### 1. Authentication & onboarding
- Email/password sign-up with confirmation, sign-in, forgot/reset password via deep link.
- Google: native `google_sign_in` → `signInWithIdToken`. Apple: native on iOS; Supabase web
  OAuth flow on Android. (App Store rule 4.8: Apple sign-in is required on iOS once Google is offered.)
- Guest mode: full local use; "Create account" later re-owns and uploads guest data.
- Onboarding: photo (camera/gallery, cropped, compressed), name, institution, course,
  department, semester, daily goal, preferred study hours, theme.
- **Done when:** all five auth paths work on Android; tokens survive restart; guest → account
  upgrade keeps 100 % of local data; account deletion removes server data and files.

### 2. Home dashboard
Greeting by local time, date, today's goal ring, today's study time, sessions completed,
streak, today's tasks, recent notes/documents, upcoming exams (countdown), subject progress
bars, 7-day activity chart, quick actions (Start studying, Add subject, Create note, Scan,
Import, Create PDF, Statistics). Every number is a live Drift query — no placeholders.
Skeletons while loading; designed empty states for new users.
- **Done when:** values match the analytics module for the same data set (shared queries).

### 3. Study timer & focus mode
- Modes: Pomodoro (25/5/15 × 4, all editable), short focus, long focus, custom, stopwatch, countdown.
- Flow: subject → task (optional) → duration → distraction options → start → focus mode.
- Focus screen: large countdown + progress ring, subject, task, rotating motivational line,
  pause/resume, finish early, emergency exit (strict mode: hold 3 s + reason → logged).
- **Timing is wall-clock based** (start timestamp + segments), never a Dart ticker, so it is
  correct after backgrounding, app kill or reboot. Android: foreground service + ongoing
  notification with chronometer. iOS: Live Activity + scheduled end notification.
- Completion sound, haptics, session summary (rate focus, add note), history list.
- **Done when:** a 25-minute session started, backgrounded, killed and reopened records
  25:00 ± 1 s; pomodoro cycle auto-advances; history and analytics reflect it.

### 4. Distraction control (see 06_platform_limitations.md for the honest limits)
- Android: choose apps from the installed-launcher list → during a session a native
  foreground monitor detects them (Usage Access) and covers them with a StudyFlow overlay
  ("Back to studying" / "End session"). Optional Do Not Disturb during sessions.
- iOS: Apple's Screen Time picker → Apple's shield on chosen apps/categories/websites;
  shields lifted automatically at session end by a DeviceActivity schedule, even if the app
  was killed. Fallback without the entitlement: full-screen timer + leave-app detection +
  "come back" notification.
- Every leave/blocked attempt is logged to the distraction journal.
- **Done when:** on a physical Android phone, opening a blocked app during a session shows
  the overlay within ~1 s and never after the session ends; on iOS (once entitled), shielded
  apps are blocked and released exactly at session end.

### 5. Subjects & folders
Semesters → subjects (name, code, colour, icon, teacher, credits) → unlimited nested folders
(no practical limit: cycle-safe, 64-level safety cap — corrected by the audit). Create, rename, delete (to recycle bin), move, duplicate (deep copy incl. files),
sort (name/date/manual), search, favourite, archive, drag-and-drop reorder and move,
breadcrumbs, colour/icon pickers. Subject workspace shows folders, notes, documents,
flashcards, tasks and stats for that subject.
- **Done when:** a 3-level tree with 200 items moves/duplicates/restores correctly and
  syncs to a second device.

### 6. Notes (rich text)
Block editor (`appflowy_editor`): headings, bold/italic/underline/strike, bullet/numbered/
check lists, highlight, text colour, font size, tables, code blocks (syntax highlight),
LaTeX math (inline + block, `flutter_math_fork`), quotes, dividers, images, links.
Autosave (debounced 800 ms + on background), word count, export to Markdown/PDF.
- **Done when:** a note with every block type survives save → kill → reopen → sync → open on
  second device unchanged.

### 7. Handwritten notebook
Custom Flutter canvas: pen, pencil (textured), highlighter (blend), stroke eraser + area
eraser, lasso move, width slider, colour palette, undo/redo (command stack), multiple pages,
page templates, zoom/pan, stylus pressure (S Pen, Apple Pencil), stylus-only mode (palm
rejection), autosave. Strokes stored as compact vector data → Storage blob per page;
thumbnail per page.
- **Done when:** 50-page notebook scrolls at 60 fps on a mid-range phone; no stroke loss on
  crash (journaled save).

### 8. Document management
Import from device / Files app / Google Drive & iCloud via system picker; formats PDF, DOC(X),
PPT(X), XLS(X), TXT, JPG/JPEG/PNG/WEBP (+ audio). Preview in-app: PDF (`pdfrx`, search,
bookmarks, last page remembered), images (zoom), TXT, audio player; Office files: iOS
QuickLook in-app, Android via server-generated PDF rendition (offline: "Open with…").
Rename, move, delete, favourite, share, recent, search, duplicate detection (SHA-256),
upload progress, offline pinning.
- **Done when:** a 40 MB PDF imports, previews offline, uploads with visible progress, and
  opens on a second device.

### 9. Scanner & image → PDF
Native scanners: ML Kit Document Scanner (Android) and VisionKit (iOS) — edge detection,
perspective correction, auto-crop, multi-page. StudyFlow page editor afterwards: filters
(original, grayscale, B/W adaptive threshold, colour boost), brightness, contrast, rotate,
crop, reorder (drag), delete, retake. Save as multi-page PDF or JPG/PNG, choose name, subject
and folder; optional OCR. Also: pick existing images → one PDF.
- **Done when:** the spec's workflow (5 pages → edit → reorder → PDF → "Cloud Computing / Unit 1")
  works end-to-end offline.

### 10. PDF toolkit & conversions
On device (offline): images→PDF, PDF→images, PDF→TXT, merge, split, rotate, reorder,
delete pages, extract pages, compress (scanned/image PDFs).
On server worker: DOC/DOCX/PPT/PPTX/XLS/XLSX→PDF (LibreOffice), PDF→DOCX (pdf2docx),
PDF→PPTX (one slide per page image — non-editable), compress (general PDFs).
Batch/multi-select, progress, cancel, history, save to subject folder, share.
Limitations shown in the UI before converting (fonts, scanned PDFs, PPTX editability).
- **Done when:** every one of the 18 operations produces a valid file verified by an
  automated test corpus.

### 11. AI study assistant
Chat (streaming) scoped to a subject, document(s) or note(s): explain concepts, summarise
PDFs/notes, short/detailed notes, MCQs, flashcards, exam questions, practice tests,
explain an image, revision notes, study plans. Answers about documents carry **page
citations**. Generated items save directly as notes, decks or quizzes. Per-user daily quotas;
the app shows remaining usage. English first; prompts/locales are parameterised for ta/ml/hi.
- **Done when:** Q&A on a 150-page PDF cites correct pages; generated MCQs validate against
  the schema; quota blocks the 101st request of the day (configurable).

### 12. Planner
Day / week / month views, tasks (all spec fields), assignments, exams, projects, priorities,
status, recurring schedules (RRULE editor: daily, weekdays, weekly on…, custom),
due reminders, drag to reschedule, revision suggestions from exam dates.
- **Done when:** a weekly recurring study block shows correct occurrences across a DST-free
  and a DST timezone; completing one occurrence doesn't complete the series.

### 13. Flashcards & revision
Decks per subject, front/back/explanation, images, shuffle, mark difficult, correct/incorrect
counts, **FSRS spaced repetition** (Anki's modern algorithm), daily review queue + reminder,
AI-generated decks from documents.
- **Done when:** review scheduling matches the reference FSRS implementation on test vectors.

### 14. Analytics & reports
Total/daily/weekly/monthly time, per subject, sessions, average focus length, streak, goal
completion %, most productive hours (heat map), consistency score, interactive charts
(`fl_chart`), weekly & monthly reports, export report as PDF.
- **Done when:** analytics totals equal the sum of raw session segments in tests.

### 15. Notifications
Local scheduled notifications for study, break, deadline, exam, daily goal, revision,
streak and custom reminders; per-category toggles and quiet hours; in-app inbox; optional
FCM push for server events. iOS 64-pending limit handled by a rolling scheduler.

### 16. Cloud sync & offline
As designed in 01_architecture §4, plus a Sync & Storage screen: last sync, pending items,
failed items with retry, storage used vs quota, offline-pinned files.

### 17. Search
Local FTS5 index over subjects, folders, notes (title + text), documents (name + extracted
text + OCR), flashcards, tasks, exams; filters: type, subject, folder, created/modified date,
favourite; highlighted snippets; recent searches.

### 18. Additional features
A. Exam countdown widget & cards · B. Revision calendar (spaced suggestions before each exam
weighted by weak subjects) · C. Distraction journal · D. Daily study journal · E. Audio notes
(record lectures; background recording permitted) · F. OCR (on-device ML Kit; "Enhanced OCR"
via Claude for handwriting and Indic scripts) · G. Bookmarks · H. Recycle bin (retention
configurable, default 30 days) · I. Data export (ZIP: notes as Markdown/PDF, documents, CSV
of sessions) · J. Home-screen widgets (timer, goal) · K. Themes (light/dark/system + accent) ·
L. App PIN & biometrics, per-item lock.
