# Development guide

## Architecture

```
Browser (React client components)
  ├─ supabase-js under row-level security ── Supabase Postgres / Storage / Auth / Realtime
  ├─ TanStack Query cache (query keys in src/lib/query-keys.ts)
  ├─ Dexie (IndexedDB) for offline notes, cleared on sign-out
  └─ Service worker (public/sw.js): app shell and static assets only
Next.js server (Node)
  ├─ src/proxy.ts: refreshes the Supabase session and protects routes
  ├─ src/app/auth/*: OAuth and email-link callbacks
  └─ src/app/api/*: AI, file conversion and export (secret keys live here only)
```

- **Pages are static shells.** Data is fetched on the client under row-level security, so pages
  can be prerendered and cached by the CDN without ever containing user data.
- **API routes** accept the cookie session or an `Authorization: Bearer <access token>` header
  (`authenticateRequest` in `src/lib/supabase/server.ts`), so the future native apps can use them.
- **Module switches** live in `src/config/features.ts`. A module appears in navigation, quick
  actions, search and the landing page only when it is complete.

### Next.js 16 notes

This project uses a Next.js version with breaking changes compared with older guides. The bundled
docs are in `node_modules/next/dist/docs/`. Key points:

- `cacheComponents` is on: reading cookies or headers outside a `<Suspense>` boundary fails the build.
- `useSearchParams` always needs a `<Suspense>` boundary; `useParams`/`usePathname` need one on
  routes with dynamic segments. The `(dashboard)` layout wraps the app shell in one, and pages that
  read URL state add their own.
- Middleware is now `src/proxy.ts` (`export function proxy`).
- Error boundaries receive `{ error, retry }`.

## Folder structure

```
src/
  app/            routes: (auth), (dashboard), (legal), auth/*, api/*
  components/     ui (shadcn), layout (shell, sidebar, navigation), common, brand, pwa
  config/         site, features, navigation, quick actions, subject colours and icons
  features/       one folder per module (auth, dashboard, subjects, settings, focus, …)
  hooks/          shared hooks (profile, clock, theme, …)
  lib/            supabase clients and errors, domain logic, offline storage, utilities
  services/       data access functions used by the hooks
  types/          generated database types
supabase/
  migrations/     SQL migrations (source of truth for the schema)
  tests/          row-level security tests
public/           service worker, icons
docs/             earlier planning documents (reference for the native apps)
```

## Database

The schema is in `supabase/migrations`, applied in order:

| File | Contents |
|---|---|
| `20261225101432_core_schema.sql` | Profiles, preferences, subject groups, subjects, folders, documents, notes, pages, versions, recycle-bin batches, storage buckets and policies, storage quota |
| `20261225101537_study_schema.sql` | Study sessions, goals, tasks, exams, flashcards, practice tests, AI conversations, notifications, push subscriptions, achievements, challenges, bookmarks, conversion history, rate limits |
| `20261225104958_workspace_functions.sql` | Move to recycle bin, storage usage, upload checks, note page ordering |
| `20261225114527_search_stats_reminders.sql` | Global search, study statistics, reminders job (pg_cron), realtime |
| `20261225115637_workspace_summaries.sql` | Per-subject summaries, manual ordering |
| `20261225165852_focus_functions.sql` | Focus timer start, pause, resume, finish and interruptions, all timed by the database clock |
| `20261225171125_trash_restore_account.sql` | Restore and purge from the recycle bin, account deletion, rate limiting, foreign-key indexes |
| `20261226063148_notes_sync.sql` | Versioned note saves, conflict versions, restore |
| `20261226064119_note_page_cornell.sql` | Cornell paper for notebook pages |
| `20261226072828_documents_integrity.sql` | Real file size and type from storage, locked file fields, nightly orphan-file clean-up |
| `20261226085638_planner_reminders.sql` | Task reminder offsets and task source |
| `20261231100201_revision_flashcards_tests.sql` | Flashcard review scheduling (`review_flashcard`, by the database clock), deck summaries, `source_message_id` on decks and practice tests with a one-save-per-AI-answer index |
| `20261231165536_achievements_challenges_search.sql` | `refresh_achievements` and `refresh_daily_challenges` (computed from the user's own rows; users can only read these tables); journal entries and practice tests in `search_workspace` |
| `20261231165626_daily_challenges_pool_fix.sql` | Fix for the daily challenge pool |
| `20261231173124_flashcard_images.sql` | Flashcard picture paths kept inside `<user>/flashcards/<deck>/`; files queued for removal when a card is deleted |
| `20261231175925_restore_backup_rows.sql` | `restore_backup_rows(table, rows, source_user)` for restoring a data export (security invoker, adds only what is missing) |
| `20261231180204_restore_backup_rows_retry.sql` | Restore: `ON CONFLICT (id)`, name clashes become "(restored)", missing optional parents are cleared |
| `20261231183154_restore_notebook_pictures.sql` | Restore: notebook pictures kept only if their files are still in the account's storage |

The Analytics page reads `study_analytics(p_from, p_to)` and the dashboard reads `study_stats(p_days)`
(both in `search_stats_reminders`); they return only the caller's own sessions, grouped in the
profile's time zone.

Spaced repetition: `review_flashcard(card, rating)` is the only way a card's schedule changes;
`src/lib/domain/srs.ts` repeats the same rules so the study screen can show each button's next
interval. Change both together (`srs.test.ts` covers the TypeScript side).

File names match the versions recorded in the Supabase project.

Conventions: UUID keys, `user_id` on every row with `auth.uid()` as default, composite foreign keys
so children can't point at another user's rows, `updated_at` triggers, indexes for every foreign key
and common filter, and row-level security on every table. Functions run as the caller (security
invoker) unless they genuinely need elevated rights. Of those, only `consume_rate_limit`,
`delete_my_account`, `refresh_achievements` and `refresh_daily_challenges` are callable by signed-in
users, on purpose: each acts only on `auth.uid()`.

Regenerate types after a schema change (Supabase CLI or the Supabase MCP `generate_typescript_types`)
into `src/types/database.ts`.

## Configuration

Copy `.env.example` to `.env.local`. Required:

| Variable | Where it comes from |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project settings → API |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase project settings → API keys (publishable key) |
| `NEXT_PUBLIC_SITE_URL` | `http://localhost:3000` locally; the production URL on Vercel |

Optional, per module (the app shows the module as unavailable until it is configured):

| Variable | Used by |
|---|---|
| `OPENAI_API_KEY` or `GOOGLE_GENERATIVE_AI_API_KEY` (or `AI_GATEWAY_API_KEY`), `AI_PROVIDER`, `AI_MODEL` | AI assistant, summaries, quizzes, flashcard generation |
| (no extra variable) | Handwriting to text in notebooks (`POST /api/handwriting`) uses the main AI model (`AI_MODEL` or the provider default), which must accept images. Without a key the notebook uses the on-device reader |
| `AI_TRANSCRIPTION_MODEL` (optional) | Transcribing lecture recordings, with the same provider and key as above. Defaults: `gpt-4o-mini-transcribe` (OpenAI), `gemini-3.5-transcribe` (Gemini), `openai/gpt-4o-mini-transcribe` (AI Gateway) |
| `GOTENBERG_URL` (+ `GOTENBERG_BASIC_AUTH`) or `CLOUDCONVERT_API_KEY` | Word/PowerPoint/Excel ↔ PDF conversion |

### Supabase dashboard settings (one-time)

1. **Authentication → URL configuration**: Site URL = the production URL. Redirect URLs:
   `http://localhost:3000/**` and `https://<production-domain>/**`.
2. **Authentication → Emails → SMTP**: configure a custom SMTP provider. Supabase's built-in
   sender only delivers to members of the Supabase organisation and is heavily rate-limited.
3. **Email templates** (so links work when opened on another device), use the token-hash form, for
   example for "Confirm signup":
   `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email&next=/dashboard`
   and for "Reset password": `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=recovery`.
4. **Google sign-in** (optional): create an OAuth client in Google Cloud, add
   `https://<project-ref>.supabase.co/auth/v1/callback` as an authorised redirect URI, then enable the
   Google provider in Supabase with the client ID and secret. The Google button turns on by itself.

### On-device text recognition (OCR)

`npm run dev` and `npm run build` first run `scripts/copy-ocr-assets.mjs`, which copies the
Tesseract worker, engine and English language data from `node_modules` into `public/ocr/`
(git-ignored), so OCR runs from Pulsera's own origin with nothing uploaded. No key is needed.

## Testing

- `npm test`: unit tests next to the code (`*.test.ts`).
- `supabase/tests/*.sql`: row-level security tests that switch roles inside a transaction and
  roll back.
- `npm run test:e2e`: Playwright, using the installed Microsoft Edge or Chrome.
- Before each release: `npm run typecheck && npm run lint && npm test && npm run build`.

## Deployment (Vercel)

1. Push the repository to GitHub and import it in Vercel (framework: Next.js; region `bom1` is set in
   `vercel.json`).
2. Add the environment variables above for Production (and Preview if wanted).
3. Add the production domain to the Supabase redirect URLs and set it as the Site URL.
4. Deploy, then check sign-up, sign-in, the dashboard and each enabled module on the live URL.

**Current deployment:** Vercel project `pulsera` (team sivapradeesh's projects), linked to the GitHub
repository, production branch `main`. Every push to `main` deploys to production; other branches and
pull requests get preview deployments (behind Vercel login). Production URL:
https://pulsera-study.vercel.app (`NEXT_PUBLIC_SITE_URL` is set to it for production; the auto-assigned
`pulsera-sigma.vercel.app` also works). The subdomain `pulsera.vercel.app` belongs to another Vercel
account, so it cannot be used; a custom domain can be added later.
