# 04 — Database Schema (PostgreSQL 17 on Supabase, mirrored in SQLite/Drift)

Status: **Proposed — awaiting approval**. Actual SQL is written as migrations phase by phase.
**Feature-audit update (2026-12-25):** additions are marked **[audit]**. Tables tagged (R2) or (R3)
are created only when their phase starts — never ahead of time.

## 1. Conventions (apply to every user-data table unless noted)

| Column | Type | Notes |
|---|---|---|
| `id` | `uuid` PK | UUIDv7 generated on the device (works offline, index-friendly) |
| `user_id` | `uuid` NOT NULL → `auth.users(id)` ON DELETE CASCADE | RLS key |
| `created_at` / `updated_at` | `timestamptz` NOT NULL | `updated_at` set by trigger |
| `deleted_at` | `timestamptz` NULL | Soft delete → recycle bin / sync tombstone |
| `trash_batch_id` | `uuid` NULL | Items deleted together (a folder and its content) restore together |
| `server_version` | `bigint` NOT NULL | Per-user sync counter (see 01_architecture §4) |

- **RLS** on every table: `using (user_id = (select auth.uid()))` and the same `with check`.
- **Indexes**: `(user_id, server_version)` on every synced table (pull), plus the listed ones.
- Enums are Postgres `text` + `CHECK` (easier to evolve than `CREATE TYPE`).
- Local-only columns (Drift only, never synced): `local_path`, `is_offline_pinned`,
  `transfer_state`, plus the `outbox`, `sync_meta` and FTS5 tables.

## 2. Entity relationships

```
auth.users ─1:1─ profiles ─1:1─ user_preferences
           ├─1:N─ user_devices · user_consents [audit]
           ├─1:N─ semesters ─1:N─ subjects ─1:N─ folders (self-ref parent_id, unlimited; 64-level safety cap)
           │                         │            ├─1:N─ notes ─1:N─ note_pages
           │                         │            │          └─1:N─ note_attachments
           │                         │            ├─1:N─ documents ─1:1─ document_texts
           │                         │            │                ├─1:N─ document_chunks
           │                         │            │                ├─1:N─ annotations · document_chapters (R2)
           │                         │            │                └─1:N─ transcripts · media_marks (R2, audio)
           │                         │            └─1:N─ links (R2)
           │                         ├─1:N─ syllabus_units ─1:N─ syllabus_topics ─1:N─ topic_links [audit]
           │                         ├─1:N─ study_sessions ─1:N─ session_segments
           │                         │                     └─1:N─ distraction_events
           │                         ├─1:N─ tasks ─1:N─ task_occurrences · task_links [audit]
           │                         │        └─ subtasks via tasks.parent_task_id [audit]
           │                         ├─1:N─ exams ─N:M─ syllabus_topics via exam_topics (R2)
           │                         ├─1:N─ flashcard_decks ─1:N─ flashcards ─1:N─ flashcard_reviews
           │                         ├─1:N─ quizzes ─1:N─ quiz_attempts
           │                         ├─1:N─ timetable_slots · assessments (R2)
           │                         └─1:N─ ai_threads ─1:N─ ai_messages
           ├─1:N─ study_goals · reminders · notifications · bookmarks · study_journal
           ├─1:N─ tags ─1:N─ item_tags · challenges · achievements (R2)
           ├─1:N─ document_conversion_history · ai_usage_daily · feedback_reports [audit]
           └─1:1─ sync_state
app_config (global, read-only for clients) [audit]
```

## 3. Tables

### Identity & settings
**profiles** — `id uuid PK = auth.users.id`, `display_name text(1..80)`, `avatar_path text`,
`institution text`, `course text`, `department text`, `current_semester smallint`,
`timezone text`, `locale text default 'en'`, `onboarding_completed_at timestamptz`,
timestamps, `server_version`. *(created by trigger on `auth.users` insert)*

**user_preferences** — `user_id PK`, `theme_mode` (system|light|dark), `accent_color text`,
`daily_goal_minutes int`, `preferred_study_windows jsonb` (e.g. `[{"start":"18:00","end":"21:00"}]`),
`pomodoro_focus_min 25`, `short_break_min 5`, `long_break_min 15`, `sessions_before_long_break 4`,
`auto_start_breaks bool`, `auto_start_focus bool`, `strict_mode_default bool`,
`haptics_enabled`, `sounds_enabled`, `completion_sound text`, `week_starts_on smallint`,
`notification_prefs jsonb` (per category on/off + quiet hours), `recycle_bin_retention_days int default 30`,
`ai_language text default 'en'`, timestamps, `server_version`.
**[audit]** `day_starts_at time default '00:00'` (goal/streak day boundary), `wifi_only_transfers bool`,
`offline_cache_days int` (auto-remove unopened offline copies), `ai_consent_at timestamptz NULL`,
`grading_scale jsonb` (R2), `dashboard_layout jsonb` (R2), `achievements_enabled bool` (R2).

**user_devices** — `id`, `user_id`, `platform` (android|ios), `device_name`, `app_version`,
`push_token text`, `notifications_enabled bool`, `last_sync_at`, timestamps.
**[audit]** `auth_session_id uuid` (lets one device be signed out remotely), `last_seen_at`, `revoked_at`.
Index: unique `(user_id, push_token)`.

**sync_state** — `user_id PK`, `version bigint` (per-user counter), `purge_horizon bigint`.
*(server-only; not RLS-writable by clients, touched only by triggers/RPCs)*

**user_consents [audit]** (append-only) — `kind` (terms|privacy|ai_processing|age_confirmation|parental_consent),
`version text`, `accepted_at`, `revoked_at NULL`, `device_id`. Records what the student agreed to and when.

**app_config [audit]** *(global, not per user)* — `key text PK`, `value jsonb`, `updated_at`.
Kill switches, minimum app version per platform, quota defaults. Clients can only read it;
changes are made by migration or in the dashboard.

### Library
**semesters** — `name text`, `number smallint`, `start_date date`, `end_date date`,
`is_current bool`, `sort_order int`. Index `(user_id, sort_order)`.

**subjects** — `semester_id → semesters NULL`, `name text(1..120)`, `code text`,
`teacher text`, `color text`, `icon text`, `credits numeric(4,1)`, `weekly_goal_minutes int`,
`is_favorite`, `is_archived`, `sort_order`, `last_opened_at`, **[audit]** `ai_excluded bool`.
Index `(user_id, semester_id, sort_order)`.

**folders** — `subject_id → subjects NOT NULL`, `parent_id → folders NULL`,
`name text(1..120)`, `color`, `icon`, `is_favorite`, `is_archived`, `sort_order`,
**[audit]** `is_private bool` (behind the app lock; applies to everything inside), `ai_excluded bool`.
Trigger prevents cycles. **[audit]** Nesting is unlimited in practice: a 64-level safety cap only
protects recursive queries (the earlier 10-level cap contradicted the spec).
Index `(subject_id, parent_id, sort_order)`.

**syllabus_units [audit]** — `subject_id`, `title text(1..200)`, `sort_order`.

**syllabus_topics [audit]** — `unit_id → syllabus_units`, `subject_id`, `title text(1..300)`,
`status` (not_started|learning|revised), `last_studied_at`, `sort_order`. Index `(user_id, subject_id)`.

**topic_links [audit]** — `topic_id`, exactly one of `note_id`, `document_id`, `deck_id`, `quiz_id`
+ `CHECK (num_nonnulls(...) = 1)` (same pattern as bookmarks).

**notes** — `subject_id`, `folder_id NULL`, `title text(0..200)`,
`note_type` (rich_text|notebook), `content jsonb` (editor document JSON, rich_text only),
`plain_text text` (for search/AI), `word_count int`, `page_count smallint` (notebook),
`content_version int` (conflict detection), `is_favorite`, `is_archived`, `is_locked`
(requires app PIN to open), `last_opened_at`. Index `(user_id, folder_id)`, GIN on
`to_tsvector('simple', title || plain_text)`.

**note_pages** (handwritten notebook pages) — `note_id → notes`, `page_index smallint`,
`template` (blank|lined|grid|dotted|cornell), `background_color`, `width`, `height`,
`ink_storage_path text` (compressed stroke file in Storage), `ink_checksum text`,
`ink_version int`, `thumbnail_path`. Unique `(note_id, page_index)` deferrable.

**note_attachments** — `note_id`, `kind` (image|audio|drawing), `storage_path`, `mime_type`,
`size_bytes`, `width`, `height`, `duration_ms`.

**documents** — `subject_id NULL`, `folder_id NULL`, `name text(1..255)`,
`kind` (pdf|word|powerpoint|excel|text|image|audio|other), `mime_type`, `extension`,
`size_bytes bigint`, `sha256 text`, `page_count int`, `duration_ms int` (audio),
`storage_path text`, `thumbnail_path`, `pdf_rendition_path` (Office preview on Android),
`file_status` (pending_upload|available|failed), `source`
(import|scan|conversion|recording|ai_export), `source_document_id → documents NULL`,
`is_favorite`, `is_archived`, `is_locked`, `last_opened_at`, `last_opened_page int`.
Indexes `(user_id, folder_id)`, `(user_id, last_opened_at desc)`, `(user_id, kind)`,
`(user_id, sha256)` (duplicate detection).
**[audit]** `has_text_layer bool` (searchable scan, SCAN-08), `phash text` (R2, near-duplicates).

**document_texts** — `document_id PK → documents`, `user_id`, `text text` (capped 2 MB),
`language`, `source` (pdf_text|ocr_device|ocr_ai), `extracted_at`. GIN tsvector index.
Synced (lazily, after metadata) so offline search covers document contents.

**document_chunks** *(server-only, RAG)* — `id`, `user_id`, `document_id`, `chunk_index`,
`page_from`, `page_to`, `content text`, `embedding vector(1024)`, `token_count`.
HNSW index on `embedding` (cosine); index `(user_id, document_id)`.

**document_conversion_history** — `operation` (doc_to_pdf|docx_to_pdf|ppt_to_pdf|pptx_to_pdf|
xls_to_pdf|xlsx_to_pdf|pdf_to_images|images_to_pdf|pdf_to_docx|pdf_to_pptx|pdf_to_txt|merge|
split|compress|rotate|reorder|delete_pages|extract_pages), `engine` (device|server),
`input_document_ids uuid[]`, `output_document_ids uuid[]`, `options jsonb`,
`status` (queued|uploading|processing|succeeded|failed|cancelled), `progress smallint`,
`error_code`, `error_message`, `bytes_in`, `bytes_out`, `started_at`, `completed_at`.
Index `(user_id, created_at desc)`, `(status)` partial where status in (queued, processing).

### Focus & goals
**study_goals** — `goal_type` (daily_minutes|weekly_minutes|subject_weekly_minutes|daily_sessions),
`subject_id NULL`, `target_value int`, `active_from date`, `active_to date NULL`.
History is kept so past days are judged against the goal that applied then.

**study_sessions** — `subject_id NULL`, `task_id → tasks NULL`, `mode`
(pomodoro|short_focus|long_focus|custom|stopwatch|countdown), `planned_focus_seconds int`,
`actual_focus_seconds int`, `break_seconds int`, `pomodoros_completed smallint`,
`started_at`, `ended_at`, `status` (in_progress|completed|ended_early|abandoned),
`strict_mode bool`, `blocking_enabled bool`, `blocking_method` (none|android_overlay|ios_shield),
`interruptions_count smallint`, `focus_rating smallint 1..5`, `note text`, `device_id`,
**[audit]** `topic_id → syllabus_topics NULL`.
Indexes `(user_id, started_at desc)`, `(user_id, subject_id, started_at)`.

**session_segments** — `session_id`, `kind` (focus|short_break|long_break|pause),
`started_at`, `ended_at`, `duration_seconds`. Used for accurate totals and "most productive hours".

**distraction_events** (distraction journal) — `session_id NULL`, `occurred_at`,
`kind` (left_app|blocked_app_opened|manual_pause|emergency_exit|phone_call|notification|other),
`app_identifier text NULL` (Android package; always NULL on iOS — Apple hides app identity),
`duration_seconds`, `reason text`, `mood smallint NULL`.

### Planner
**tasks** — `subject_id NULL`, `title text(1..200)`, `description text`,
`task_type` (study|assignment|project|revision|exam_prep|other), `priority` (low|medium|high|urgent),
`status` (todo|in_progress|done|cancelled), `start_at`, `due_at`, `all_day bool`,
`estimated_minutes int`, `recurrence_rule text` (RFC 5545 RRULE), `recurrence_until`,
`exam_id → exams NULL`, `source` (manual|revision_suggestion|ai_plan), `completed_at`, `sort_order`,
**[audit]** `parent_task_id → tasks NULL` (subtasks, one level).
Indexes `(user_id, due_at)`, `(user_id, status, due_at)`.

**task_occurrences** — `task_id`, `occurrence_date date`, `status`, `completed_at`,
`override_start_at`, `override_due_at`. Unique `(task_id, occurrence_date)`.
(Recurring tasks are expanded on the fly; a row exists only when an occurrence differs.)

**task_links [audit]** (attachments) — `task_id`, exactly one of `note_id`, `document_id`
+ `CHECK (num_nonnulls(...) = 1)`.

**exams** — `subject_id NULL`, `title`, `exam_type` (internal|midterm|final|practical|viva|quiz|other),
`starts_at`, `duration_minutes`, `location`, `syllabus text`, `max_marks numeric`,
`marks_obtained numeric NULL`, `prep_status` (not_started|in_progress|ready).
Index `(user_id, starts_at)`.

### Revision
**flashcard_decks** — `subject_id NULL`, `name`, `description`, `color`,
`source` (manual|ai), `source_document_id NULL`, `new_cards_per_day smallint default 20`,
`is_archived`.

**flashcards** — `deck_id`, `front text`, `back text`, `explanation text`,
`front_image_path`, `back_image_path`, `is_difficult bool`, `tags text[]`,
FSRS state: `state` (new|learning|review|relearning), `due_at`, `stability real`,
`difficulty real`, `reps int`, `lapses int`, `last_reviewed_at`, `correct_count`, `incorrect_count`.
Index `(user_id, deck_id, due_at)`.

**flashcard_reviews** (append-only log) — `card_id`, `reviewed_at`, `rating` (again|hard|good|easy),
`elapsed_days real`, `scheduled_days real`, `duration_ms int`, `state_before`.

**quizzes** (MCQs & practice tests) — `subject_id NULL`, `source_document_id NULL`,
`title`, `quiz_type` (mcq|practice_test|exam_questions), `questions jsonb`
(validated schema: question, options[], answer_index, explanation, marks), `question_count`.

**quiz_attempts** — `quiz_id`, `started_at`, `completed_at`, `answers jsonb`, `score numeric`,
`max_score numeric`.

### AI
**ai_threads** — `subject_id NULL`, `document_ids uuid[]`, `note_ids uuid[]`, `title`, `last_message_at`.
**ai_messages** — `thread_id`, `role` (user|assistant), `content jsonb` (text + citations),
`model text`, `input_tokens int`, `output_tokens int`, `cached_tokens int`, `status`
(complete|error|refused).
**ai_usage_daily** *(server-written)* — PK `(user_id, day)`, `requests int`, `input_tokens bigint`,
`output_tokens bigint`, `cost_micro_usd bigint`. Enforces per-user daily quotas.

### Engagement
**reminders** — `kind` (study|break|deadline|exam|daily_goal|revision|streak|custom),
`title`, `body`, `entity_type` (task|exam|deck|subject|none), `entity_id uuid NULL`,
`fire_at timestamptz NULL`, `recurrence_rule text NULL`, `lead_minutes int`, `is_enabled bool`.
Each device schedules these locally.

**notifications** (in-app inbox) — `kind`, `title`, `body`, `deep_link text`,
`read_at`, `delivered_at`. Index `(user_id, created_at desc)`.

**bookmarks** — exactly one target: `document_id NULL`, `note_id NULL`, `note_page_id NULL`,
`flashcard_id NULL` + `CHECK (num_nonnulls(...) = 1)`; `page_number int NULL`, `label`, `color`,
`note text`. Real FKs instead of a polymorphic id, so integrity is enforced.

**study_journal** — `entry_date date`, `studied text`, `completed text`, `to_improve text`,
`mood smallint`, `energy smallint`, `linked_session_ids uuid[]`.
Unique `(user_id, entry_date)` where `deleted_at is null`.

**feedback_reports [audit]** *(insert-only, not synced)* — `category` (bug|idea|other), `message`,
`app_version`, `platform`, `os_version`, `log_path NULL` (only when the student attaches logs).

### R2 tables [audit] — created in their phase
- **annotations** — `document_id`, `page_index int`, `kind` (highlight|underline|strikeout|note|ink|shape),
  `rects jsonb` (PDF page coordinates), `color`, `selected_text`, `comment`, `ink_storage_path NULL`.
  Index `(document_id, page_index)`. Kept apart from the PDF, so the original file is never changed;
  "export annotated copy" writes a new document.
- **document_chapters** — `document_id`, `title`, `level smallint`, `start_page`, `end_page`,
  `source` (pdf_outline|heuristic|ai), `topic_id NULL`.
- **transcripts** — `document_id` (audio), `language`, `engine` (cloud|ios_on_device),
  `status` (queued|processing|succeeded|failed), `text`, `segments_path` (word timings JSON in Storage),
  `duration_ms`, `cost_micro_usd`. Transcript text feeds search.
- **media_marks** — exactly one of `document_id` (audio) or `link_id`; `position_ms`, `label`, `note_id NULL`.
- **links** — `subject_id NULL`, `folder_id NULL`, `kind` (youtube|web), `url`, `title`, `site_name`,
  `thumbnail_path`, `duration_sec`, `article_path NULL` (offline reader copy), `excerpt`,
  `reading_progress real`, `is_favorite`, `is_archived`, `last_opened_at`. Unique `(user_id, url)` while not deleted.
- **tags** — `name text(1..40)`, `color`; unique `(user_id, lower(name))`.
  **item_tags** — `tag_id`, exactly one of `note_id`, `document_id`, `link_id`, `task_id`, `deck_id`.
- **note_versions** *(server-only, fetched on demand)* — `note_id`, `content_version`, `content jsonb`,
  `device_id`, `created_at`. Kept 30 days, at most 50 per note.
- **timetable_slots** — `semester_id`, `subject_id`, `weekday smallint 1..7`, `start_time time`,
  `end_time time`, `kind` (lecture|lab|tutorial|other), `room`, `teacher`, `valid_from date`, `valid_to date`.
- **assessments** — `subject_id`, `semester_id`, `title`, `kind` (internal|assignment|lab|midterm|final|other),
  `max_marks`, `marks NULL`, `weight numeric`, `assessed_on date`, `exam_id NULL`. SGPA/CGPA are computed
  from these, `subjects.credits` and `user_preferences.grading_scale`.
- **exam_topics** — `exam_id`, `topic_id`; feeds the exam-readiness score.
- **challenges** — `title`, `metric` (focus_minutes|sessions|cards_reviewed|tasks_done), `target int`,
  `period` (day|week), `starts_on`, `ends_on`, `subject_id NULL`, `status` (active|completed|abandoned).
  Progress is always computed from real records.
- **achievements** — `code text`, `unlocked_at`, `progress jsonb`; unique `(user_id, code)`.
  Definitions live in app code.
- New columns: `flashcards.card_type` (basic|reverse|cloze|image_occlusion — the last in R3),
  `flashcards.cloze_index smallint`, `quizzes.time_limit_sec int`.

### R3 tables [audit]
- **vault_items** — payloads encrypted on the device (`ciphertext_path`, `nonce`, `key_version`);
  the server cannot read them.
- **focus_schedules** — weekly blocks for scheduled blocking (R-6).

## 4. Storage buckets (all private)

| Bucket | Path pattern | Limits |
|---|---|---|
| `avatars` | `{uid}/avatar.jpg` | 5 MB, image/* |
| `user-files` | `{uid}/documents/{docId}/{name}` · `{uid}/notes/{noteId}/…` · `{uid}/ink/{pageId}.sfink` · `{uid}/thumbs/{id}.webp` | 50 MB per file on the Free plan; MIME allow-list |
| `conversions` | `{uid}/{jobId}/in|out/…` | temporary; purged after 24 h |
| `exports` | `{uid}/{exportId}.zip` | temporary; purged after 7 days |
| `feedback` **[audit]** | `{uid}/{reportId}.log` | insert-only; 5 MB; purged after 90 days |

**[audit]** In R2, `user-files` also holds `{uid}/annotations/{id}.ink`,
`{uid}/links/{linkId}/article.html` and `{uid}/transcripts/{id}.json`.

Storage policy: `bucket_id = '<b>' and (storage.foldername(name))[1] = (select auth.uid())::text`.

## 5. Server functions & jobs

- `sync_push(changes jsonb)`, `sync_pull(cursor bigint, max int)` — `security invoker`.
- `get_storage_usage()` — sums `documents.size_bytes` + ink/attachments per user.
- `check_rate_limit(key text, max int, window interval)` — used by Edge Functions.
- `pg_cron` nightly → `purge-recycle-bin` Edge Function (hard-deletes rows past retention and
  their Storage objects; advances `sync_state.purge_horizon`), and cleanup of temp buckets.
- Trigger `on auth.users insert` → create `profiles`, `user_preferences`, `sync_state`.
- **[audit]** `delete-account` also revokes Sign in with Apple tokens. The public deletion web page
  signs the user in (email code) and calls the same function.
- **[audit]** `revoke-device` — ends one device's auth session (`user_devices.auth_session_id`).
- **[audit]** `get_storage_usage()` returns totals per subject and per type (DATA-03).
- **[audit, R2]** `transcribe` + `transcription-callback`; `fetch-link` (oEmbed metadata + reader
  extraction, guarded against internal addresses); `embed-content` (Ask my notes).

## 6. Testing the schema

pgTAP tests in `supabase/tests/` prove that user A can never read or write user B's rows
in every table and bucket, that the sync counter is monotonic under concurrent writes,
and that conflict rules in `sync_push` behave as specified.
**[audit]** Every new table gets the same isolation tests. Tests also prove that `app_config` is
read-only for clients and `feedback_reports` is insert-only, and they run the folder trigger
against very deep and cyclic trees.
