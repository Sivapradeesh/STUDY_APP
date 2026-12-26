> **Note (Dec 2026):** these documents were written for the earlier Flutter plan, before the app was
> named **Pulsera** and before the decision to build the web app (PWA) first. They remain the reference
> for the later native Android and iOS apps, which will reuse the same Supabase backend. For the web app
> that is being built now, see the root [README](../README.md), [FEATURES](../FEATURES.md) and
> [PROJECT_PROGRESS](../PROJECT_PROGRESS.md).

# STUDYFLOW — Planning Documents

*Your Study Space. Your Progress. Your Future.* (working name — final app name pending)

**Start with [11 — Master requirements](11_master_requirements.md)**: it is the single list of what
the app must do. The other documents explain how.

| # | Document | Covers |
|---|---|---|
| 01 | [Architecture & tech stack](01_architecture.md) | System architecture, final stack, sync design, security |
| 02 | [Navigation](02_navigation.md) | Application navigation structure |
| 03 | [Folder structure](03_folder_structure.md) | Complete folder structure |
| 04 | [Database schema](04_database_schema.md) | Tables, RLS, storage buckets, server functions |
| 05 | [Features](05_features.md) | Acceptance criteria ("Done when") per feature |
| 06 | [Platform limitations](06_platform_limitations.md) | Android vs iOS technical limits |
| 07 | [Dependencies](07_dependencies.md) | External services, packages, permissions, costs |
| 08 | [Roadmap](08_roadmap.md) | Modules, dependencies, phases, spikes, testing plan |
| 09 | [Feature audit](09_feature_audit.md) | Original checklist + missing features |
| 10 | [Feasibility](10_feasibility.md) | 20 advanced features, recommended features, app-blocking limits |
| 11 | [Master requirements](11_master_requirements.md) | All requirements with IDs and release, postponed list, open decisions |
| — | [Progress log](PROGRESS.md) | Status, decision log, environment snapshot |

## Open decisions

The full list with recommendations is in [doc 11 §10](11_master_requirements.md#10-open-decisions-for-the-owner).

**Needed before Phase 1:** app name, Android application ID and iOS bundle ID (owner will provide).

**Needed before Phase 2:** target age group · iOS build path and Apple Developer membership ·
domain for the privacy/support/deletion pages.

**Later:** sync approach (Phase 3) · conversion host (Phase 10) · AI models and quotas, free vs
freemium (Phase 13) · Supabase plan at launch (Phase 17) · speech-to-text provider and UI
languages (R2).
