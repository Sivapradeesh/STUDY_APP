# 10 — Advanced Features & Technical Feasibility

Status: **Audit draft — awaiting approval** · facts checked 2026-12-25 (sources at the end)

Release tags: **MVP** = v1.0 launch · **R2** = v1.1–v1.2 · **R3** = later advanced ·
**Postponed** = not planned now (see doc 11 §9).
"Paid" = needs a pay-per-use API. "Backend" = needs Supabase/worker, not just the phone.

## Part A — The 20 requested advanced features

| # | Feature | Android | iOS | Permissions | APIs / frameworks | Paid | Offline | Backend | Release |
|---|---|---|---|---|---|---|---|---|---|
| 1 | Lecture recording | ✅ | ✅ | Microphone; Android foreground service (microphone) + notification; iOS background audio | `record`, `audio_session` | No | ✅ | Upload only | MVP (spec §18E) |
| 1 | Audio → text transcription | ✅ cloud | ✅ cloud; on-device on iOS 26+ (SpeechAnalyzer) for supported locales | iOS: speech recognition (on-device path) | Cloud STT provider via Edge Function + webhook (Claude has **no audio input**); iOS `SpeechTranscriber` | Yes (per audio minute) | iOS 26+ only, supported languages | Yes | R2 |
| 2 | YouTube links & material organisation | ✅ | ✅ | None | Link items in folders; YouTube oEmbed (title, thumbnail, channel); official IFrame player; timestamped notes | No | Metadata yes; playback no | No | R2 |
| 2 | ↳ Download videos / fetch YouTube transcripts | ⛔ | ⛔ | — | Against YouTube terms; caption API needs the video owner's permission | — | — | — | Not offered (user may paste a transcript for AI) |
| 3 | Website & article saving | ✅ share intent | ✅ Share Extension (Swift target) | None | Reader-mode extraction (Readability) in an Edge Function; offline copy; "Save as PDF" via the platform web renderer | No | Reading saved copies ✅; saving needs network | Yes (extraction) | R2 |
| 4 | Text-to-speech for notes & PDFs | ✅ | ✅ | None | `flutter_tts` (system voices); synthesise-to-file + `just_audio` + `audio_service` for lock-screen controls | No (system voices) | ✅ with installed voices | No | R2 |
| 5 | Voice-to-text note creation | ✅ | ✅ | Microphone; iOS speech recognition | `speech_to_text` (Android SpeechRecognizer, iOS Speech); keyboard dictation works in every text field from MVP | No | Depends on downloaded language packs | No | R2 |
| 6 | AI Q&A over all personal notes ("Ask my notes") | ✅ | ✅ | None | Voyage embeddings → pgvector → Claude with citations | Yes | ⛔ (offline: keyword search only) | Yes | R2 |
| 7 | Automatic chapter identification | ✅ | ✅ | None | 1) PDF outline via PDFium (`pdfrx`) → 2) heading heuristics → 3) Claude fallback | Only step 3 | Steps 1–2 ✅ | Step 3 | R2 |
| 8 | Duplicate document detection | ✅ | ✅ | None | Exact: SHA-256 (planned) · Near-duplicate: perceptual hash of page 1 + text SimHash | No | ✅ | No | Exact MVP · near R2 |
| 9 | Annotation & PDF highlighting | ✅ | ✅ | None | Non-destructive annotation layer (highlight, underline, strike, sticky note, ink, shapes) stored in DB and synced; "Export annotated PDF" via PDFium annotation API (spike) or worker | No | ✅ | Sync only | R2 |
| 10 | PDF signature & watermark | ✅ | ✅ | None | Visual signature (drawn/typed/image), text/image watermark, page numbers; stamped via PDFium page objects (spike) or worker | No | ✅ (device path) | Fallback only | R3 |
| 10 | ↳ Certified digital signatures (certificate, legally binding) | ⛔ | ⛔ | — | Needs certificates & a trust service; out of scope | — | — | — | Not offered |
| 11 | Cross-subject search | ✅ | ✅ | None | Keyword: SQLite FTS5 (planned); semantic: embeddings | Semantic only | Keyword ✅ | Semantic | Keyword MVP · semantic R2 |
| 12 | Daily productivity recommendations | ✅ | ✅ | None | On-device rules ("best focus hours", "exam in 5 days, DBMS behind plan", overdue tasks); optional AI-written brief | AI brief only | ✅ rules | AI brief | R2 |
| 13 | Custom study challenges | ✅ | ✅ | None | Personal challenges with progress (e.g. "30 min × 14 days") | No | ✅ | Sync only | R2 (group challenges postponed) |
| 14 | Goal-based achievements | ✅ | ✅ | None | Local rules engine; badges; can be turned off | No | ✅ | Sync only | R2 |
| 15 | Study session comparison | ✅ | ✅ | None | Analytics queries (week vs week, subject vs subject, month vs month) | No | ✅ | No | Basic deltas MVP · full R2 |
| 16 | Automatic backup & restore | ✅ | ✅ | None (Drive/iCloud: account consent) | Continuous cloud sync = primary backup; full backup ZIP + restore; scheduled auto-backup to device / Google Drive (OAuth) / iCloud Drive (entitlement) | No | ZIP ✅ | Sync | Sync MVP · ZIP R2 · scheduled R3 |
| 17 | Storage usage dashboard | ✅ | ✅ | None | Local DB + file sizes; server RPC for cloud usage; per subject / type / largest files | No | Local part ✅ | Cloud part | Basic MVP · detailed R2 |
| 18 | Import/export complete subject folders | ✅ | ✅ | None | ZIP + `manifest.json` (notes as Markdown + JSON, original files); share with classmates | No | ✅ | No | R2 |
| 19 | Customisable home dashboard | ✅ | ✅ | None | Reorder/hide cards; layout in preferences | No | ✅ | Sync only | R2 |
| 20 | Password-protected private folders | ✅ | ✅ | Biometrics | PIN/biometric gate; hidden from search, AI, recents, widgets, notification text | No | ✅ | No | MVP |
| 20 | ↳ End-to-end encrypted vault | ✅ | ✅ | Biometrics | Client-side encryption before upload; **a lost passphrase means lost data**; no AI/search on vault content | No | ✅ | Stores ciphertext | R3 |

## Part B — Other recommended features (not duplicates of Part A or doc 09 Part B)

| ID | Feature | Android | iOS | Notes | Paid | Offline | Backend | Release |
|---|---|---|---|---|---|---|---|---|
| R-1 | **Allowed-apps mode** (block everything except chosen apps) | ✅ | ✅ (shield all categories except selected) | Stronger "deep focus" | No | ✅ | No | MVP (with blocking) |
| R-2 | Open files from other apps ("Open in StudyFlow" from WhatsApp, Files, Gmail) | ✅ intent filters | ✅ document types | Main way students receive notes | No | ✅ | No | MVP |
| R-3 | Ambient focus sounds (rain, café, white noise — bundled, licence-free) | ✅ | ✅ | Background audio | No | ✅ | No | R2 |
| R-4 | Exam readiness score + timed mock-test mode | ✅ | ✅ | Combines syllabus coverage, card retention, test scores, study time | No | ✅ | No | R2 |
| R-5 | PDF password protect / unlock (with known password) | ✅ | ✅ | Worker (qpdf/pikepdf) | No | ⛔ | Yes | R2 |
| R-6 | Scheduled blocking during planned study blocks | 🟡 exact alarm + service start rules | ✅ DeviceActivity schedules (≥ 15 min) | Works even if the timer wasn't started | No | ✅ | No | R3 |
| R-7 | Website blocking | ⛔ needs VPN or Accessibility (policy risk) | ✅ Safari/web domains via shield | Platform gap stated in UI | No | ✅ | No | iOS R3 |
| R-8 | Screen-time insights | ✅ UsageStats | 🟡 Apple's report view only (data never leaves the sandbox) | "Distracting-app time during study hours" | No | ✅ | No | R3 |
| R-9 | Descriptive answer evaluation (photo or typed answer → AI feedback against a marking scheme) | ✅ | ✅ | Claude vision | Yes | ⛔ | Yes | R3 |
| R-10 | Tags across all items | ✅ | ✅ | Cross-subject labels (e.g. "PYQ", "important") | No | ✅ | Sync | R2 |
| R-11 | Calendar export (ICS) and device-calendar sync | ✅ calendar permission | ✅ EventKit (write-only option) | | No | ✅ | No | R3 |
| R-12 | Image-occlusion flashcards (hide labels on diagrams) | ✅ | ✅ | | No | ✅ | No | R3 |
| R-13 | Audio-synced notes (tap a line to hear that moment of the lecture) | ✅ | ✅ | Needs recording + stroke/typing timestamps | No | ✅ | No | R3 |
| R-14 | Live session on other devices (phone timer shown on tablet; no double counting) | ✅ | ✅ | Realtime | No | ⛔ | Yes | R3 |
| R-15 | Handwritten maths → LaTeX | ✅ | ✅ | Claude vision | Yes | ⛔ | Yes | R3 |
| R-16 | Natural-language quick add ("DBMS assignment Friday 5 pm") | ✅ | ✅ | On-device date parser; AI optional | No | ✅ | No | R3 |

## Part C — App blocking: full technical limitations

### Android — options examined

| Approach | Verdict | Why |
|---|---|---|
| **Usage access + full-screen overlay** (foreground service) | **Chosen** | Allowed by policy; works on Android 8–16; user grants two special permissions in Settings |
| AccessibilityService (instant detection, can see in-app screens like Shorts) | Not in v1 | Google Play requires a prominent disclosure, a Console declaration with video, and often rejects non-accessibility uses; its policy is tightening |
| Device owner / `setPackagesSuspended` | Not possible | Only for enterprise-managed devices |
| Local VPN for website blocking | Not planned | Play restricts VpnService to VPN-core apps; battery and trust cost |
| Do Not Disturb during sessions | Used | User grants DND access |
| Screen pinning ("lock to StudyFlow") | Optional strict extra | User confirms; exits with a system gesture |

**Limits we will state in the app:** detection takes ~0.5–1 s · the student can force-stop
StudyFlow, revoke a permission or uninstall (we detect revocation and log it, never prevent it) ·
replies from the notification shade bypass the block (DND reduces this) · the overlay cannot
cover the status bar, notification shade or lock screen · some manufacturers (Xiaomi, Oppo,
Vivo, some Samsung settings) kill background services — we show a per-brand battery guide ·
Phone, emergency, Settings and the launcher are never blocked · categories come from each
app's declared category, which not every app sets.

### iOS — Screen Time API

| Fact | Consequence for StudyFlow |
|---|---|
| Needs the **Family Controls entitlement**; distribution version requested by form, waits reported from days to over a month | Request at the start of Phase 5; fallback mode ships if not approved |
| Individual authorisation, iOS 16+, physical device only (not the simulator) | Testing needs real iPhones |
| Apple's picker returns **opaque tokens** — we never learn which apps were chosen; tokens are per device | Each device sets up its own blocklist; selections don't sync |
| `DeviceActivitySchedule` minimum length is **15 minutes** | Sessions < 15 min: shield applied by the app, lifted by the app or by a 15-min schedule whose early warning callback ends it sooner |
| Shield buttons can only close the blocked app or defer — **no documented way to open StudyFlow from a shield** | Button text "Back to studying" closes the app; a notification can bring the student back (to verify in Phase 5) |
| Extensions run with very small memory limits; developers report occasional missed callbacks | Shield state is re-checked every time StudyFlow opens; end-of-session notification as a backstop |
| The user can revoke authorisation in Settings at any time | Detected and logged in the distraction journal |

**Product promise (both platforms):** "StudyFlow blocks the apps you choose while a session
runs. You stay in control — you can always end a session; strict mode just makes it
deliberate." Never "lock your phone" or "block everything".

## Part D — Android vs iOS parity summary (new items)

Equal on both: recording, TTS, dictation, links, article saving, annotations, signatures &
watermarks, duplicates, chapters, challenges, achievements, comparisons, backups, storage
dashboard, subject import/export, custom dashboard, private folders, allowed-apps mode, mock
tests, tags, image occlusion.
Platform-specific: on-device transcription (iOS 26+ only) · website blocking (iOS only) ·
screen-time insights (full on Android, report-view only on iOS) · scheduled blocking (simpler on iOS).

## Sources
- [Apple forums: DeviceActivitySchedule 15-minute minimum](https://developer.apple.com/forums/thread/736496)
- [Apple forums: opening the parent app from ShieldActionDelegate](https://developer.apple.com/forums/thread/766644)
- [Apple: SpeechTranscriber](https://developer.apple.com/documentation/speech/speechtranscriber)
- [ML Kit Digital Ink Recognition](https://developers.google.com/ml-kit/vision/digital-ink-recognition)
- [Google Play AccessibilityService policy](https://support.google.com/googleplay/android-developer/answer/10964491)
- [Claude vision](https://platform.claude.com/docs/en/build-with-claude/vision) · [Claude embeddings](https://platform.claude.com/docs/en/build-with-claude/embeddings)
