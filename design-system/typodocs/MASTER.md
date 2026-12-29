# TypoDocs Desktop — UI/UX Pro Max Design Baseline

> Guidance only. This document does not authorize redesigns, feature removal, theme changes, or production releases.

## Product and stack

TypoDocs Desktop is a productivity-focused Notes & Writing App built with Tauri 2, React, TypeScript, Rust, and SQLite. The UI/UX Pro Max source category that best matches the product is **Notes & Writing App**.

Upstream source inspected 2026-12-29:
- https://github.com/nextlevelbuilder/ui-ux-pro-max-skill
- Source commit: c5bf3c9af7498dd38ffc0cf74b3c244208d42ea6
- Product recommendation: Minimalism & Swiss Style + Flat Design
- Pattern: Minimal & Direct
- Primary UX priorities: writing clarity, speed, keyboard shortcuts, typography-first editing, and distraction-free operation.

## Visual direction

Apply the product-category recommendation as a quality filter, not as permission to replace the existing approved TypoDocs desktop visual identity.

- Keep the editor canvas visually dominant.
- Keep chrome (title bar, toolbar, sidebar, tabs, outline, status bar) structured and subordinate to document content.
- Prefer restrained surfaces, consistent borders, whitespace, and clear hierarchy over decorative effects.
- Keep the existing approved glass UI, theme system, spacing, typography, and icon language unless the user explicitly requests a change.
- Do not introduce a second visual language or random per-component colors.
- Use the existing Lucide icon system; do not use emoji as interface icons.
- Keep Markdown and rich-text modes visually consistent while preserving their distinct editing behavior.

## Interaction and accessibility

- Preserve all current editor workflows, keyboard shortcuts, file operations, autosave, recovery, tabs, search, command palette, and settings.
- All operable controls must work with keyboard and pointer input.
- Provide visible focus states and accessible names for icon-only controls.
- Maintain predictable Escape/back behavior for dialogs and popovers.
- Keep touch/pointer targets comfortably operable; do not make essential actions hover-only.
- Show clear loading, success, error, disabled, and destructive states.
- Place validation and recovery guidance next to the affected action or field.
- Respect `prefers-reduced-motion`; animations must remain interruptible and must not block input.
- Avoid truncating document titles, filenames, labels, or user-authored text without an accessible full-value path.

## Writing and document ergonomics

- Prioritize readable line length, line height, and editor typography.
- Preserve user-selected fonts and ensure font controls actually apply to the editor content.
- Make focus mode genuinely reduce visual competition without hiding essential recovery or save status.
- Keep editor scrolling stable when toolbars, sidebars, dialogs, or panels open and close.
- Avoid unnecessary animation, blur, and shadows around the writing surface.
- Keep empty states helpful and actionable; never use decorative content as a substitute for guidance.

## Performance and reliability

- Keep editor typing and cursor interactions responsive.
- Avoid expensive React re-renders on keystroke paths; use measured optimizations rather than blanket memoization.
- Keep expensive panels and dialogs lazy-loaded where appropriate.
- Avoid layout-shifting transitions; prefer transform and opacity.
- Preserve local-first document handling and existing data-safety guarantees.
- Do not add dependencies for cosmetic improvements without a clear benefit.

## Review checklist

For every UI change:
1. Inspect the current component and related stores/hooks before editing.
2. Preserve existing behavior and state ownership.
3. Verify both light and dark themes.
4. Test keyboard navigation, focus visibility, dialogs, Escape behavior, and shortcuts.
5. Verify the editor remains responsive during typing and large-document operations.
6. Check text wrapping, long filenames, narrow window sizes, and display scaling.
7. Respect reduced-motion settings.
8. Run TypeScript, lint, i18n checks, tests, and production build as applicable.
9. Inspect the rendered desktop app; source review alone is not visual verification.

## Change-control

- Do not redesign unrelated components.
- Do not remove approved functionality or alter editor logic as part of a visual task.
- Do not change package versions or release metadata for a design-only task.
- Do not publish a release or deploy anything without explicit approval.
- Record page/component-specific exceptions in `design-system/typodocs/pages/` and keep them consistent with this baseline.
