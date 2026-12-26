# 08 — Development Roadmap (v2, after the feature audit)

Status: **Draft — awaiting approval** · 2026-12-25
v1 of this roadmap was approved. v2 keeps its 17 phases in the same order and puts every
audit addition into the phase that owns its module. It also adds the R2 phases (18–26),
the R3 backlog, technical spikes and the updated testing plan. Requirement IDs refer to doc 11.

## 1. What changed from v1

| Change | Reason |
|---|---|
| Phases 1–17 keep their order and now deliver all 131 v1.0 requirements | No original feature removed; audit gaps sit with the module they belong to |
| **App lock (§18L) moves 16 → 6** | Private folders need it, and security should not arrive last |
| **Audio notes (§18E) move 16 → 8** | Audio is a document kind; lecture recording is high value |
| **Theme & accent move 16 → 1** | The Phase 1 plan already includes a real Appearance screen |
| **Quizzes UI moves into Phase 12** | Practice tests need a home before AI generates them in Phase 13 |
| Closed betas after Phases 7 and 13, release candidate after Phase 17 | Real student feedback well before launch |
| R2 phases 18–26 and an R3 backlog added | Advanced features from doc 10, in order of student value |
| Technical spikes scheduled before risky phases (§6) | Find out what is possible before building on it |

Unchanged from v1: the sync core is in Phase 3, the dashboard waits for real data (Phase 6),
the focus timer comes before notes, and AI comes after the modules it saves into.

## 2. Modules and dependencies

| Module | Depends on | Built in |
|---|---|---|
| CORE platform | — | 1 |
| AUTH account | CORE, backend baseline | 2 |
| SYNC engine | CORE | 3 core → 15 hardening |
| LIB subjects, folders, syllabus | AUTH, SYNC | 3 |
| NTF notifications | CORE | 4 infrastructure → 16 full |
| FOC focus timer | LIB, NTF infrastructure | 4 |
| DIS distraction control | FOC | 5 |
| SEC app lock | CORE, LIB | 6 |
| HOME dashboard | FOC, LIB (cards light up as modules land) | 6 |
| NOTE, INK notes and notebook | LIB, SYNC file transfer | 7 |
| DOC, AUD documents and audio | LIB, SYNC file transfer | 8 |
| SCAN scanner and OCR | DOC | 9 |
| CONV toolkit | DOC, conversion worker | 10 |
| PLAN planner | LIB, NTF, FOC | 11 |
| REV flashcards and quizzes | LIB, NTF | 12 |
| AI assistant | DOC, SCAN, NOTE, PLAN, REV | 13 |
| ANL analytics | FOC, PLAN, REV, LIB syllabus | 14 |
| SRCH, JRN, DATA | All content modules | 16 |
| SUP support and compliance | AUTH | 17 (settings screens grow every phase) |
| LINK links and web clips | DOC, `fetch-link` function | R2 |

```mermaid
graph LR
  CORE --> AUTH --> LIB
  CORE --> SYNC --> LIB
  CORE --> NTF
  LIB --> FOC --> DIS
  NTF --> FOC
  LIB --> SEC
  FOC --> HOME
  LIB --> NOTE --> INK
  LIB --> DOC --> SCAN
  DOC --> CONV
  DOC --> AUD
  LIB --> PLAN
  LIB --> REV
  DOC --> AI
  SCAN --> AI
  NOTE --> AI
  PLAN --> AI
  REV --> AI
  FOC --> ANL
  PLAN --> ANL
  REV --> ANL
  AI --> SRCH
  ANL --> HOME
```

## 3. v1.0 phases (launch scope)

Complexity: **S** small · **M** medium · **L** large · **XL** very large (XL ≈ 3–4× an M).
"Device" = must be verified on a physical phone. **[audit]** marks additions to v1.

| # | Phase | Deliverables | Requirements | Size | Key risk |
|---|---|---|---|---|---|
| 1 | **Foundation** | Repo, Flutter app, env files, folder skeleton, design system, Appearance screen (theme + accent), 5-tab shell, Riverpod, Drift, Supabase baseline migration, Result/Failure types, logging, lints, CI. **[audit]** Responsive scaffolding (breakpoints, navigation rail), accessibility baseline, `app_config` + minimum-version check | CORE-01…07, 09, 10 | M→L | Windows toolchain |
| 2 | **Auth & account** | Email, Google, Apple, reset, deep links, guest + upgrade, onboarding, avatar, account deletion. **[audit]** Account settings, consent log, age gate, CAPTCHA, custom SMTP, Apple token revocation, public `site/` pages incl. web deletion request | AUTH-01…12 | M→L | Google/Apple console setup |
| 3 | **Library & sync core** | Semesters, subjects, folders and all operations, drag-and-drop, recycle-bin model; sync engine (outbox, push/pull, conflicts, Realtime poke); pgTAP RLS tests. **[audit]** Syllabus units/topics, private and AI-excluded flags, unlimited nesting with safety cap | LIB-01…05, SYNC-01, 02 (foreground), 03, 04, 06 | XL | Sync correctness (two simulated devices) |
| 4 | **Focus timer** | 6 modes, start flow, focus screen, wall-clock timing, Android foreground service, iOS scheduled notifications, sounds, haptics, history, local-notification infrastructure. **[audit]** Goals with configurable day start | FOC-01…07, 09, 10 | L | OEM background limits — Device |
| 5 | **Distraction control** | Android picker, Usage Access + overlay flows, monitor + overlay, DND; iOS FamilyControls bridge, picker, shield + monitor extensions, fallback; permission education. **[audit]** Allowed-apps mode, screen pinning, distraction events, screen-time warnings, limitation copy | DIS-01…10 | XL | Apple entitlement; Play review — Device |
| 6 | **Dashboard, quick access & app lock** | Dashboard cards, quick actions, skeletons, empty states. **[audit]** App-icon shortcuts; app lock (moved from 16); private-folder gate | HOME-01…03, SEC-01, 02, LIB-07 | M→L | — |
| 7 | **Notes & notebook** | Rich text with tables, code, maths; autosave; handwriting canvas, tools, pages, templates, stylus, undo/redo; ink sync. **[audit]** Images/files in notes | NOTE-01…03, INK-01…04 | XL | Canvas latency — Device |
| — | **Beta A** (closed) | Library, focus, blocking, dashboard, notes on real students' phones | | | |
| 8 | **Documents & audio** | Import, uploads with progress, viewers, organise/search/share, offline pinning, duplicates. **[audit]** HEIC and audio import, "Open in StudyFlow", resumable large uploads, audio notes and lecture recording (moved from 16) | DOC-01…07, AUD-01, SYNC-08 | L→XL | Large files on low-end phones |
| 9 | **Scanner & OCR** | Native scanner, page editor and filters, PDF/JPG/PNG output, on-device OCR. **[audit]** Searchable PDFs (text layer), fallback capture without Play services | SCAN-01…06, 08 | L | Filter speed — Device |
| 10 | **PDF toolkit & conversions** | On-device operations, Docker worker + deploy, conversion functions, progress, history, batch, test corpus. **[audit]** Indian-language fonts in the worker; limits shown before converting | CONV-01…05 | XL | Fidelity; hosting |
| 11 | **Planner** | Tasks, assignments, exams, projects, day/week/month, RRULE, priorities, drag-reschedule, exam countdown. **[audit]** Subtasks and attachments; start focus from a task | PLAN-01…07 | L | Recurrence + timezones |
| 12 | **Flashcards, quizzes & revision** | Decks, image cards, FSRS, review UI, difficult/shuffle, revision calendar. **[audit]** Quiz and practice-test UI with scored attempts (moved from 13) | REV-01…03, 05, PLAN-08 | M→L | — |
| 13 | **AI assistant** | Streaming chat with citations, structured generation, ingestion (text, chunks, Voyage embeddings for subject-wide context), image explanations, Enhanced OCR, quotas, save-to-module. **[audit]** AI consent and exclusions, per-language enablement, cost kill switch | AI-01…08, REV-04, SCAN-07 | XL | Cost; answer quality |
| — | **Beta B** (closed) | Adds documents, scanner, toolkit, planner, revision and AI | | | |
| 14 | **Analytics & reports** | All metrics, charts, weekly/monthly reports, PDF export. **[audit]** Syllabus coverage in subject progress; week-vs-week and per-subject comparisons | ANL-01…04 | M | — |
| 15 | **Sync hardening & offline** | Background sync, conflict review, retries, offline-pin manager, full-resync path, chaos tests. **[audit]** Device list + remote sign-out, Wi-Fi-only, pause/resume, cache clean-up, storage breakdown | SYNC-02 (background), 05, 07, DOC-07 (manager), DATA-03, 04 | L | Rare races |
| 16 | **Notifications & extras** | Reminder engine (all types, quiet hours, iOS 64-limit), inbox, optional FCM, journals, bookmarks, recycle-bin UI, data export, widgets, Live Activity, global search UI. **[audit]** Action buttons on notifications, lock-screen widget, search filters grouped by subject | NTF-01…06, JRN-01, DIS-08 UI, LIB-06, DATA-01, 02, HOME-04, FOC-08, SRCH-01…03 | XL | Many native pieces — Device |
| 17 | **Quality, compliance & release** | Full test pass, profiling, store assets, Play and App Store release. **[audit]** Feedback & bug reports, accessibility audit, OWASP MASVS-L1, legal review (age, consent), Data safety + App Privacy incl. AI disclosure | SUP-01, 02; doc 11 §5–§6 | L | Store review |
| — | **Release candidate → launch** | | | | |

## 4. R2 phases (v1.1–v1.2), ordered by student value

Proposed split: v1.1 = phases 18–21, v1.2 = phases 22–26. Beta feedback can reorder them.

| # | Phase | Requirements | Size | Notes |
|---|---|---|---|---|
| 18 | **PDF study tools** | DOC-08 annotations, DOC-09 chapters, DOC-10 near-duplicates, CONV-06 PDF passwords | L | Spike S-7 first |
| 19 | **Lecture capture & voice** | AUD-02 moment marks, AUD-03 transcription, NOTE-06 voice typing, NOTE-07 + DOC-11 read aloud | L | Paid speech-to-text (decision D-09) |
| 20 | **Notebook+** | INK-05 lasso, INK-06 images/PDF pages, INK-07 handwriting search, NOTE-04 templates, NOTE-05 versions | XL | Spike S-9 |
| 21 | **Revision+** | REV-06 card types + CSV, REV-07 mock tests + readiness, LIB-08 tags | L | — |
| 22 | **Timetable & grades** | PLAN-09 timetable, ANL-08 marks and SGPA/CGPA | M | — |
| 23 | **Links & web clips** | LINK-01…03 (incl. iOS Share Extension) | L | YouTube terms; SSRF tests |
| 24 | **AI+** | AI-09 Ask my notes, SRCH-04 meaning search, AI-10 daily brief | L | Embeds all notes |
| 25 | **Motivation & personalisation** | ANL-04 full comparisons, ANL-05 recommendations, ANL-06 challenges, ANL-07 achievements, HOME-05 custom dashboard, FOC-11 ambient sounds | L | Every number comes from real records |
| 26 | **Portability & languages** | DATA-05 backup/restore, DATA-06 clean-up suggestions, LIB-09 subject ZIP import/export, CORE-08 UI translations, SUP-03 quotas/entitlements | L | Translation review by native speakers |

## 5. R3 backlog (order set after v1.2 from usage data)

FOC-12 live session on other devices · DIS-11 scheduled blocking · DIS-12 iOS website blocking ·
DIS-13 screen-time insights · INK-08 audio-synced notes · INK-09 handwritten maths → LaTeX ·
CONV-07 signatures & watermarks · PLAN-10 calendar export · PLAN-11 plain-language quick add ·
REV-08 image occlusion · AI-11 answer feedback · SEC-03 encrypted vault · DATA-07 scheduled backups.

## 6. Technical spikes (time-boxed; before the phase that needs them)

| Spike | Before | Question | Fallback if it fails |
|---|---|---|---|
| S-1 | 5 | iOS shields for sessions under 15 min (DeviceActivity minimum) and the shield-to-app return path | App applies/lifts shields itself; return notification |
| S-2 | 5 | Background survival on Xiaomi, Oppo/Vivo, Samsung | Per-brand battery guide; service tuning |
| S-3 | 7 | Ink latency at 120 Hz with 10 000 strokes per page | Stroke caching / raster tiles |
| S-4 | 8 | Resumable uploads above 6 MB: background_downloader vs a TUS client | TUS client |
| S-5 | 10 | PDF rotation through pdfrx_engine | PDFKit (iOS) / native library (Android) |
| S-6 | 13 | AI quality and cost on real student documents; Tamil/Malayalam/Hindi answer quality | Fewer languages at launch; you choose any cheaper model |
| S-7 | 18 | Writing annotations into PDFs through PDFium | Annotated export on the worker |
| S-8 | 19 | Speech-to-text providers: Indian-language accuracy, price, 2-hour files | Informs decision D-09 |
| S-9 | 20 | ML Kit Digital Ink coverage for Tamil and Malayalam | Postponed item P-14 |

## 7. What "done" means for every phase

1. Code follows the folder structure and architecture rules.
2. Migrations applied locally and to the Supabase project; RLS tests pass.
3. `flutter analyze` clean; unit + widget tests for new code pass; CI green.
4. Feature verified on the Android emulator, and on a physical device where marked.
5. iOS: compiled and run through the macOS build path once it exists (from Phase 2).
6. `docs/PROGRESS.md` updated: what shipped, how to run it, known gaps.
7. No dummy buttons: anything not finished is hidden, not shown disabled-but-pretending.
8. **[audit]** New screens pass the automated accessibility checks and one screen-reader walkthrough.
9. **[audit]** New tables have isolation tests; new Edge Functions have input validation and rate limits.
10. **[audit]** The limitation text from doc 11 §8 appears wherever the phase touches a limited feature.

## 8. Testing plan (updated)

| Level | What is tested |
|---|---|
| Unit | Use cases, repositories (in-memory Drift), sync engine (two fake devices + fake server), FSRS, recurrence, analytics. **[audit]** Day boundary, timezone and DST, GPA, readiness score, achievement and recommendation rules, duplicate hashing, chapter heuristics, quotas |
| Widget & golden | Design-system components and key screens in light/dark. **[audit]** At text scale 1.0 and 2.0 and phone/tablet widths; Flutter accessibility guideline matchers (tap targets, labels, text contrast) |
| Integration | Auth, subject → note → sync, focus lifecycle, scan → PDF. **[audit]** Guest → sign-up keeps data; account deletion removes rows and files; "Open in" import; 60-minute background recording; a day in airplane mode, then sync |
| Sync | **[audit]** Randomised two-device edit/delete/offline sequences, clock skew, purge horizon → full resync |
| Backend | pgTAP for every table and bucket; Deno tests for every Edge Function with mocked Anthropic, Voyage and speech-to-text. **[audit]** SSRF tests for `fetch-link`; rate-limit tests |
| Conversions | Corpus of DOCX/PPTX/XLSX with tables, images, equations and **[audit]** Tamil, Malayalam and Hindi text |
| AI evaluation | **[audit]** 20–30 realistic cases per AI feature: citations point to the right pages, JSON validates, refusals handled, cost per call recorded. Rerun before any model or prompt change |
| Devices | **[audit]** Android 8, 10, 13, 14, 15, 16 on Pixel, Samsung, Xiaomi, Oppo/Vivo/Realme, OnePlus, a 3 GB RAM phone, a stylus tablet, a foldable (emulator). iOS 16, 17, 18, 26 on a small iPhone, a large iPhone, an iPad with Apple Pencil |
| Blocking protocol | **[audit]** Every release: reboot mid-session, permission revoked mid-session, battery saver, force-stop, iOS sessions under and over 15 minutes, shields lifted at the end, allowed-apps mode |
| Performance | Cold start, frame timing on timer, canvas and lists (profile mode), 10 000-item search, 600-page PDF, memory on the low-RAM phone |
| Security | **[audit]** Secret scanning and dependency audit in CI, MASVS-L1 checklist, manual two-account RLS test |
| Beta | **[audit]** Play internal testing + TestFlight at Beta A, Beta B and RC; TalkBack/VoiceOver walkthrough of the top 10 flows; crash-free sessions ≥ 99.5 % before launch |
