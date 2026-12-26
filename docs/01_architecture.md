# 01 — System Architecture & Technology Stack

Status: **Proposed — awaiting approval** · Last updated: 2026-12-25

## 1. Architecture at a glance

```
┌──────────────────────────── Flutter app (Android + iOS) ────────────────────────────┐
│ Presentation   Screens · Widgets · go_router · Riverpod controllers (AsyncNotifier) │
│ Domain         Entities · Use cases · Repository interfaces · Value objects         │
│ Data           Repository impls · Drift DAOs (local) · Supabase data sources        │
│ Core services  SyncEngine · FileTransferQueue · NotificationScheduler · Search(FTS5)│
│                AppLock · Logger · ErrorMapper · Connectivity                         │
│ Native bridge  Pigeon channels ──► Kotlin: FocusService, AppBlocker, DND, Widgets   │
│                                └─► Swift: FamilyControls, Shield/Monitor extensions,│
│                                           Live Activity, WidgetKit, QuickLook       │
│ Local storage  SQLite (Drift, FTS5) · app sandbox files · Keychain/Keystore         │
└───────────────┬───────────────────────────────────────────────┬─────────────────────┘
                │ HTTPS (JWT)                                    │ Realtime (WSS)
┌───────────────▼────────────────────── Supabase ───────────────▼─────────────────────┐
│ Auth (email, Google, Apple)  ·  PostgreSQL 17 + RLS  ·  Storage (private buckets)   │
│ RPC: sync_push / sync_pull / get_storage_usage  ·  Realtime "sync poke" channel     │
│ Edge Functions (Deno/TS): ai-chat · ai-generate · document-ingest · convert-document│
│                           conversion-callback · delete-account · purge-recycle-bin  │
│ pg_cron + pg_net (scheduled purge) · pgvector (RAG chunks)                          │
└───────┬──────────────────────────────┬───────────────────────────┬──────────────────┘
        │ API key (secret)             │ signed URLs + HMAC        │ API key (secret)
┌───────▼────────┐          ┌──────────▼───────────┐       ┌───────▼────────┐
│ Anthropic API  │          │ Conversion worker    │       │ Voyage AI      │
│ (Claude)       │          │ Docker: LibreOffice, │       │ embeddings     │
└────────────────┘          │ pdf2docx, pikepdf    │       │ (Phase 13)     │
                            │ on Cloud Run         │       └────────────────┘
                            └──────────────────────┘
```

**Core principle — local-first.** The UI never waits on the network. Every read comes
from the on-device SQLite database; every write goes to SQLite first, plus an outbox
entry. A background sync engine reconciles with Supabase. The app is fully usable offline
(except AI, server conversions and first-time downloads of remote files).

## 2. Final technology stack

| Layer | Choice | Why |
|---|---|---|
| SDK | **Flutter 3.50.x stable / Dart 3.14** (installed on this PC) | Pinned per release in `pubspec.yaml` `environment` |
| UI | Material 3, custom design tokens, `ThemeExtension`s | Premium look without fighting Material |
| State | **Riverpod 3**, hand-written providers | Async state, easy testing; no generator, so fewer code-generation conflicts |
| Routing | **go_router** with `StatefulShellRoute.indexedStack` | 5-tab bottom nav that keeps each tab's stack; deep links |
| Local DB | **SQLite via Drift** (+ FTS5) | Relational parity with Postgres, migrations, reactive queries, full-text search. Isar is not chosen: its original maintainer stopped work on it and it has no FTS |
| Models | `freezed` + `json_serializable` | Immutable entities, unions for states/failures |
| Backend | **Supabase**: Auth, Postgres 17, Storage, Realtime, Edge Functions | As requested |
| Server language | TypeScript on Deno (Edge Functions); Python for the conversion worker | |
| AI | **Anthropic Claude API** via Edge Functions; default model **Claude Opus 5.6** (`claude-opus-5-6`) | Long context (1M), native PDF + image input, citations, structured outputs. Cheaper models are an option you can choose (see 07_dependencies.md) |
| Embeddings | **Voyage AI** `voyage-4` (multilingual) → pgvector | Anthropic has no embedding model and recommends Voyage; multilingual matters for Tamil/Malayalam/Hindi later |
| Push | Local notifications for all reminders; **FCM** (optional) for server-originated pushes | Reminders must work offline |
| Native code | Kotlin (Android), Swift/SwiftUI (iOS), bridged with **Pigeon** | Type-safe platform channels |
| CI | GitHub Actions (analyze, test, Android build) + macOS runner or Codemagic for iOS | This PC cannot build iOS |
| Remote config **[audit]** | Supabase `app_config` table (read-only for clients) | Kill switches and minimum versions without another vendor |
| Speech **[audit]** (R2) | Cloud speech-to-text provider through Edge Functions; on-device dictation (`speech_to_text`); iOS 26 `SpeechAnalyzer` where available; `flutter_tts` | Claude has no audio input |
| Handwriting recognition **[audit]** (R2) | ML Kit Digital Ink (on device, both platforms) | Offline; Tamil/Malayalam coverage to verify |
| Web clipping **[audit]** (R2) | Edge Function: oEmbed metadata + Readability extraction, guarded against internal addresses | Reader copies readable offline |
| Email & bot protection **[audit]** | Custom SMTP provider; hCaptcha or Turnstile | Production-grade auth |
| Public pages **[audit]** | Static site (`site/`) | Privacy, terms, support, account deletion — required by the stores |

## 3. Clean Architecture rules (enforced in code review and lints)

1. `presentation → domain ← data`. Domain has **no Flutter, Drift or Supabase imports**.
2. Each feature owns `data/ domain/ presentation/`. Features talk to each other only through
   domain interfaces or `core/` services — never by importing another feature's `data/`.
3. Repositories return `Result<T, Failure>` (sealed class) — no raw exceptions reach the UI.
4. All writes go through a repository → Drift transaction → outbox row (same transaction).
5. Heavy work (PDF, image filters, OCR, hashing, zip export) runs in isolates or native code.
6. No file may grow into a "god file": soft limit ~400 lines; split widgets and controllers.

## 4. Offline-first sync design

**Scope:** each user's data belongs only to that user (no shared editing), which keeps
conflicts rare (they only happen when the same item is edited on two devices while offline).

**Every synced table has:** `id uuid` (UUIDv7, generated on the device), `user_id`,
`created_at`, `updated_at`, `deleted_at` (soft delete = tombstone), `server_version bigint`.

**Server versioning.** A trigger stamps `server_version` from a **per-user counter row**
(`sync_state`) that is incremented under a row lock inside the same transaction. Because
the lock is held until commit, versions for one user always commit in order, so a pull with
`server_version > cursor` can never skip a write that was still committing (the classic
"global sequence" bug).

**Push (device → server).** Outbox entries `{table, row_id, op, changed_fields, base_version}`
are sent in batches to RPC `sync_push`, which runs one transaction:
- row unchanged on server since `base_version` → apply;
- row changed on server → **field-level merge**: apply only the fields this device changed;
  same field changed on both sides → last-writer-wins by device timestamp;
- **notes and notebook pages never overwrite each other**: on a content conflict the server
  keeps its version and the device saves its own as *"Title (conflicted copy – Pixel 8)"*;
- edit vs delete → the edit wins (deletes are soft anyway).

**Pull (server → device).** `sync_pull(cursor, limit)` returns changed rows in version order,
paged. Device applies them inside a Drift transaction and advances its cursor.

**Triggers for a sync run:** app start/resume, after local writes (debounced 2 s),
connectivity regained, a Realtime "poke" from another device, and periodic background
work (WorkManager on Android; opportunistic BGAppRefresh on iOS).

**Files.** Metadata rows sync like any row. Binaries move through a separate
`FileTransferQueue` (`background_downloader`): upload to a Supabase **signed upload URL**,
download on demand, "Make available offline" pinning, progress UI, retries with backoff.

**Safety guarantees.**
- Local data is never deleted because a sync failed; failed items stay in the outbox with
  the error and are retried; the user can see them under *Settings → Sync status*.
- Each signed-in account gets its **own SQLite file**, so accounts never mix on one device.
- Guest mode uses a local-only user; on sign-up the guest data is re-owned and uploaded.
- Tombstones are purged after the recycle-bin retention period; a device offline for longer
  than that does a full re-sync instead of an incremental one.

**Why not PowerSync/Electric?** They would work, but add a paid third-party service and
another moving part. With single-owner data, a custom engine on Drift + Supabase RPC is
well within reach and keeps the stack exactly as specified. (Open decision #2 in README.)

## 5. Security model

| Area | Measure |
|---|---|
| Keys | Only the Supabase **publishable (anon) key** ships in the app; it is safe because RLS guards every row. Service-role, Anthropic, Voyage, FCM and worker secrets live only in Edge Function secrets |
| Config | `--dart-define-from-file=env/<flavor>.json` (git-ignored); dev / staging / prod flavors |
| Database | RLS on every table: `user_id = (select auth.uid())`; `security invoker` RPCs; check constraints and length limits on text columns |
| Storage | Private buckets; path `{user_id}/…`; storage policies check the first path segment; bucket-level size and MIME limits; signed URLs expire |
| Edge Functions | JWT verification on; zod input validation; per-user quotas and rate limits in Postgres |
| Uploads | Extension + magic-byte sniffing + size limit on device, again on the server |
| Device | App PIN (PBKDF2 hash) and biometrics via `local_auth`; tokens in Keychain/Keystore (`flutter_secure_storage`); optional SQLCipher encryption of the local DB |
| Release | `--obfuscate --split-debug-info`, R8 on Android, no secrets in logs |
| Compliance | In-app **account deletion** (required by App Store guideline 5.1.1(v) and Google Play), privacy policy, Play Data Safety form, iOS privacy manifest |

## 6. Performance budget

- Cold start < 2 s on a mid-range Android phone; 60 fps scrolling.
- Lists use keyset pagination (Drift and server) and `ListView.builder`/slivers.
- Thumbnails generated once at import; images compressed (`flutter_image_compress`).
- Handwriting canvas caches finished strokes as a picture; only the live stroke repaints.
- Scans stored as JPEG (q≈80, long edge ≤ 2480 px ≈ A4 at 300 dpi).

## 7. Observability

`talker` logger (ring buffer + share log file from Settings), optional **Sentry** for crash
reports (opt-in, free tier), Supabase logs for Edge Functions, conversion job table for
worker health.
