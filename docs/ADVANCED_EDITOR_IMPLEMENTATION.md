# TypoDocs Advanced Editor — Implementation Specification

**Version:** 1.0  
**Baseline:** `fab2f66a4b5211bb35bdfea2f075ea3a72fb57ec`  
**Target branch:** `feature/typodocs-full-audit-profile`  
**Status:** Approved; implementation in progress  
**Scope:** All seven phases; DOCX import/export; offline-first; no AI writing APIs; comments and Track Changes deferred.

## Product decisions

- Preserve Tauri 2, React, TypeScript, TipTap 2/ProseMirror, Zustand, SQLite and the existing Supabase account/entitlement integration.
- Keep rich text, plain text, Markdown and code editing modes separate.
- Preserve existing toolbar and workspace features; do not duplicate them.
- Keep basic document editing, page layout, standard DOCX import/export and basic PDF export in Free.
- Reserve advanced productivity, professional workflows and higher usage limits for Pro.
- Do not make local documents inaccessible when a subscription expires.
- Do not merge to `master` or deploy until Windows runtime and interoperability tests pass.

## Existing functionality to preserve

Rich text formatting, font controls, headings, lists, tables, images/resizing, hyperlinks, RTL/Urdu, bookmarks, multiple tabs, split view, document outline, search/replace, version history, backups/recovery, document locks, Focus/Zen/Typewriter modes, Pro workspace tools and existing file formats.

## Target architecture

- Keep TipTap as the rich-text engine.
- Keep plain text and code editors independent.
- Separate document content from document configuration.
- Add typed document schema, migration, validation, pagination, import/export and file-service modules only where they do not duplicate existing code.
- Keep document persistence offline-first.
- Enforce Pro entitlements in action handlers, not only by hiding UI.
- Use safe, versioned migrations; never overwrite the source file on migration/conversion failure.

## Document schema

Existing LDP v1 files must remain readable. New page-layout metadata will be versioned and stored with the document. The exact v2 contract must be validated against all load/save paths before changing the format version.

## Seven phases and exit gates

### Phase 0 — Foundation and compatibility (P0)
Baseline regression coverage; schema contract; safe migration design; save/recovery/backup verification; mode separation; entitlement and lock regression tests.
**Exit:** existing LDP v1 fixtures open and save without data loss; migration is reversible/safe; existing tests pass.

### Phase 1 — Professional page layout (P0)
A4, Letter, Legal and custom page sizes; orientation; margins; real multipage pagination; page/section breaks; headers/footers; first-page variation; page numbering; Print/Web layout.
**Exit:** page layout persists through save/reopen and matches print/PDF output; RTL and tables/images paginate without lost or duplicated content.

### Phase 2 — Document structure (P0)
Automatic TOC; footnotes/endnotes; captions; cross-references; citations/bibliography; reusable paragraph styles; multi-column sections.
**Exit:** references remain linked and numbering/TOC update after edits and reopen.

### Phase 3 — Professional objects (P1)
Image crop/wrapping/positioning/alt text; shapes; text boxes; advanced table styling; equations.
**Exit:** objects remain editable and persist; unsupported imports warn rather than silently discard content.

### Phase 4 — Interoperability (P0)
DOCX import and export; high-fidelity PDF export; print preview; page-range export; metadata; explicit conversion warnings.
**Exit:** interoperability fixtures pass in Microsoft Word and LibreOffice; no false file extensions or silent content loss.

### Phase 5 — Productivity (P1)
Spellcheck panel; custom dictionary; selected-text/document statistics; reading time; writing goals; autocorrect; formatting symbols; ruler; accessibility checks.
**Exit:** local/offline functionality works and results match document content.

### Phase 6 — Review and collaboration (future)
Comments/replies, text anchors, Track Changes, accept/reject, author attribution, review-only mode and optional cloud collaboration.
**Exit:** separate architecture approval and conflict-resolution design. Not part of current implementation.

## Free / Pro policy

**Free:** core editing; basic tables/images; A4/Letter page layout; page/section breaks; basic headers/footers/page numbers; basic TOC/styles; standard DOCX import/export; basic PDF export; basic productivity.
**Pro:** premium templates; advanced citations/bibliography styles; advanced object controls; advanced PDF/export options; batch processing; advanced comparison/analytics/search; multiple workspaces; VIP themes.
Comments and Track Changes remain deferred; their entitlement policy will be decided before Phase 6.

Existing entitlement keys remain unchanged. Proposed future keys, only when needed and implemented: `document.advanced_layout`, `document.advanced_references`, `document.advanced_objects`, `export.advanced_pdf`, `document.advanced_templates`.

## Acceptance and release requirements

- Existing LDP v1 files open without data loss.
- Create/edit/save/close/reopen preserves content and page settings.
- Undo/Redo, split view, locks, backup/recovery and RTL remain correct.
- DOCX imports/exports open in Word and LibreOffice with supported formatting preserved.
- PDF dimensions, margins, fonts, tables and images are verified.
- Free/Pro checks are enforced at action execution.
- Expired subscriptions do not delete or lock local user documents.
- Windows Tauri runtime, installer, file dialogs, file associations and offline behavior are manually tested.
- TypeScript/Vite build and applicable automated tests pass.
- No critical data-loss, security or document-lock regressions remain.

## Delivery order

M0 Foundation → M1 Page layout → M2 Document structure → M3 Visual objects → M4 DOCX/PDF → M5 Productivity → M6 future review/collaboration.

Each milestone requires implementation, automated tests, Windows runtime tests, regression checks, documentation and a separate commit. Do not merge/deploy master before all release gates pass.

## Explicit exclusions

No AI writing assistant or paid AI API; no mandatory cloud storage; no real-time collaboration in current phases; no editor-engine replacement; no destructive cleanup or rewrite of existing app features.

## Current implementation status

- Specification committed to the feature branch.
- Phase 0 implementation and validation: pending.
- Phase 1–6: pending.
