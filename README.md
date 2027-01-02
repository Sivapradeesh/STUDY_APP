# Pulsera

**Keep your study rhythm.** Pulsera is a student productivity workspace: subjects and folders,
notes (typed and handwritten), documents, a PDF toolkit and scanner with text recognition, a focus
timer, a planner, analytics with PDF reports, flashcards with spaced repetition, practice tests, a
study journal, bookmarks, lecture recordings, achievements and AI study help, in one private place,
with an optional device lock (fingerprint, face or PIN). It is being built as an installable web app (PWA) first; native Android and iOS apps will
follow on the same backend.

What works today, and what is still being built, is tracked honestly in
[PROJECT_PROGRESS.md](PROJECT_PROGRESS.md) and [FEATURES.md](FEATURES.md). Modules that aren't
finished are hidden from the app (see `src/config/features.ts`), so there are no dead buttons.

Live: https://pulsera-study.vercel.app

## Stack

| Layer | Choice |
|---|---|
| Framework | Next.js 16 (App Router, Turbopack, Cache Components), React 19, TypeScript |
| UI | Tailwind CSS 4, shadcn/ui (Radix), Lucide icons, Motion |
| Data | Supabase: Postgres with row-level security, Auth, private Storage, pg_cron |
| Client state | TanStack Query, Zustand, React Hook Form + Zod |
| Charts | Recharts |
| Offline | Service worker (`public/sw.js`), IndexedDB via Dexie |
| AI (server only) | Vercel AI SDK with OpenAI or Google Gemini |
| Tests | Vitest (unit), SQL tests for row-level security, Playwright (end to end) |

## Quick start

Requirements: Node.js 22 or later, npm.

```bash
npm install
cp .env.example .env.local   # then fill in the values
npm run dev                  # http://localhost:3000
```

Useful scripts:

| Script | What it does |
|---|---|
| `npm run dev` | Development server |
| `npm run build` | Production build |
| `npm run typecheck` | Generates route types, then runs the TypeScript compiler |
| `npm run lint` | ESLint (including the React Compiler rules) |
| `npm test` | Unit tests (Vitest) |
| `npm run test:e2e` | End-to-end tests (Playwright) |

See [DEVELOPMENT.md](DEVELOPMENT.md) for the architecture, database, configuration and deployment.

## Privacy and security in one paragraph

Every table has row-level security, so a signed-in user can only ever read or change their own
rows. Files live in private storage buckets and are opened through short-lived signed links. Secret
keys (AI providers, conversion services) are used only on the server. Signing out clears the
offline copies kept on the device. AI features send only the content the user chooses, never their
profile details.
