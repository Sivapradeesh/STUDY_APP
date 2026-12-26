# 09 — Complete Feature Audit

Status: **Audit draft — awaiting approval** · 2026-12-25
Scope: every item in the original STUDYFLOW specification (§2–§24), checked against the
approved plan (docs 01–08). **No original requirement has been removed.**

**Legend**
✅ Covered as specified · 🟡 Covered with a platform limit or a defined alternative ·
🔧 Needs extra technical work (native code, server worker or a spike) ·
⛔ Not possible exactly as written — the supported alternative is named

---

## Part A — Original feature checklist

### §2 Technology stack
- ✅ Flutter (3.50) · ✅ Dart · ✅ Material 3 · ✅ Animations · ✅ Riverpod · ✅ SQLite (Drift; Isar rejected)
- ✅ Supabase Auth · ✅ PostgreSQL · ✅ Storage · ✅ RLS · ✅ Edge Functions
- ✅ Google Sign-In · ✅ Apple Sign-In · ✅ Notifications (local + optional FCM) · ✅ AI via secure backend
- ✅ Clean Architecture · ✅ Feature folders · ✅ Reusable widgets · ✅ Repository pattern · ✅ Error handling · ✅ Offline-first · ✅ No keys in the app
- 🟡 "Responsive layouts" — phone layouts planned; **tablet / foldable / iPad two-pane layouts were not specified** → gap G-UX-2
- 🔧 Native Android/iOS APIs — Kotlin + Swift modules via Pigeon

### §3 Authentication & onboarding
- ✅ Welcome · ✅ Introduction · ✅ Email/password · ✅ Google · ✅ Forgot password
- 🟡 Apple — native on iOS; browser-based flow on Android
- ✅ Profile: photo, name, college/university, course, department, semester, daily goal, preferred hours, theme
- ✅ Dashboard after onboarding · ✅ Guest mode (local) with later upgrade
- Gaps → G-AUTH-1…5 (account management, consent, age, abuse protection, email delivery)

### §4 Home dashboard
- ✅ Greeting · ✅ Date · ✅ Today's goal · ✅ Time today · ✅ Sessions · ✅ Streak · ✅ Tasks · ✅ Recent notes · ✅ Upcoming exams · ✅ Weekly activity
- 🟡 "Subject-wise progress" — metric was undefined → defined as *weekly study time vs goal* **and** *syllabus coverage* (needs G-LIB-1)
- ✅ Quick actions 1–7 (Start studying, Add subject, Create note, Scan, Import, Create PDF, Statistics)
- ✅ Cards, progress indicators, charts, subtle animation

### §5 Study timer & focus mode
- ✅ Pomodoro · ✅ Short focus · ✅ Long focus · ✅ Custom · ✅ Stopwatch · ✅ Countdown
- ✅ Defaults 25 / 5 / 15 after 4 · ✅ Every duration customisable
- ✅ Workflow: subject → task → duration → distraction options → start → focus mode
- ✅ Large countdown · ✅ Subject · ✅ Task · ✅ Progress ring · ✅ Motivational messages · ✅ Pause/resume · ✅ Complete · ✅ Actual duration recorded (wall-clock based)
- **Android blocking:** ✅ UsageStatsManager investigated → chosen · ✅ Accessibility investigated → **not used in v1** (Play policy) · ✅ Permissions explained · ✅ App selection · 🔧 Block via overlay (native service) · ✅ No secret monitoring
- **iOS blocking:** ✅ FamilyControls / ManagedSettings / DeviceActivity investigated · 🔧⛔ Shielding works **only with Apple's Family Controls entitlement** · ✅ App + category selection · ✅ Fallback focus mode
- ✅ No false "freeze every app" claim
- ✅ Strict mode · ✅ Break reminders · ✅ Emergency exit with confirmation · ✅ Sound · ✅ Haptics · ✅ Background persistence · ✅ History
- 🟡 Screen-time distraction warnings — Android: real usage data · iOS: only threshold events from Apple's sandbox
- 🔧 Lock screen — iOS Live Activity (Swift extension) · Android ongoing notification

### §6 Subjects & folders
- ✅ Unlimited subjects · ✅ Grouped by semester · ✅ Dedicated workspace · ✅ Folders · ✅ Subfolders
- ⚠️ **Deviation fixed:** the earlier plan capped folder nesting at 10 levels, which contradicts "unlimited". Now: cycle check + a 64-level safety cap that only protects the database (docs 04, 05 updated)
- ✅ Inside a subject: text notes, PDF, Word, PowerPoint, Excel, images, photographed handwritten notes, audio, digital notebooks
- ✅ Create · ✅ Rename · ✅ Delete (recycle bin) · ✅ Move · ✅ Duplicate · ✅ Sort · ✅ Search · ✅ Favourite · ✅ Archive
- ✅ Drag-and-drop · ✅ Custom names, colours, icons

### §7 Digital notebook
- ✅ Headings · ✅ Bold · ✅ Italic · ✅ Underline · ✅ Bullets · ✅ Numbered · ✅ Highlight · ✅ Font sizes · ✅ Text colours · ✅ Checklists · ✅ Code blocks
- 🔧 Tables (editor plugin) · 🔧 Math (LaTeX renderer block)
- ✅ Canvas · ✅ Pen · ✅ Pencil · ✅ Highlighter · ✅ Eraser · ✅ Thickness · ✅ Colour · ✅ Undo/redo · ✅ Multiple pages · ✅ Stylus · ✅ In subject folders · ✅ Autosave
- 🟡 Apple Pencil — pressure & tilt yes; PencilKit-only extras (squeeze, hover preview, Apple tool picker) not available in a Flutter canvas

### §8 Document management
- ✅ PDF, DOC, DOCX, PPT, PPTX, XLS, XLSX, TXT, JPG, JPEG, PNG, WEBP
- ✅ Import from device · 🟡 Cloud storage — through the system picker (Google Drive, iCloud Drive, OneDrive when installed), not direct API integrations
- ✅ Preview · ✅ Rename · ✅ Move · ✅ Delete · ✅ Favourite · ✅ Share · ✅ By subject · ✅ Search · ✅ Recent
- 🟡 In-app Office viewing — iOS QuickLook offline; Android needs a one-time server PDF rendition (network) or "Open with…"
- Gap → G-DOC-1 (HEIC — the default iPhone photo format — was not listed)

### §9 Conversion toolkit
- 🔧 DOC→PDF · 🔧 DOCX→PDF · 🔧 PPT→PDF · 🔧 PPTX→PDF · 🔧 XLS→PDF · 🔧 XLSX→PDF (server worker, online only)
- ✅ PDF→images · ✅ Images→PDF · ✅ Merge · ✅ Split · ✅ Reorder · ✅ Delete pages · ✅ Extract pages (on device)
- 🔧 Rotate (PDFium spike; native fallback) · 🟡 Compress (device for scans, worker for others)
- 🔧🟡 PDF→DOCX (layout fidelity varies) · ⛔🟡 PDF→PPTX — editable output not feasible with open-source tools; delivered as one image per slide (editable needs a paid API)
- 🟡 PDF→TXT — scanned PDFs need OCR first
- ✅ Batch · ✅ Multi-select · ✅ Progress · ✅ History · ✅ Save to subject folders · ✅ Share · 🟡 Formatting preserved where possible, limits shown before converting

### §10 Scanner & image to PDF
- ✅ Camera · ✅ Multi-page · ✅ Edge detection · ✅ Perspective correction · ✅ Auto-crop · ✅ Enhancement · ✅ Grayscale · ✅ B/W · ✅ Colour · ✅ Brightness · ✅ Contrast · ✅ Rotate · ✅ Reorder · ✅ Delete
- ✅ Save PDF / JPG / PNG · ✅ Multi-page PDF · ✅ Name · ✅ Subject · ✅ Folder · ✅ Spec workflow · ✅ Existing images → PDF
- 🟡 Android devices without Google Play services (e.g. Huawei) → manual capture + crop fallback

### §11 AI study assistant
- ✅ Explain · ✅ Summarise PDFs · ✅ Summarise notes · ✅ Short notes · ✅ Detailed notes · ✅ MCQs · ✅ Flashcards · ✅ Exam questions · ✅ Practice tests · ✅ Explain images · ✅ Revision notes · ✅ Study plans
- ✅ Subject/document selection · ✅ Document as context (with page citations) · ✅ English · ✅ Scalable to Tamil, Malayalam, Hindi
- Gap → G-AI-1 (AI data consent & exclusions)

### §12 Planner
- ✅ Daily · ✅ Weekly · ✅ Monthly · ✅ Tasks · ✅ Assignments · ✅ Exams · ✅ Projects · ✅ Priorities · ✅ Due reminders · ✅ Status
- ✅ Fields: name, subject, description, start, due, estimated duration, priority, status · ✅ Recurring schedules

### §13 Flashcards & revision
- ✅ Decks · ✅ Front/back · ✅ Images · ✅ Explanations · ✅ By subject · ✅ Shuffle · ✅ Difficult · ✅ Correct/incorrect · ✅ Spaced repetition (FSRS) · ✅ Daily reminders · ✅ AI decks from documents

### §14 Academic analytics
- ✅ Total, daily, weekly, monthly, subject-wise time · ✅ Sessions · ✅ Average focus · ✅ Streak · ✅ Goal % · ✅ Productive hours · ✅ Consistency
- ✅ Interactive charts · ✅ Weekly & monthly reports · ✅ PDF export
- Gap → G-ANL-1 ("academic progress" in the vision has no marks/grades tracking)

### §15 Notifications
- ✅ Study · ✅ Break · ✅ Deadline · ✅ Exam · ✅ Daily goal · ✅ Revision · ✅ Streak · ✅ Custom · ✅ Preferences
- 🔧 iOS 64-pending limit → rolling scheduler · 🟡 Android 14+ exact alarms need user grant, else a few minutes' drift

### §16 Cloud backup & offline
- ✅ Automatic sync · ✅ Offline notes · ✅ Offline downloaded documents · ✅ Cloud backup · ✅ Conflict resolution · ✅ Upload progress · ✅ Storage usage · ✅ Same account on Android & iOS · ✅ Never delete local work on sync failure
- 🟡 Background sync — Android periodic; iOS at the system's discretion (always on app open)

### §17 Search
- ✅ Subjects · ✅ Folders · ✅ Notes · ✅ PDFs · ✅ Documents · ✅ Flashcards · ✅ Tasks · ✅ Text indexing
- 🟡 OCR — on-device Latin & Devanagari scripts; Tamil/Malayalam need online Enhanced OCR
- ✅ Filters: type, subject, folder, created, modified, favourite

### §18 Additional features
- ✅ A Exam countdown · ✅ B Revision calendar · ✅ C Distraction journal · ✅ D Study journal · ✅ E Audio notes · 🟡 F OCR (language limits) · ✅ G Bookmarks · ✅ H Recycle bin · ✅ I Data export · 🔧 J Widgets (native code) · ✅ K Themes · ✅ L PIN & biometrics

### §19–§24 Design, data, structure, security, method, expectations
- ✅ Premium minimal design, rounded cards, spacing, shadows, icons, hierarchy, empty states, skeletons · ✅ Avoid-list respected · ✅ 5-tab bottom nav · ✅ Dedicated Focus screen
- 🟡 Typography — a bundled custom font needs a one-time font download (asked when Phase 1 resumes)
- ✅ All 17 requested tables + PK/FK, timestamps, indexes, RLS, isolation, migrations
- ✅ All 20 requested modules with data/domain/presentation + shared folders
- ✅ All 13 security & performance items
- ✅ Phased method, progress log, no overwriting working code
- 🟡 "Run on iOS" — requires a Mac or cloud macOS builds (this PC is Windows)
- ✅ No dummy buttons, no fake statistics, paid services and entitlements disclosed

---

## Part B — Missing feature checklist (gaps not in the original spec)

These are needed for a complete, store-ready student app. They do not duplicate the
advanced list in doc 10. Release column: **MVP = v1.0**, **v1.1 = R2** (doc 11 numbering).

| ID | Missing item | Why it matters | Release |
|---|---|---|---|
| G-AUTH-1 | Account management: change email/password, link/unlink Google & Apple, sign out of all devices | Basic account hygiene; needed for support | MVP |
| G-AUTH-2 | Terms & privacy-policy consent at sign-up; consent log | Store requirement; India DPDP Act & GDPR-style consent | MVP |
| G-AUTH-3 | Age confirmation; parental-consent flow if school students under 18 are targeted | DPDP Act treats under-18s as children — **legal review needed before launch** | MVP (gate) |
| G-AUTH-4 | Sign-up abuse protection (Supabase CAPTCHA: hCaptcha/Turnstile) | Bot sign-ups cost money (AI quotas) | MVP |
| G-AUTH-5 | Custom SMTP for auth emails | Supabase's built-in mailer is heavily rate-limited — not for production | MVP |
| G-AUTH-6 | Public web page for account-deletion requests; revoke Sign in with Apple tokens on deletion | Google Play requires the web page (linked in the Data safety form); Apple requires token revocation | MVP |
| G-UX-1 | Accessibility: screen readers, text scaling to 200 %, contrast (WCAG AA), reduced motion, 48 dp targets, colour-blind-safe charts | Students with disabilities; store featuring | MVP |
| G-UX-2 | Tablet, iPad & foldable layouts (two-pane lists, landscape, stylus-first notebook) | Handwriting users are mostly on tablets | MVP |
| G-UX-3 | App shortcuts / quick actions (long-press icon: Start focus, Scan, New note) | Fast capture; cheap to build | MVP |
| G-LIB-1 | Syllabus units & topics per subject, with completion status, linked to notes/docs/cards | Students organise by unit ("Unit 1"); drives exam readiness | MVP |
| G-LIB-2 | Note templates (lecture, Cornell, lab record, assignment) | Faster, consistent notes | v1.1 |
| G-DOC-1 | HEIC/HEIF import (converted to JPEG) and audio import (m4a, mp3, wav) | iPhone photos are HEIC by default | MVP |
| G-DOC-2 | Searchable scanned PDFs (invisible OCR text layer) | Scans become searchable and copyable | MVP |
| G-INK-1 | Handwriting → text for notebooks (ML Kit Digital Ink, on-device) and search inside handwriting | Makes handwritten notes findable | v1.1 |
| G-INK-2 | Insert images and PDF pages into notebook pages; write on lecture slides | Most common tablet study workflow | v1.1 |
| G-INK-3 | Lasso select: move, resize, recolour, delete strokes | Basic editing of handwriting; without it mistakes mean erasing | v1.1 |
| G-PLAN-1 | Class timetable (weekly lectures, room, teacher) | Core daily student need | v1.1 |
| G-PLAN-2 | Subtasks and attachments (notes/documents) on tasks | Assignments have parts and files | MVP |
| G-ANL-1 | Marks, grades, SGPA/CGPA (configurable scale: 10-point, 4.0) | "Academic progress" is otherwise unmeasured | v1.1 |
| G-FC-1 | Card types: reverse, cloze deletion; CSV import/export of decks | Standard revision formats | v1.1 |
| G-NTF-1 | Actionable notifications (Start session, Snooze, Mark done) | One-tap follow-through | MVP |
| G-SYNC-1 | Device list (name, last sync) with remote sign-out | Multi-device control | MVP |
| G-SYNC-2 | Wi-Fi-only uploads/downloads option; pause/resume transfers | Mobile data costs | MVP |
| G-REC-1 | Note version history (restore earlier versions) | Recovery beyond the recycle bin | v1.1 |
| G-STO-1 | Cache management (clear cache, auto-remove old offline copies) | Phone storage is tight | MVP |
| G-OPS-1 | Remote config & kill switches (e.g. pause AI if costs spike), minimum-version / force-update | Safe operations after launch | MVP |
| G-OPS-2 | In-app feedback & bug report (attaches logs with consent) | Support | MVP |
| G-AI-1 | AI consent screen; per-folder "never send to AI"; private items excluded | Notes leave the device when AI is used; App Store guideline 5.1.2(i) (Nov 2025) requires explicit permission before personal data goes to third-party AI | MVP |
| G-BIZ-1 | Usage quotas and entitlements ready for an optional paid tier | AI, conversion and storage have running costs | v1.1 (decision) |
