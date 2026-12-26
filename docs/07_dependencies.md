# 07 — External Services, APIs & Dependencies

Status: **Proposed — awaiting approval**. Versions are pinned when each phase adds them
(latest compatible with Flutter 3.50 / Dart 3.14 at that time).

## 1. Accounts & services you will need

| Service | Needed from | Cost | What for |
|---|---|---|---|
| Supabase | Phase 1 | Free plan to start (2 active projects; 500 MB DB, 1 GB storage, 50 MB/file; projects pause after 1 week idle). **Pro US $25/month** before launch (no pausing, more storage) | Auth, DB, Storage, Realtime, Edge Functions |
| Google Cloud project | Phase 2 | Free | OAuth client IDs for Google Sign-In |
| Apple Developer Program | Phase 2 (iOS) | US $99/year | Apple sign-in, push, Family Controls, TestFlight, App Store |
| Mac or cloud macOS builds | Phase 2 (iOS) | Codemagic free tier (limited macOS minutes) or GitHub Actions macOS minutes | Building & signing iOS from Windows |
| Google Play Console | Phase 17 (internal testing earlier) | US $25 once | Android distribution |
| Anthropic (Claude Console) | Phase 13 | Pay per token (below) | AI assistant |
| Voyage AI (via MongoDB Atlas) | Phase 13 | Pay per token; free allowance | Embeddings for subject-wide search |
| Conversion worker host — Google Cloud Run (recommended) | Phase 10 | Scales to zero; free monthly allowance covers light use; needs a billing account | LibreOffice/pdf2docx container |
| Firebase (FCM) | Phase 16, optional | Free | Server-originated push |
| SMTP email provider **[audit]** | Phase 2 | Free tier usually enough at the start | Verification and reset emails (Supabase's built-in mailer is rate-limited) |
| CAPTCHA — hCaptcha or Cloudflare Turnstile **[audit]** | Phase 2 | Free tier | Bot protection on sign-up (Supabase supports both) |
| Domain + static hosting **[audit]** | Phase 2 | Small yearly domain fee; hosting can be free | Privacy policy, terms, support and account-deletion pages required by the stores |
| Speech-to-text provider **[audit]** | R2 | Pay per audio minute | Lecture transcription (Claude does not accept audio) |
| Sentry | Phase 17, optional | Free tier | Crash reports |

## 2. AI costs and model choice (Claude, prices per 1M tokens, Dec 2026)

| Model | Input | Output | Suggested use |
|---|---|---|---|
| **Claude Opus 5.6** `claude-opus-5-6` (default) | $4.00 | $20.00 | Everything by default: explanations, summaries, MCQs, plans |
| Claude Sonnet 5.6 `claude-sonnet-5-6` | $2.00 | $10.00 | Your option for cheaper high-volume routes |
| Claude Haiku 5.5 `claude-haiku-5-5` | $0.10 | $0.50 | Your option for titles, tagging, short flashcard extraction |

- Opus 5.6 requires 30-day data retention on Anthropic's side (no zero-data-retention mode).
- Cost controls built in: **prompt caching** of document context (repeat questions on the same
  PDF re-read it at a fraction of the price), per-user daily quotas (`ai_usage_daily`),
  max input size per request, Message Batches (50 % cheaper) for non-urgent bulk generation.
- PDFs go to Claude natively (up to 32 MB / 600 pages per request); images up to 10 MB each.
- Structured outputs (`output_config.format`) validate MCQ/flashcard JSON; citations give page
  references in document Q&A (citations and structured outputs can't be combined in one call).
- Server-side refusal fallback is enabled by default so a safety refusal retries on another model.
- Rough feel: a summary of a 30-page PDF ≈ 25–40K input tokens ≈ $0.10–0.16 on Opus 5.6
  before caching. The quota defaults will be set from real measurements in Phase 13.

## 3. Flutter packages (by area)

| Area | Packages |
|---|---|
| State / DI | `flutter_riverpod` with hand-written providers (`riverpod_generator` dropped to avoid code-generation conflicts) |
| Routing | `go_router` |
| Models / codegen | `freezed`, `freezed_annotation`, `json_serializable`, `build_runner` (added when the first entities appear) |
| Local DB | `drift`, `drift_flutter`, `sqlite3_flutter_libs` (FTS5); optional `sqlcipher_flutter_libs` |
| Backend | `supabase_flutter` |
| Auth | `google_sign_in`, `sign_in_with_apple`, `crypto` (nonce) |
| Secure storage / lock | `flutter_secure_storage`, `local_auth` |
| Files | `file_picker`, `path_provider`, `share_plus`, `open_filex`, `mime`, `background_downloader` |
| PDF | `pdfrx` (view, text, page ops), `pdf` (create), `printing` (share/print) |
| Scanner / camera / OCR | `cunning_document_scanner` (or equivalent wrapper of ML Kit + VisionKit), `image_picker`, `google_mlkit_text_recognition`, `image`, `flutter_image_compress` |
| Rich text | `appflowy_editor` (used under its **MPL-2.0** licence option), `flutter_math_fork`, `re_highlight` |
| Handwriting | custom canvas + `perfect_freehand` |
| Audio | `record`, `just_audio`, `audio_session` (+ own Android foreground service for background recording) |
| Incoming files & shortcuts **[audit]** | `receive_sharing_intent` (or `share_handler`), `quick_actions` |
| Speech & read-aloud **[audit]** (R2) | `flutter_tts`, `speech_to_text`, `audio_service` (lock-screen controls); iOS 26 `SpeechAnalyzer` via Pigeon |
| Handwriting recognition **[audit]** (R2) | `google_mlkit_digital_ink_recognition` (on device; ~20 MB model per language) |
| YouTube **[audit]** (R2) | `youtube_player_iframe` (official IFrame player) |
| Bot protection **[audit]** | CAPTCHA widget through `webview_flutter` |
| Later **[audit]** (R3) | `cryptography` (vault), `device_calendar` (calendar sync) |
| Notifications | `flutter_local_notifications`, `timezone`, `flutter_timezone`; optional `firebase_messaging` |
| Background | `workmanager` |
| Widgets / Live Activities | `home_widget`, `live_activities` |
| Native bridge | `pigeon` |
| Charts / calendar | `fl_chart`, `table_calendar`, `rrule` |
| Spaced repetition | `fsrs` (FSRS algorithm) |
| UI polish | `flutter_animate`, `shimmer` (skeletons), `lottie`, `flutter_svg`, `google_fonts` (bundled offline) |
| Utilities | `uuid` (v7), `intl`, `collection`, `connectivity_plus`, `package_info_plus`, `device_info_plus`, `permission_handler`, `url_launcher`, `talker_flutter`, `archive` (export ZIP) |
| Testing | `flutter_test`, `mocktail`, `integration_test`, `alchemist` (goldens), `drift_dev` test utils; **[audit]** evaluate `patrol` for native permission dialogs |
| Lints | `very_good_analysis` |

Licence check: every package is MIT/BSD/Apache-2.0 except `appflowy_editor` (MPL-2.0 —
only changes to its own files must be shared; our code stays ours). No AGPL dependencies.

## 4. Server-side dependencies

- Edge Functions (Deno): `@anthropic-ai/sdk`, `@supabase/supabase-js`, `zod`, `voyageai` HTTP client.
- Postgres extensions: `pgcrypto`, `pg_trgm`, `vector` (pgvector), `pg_cron`, `pg_net`.
- Conversion worker (Python 3.12, Docker): FastAPI, LibreOffice (headless), `pdf2docx`,
  `pikepdf`, `Pillow`, `python-pptx`, metric-compatible fonts (Carlito, Caladea, Liberation, Noto).
  **[audit]** Noto Sans Tamil, Malayalam and Devanagari must be in the image, or Indian-language text
  converts as empty boxes. `pikepdf`/qpdf also handles PDF passwords (R2).
- **[audit, R2]** Edge Functions: `@mozilla/readability` + `linkedom` (reader-mode article copies);
  the chosen speech-to-text provider's HTTP API (asynchronous jobs with a webhook callback).

## 5. Native permissions (declared only when the feature lands)

Android: `INTERNET`, `CAMERA` (fallback scanner), `RECORD_AUDIO`, `POST_NOTIFICATIONS`,
`SCHEDULE_EXACT_ALARM`, `FOREGROUND_SERVICE` + `FOREGROUND_SERVICE_SPECIAL_USE` +
`FOREGROUND_SERVICE_MICROPHONE`, `PACKAGE_USAGE_STATS` (special access), `SYSTEM_ALERT_WINDOW`
(special access), `ACCESS_NOTIFICATION_POLICY` (DND), `USE_BIOMETRIC`, `RECEIVE_BOOT_COMPLETED`;
`<queries>` for launcher apps (no `QUERY_ALL_PACKAGES`).

iOS: camera, microphone, photo library, Face ID usage strings; Family Controls capability;
App Groups (app ↔ extensions); background modes: audio, fetch, remote-notification, processing.

**[audit]** Android adds `FOREGROUND_SERVICE_MEDIA_PLAYBACK` (R2: read-aloud and ambient sounds), plus
intent filters for "Open in" and share. iOS adds document types for "Open in", the speech-recognition
usage string (R2) and the Share Extension in the App Group (R2).

Every permission is requested in context with an explanation screen first, and every
feature degrades gracefully when a permission is refused.
