# STUDYFLOW — Development Progress Log

Update this file at the end of every phase (and whenever a phase pauses mid-way).

## Current status

| Phase | Status | Notes |
|---|---|---|
| 0 — Planning | ✅ Approved 2026-12-25 | docs/01–08 |
| 0.5 — Feature audit | 📝 Awaiting approval | New docs 09–11; updates to 01, 03, 04, 05, 07, 08 (roadmap v2) |
| 1 — Foundation | ⏸ Paused | Git repo + Flutter skeleton (`app/`, placeholder IDs) generated. Waiting for the final app name before setting the app ID, display name and creating the Supabase project |
| 2–17 | ⏳ Not started | See 08_roadmap.md |

## Environment snapshot (2026-12-25)

| Item | State | Action needed |
|---|---|---|
| Flutter | 3.50.1 stable, Dart 3.14.0 (`C:\src\flutter`) | none |
| Android SDK | Platforms 34–37, build-tools 37, emulator + one AVD | Install **cmdline-tools** (Android Studio → SDK Manager), then `flutter doctor --android-licenses` |
| Java | present | Use Android Studio's bundled JDK for Gradle |
| Git | 2.55 | none |
| Node.js | 24.14 | none (used for Supabase CLI via npx/npm) |
| Docker Desktop | installed, **engine not running** | Start Docker Desktop for the local Supabase stack |
| Supabase CLI | not installed | Installed in Phase 1 (`npm i -D supabase` in the repo) |
| Supabase account | Org exists; 1 active + 2 paused projects | New `studyflow` project fits the Free plan's 2-active limit |
| macOS / Xcode | not available (Windows PC) | Decide iOS build path before Phase 2 |
| GitHub CLI | not installed | Optional |

## Decision log

| Date | Decision | Status |
|---|---|---|
| 2026-12-25 | Local DB = SQLite via Drift (not Isar) | Proposed |
| 2026-12-25 | Custom sync engine on Drift + Supabase RPC (no PowerSync) | Proposed |
| 2026-12-25 | Android blocking = Usage access + overlay; no AccessibilityService in v1 | Proposed |
| 2026-12-25 | Office conversions on a Docker worker (Cloud Run) | Proposed |
| 2026-12-25 | AI = Claude Opus 5.6 via Edge Functions; embeddings = Voyage | Proposed |
| 2026-12-25 | Rich text editor = appflowy_editor (MPL-2.0) | Proposed |
| 2026-12-25 | Phase order adjusted (see 08_roadmap §1) | Approved |
| 2026-12-25 | App name, app ID / bundle ID | **Open — owner will provide** |
| 2026-12-25 | Release tiers: v1.0 = whole original spec + launch gaps (131 req.), R2 = 35, R3 = 13 (doc 11) | Proposed |
| 2026-12-25 | Folder nesting unlimited (cycle check + 64-level safety cap), replacing the 10-level cap | Proposed |
| 2026-12-25 | App lock → Phase 6, audio notes → Phase 8, theme/accent → Phase 1, quizzes UI → Phase 12 (roadmap v2) | Proposed |
| 2026-12-25 | Riverpod with hand-written providers (no `riverpod_generator`) | Proposed |

## Phase log

### Phase 0 — Planning (2026-12-25)
- Wrote architecture, navigation, folder structure, schema, features, platform limits,
  dependencies and roadmap documents.
- Verified current facts: Flutter 3.50.1 installed; Supabase Edge Function limits; Free plan
  limits; Family Controls distribution entitlement process; Google Play Accessibility policy;
  Android 15 overlay/background rules; pdfrx page-manipulation support; Claude models,
  PDF/image limits and pricing; Voyage embeddings.
- No application code written yet.

### Phase 0.5 — Feature audit (2026-12-25)
- Checked every original requirement against the plan (doc 09 Part A). Nothing was removed. One deviation
  was fixed: folder nesting had been capped at 10 levels, which contradicted "unlimited".
- Found 29 missing items (doc 09 Part B). These include store rules: in-app and web account deletion,
  Apple token revocation, and AI consent under App Store 5.1.2(i).
- Feasibility of the 20 requested advanced features plus 16 recommended ones (doc 10), including
  iOS DeviceActivity's 15-minute minimum and the missing shield-to-app return path.
- Wrote the master requirements (doc 11), roadmap v2 (doc 08), and schema, folder and stack updates.
- Still no application code; Phase 1 stays paused for the app name.
