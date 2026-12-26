# 03 — Project Folder Structure

Status: **Proposed — awaiting approval** · feature-audit additions (2026-12-25) marked **[audit]**

Monorepo at `C:\STUDY_APP`. The Flutter app lives in `app/`; backend code in `supabase/`;
the document-conversion worker in `services/`.

```
STUDY_APP/
├─ docs/                              ← this plan, ADRs, progress log
├─ app/                               ← Flutter application
│  ├─ pubspec.yaml   analysis_options.yaml   build.yaml   l10n.yaml
│  ├─ env/                            ← dev.json / prod.json (git-ignored) + example.json
│  ├─ assets/  (fonts/ images/ illustrations/ sounds/ lottie/)
│  ├─ android/                        ← Kotlin: focus service, app blocker, widgets
│  │  └─ app/src/main/kotlin/…/studyflow/
│  │     ├─ focus/  FocusTimerService.kt  FocusNotification.kt
│  │     ├─ blocking/  ForegroundAppMonitor.kt  BlockOverlay.kt  InstalledApps.kt
│  │     ├─ dnd/  DndController.kt
│  │     ├─ widgets/  TimerWidget.kt  GoalWidget.kt   (Jetpack Glance)
│  │     ├─ recording/  RecordingService.kt  (microphone foreground service) [audit]
│  │     └─ pigeon/   (generated)
│  ├─ ios/
│  │  ├─ Runner/  (AppDelegate, FamilyControlsBridge.swift, QuickLookBridge.swift)
│  │  ├─ ShieldConfigurationExtension/   ShieldActionExtension/
│  │  ├─ DeviceActivityMonitorExtension/
│  │  ├─ StudyFlowWidgets/  (WidgetKit + Live Activity + App Intents for widget buttons)
│  │  └─ ShareExtension/    (R2: save links and files from the share sheet) [audit]
│  ├─ pigeons/                        ← Pigeon interface definitions (Dart)
│  ├─ lib/
│  │  ├─ main.dart  bootstrap.dart  app.dart
│  │  ├─ core/
│  │  │  ├─ config/        env.dart  flavors.dart  constants.dart
│  │  │  ├─ theme/         tokens.dart  colors.dart  typography.dart  app_theme.dart
│  │  │  ├─ router/        app_router.dart  routes.dart  guards.dart
│  │  │  ├─ database/      app_database.dart  tables/  daos/  migrations/  fts/
│  │  │  ├─ network/       supabase_client.dart  connectivity.dart
│  │  │  ├─ sync/          sync_engine.dart  outbox.dart  conflict_resolver.dart
│  │  │  │                 file_transfer_queue.dart  sync_status.dart
│  │  │  ├─ services/      notification_scheduler.dart  haptics.dart  sounds.dart
│  │  │  │                 secure_storage.dart  permissions.dart  share.dart
│  │  │  │                 app_shortcuts.dart  incoming_files.dart  remote_config.dart [audit]
│  │  │  │                 text_to_speech.dart  speech_input.dart  (R2) [audit]
│  │  │  ├─ responsive/    breakpoints.dart  adaptive_scaffold.dart  (phone/tablet/foldable) [audit]
│  │  │  ├─ platform/      focus_platform.dart  blocker_platform.dart  (Pigeon wrappers)
│  │  │  ├─ errors/        failure.dart  result.dart  error_mapper.dart
│  │  │  ├─ utils/         dates.dart  validators.dart  file_types.dart  uuid.dart
│  │  │  ├─ l10n/          app_en.arb  (ta, ml, hi later)
│  │  │  └─ widgets/       sf_button  sf_card  sf_text_field  sf_empty_state
│  │  │                    sf_skeleton  sf_progress_ring  sf_bottom_sheet  sf_dialog
│  │  │                    sf_chip  sf_avatar  sf_icon_picker  sf_color_picker …
│  │  └─ features/
│  │     ├─ authentication/   ├─ onboarding/    ├─ dashboard/
│  │     ├─ subjects/         ├─ folders/       ├─ notes/        (rich text)
│  │     ├─ notebook/         (handwriting)     ├─ focus_timer/
│  │     ├─ app_blocking/     ├─ documents/     ├─ pdf_tools/
│  │     ├─ scanner/          ├─ ai_assistant/  ├─ planner/
│  │     ├─ flashcards/       ├─ analytics/     ├─ notifications/
│  │     ├─ profile/          ├─ settings/      ├─ cloud_sync/   (status UI)
│  │     ├─ search/           ├─ journal/       (study + distraction journal)
│  │     ├─ bookmarks/        ├─ recycle_bin/
│  │     │  ── [audit] added by the feature audit ──
│  │     ├─ syllabus/         (units, topics, coverage)
│  │     ├─ audio/            (recording, playback; transcription in R2)
│  │     ├─ quizzes/          (practice & mock tests, attempts)
│  │     ├─ security/         (app lock, private-folder gate; vault in R3)
│  │     ├─ data_management/  (export, storage dashboard, cache; backup/restore in R2)
│  │     ├─ support/          (feedback & bug reports)
│  │     ├─ links/            (R2: YouTube & web clips)
│  │     ├─ tags/             (R2)
│  │     ├─ grades/           (R2: marks, SGPA/CGPA)
│  │     ├─ insights/         (R2: recommendations, challenges, achievements)
│  │     │  profile/ also holds account settings, consents, device list and deletion;
│  │     │  planner/ holds the timetable (R2); documents/ holds annotations & chapters (R2)
│  │     │
│  │     └─ <every feature>/
│  │        ├─ data/
│  │        │  ├─ datasources/   <x>_local_source.dart  <x>_remote_source.dart
│  │        │  ├─ models/        DTOs + mappers (Drift row ⇄ entity ⇄ JSON)
│  │        │  └─ repositories/  <x>_repository_impl.dart
│  │        ├─ domain/
│  │        │  ├─ entities/      freezed entities
│  │        │  ├─ repositories/  abstract interfaces
│  │        │  └─ usecases/      one class per user action
│  │        └─ presentation/
│  │           ├─ controllers/   Riverpod notifiers
│  │           ├─ screens/
│  │           └─ widgets/
│  ├─ test/                           ← mirrors lib/ (unit + widget + golden)
│  │  ├─ core/  features/  fixtures/  helpers/  goldens/
│  └─ integration_test/               ← end-to-end flows on emulator/device
├─ supabase/
│  ├─ config.toml
│  ├─ migrations/                     ← timestamped SQL, one per phase step
│  ├─ seed.sql                        ← local dev only, no real user data
│  ├─ tests/                          ← pgTAP tests (RLS isolation, sync RPCs)
│  └─ functions/
│     ├─ _shared/   cors.ts  auth.ts  validation.ts  rate_limit.ts  anthropic.ts
│     ├─ ai-chat/   ai-generate/   document-ingest/
│     ├─ convert-document/   conversion-callback/
│     ├─ delete-account/     purge-recycle-bin/   send-push/
│     ├─ revoke-device/      [audit]
│     ├─ transcribe/  transcription-callback/  fetch-link/  embed-content/   (R2) [audit]
├─ services/
│  └─ converter/                      ← Docker: LibreOffice + pdf2docx + pikepdf (FastAPI)
│     ├─ Dockerfile  app/  tests/   (image bundles Noto fonts for Tamil, Malayalam, Devanagari) [audit]
├─ site/                              ← [audit] static public pages: privacy, terms, support,
│                                       account-deletion request (sign in, then delete)
└─ .github/workflows/                 ← ci.yml (analyze, test, build apk), ios.yml (macOS)
```

**Conventions**
- File names `snake_case.dart`; one public widget/class per file.
- Generated files (`*.g.dart`, `*.freezed.dart`, Pigeon) are committed? **No** — generated
  in CI and locally by `dart run build_runner build`; listed in `.gitignore`.
  (Exception: Pigeon outputs for native code are committed so native builds don't need Dart.)
- Feature folders may add `presentation/sheets/` or `domain/services/` when needed, but
  never import another feature's `data/` layer.
