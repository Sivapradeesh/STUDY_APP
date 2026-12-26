# 06 — Android vs iOS: Technical Limitations (honest version)

Status: **Proposed — awaiting approval** · Facts checked 2026-12-25 (sources at the end)

## 1. The headline truths

1. **No app can freeze every other app on either platform.** StudyFlow can *block or
   discourage selected apps during a session* using the APIs each OS allows. The student can
   always end the session, revoke permissions, or uninstall — and we will not try to stop that.
2. **iOS app blocking needs Apple's permission.** The Screen Time APIs require the *Family
   Controls* entitlement. Development builds can use it; **TestFlight/App Store builds need the
   "Family Controls (Distribution)" entitlement, requested from Apple by form.** Developers
   report waits from days to over a month, and approval is not guaranteed. Until approved,
   iOS ships the fallback focus mode.
3. **iOS apps cannot be built on this Windows PC.** Building, signing and running on iPhone
   requires macOS + Xcode: a Mac, or a cloud macOS build service (Codemagic / GitHub Actions
   macOS runners). Screen Time features only work on a **physical iPhone**, not the simulator.
4. **High-fidelity Office conversion cannot run on the phone or in Supabase Edge Functions**
   (256 MB memory, ~2 s CPU per request, 150–400 s wall clock). It needs the conversion worker.

## 2. Capability matrix

| Capability | Android | iOS |
|---|---|---|
| **Block chosen apps** | Native foreground service watches the foreground app via `UsageStatsManager` (user grants *Usage access*) and draws a full-screen StudyFlow overlay (user grants *Display over other apps*). Detection delay ≈ 0.5–1 s. Phone, Settings, emergency and launcher are never blocked. | `FamilyActivityPicker` (Apple UI) → `ManagedSettings` shield. Tokens are opaque: **we never learn which apps were chosen**. Shields removed at session end by a `DeviceActivity` schedule + monitor extension, even if StudyFlow was killed. iOS 16+, physical device, entitlement required. |
| Accessibility-based blocking | **Not used in v1.** Google Play treats non-accessibility use of `AccessibilityService` as high-risk: prominent in-app disclosure, a Play Console declaration with a video, and frequent rejections for blockers. | N/A |
| Usage data / "distraction warnings" | Real usage stats available (with Usage access) → "You opened Instagram 6 times this session". | Only aggregated reports inside Apple's sandboxed `DeviceActivityReport` view; threshold events (e.g. 5 min on shielded categories) can trigger a local notification. No raw data leaves Apple's sandbox. |
| Do Not Disturb | App can switch DND on/off during sessions after the user grants *Do Not Disturb access*. | **No API.** We guide the user to create a "Study" Focus manually; Focus Filters can adapt StudyFlow's UI to it. |
| Strict mode | Overlay + hold-to-exit + reason logging; optional screen pinning (user must confirm; can exit with system gesture). | Shield + hold-to-exit; leaving the app is detected (lifecycle) and logged; cannot prevent switching apps without shields. |
| Background timer | Foreground service (`specialUse` type — needs a Play Console justification) with ongoing chronometer notification. Some OEMs (Xiaomi, Oppo, Vivo, some Samsung settings) kill services aggressively → in-app guide to battery-optimisation settings. | No background execution. Timer is computed from timestamps; end-of-session notification is pre-scheduled; Live Activity shows the countdown without the app running. |
| Lock-screen timer | Ongoing notification on the lock screen (progress-style live updates on recent Android versions). | Live Activity on Lock Screen + Dynamic Island (iOS 16.1+), via a Swift widget extension. |
| Home-screen widgets | Jetpack Glance widgets via `home_widget`; system throttles periodic refresh (≥ 30 min), app pushes updates on change. | WidgetKit (SwiftUI) via `home_widget`; timeline-based; live countdown via timer text; buttons need iOS 17+. |
| Exact-time reminders | Android 14+ denies exact alarms by default for new installs; we request *Alarms & reminders* access, else use inexact alarms (may fire a few minutes late). | Precise, but **max 64 pending local notifications** per app → rolling scheduler keeps the soonest 60. |
| Background sync | WorkManager periodic (≥ 15 min, with constraints). | `BGAppRefreshTask` runs at the system's discretion (can be hours). Sync is guaranteed on app open; silent push can nudge. |
| Background uploads | WorkManager-backed transfers continue when app closes. | Background `URLSession` transfers continue when the app is suspended. |
| Document scanner | ML Kit Document Scanner (needs Google Play services; devices without it — e.g. Huawei — get a manual camera + crop fallback). | VisionKit `VNDocumentCameraViewController`. |
| On-device OCR | ML Kit: Latin, Devanagari (Hindi), Chinese, Japanese, Korean scripts. **No Tamil or Malayalam.** Handwriting recognition is weak. | Same ML Kit models. |
| Enhanced OCR | Claude vision via Edge Function (handwriting, Tamil, Malayalam). Online only, counts toward AI quota. | Same |
| Office preview in-app | No system renderer → server-made PDF rendition (cached); offline fallback "Open with…". | QuickLook previews DOC/DOCX/PPT/PPTX/XLS/XLSX in-app, offline. |
| Stylus | Pressure via Flutter pointer events (S Pen, USI pens). | Apple Pencil pressure & tilt via pointer events. PencilKit-only extras (squeeze, hover tool preview, Apple's tool picker) are not available in a Flutter canvas. |
| Audio notes in background | Foreground service of type `microphone`; notification shown while recording. | `audio` background mode; red status indicator while recording. |
| Biometrics | BiometricPrompt (fingerprint/face/device PIN). | Face ID / Touch ID / passcode. |
| Sign in with Apple | Web OAuth flow (browser tab). | Native sheet. |

## 3. Document-conversion limits

| Operation | Runs on | Fidelity / limits |
|---|---|---|
| Images → PDF, PDF → images | Device | Exact |
| Merge, split, reorder, extract, delete pages | Device (PDFium via `pdfrx`) | Lossless. Page **rotation** support in `pdfrx` is to be confirmed in a Phase 10 spike; fallback is native PDFKit (iOS) / a PDFBox port (Android) |
| PDF → TXT | Device | Text-based PDFs only; scanned PDFs need OCR first; layout is lost |
| Compress | Device for scans (re-encode images); worker for general PDFs | Results vary; text stays selectable on the worker path |
| DOC/DOCX/PPT/PPTX/XLS/XLSX → PDF | Worker (LibreOffice) | High but not perfect: missing Microsoft fonts are substituted (we install metric-compatible fonts), animations/transitions dropped, Excel prints by its page setup |
| PDF → DOCX | Worker (`pdf2docx`) | Good for simple text documents; multi-column layouts, complex tables and scanned pages degrade |
| PDF → PPTX | Worker | **Each page becomes a slide image — not editable.** Editable output needs a paid API (e.g. Adobe PDF Services) |
| File size | Supabase Free plan: 50 MB per uploaded file | Pro plan can raise it |

## 4. Store-policy and account requirements

- Apple Developer Program (US $99/year): needed for Sign in with Apple, push, Family Controls,
  TestFlight and App Store.
- Google Play Console (US $25 once): foreground-service-type declaration, Data Safety form,
  justification for Usage access and overlay permission.
- Both stores: in-app account deletion, privacy policy URL, honest description of blocking.
- App Store: Apple sign-in must be offered alongside Google sign-in.

## Sources
- [Supabase Edge Functions limits](https://supabase.com/docs/guides/functions/limits)
- [Supabase pricing](https://supabase.com/pricing)
- [Apple forums: Family Controls Distribution entitlement requests](https://developer.apple.com/forums/thread/809190)
- [Google Play: Use of the AccessibilityService API](https://support.google.com/googleplay/android-developer/answer/10964491)
- [Android 15 behavior changes](https://developer.android.com/about/versions/15/behavior-changes-15)
- [Android background activity starts](https://developer.android.com/guide/components/activities/background-starts)
- [pdfrx_engine on pub.dev](https://pub.dev/packages/pdfrx_engine)
