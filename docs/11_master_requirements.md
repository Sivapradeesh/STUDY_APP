# 11 — Master Requirements Document

Status: **Draft — awaiting approval** · 2026-12-25
This is the single list of what the app must do. It merges the original specification, the
gaps found in the audit (doc 09) and the advanced features that passed the feasibility check
(doc 10). Detailed acceptance criteria stay in `05_features.md`; platform detail in `06`.
**Working name:** StudyFlow. The final app name and IDs are **pending (owner will provide)**.

**Source codes** used in the tables: `§n` = original spec section · `G-…` = audit gap (doc 09) ·
`A#n` = requested advanced feature (doc 10 Part A) · `R-n` = recommended feature (doc 10 Part B) ·
`Store` = app-store or legal rule.
**Release codes:** `v1.0` = launch · `R2` = v1.1–v1.2 · `R3` = later · postponed items are in §9.

---

## 1. Product summary

An offline-first study app for Android and iOS. It keeps a student's subjects, notes,
handwritten notebooks, documents, scans, focus sessions, planner, revision cards and AI help in
one place, synced across all of the student's devices through their own account.

## 2. Principles (apply to every requirement)

1. **Real functionality only.** No dummy buttons, sample users or invented statistics in production.
2. **Honest limits.** The app states what a platform does not allow (§8). It never claims to freeze or lock the phone.
3. **Android and iOS are equal.** A feature ships on one platform only if the other platform makes it impossible. When that happens, the UI says so.
4. **Local work is never lost.** Sync failures, conflicts and sign-out never delete local data without confirmation.
5. **Privacy by default.** There are no ads and no tracking SDKs, and no data is sold. Nothing goes to AI without consent, and private items never do.
6. **Secrets stay on the server.** No API keys ship in the app.
7. **Student value first.** A feature earns its place by saving time or improving results, not by adding to the feature count.
8. **Accessible.** The app must be usable with a screen reader, large text and reduced motion.

## 3. Platforms, versions and release plan

| | Android | iOS |
|---|---|---|
| Minimum OS | 8.0 (API 26) | 16.0 |
| Devices | Phones, tablets, foldables, stylus | iPhone, iPad, Apple Pencil |
| OS-gated extras | Exact reminders need user grant (14+); stricter background rules (15+) | Live Activities 16.1+ · interactive widgets 17+ · on-device transcription 26+ |

| Release | Contents | Requirements |
|---|---|---|
| **v1.0** | Every requirement from the original specification, plus the gaps needed for a safe store launch | 131 |
| **R2** (v1.1–v1.2) | Advanced study tools | 35 |
| **R3** | Valuable but costly or niche | 13 |

v1.0 is large because the original specification is the launch scope. To get feedback early,
v1.0 has three **closed-testing checkpoints** (Play internal testing and TestFlight):
Beta A after Phase 7, Beta B after Phase 13 and a release candidate after Phase 17 (doc 08).

---

## 4. Functional requirements

### 4.1 Core platform — CORE
| ID | Requirement | Rel | Src |
|---|---|---|---|
| CORE-01 | One Flutter codebase for Android and iOS; Material 3; light, dark and system themes; accent colours | v1.0 | §2, §18K |
| CORE-02 | Clean Architecture, feature folders, repository pattern, typed errors, no god files | v1.0 | §2, §21 |
| CORE-03 | Premium minimal UI: rounded cards, consistent spacing, soft shadows, clear hierarchy, empty states, skeleton loaders, subtle animation | v1.0 | §19 |
| CORE-04 | Bottom navigation Home · Subjects · Focus · Documents · Profile; navigation rail on tablets | v1.0 | §19 |
| CORE-05 | Responsive layouts for phones, tablets, iPad and foldables, portrait and landscape; two-pane list/detail on large screens | v1.0 | §2, G-UX-2 |
| CORE-06 | Accessibility: TalkBack/VoiceOver labels, text up to 200 %, WCAG AA contrast, reduced motion, 48 dp targets, charts with text alternatives and colour-blind-safe colours | v1.0 | G-UX-1 |
| CORE-07 | All UI text in translation files from day one; English at launch | v1.0 | §11 |
| CORE-08 | UI in Tamil, Malayalam and Hindi | R2 | §11 |
| CORE-09 | Remote config and kill switches (e.g. pause AI or conversions); minimum supported version with update prompt | v1.0 | G-OPS-1 |
| CORE-10 | Every failure shows a clear message and a next step; local logs; crash reports only with consent | v1.0 | §2, §22 |

### 4.2 Sync and offline — SYNC
| ID | Requirement | Rel | Src |
|---|---|---|---|
| SYNC-01 | Offline-first: every feature works offline except those listed in §5.3 | v1.0 | §2, §16 |
| SYNC-02 | Automatic sync on app open and after changes; periodic background sync on Android; iOS background refresh when the system allows | v1.0 | §16 |
| SYNC-03 | Conflicts: field-level merge; notes and notebook pages never overwrite each other (a "conflicted copy" is kept); an edit beats a delete | v1.0 | §16 |
| SYNC-04 | A sync failure never deletes local work; failed items retry with back-off and are listed on a sync-status screen | v1.0 | §16 |
| SYNC-05 | Upload/download progress, pause and resume, Wi-Fi-only option for files | v1.0 | §16, G-SYNC-2 |
| SYNC-06 | One account on any number of Android and iOS devices | v1.0 | §16 |
| SYNC-07 | Device list (name, platform, last sync) with remote sign-out | v1.0 | G-SYNC-1 |
| SYNC-08 | Large files upload resumably; the per-file limit is shown before upload | v1.0 | §16 |

### 4.3 Account, onboarding and profile — AUTH
| ID | Requirement | Rel | Src |
|---|---|---|---|
| AUTH-01 | Welcome and introduction screens | v1.0 | §3 |
| AUTH-02 | Email + password sign-up and login, email verification, forgot/reset password | v1.0 | §3 |
| AUTH-03 | Google sign-in, native on both platforms | v1.0 | §3 |
| AUTH-04 | Apple sign-in: native on iOS, web flow on Android | v1.0 | §3, Store |
| AUTH-05 | Guest mode on the device; signing up later keeps all guest data | v1.0 | §3 |
| AUTH-06 | Onboarding profile: photo, name, college/university, course, department, semester, daily study goal, preferred study hours, theme | v1.0 | §3 |
| AUTH-07 | Account settings: edit profile, change email/password, link/unlink Google and Apple, sign out of all devices | v1.0 | G-AUTH-1 |
| AUTH-08 | Terms and privacy-policy acceptance at sign-up, with version history and re-consent when they change | v1.0 | G-AUTH-2 |
| AUTH-09 | Age confirmation; parental-consent flow if under-18 students are a target audience | v1.0 (legal gate) | G-AUTH-3 |
| AUTH-10 | Bot protection (CAPTCHA) on sign-up and password reset | v1.0 | G-AUTH-4 |
| AUTH-11 | Reliable auth emails through a custom SMTP provider with branded templates | v1.0 | G-AUTH-5 |
| AUTH-12 | Account deletion in the app **and** through a public web page; removes all rows and files; revokes Apple sign-in tokens | v1.0 | Store |

### 4.4 Subjects, folders and syllabus — LIB
| ID | Requirement | Rel | Src |
|---|---|---|---|
| LIB-01 | Unlimited subjects with name, code, teacher, colour, icon, credits; grouped by semester | v1.0 | §6 |
| LIB-02 | Subject workspace holding notes, notebooks, PDFs, Word, PowerPoint, Excel, images, photographed handwritten notes and audio | v1.0 | §6 |
| LIB-03 | Unlimited nested folders (cycle-safe; a 64-level safety cap protects the database) | v1.0 | §6 |
| LIB-04 | Create, rename, delete to recycle bin, move, duplicate, sort, search, favourite, archive, drag-and-drop | v1.0 | §6 |
| LIB-05 | Syllabus: units and topics per subject with status (not started → learning → revised), linked to notes, documents, cards and sessions; feeds subject progress | v1.0 | G-LIB-1 |
| LIB-06 | Bookmarks on document pages, notes, notebook pages and flashcards, with label and colour | v1.0 | §18G |
| LIB-07 | Private folders behind the app PIN/biometrics; hidden from search, AI, recents, widgets and notification text | v1.0 | A#20 |
| LIB-08 | Tags across all item types (e.g. "PYQ", "important"), with tag filters in search | R2 | R-10 |
| LIB-09 | Export a subject or folder as a ZIP with a manifest, and import one (e.g. to share notes with a classmate) | R2 | A#18 |

### 4.5 Focus timer — FOC
| ID | Requirement | Rel | Src |
|---|---|---|---|
| FOC-01 | Modes: Pomodoro (25/5 with a 15-min long break after 4, by default), short focus, long focus, custom, stopwatch, countdown; every duration adjustable | v1.0 | §5 |
| FOC-02 | Start flow: subject → task (optional) → duration → distraction options → start | v1.0 | §5 |
| FOC-03 | Focus screen: large countdown, subject, task, progress ring, motivational messages, pause/resume, complete, emergency exit with confirmation | v1.0 | §5 |
| FOC-04 | Time measured from the wall clock; survives backgrounding, app kill and reboot; actual duration recorded | v1.0 | §5 |
| FOC-05 | Strict mode: pausing and leaving early need a deliberate confirmation; leaving is always possible | v1.0 | §5 |
| FOC-06 | Break reminders and break timer; optional auto-start | v1.0 | §5 |
| FOC-07 | Sounds and haptics for start, break and finish | v1.0 | §5 |
| FOC-08 | Lock-screen presence: iOS Live Activity (16.1+); Android ongoing notification with controls | v1.0 | §5 |
| FOC-09 | Session history with segments, interruptions, focus rating and note | v1.0 | §5 |
| FOC-10 | Daily and weekly goals with history; streaks; configurable day start (e.g. 4 am) so late-night study counts for the right day | v1.0 | §4, §14 |
| FOC-11 | Ambient focus sounds (bundled, licence-free) | R2 | R-3 |
| FOC-12 | A running session shows on the student's other devices; time is never counted twice | R3 | R-14 |

### 4.6 Distraction control — DIS
| ID | Requirement | Rel | Src |
|---|---|---|---|
| DIS-01 | Android: the student picks apps to block from the installed launcher apps | v1.0 | §5 |
| DIS-02 | Android: Usage Access + foreground service detect a blocked app and cover it with a full-screen reminder within about 1 s; permission explainer screens; per-brand battery guide | v1.0 | §5 |
| DIS-03 | iOS: Screen Time authorisation, Apple's app and category picker, shields during sessions, automatic lift at session end, custom shield text | v1.0 (needs Apple entitlement) | §5 |
| DIS-04 | iOS without the entitlement: full-screen focus mode, leave-app detection and a "come back" notification | v1.0 | §5 |
| DIS-05 | Allowed-apps mode: block everything except the chosen apps | v1.0 | R-1 |
| DIS-06 | Do Not Disturb during sessions on Android (with permission); on iOS, a guide to linking an iOS Focus | v1.0 | §5 |
| DIS-07 | Optional Android screen pinning in strict mode | v1.0 | §5 |
| DIS-08 | Distraction journal: blocked-app attempts, leaving the app, early exits and permission changes, each with an optional reason | v1.0 | §18C |
| DIS-09 | Screen-time distraction warnings: from usage data on Android, from Apple's threshold events on iOS | v1.0 | §5 |
| DIS-10 | Clear consent and stated limits; no hidden monitoring; Phone, emergency calls, Settings and the launcher are never blocked | v1.0 | §5 |
| DIS-11 | Scheduled blocking during planned study blocks | R3 | R-6 |
| DIS-12 | Website blocking (iOS only — Android has no policy-safe method) | R3 | R-7 |
| DIS-13 | Screen-time insights: full on Android, Apple's report view only on iOS | R3 | R-8 |

### 4.7 Notes — NOTE
| ID | Requirement | Rel | Src |
|---|---|---|---|
| NOTE-01 | Rich text: headings, bold, italic, underline, bullet and numbered lists, highlight, font sizes, text colours, checklists, tables, code blocks, maths (LaTeX) | v1.0 | §7 |
| NOTE-02 | Autosave, offline editing, sync with conflict copies | v1.0 | §7, §16 |
| NOTE-03 | Images and files inside notes | v1.0 | §7 |
| NOTE-04 | Note templates: lecture, Cornell, lab record, assignment | R2 | G-LIB-2 |
| NOTE-05 | Version history with restore | R2 | G-REC-1 |
| NOTE-06 | In-app voice typing (keyboard dictation already works from v1.0) | R2 | A#5 |
| NOTE-07 | Read notes aloud (text-to-speech) | R2 | A#4 |

### 4.8 Handwritten notebook — INK
| ID | Requirement | Rel | Src |
|---|---|---|---|
| INK-01 | Pen, pencil, highlighter, eraser; thickness and colour; undo/redo | v1.0 | §7 |
| INK-02 | Multiple pages; page templates (blank, lined, grid, dotted, Cornell); zoom and pan | v1.0 | §7 |
| INK-03 | Stylus and Apple Pencil with pressure and tilt; palm rejection; finger-drawing toggle | v1.0 | §7 |
| INK-04 | Autosave; notebooks stored inside subject folders | v1.0 | §7 |
| INK-05 | Lasso: select, move, resize, recolour and delete strokes | R2 | G-INK-3 |
| INK-06 | Insert images and PDF pages; write on lecture slides | R2 | G-INK-2 |
| INK-07 | Handwriting to text, and search inside handwriting | R2 | G-INK-1 |
| INK-08 | Audio-synced notes: tap ink to hear that moment of the lecture | R3 | R-13 |
| INK-09 | Handwritten maths to LaTeX | R3 | R-15 |

### 4.9 Documents — DOC
| ID | Requirement | Rel | Src |
|---|---|---|---|
| DOC-01 | Import PDF, DOC, DOCX, PPT, PPTX, XLS, XLSX, TXT, JPG/JPEG, PNG, WEBP, HEIC/HEIF (stored as JPEG) and audio (M4A, MP3, WAV, AAC) | v1.0 | §8, G-DOC-1 |
| DOC-02 | Import from device storage and cloud drives through the system file picker | v1.0 | §8 |
| DOC-03 | "Open in StudyFlow" from other apps (WhatsApp, Files, Gmail…) | v1.0 | R-2 |
| DOC-04 | Viewer: PDF, images and text in the app; Office files through iOS Quick Look, or on Android through a one-time online PDF preview or "Open with" | v1.0 | §8 |
| DOC-05 | Rename, move, delete, favourite, share, recent files, organise by subject, search | v1.0 | §8 |
| DOC-06 | Warning on import when the exact same file already exists | v1.0 | A#8 |
| DOC-07 | Keep chosen documents offline; the rest download on demand | v1.0 | §16 |
| DOC-08 | Annotate PDFs: highlight, underline, strike-through, sticky notes, pen, shapes; export an annotated copy | R2 | A#9 |
| DOC-09 | Chapter detection and chapter navigation | R2 | A#7 |
| DOC-10 | Near-duplicate detection (re-scans, re-exports) | R2 | A#8 |
| DOC-11 | Read PDFs aloud | R2 | A#4 |

### 4.10 Scanner and text recognition — SCAN
| ID | Requirement | Rel | Src |
|---|---|---|---|
| SCAN-01 | Camera scanning: multi-page, edge detection, perspective correction, auto-crop | v1.0 | §10 |
| SCAN-02 | Enhance, grayscale, black & white, colour, brightness, contrast; rotate, reorder, delete pages | v1.0 | §10 |
| SCAN-03 | Save as a multi-page PDF, JPG or PNG; name it; choose subject and folder | v1.0 | §10 |
| SCAN-04 | Turn existing photos into a PDF | v1.0 | §10 |
| SCAN-05 | Manual capture and crop on Android devices without Google Play services | v1.0 | §10 |
| SCAN-06 | On-device text recognition (Latin and Devanagari scripts) for search | v1.0 | §17, §18F |
| SCAN-07 | Enhanced OCR online for Tamil, Malayalam and handwriting (needs AI consent) | v1.0 | §17, §18F |
| SCAN-08 | Searchable PDFs: scans get an invisible text layer | v1.0 | G-DOC-2 |

### 4.11 PDF and conversion toolkit — CONV
| ID | Requirement | Rel | Src |
|---|---|---|---|
| CONV-01 | On the device: images → PDF, PDF → images, merge, split, reorder, delete pages, extract pages, rotate, compress scans | v1.0 | §9 |
| CONV-02 | Online: DOC, DOCX, PPT, PPTX, XLS, XLSX → PDF | v1.0 | §9 |
| CONV-03 | Online: PDF → DOCX (layout may shift), PDF → PPTX (one image per slide), PDF → TXT (OCR for scans), compress other PDFs | v1.0 | §9 |
| CONV-04 | Batch jobs, multi-select, progress, history, save to subject folders, share | v1.0 | §9 |
| CONV-05 | Before converting, show what is preserved, the size limit, and that internet is needed | v1.0 | §9 |
| CONV-06 | Add or remove a PDF password (the password must be known) | R2 | R-5 |
| CONV-07 | Visual signature (drawn, typed or image), watermark, page numbers | R3 | A#10 |

### 4.12 Audio and lectures — AUD
| ID | Requirement | Rel | Src |
|---|---|---|---|
| AUD-01 | Audio notes and lecture recording: pause/resume, background recording, playback with speed control, attach to a subject or note | v1.0 | §18E, A#1 |
| AUD-02 | Mark important moments while recording | R2 | A#1 |
| AUD-03 | Transcription with timestamps; searchable transcript; AI lecture summary | R2 | A#1 |

### 4.13 Links and web clips — LINK
| ID | Requirement | Rel | Src |
|---|---|---|---|
| LINK-01 | Save YouTube lectures to subjects and folders with title and thumbnail; play them in YouTube's official player; timestamped notes | R2 | A#2 |
| LINK-02 | Save web articles from the browser share sheet; reader-mode copy readable offline; highlight; save as PDF | R2 | A#3 |
| LINK-03 | Share-sheet target for links and files (Android share target, iOS Share Extension) | R2 | A#3 |

### 4.14 Planner and exams — PLAN
| ID | Requirement | Rel | Src |
|---|---|---|---|
| PLAN-01 | Daily, weekly and monthly views | v1.0 | §12 |
| PLAN-02 | Tasks, assignments, exams and projects with name, subject, description, start, due, estimated duration, priority, status | v1.0 | §12 |
| PLAN-03 | Recurring schedules (daily, weekly, custom rules) | v1.0 | §12 |
| PLAN-04 | Due-date reminders | v1.0 | §12 |
| PLAN-05 | Subtasks and attachments (notes, documents) | v1.0 | G-PLAN-2 |
| PLAN-06 | Start a focus session from a task; the time is credited to the task | v1.0 | §5, §12 |
| PLAN-07 | Exam countdown on the dashboard and in exam details | v1.0 | §18A |
| PLAN-08 | Revision calendar combining due flashcards and revision tasks | v1.0 | §18B |
| PLAN-09 | Class timetable: weekly lectures with room and teacher | R2 | G-PLAN-1 |
| PLAN-10 | Export to the device calendar / ICS | R3 | R-11 |
| PLAN-11 | Quick add in plain language ("DBMS assignment Friday 5 pm") | R3 | R-16 |

### 4.15 Flashcards, quizzes and revision — REV
| ID | Requirement | Rel | Src |
|---|---|---|---|
| REV-01 | Decks by subject; cards with front, back, images and explanation | v1.0 | §13 |
| REV-02 | Study modes: shuffle, difficult cards only, mark correct/incorrect | v1.0 | §13 |
| REV-03 | Spaced repetition (FSRS) with daily review reminders | v1.0 | §13 |
| REV-04 | AI-generated decks, MCQs, exam questions and practice tests from documents and notes, reviewed before saving | v1.0 | §11, §13 |
| REV-05 | Quizzes and practice tests with scored attempts | v1.0 | §11 |
| REV-06 | Reverse and cloze cards; CSV import/export | R2 | G-FC-1 |
| REV-07 | Timed mock tests and an exam-readiness score | R2 | R-4 |
| REV-08 | Image-occlusion cards for diagrams | R3 | R-12 |

### 4.16 AI study assistant — AI
| ID | Requirement | Rel | Src |
|---|---|---|---|
| AI-01 | Chat with a chosen subject, document or note as context; answers cite document pages | v1.0 | §11 |
| AI-02 | Explain topics; summarise PDFs and notes; short, detailed and revision notes | v1.0 | §11 |
| AI-03 | Generate MCQs, flashcards, exam questions and practice tests (saved through REV-04) | v1.0 | §11 |
| AI-04 | Explain an image (photo of a problem or diagram) | v1.0 | §11 |
| AI-05 | Study plans that become planner tasks after the student confirms | v1.0 | §11 |
| AI-06 | Answers in English at launch; Tamil, Malayalam and Hindi switched on one by one after quality checks (R2) | v1.0 | §11 |
| AI-07 | Consent before first use; "never send to AI" per subject and folder; private items always excluded | v1.0 | G-AI-1, Store |
| AI-08 | Daily quota shown to the student; server-side rate limits; cost kill switch | v1.0 | G-OPS-1 |
| AI-09 | Ask my notes: questions answered from all of the student's notes and documents, with sources | R2 | A#6 |
| AI-10 | Optional daily study brief written by AI from the student's own data | R2 | A#12 |
| AI-11 | Feedback on written answers (photo or typed) against a marking scheme | R3 | R-9 |

### 4.17 Analytics and motivation — ANL
| ID | Requirement | Rel | Src |
|---|---|---|---|
| ANL-01 | Total, daily, weekly, monthly and per-subject study time; sessions; average focus; streak; goal completion; most productive hours; consistency | v1.0 | §14 |
| ANL-02 | Interactive charts; weekly and monthly reports; PDF export | v1.0 | §14 |
| ANL-03 | Subject progress = study time against the goal + syllabus coverage | v1.0 | §4 |
| ANL-04 | Comparisons: this week vs last week and per subject (v1.0); any two periods, subjects or sessions (R2) | v1.0 | A#15 |
| ANL-05 | Daily recommendations from the student's own data (best hours, subjects behind plan, exams near, overdue tasks) | R2 | A#12 |
| ANL-06 | Personal study challenges with progress | R2 | A#13 |
| ANL-07 | Achievements for real goals reached; can be turned off | R2 | A#14 |
| ANL-08 | Marks, grades and SGPA/CGPA with a configurable scale | R2 | G-ANL-1 |

### 4.18 Home and quick access — HOME
| ID | Requirement | Rel | Src |
|---|---|---|---|
| HOME-01 | Dashboard: greeting, date, today's goal, time studied today, sessions, streak, tasks, recent notes, upcoming exams, weekly activity, subject progress | v1.0 | §4 |
| HOME-02 | Quick actions: start studying, add subject, create note, scan, import, create PDF, statistics | v1.0 | §4 |
| HOME-03 | App-icon shortcuts: start focus, scan, new note | v1.0 | G-UX-3 |
| HOME-04 | Home-screen widgets: today's progress, focus timer, next tasks and exams; iOS lock-screen widget | v1.0 | §18J |
| HOME-05 | Customise the dashboard: reorder and hide cards | R2 | A#19 |

### 4.19 Notifications — NTF
| ID | Requirement | Rel | Src |
|---|---|---|---|
| NTF-01 | Study, break, deadline, exam, daily-goal, revision, streak and custom reminders | v1.0 | §15 |
| NTF-02 | Settings per type, and quiet hours | v1.0 | §15 |
| NTF-03 | Action buttons: start session, snooze, mark done | v1.0 | G-NTF-1 |
| NTF-04 | Reliable scheduling: a rolling window for the iOS 64-pending limit; the Android exact-alarm permission requested with an explanation | v1.0 | §15 |
| NTF-05 | In-app notification inbox | v1.0 | §15, §20 |
| NTF-06 | Optional push for server events (conversion or transcription finished) | v1.0 | §15 |

### 4.20 Search — SRCH
| ID | Requirement | Rel | Src |
|---|---|---|---|
| SRCH-01 | One search across subjects, folders, notes, notebook titles, PDF and document contents, flashcards and tasks | v1.0 | §17 |
| SRCH-02 | Full-text index that includes PDF text and OCR text; works offline | v1.0 | §17 |
| SRCH-03 | Filters: type, subject, folder, created, modified, favourite; results grouped by subject | v1.0 | §17, A#11 |
| SRCH-04 | Search by meaning ("normalisation" also finds notes about BCNF) | R2 | A#11 |

### 4.21 Journals — JRN
| ID | Requirement | Rel | Src |
|---|---|---|---|
| JRN-01 | Study journal: what I studied, what I completed, what to improve; mood and energy; linked sessions (the distraction journal is DIS-08) | v1.0 | §18D |

### 4.22 Security and privacy — SEC
| ID | Requirement | Rel | Src |
|---|---|---|---|
| SEC-01 | App lock with PIN and biometrics; auto-lock timeout; content hidden in the app switcher | v1.0 | §18L |
| SEC-02 | Sign-in tokens and secrets in Keychain/Keystore; all files in app-private storage | v1.0 | §22 |
| SEC-03 | Encrypted vault: items encrypted on the device before upload; a lost passphrase cannot be recovered | R3 | A#20 |

### 4.23 Data management — DATA
| ID | Requirement | Rel | Src |
|---|---|---|---|
| DATA-01 | Recycle bin: 30 days by default (adjustable); restore to the original place; delete forever | v1.0 | §18H |
| DATA-02 | Export all my data as a ZIP (JSON + Markdown + original files) | v1.0 | §18I |
| DATA-03 | Storage usage on the device and in the cloud, by type and subject, with the largest files | v1.0 | §16, A#17 |
| DATA-04 | Clear the cache; remove offline copies not opened for N days | v1.0 | G-STO-1 |
| DATA-05 | Full backup and restore from a backup file | R2 | A#16 |
| DATA-06 | Clean-up suggestions (duplicates, large unused files) | R2 | A#17 |
| DATA-07 | Scheduled automatic backups to the device, Google Drive or iCloud Drive | R3 | A#16 |

### 4.24 Settings, support and operations — SUP
| ID | Requirement | Rel | Src |
|---|---|---|---|
| SUP-01 | Settings: appearance, focus defaults, notifications, privacy & AI, data & storage, accessibility, about, open-source licences, privacy policy | v1.0 | §3, §19 |
| SUP-02 | In-app feedback and bug reports (logs attached only with consent) | v1.0 | G-OPS-2 |
| SUP-03 | Quotas and entitlements stored on the server, ready for an optional paid tier (no billing in v1.0) | R2 | G-BIZ-1 |

---

## 5. Non-functional requirements

### 5.1 Performance
- Cold start ≤ 2 s and warm start ≤ 1 s on a mid-range phone.
- 60 fps on the timer, lists and handwriting canvas; ink follows the pen with no visible lag.
- Search answers in ≤ 300 ms across 10 000 items on the device. The first page of a 600-page PDF shows in ≤ 1 s.
- Heavy work (OCR, hashing, PDF operations, imports) runs off the UI thread.
- Scans are stored as JPEG at quality about 80, long edge ≤ 2480 px. Lecture audio is AAC mono at about 32 kbps (≈ 14 MB per hour), so a 3-hour lecture fits the 50 MB file limit.

### 5.2 Reliability
- Timer accurate to ± 1 s over 25 minutes, including backgrounding and process death.
- Every write lands in the local database first. Sync is idempotent and resumable.
- Crash-free sessions ≥ 99.5 % before public launch.
- Blocking test matrix passes on Pixel, Samsung, Xiaomi, Oppo/Vivo/Realme and OnePlus phones, and on iPhones with iOS 16, 17, 18 and 26.

### 5.3 What works offline
- **Fully offline:** library, notes, notebooks, downloaded files, scanning, on-device OCR, on-device PDF tools, focus and blocking, planner, flashcards, analytics, search, journals, recycle bin, app lock, recording, read-aloud.
- **Needs internet:**
  - Account: sign-in and sign-up, sync, account deletion.
  - AI: AI features and Enhanced OCR.
  - Documents: server conversions, the first Android Office preview.
  - Audio and links: transcription (except on-device on iOS 26), saving links and web clips.
  - Push.
- Online-only actions say so before they start. Uploads and conversions can be queued until the device is back online.

### 5.4 Security
- RLS on every table. Private buckets with per-user path rules. Short-lived signed URLs.
- Edge Functions check the user's token. Service keys exist only on the server.
- Rate limits on sign-up, AI, conversions, transcription and link fetching.
- Link fetching blocks private and internal network addresses (SSRF protection) and caps response size.
- Every RPC and function input is validated. File types are checked by content, not only by extension.
- CI runs secret scanning and a dependency audit. An OWASP MASVS-L1 checklist is completed before launch.

### 5.5 Privacy and data retention
| Data | Kept for |
|---|---|
| Recycle bin | 30 days (student can change) |
| Sync tombstones | 90 days |
| Temporary conversion files | 24 hours |
| Export ZIPs | 7 days |
| AI chats | until the student deletes them |
| Server logs | ≤ 30 days |
| Deleted account | removed from the live database at once; gone from provider backups when their retention window ends |

Every service that processes user data is named in the privacy policy: Supabase; Anthropic; Google Cloud Run (conversions); the email provider; in R2, Voyage AI and the speech-to-text provider; and FCM or Sentry if enabled. There are no ads, and product analytics run only if the student opts in.

### 5.6 Time and language
- Times are stored in UTC with the IANA timezone. Recurring tasks and reminders follow local time through DST changes and travel.
- The day boundary for goals and streaks can be changed (FOC-10).
- Dates and numbers follow the locale.
- Tamil, Malayalam and Devanagari text renders correctly in notes, PDFs and conversions. The conversion worker bundles Noto fonts for these scripts; without them the text would print as empty boxes.

### 5.7 Scalability and maintainability
- Every user table is keyed and indexed by `user_id`. Pulls are paginated, and clients never query across users.
- Edge Functions are stateless. The conversion worker scales to zero and out, and jobs are idempotent.
- The sync protocol is versioned, so old app versions keep working during a rollout. Schema changes happen only through migrations.
- Module boundaries follow doc 03. Files stay under about 400 lines. The analyzer reports no issues, and every phase adds tests.

### 5.8 Storage
- The Supabase Free plan has 1 GB of file storage for the whole project, shared by all users. Launch needs the Pro plan and a per-student storage quota (decision D-04).

## 6. Store, legal and compliance requirements

| Requirement | Rule | Covered by |
|---|---|---|
| Delete the account inside the app | App Store 5.1.1(v), Google Play | AUTH-12 |
| Web page where users can request account deletion; link entered in Play's Data safety form | Google Play | AUTH-12 |
| Revoke Sign in with Apple tokens when an account is deleted | App Store | AUTH-12 |
| Offer Apple sign-in alongside Google sign-in | App Store 4.8 | AUTH-04 |
| Disclose and get explicit permission before personal data goes to third-party AI | App Store 5.1.2(i) (Nov 2025) | AI-07 |
| Privacy policy linked in the app and in both store listings | Both stores | SUP-01 |
| Data safety form and App Privacy labels match real behaviour | Both stores | Phase 17 |
| Foreground-service types declared and justified (special use, microphone, media playback) | Google Play | DIS-02, AUD-01 |
| Usage Access and overlay explained before the system settings open; no Accessibility API in v1 | Google Play | DIS-02 |
| Family Controls distribution entitlement | Apple | DIS-03 |
| Purpose strings for camera, microphone, photos, speech recognition, Face ID | App Store | per feature |
| Age rating; target audience and content declaration | Both stores | AUTH-09 |
| India's DPDP Act: clear notice and consent; verifiable parental consent for under-18s; no behavioural monitoring of children. **Legal review before launch** | Law | AUTH-08, AUTH-09 |
| YouTube terms: official embedded player only, no downloads | YouTube | LINK-01 |
| Open-source licence notices (appflowy_editor under MPL-2.0) | Licences | SUP-01 |

## 7. External services and running costs (details and AI prices in doc 07)

| Service | Needed from | Cost |
|---|---|---|
| Supabase | Phase 1 | Free while building; **Pro US $25/month for launch** (Free pauses after a week idle) |
| Apple Developer Program | Phase 2 (iOS) | US $99/year |
| Google Play Console | internal testing | US $25 once |
| SMTP email provider | Phase 2 | Free tier is usually enough at the start |
| CAPTCHA (hCaptcha or Cloudflare Turnstile) | Phase 2 | Free tier |
| Domain + static hosting for privacy, terms, support and deletion pages | Phase 2 | Small yearly domain fee; hosting can be free |
| Mac or cloud macOS build minutes | iOS builds | Limited free tiers |
| Google Cloud Run (conversion worker) | Phase 10 | Pay per use, with a monthly free allowance |
| Anthropic API | Phase 13 | Per token |
| Voyage AI embeddings | R2 | Per token (free allowance) |
| Speech-to-text provider | R2 | Per audio minute |
| FCM / Sentry | optional | Free / free tier |

## 8. Limitations the app must state in its UI

1. **Android blocking:** "StudyFlow covers the apps you chose with a reminder screen while a session runs. You can always end the session; turning off permissions or uninstalling also stops it."
2. **iOS blocking:** "Uses Apple's Screen Time. You choose apps in Apple's picker. StudyFlow never sees which apps you chose. Set it up on each device."
3. **iOS without the entitlement:** "Blocking apps on iPhone isn't available yet." Then explain what focus mode does instead.
4. No app can block phone or emergency calls. On Android, replies from the notification shade are not blocked; turning on Do Not Disturb helps.
5. Office files on Android need internet the first time they are previewed.
6. PDF → Word: the layout can shift. PDF → PowerPoint: slides are pictures, not editable text.
7. On-device text recognition reads Latin and Devanagari scripts. Tamil, Malayalam and handwriting use online Enhanced OCR.
8. AI answers can be wrong. Content is sent to Anthropic for processing, and daily limits apply.
9. On iPhone, background sync happens when iOS allows it. Opening the app always syncs.
10. On Android 14 and later, on-time reminders need the "Alarms & reminders" permission. Without it, a reminder can arrive a few minutes late.
11. (R2) Transcription needs internet unless on-device transcription is available. The supported languages are listed.
12. (R2) Handwriting recognition: the supported languages are listed.

## 9. Postponed features (not planned now)

| ID | Feature | Why postponed | Revisit when |
|---|---|---|---|
| P-01 | Android blocking through AccessibilityService (instant, can block sections like Shorts/Reels) | Play policy: disclosure, declaration video, frequent rejections | Policy clearly allows self-control apps |
| P-02 | Website blocking on Android | Needs a local VPN (Play-restricted) or Accessibility | Same as P-01 |
| P-03 | Downloading YouTube videos; fetching YouTube transcripts automatically | YouTube terms; the captions API needs the video owner's permission | Downloads never; transcripts if an approved API appears |
| P-04 | Certified (PKI) digital signatures | Needs certificates and a trust service | Institutions ask for it |
| P-05 | Editable PDF → PowerPoint | Needs a paid conversion API | Budget approved |
| P-06 | Browsing Google Drive / OneDrive / Dropbox inside the app | The system picker covers it; each API needs OAuth verification | Students ask for in-app browsing |
| P-07 | On-device AI (offline summaries) | Supported on only some phones, unequally across Android and iOS | Broad support on both |
| P-08 | Real-time co-editing, shared notebooks, study groups | Large sync and moderation work; minors' privacy | After v1.2, if students ask |
| P-09 | Leaderboards and social challenges | Moderation, minors' privacy, pressure on students | Not planned |
| P-10 | Web and desktop apps | The spec targets Android and iOS; the architecture allows them later | After v1.2 |
| P-11 | Wear OS / Apple Watch apps | Low benefit for the cost | Demand |
| P-12 | Siri / Google Assistant voice commands, Control Center controls | Nice to have | R3 review |
| P-13 | In-app purchases / subscriptions | No pricing decision; adds billing and review work | Owner decides on monetisation |
| P-14 | Tamil and Malayalam handwriting recognition | Recognition support for these languages is unverified | R2 spike result |
| P-15 | LMS integrations (Google Classroom, Moodle) | Needs setup on the institution's side | Institution partners |

## 10. Open decisions for the owner

| # | Decision | Needed by | Recommendation |
|---|---|---|---|
| D-01 | App name, Android application ID, iOS bundle ID | Phase 1 | Owner (pending) |
| D-02 | Target age: 18+ only at launch, or under-18s with parental consent | Phase 2 | 18+ college students at launch; add under-18s after legal advice |
| D-03 | AI model per feature and daily quotas | Phase 13 | Opus 5.6 by default; you choose any cheaper routes |
| D-04 | Free vs freemium; per-student storage and AI quotas | Before launch | Decide with real cost data from the betas |
| D-05 | Supabase plan at launch | Phase 17 | Pro |
| D-06 | Apple Developer membership and iOS build route (Mac or cloud macOS) | Phase 2 | Join early: the Family Controls entitlement request takes time |
| D-07 | Sync approach | Phase 3 | Custom engine (doc 01 §4) |
| D-08 | Conversion worker host vs a paid API | Phase 10 | Cloud Run container |
| D-09 | Speech-to-text provider | R2 | Choose on Indian-language accuracy, price per minute, long-audio support and data retention |
| D-10 | UI languages after English, and their order | R2 | Based on where your users are |
| D-11 | Domain and hosting for the policy, support and deletion pages | Phase 2 | Any static host |

## 11. Traceability to the original specification

| Spec | Requirement IDs |
|---|---|
| §2 Stack | CORE-01, CORE-02, CORE-05, SYNC-01 |
| §3 Auth & onboarding | AUTH-01 … AUTH-06 |
| §4 Dashboard | HOME-01, HOME-02, ANL-03 |
| §5 Focus & blocking | FOC-01 … FOC-09, DIS-01 … DIS-10 |
| §6 Subjects & folders | LIB-01 … LIB-04 |
| §7 Notebook | NOTE-01 … NOTE-03, INK-01 … INK-04 |
| §8 Documents | DOC-01, DOC-02, DOC-04, DOC-05, DOC-07 |
| §9 Conversions | CONV-01 … CONV-05 |
| §10 Scanner | SCAN-01 … SCAN-05 |
| §11 AI | AI-01 … AI-06, REV-04, REV-05 |
| §12 Planner | PLAN-01 … PLAN-04, PLAN-06 |
| §13 Flashcards | REV-01 … REV-04 |
| §14 Analytics | ANL-01, ANL-02, FOC-10 |
| §15 Notifications | NTF-01, NTF-02, NTF-04 … NTF-06 |
| §16 Cloud & offline | SYNC-01 … SYNC-06, SYNC-08, DOC-07, DATA-03 |
| §17 Search | SRCH-01 … SRCH-03, SCAN-06, SCAN-07 |
| §18 A–L | PLAN-07, PLAN-08, DIS-08, JRN-01, AUD-01, SCAN-06/07, LIB-06, DATA-01, DATA-02, HOME-04, CORE-01, SEC-01 |
| §19 UI/UX | CORE-03, CORE-04 |
| §20 Database | doc 04 |
| §21 Folder structure | doc 03 |
| §22 Security & performance | §5 |
| §23–§24 Method & expectations | §2, doc 08, PROGRESS.md |
