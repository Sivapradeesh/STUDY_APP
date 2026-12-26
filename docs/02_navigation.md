# 02 — Application Navigation

Status: **Proposed — awaiting approval**

## 1. Top-level flow

```
App launch
  ├─ App lock enabled? ──► PIN / biometric gate
  ├─ First run? ─────────► Welcome → Intro carousel (3 slides) → Auth choice
  │                          ├─ Sign up (email) / Sign in / Google / Apple
  │                          ├─ Forgot password → email link → Reset password (deep link)
  │                          └─ Continue as guest (local only)
  ├─ Profile incomplete? ► Onboarding: name & photo → institution, course, department,
  │                        semester → daily goal & preferred hours → theme → done
  └─ Main shell (bottom navigation, 5 tabs)
```

## 2. Main shell — bottom navigation

| Tab | Root screen | Main children |
|---|---|---|
| **Home** | Dashboard | Statistics, Planner (day/week/month), Exam countdown, Journal, Notifications inbox, Global search |
| **Subjects** | Semesters & subjects library | Subject workspace → Folder → Note editor / Notebook / Document viewer; Flashcards per subject |
| **Focus** | Timer (large, prominent) | Session setup sheet → Focus mode (full screen) → Session summary; History; Distraction journal; Blocklist setup |
| **Documents** | All documents (recent, favourites, by type) | Viewer, Import, **Scanner**, **PDF Tools** hub, Conversion history |
| **Profile** | Profile & settings | Account, Preferences, Notifications, Focus defaults, Sync & storage, Recycle bin, Bookmarks, Data export, App lock, Theme, About, Delete account |

A context-aware **floating action button** appears on Home, Subjects and Documents
(e.g. Subjects → "New subject / folder / note"; Documents → "Scan / Import / Create PDF").
The **AI assistant** opens as a full-screen route from: the dashboard, any subject, any
note, or any document ("Ask AI about this").

## 3. Route table (go_router)

```
/splash
/lock
/welcome
/auth/sign-in            /auth/sign-up           /auth/forgot-password
/auth/reset-password     (deep link: studyflow://auth/reset)
/auth/callback           (OAuth + email-confirm deep link)
/onboarding/:step        (profile | academics | goals | theme)

StatefulShellRoute (bottom nav)
├─ /home
│   ├─ /home/stats
│   ├─ /home/planner?view=day|week|month
│   ├─ /home/planner/task/:taskId        /home/planner/task/new
│   ├─ /home/exams                        /home/exams/:examId
│   ├─ /home/journal                      /home/journal/:date
│   └─ /home/inbox
├─ /subjects
│   ├─ /subjects/semester/:semesterId
│   ├─ /subjects/:subjectId                          (workspace root)
│   ├─ /subjects/:subjectId/folder/:folderId
│   ├─ /subjects/:subjectId/flashcards               /flashcards/deck/:deckId
│   │                                                /flashcards/deck/:deckId/review
│   └─ /subjects/:subjectId/quizzes/:quizId
├─ /focus
│   ├─ /focus/history                     /focus/history/:sessionId
│   ├─ /focus/distractions
│   └─ /focus/blocklist
├─ /documents
│   ├─ /documents/scanner
│   ├─ /documents/tools                   /documents/tools/:toolId
│   └─ /documents/conversions
└─ /profile
    ├─ /profile/edit   /profile/preferences   /profile/notifications
    ├─ /profile/sync   /profile/recycle-bin   /profile/bookmarks
    ├─ /profile/export /profile/security      /profile/about

Full-screen routes (above the shell, no bottom bar)
/focus/session/:sessionId        (focus mode — immersive)
/note/:noteId                    (rich-text editor)
/notebook/:noteId/page/:index    (handwriting canvas)
/document/:documentId            (viewer: PDF, image, text, Office preview, audio)
/scanner/review/:draftId         (page editor after capture)
/ai?subjectId=&documentId=&noteId=
/search?q=
```

## 4. Navigation rules

- Auth guard: unauthenticated and not guest → `/welcome`; incomplete onboarding → `/onboarding`.
- Lock guard: when app lock is on, returning from background after the grace period → `/lock`.
- An **active focus session** shows a persistent mini-timer chip on all shell screens;
  tapping it returns to `/focus/session/:id`. Back gesture inside focus mode asks for
  confirmation (strict mode: emergency-exit flow).
- Deep links (`studyflow://`) open notifications targets: task, exam, deck review, session.
- Android predictive back and iOS swipe-back are supported on every pushed route.
- Each tab keeps its own navigation stack; re-tapping a tab pops it to its root.

## 5. Routes added by the feature audit (2026-12-25)

```
v1.0
/consent                              (terms/privacy re-consent, age confirmation — above the shell)
/update-required                      (below minimum supported version)
/import/incoming                      (choose a destination for files opened or shared into the app)
/recorder?subjectId=&folderId=        (full-screen lecture recording)
/subjects/:subjectId/syllabus         /subjects/:subjectId/syllabus/topic/:topicId
/profile/account                      (email, password, linked sign-ins, sign out everywhere, delete)
/profile/devices                      /profile/privacy   (AI consent, exclusions, private folders)
/profile/storage                      /profile/feedback
App shortcuts / widgets: studyflow://focus/start · studyflow://scan · studyflow://note/new

R2
/link/:linkId                         (YouTube player or saved article)
/home/timetable   /home/grades   /home/insights   (challenges, achievements, recommendations)
/profile/tags     /profile/backup
```
Private folders open only after the app-lock check, the same guard as `/lock`.
