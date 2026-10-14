/**
 * Print document assembly (doc.ts).
 *
 * Builds the self-contained HTML document that is handed to the OS print
 * dialog (execute.ts). It combines:
 *   - @page: real printer margins + oriented paper size (mm, exact),
 *   - the shared typography layer (render.ts),
 *   - the shared fixed-geometry page/sheet fragments (paginate.ts).
 *
 * Because the fragments are byte-for-byte the preview's, what you see is what
 * the PDF and the printer produce. Grayscale is applied as a CSS filter on the
 * whole document, so preview and paper cannot disagree.
 */
import { buildContentCss, normalizeMargins, resolveMargins } from "./render";
import { importedFontFaceCss } from "./fonts";
import { buildPageFragmentHtml, buildSheetFragmentHtml } from "./paginate";
import { mmToPx } from "./papers";
import type { PrintLayout } from "./paginate";
import type { PrintSettings } from "./types";

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function sheetCss(): string {
  return `
.lp-print-sheet {
  background: #ffffff;
  position: relative;
  page-break-after: always;
  break-after: page;
  overflow: hidden;
}
.lp-print-sheet:last-child { page-break-after: auto; break-after: auto; }
.lp-print-page-num { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
`;
}

/**
 * Builds the full self-contained print document.
 *
 * `physicalPages` is the final expanded page list AFTER copies and collation
 * have been applied (see expandCopies in store.ts). Paged output uses one
 * `.lp-print-sheet` per physical page; N-up output groups the physical pages
 * into sheets via buildSheetFragmentHtml.
 */
export function buildPrintDocument(
  layout: PrintLayout,
  settings: PrintSettings,
  physicalPages: number[],
): string {
  const margins = normalizeMargins(resolveMargins(settings));
  // The @page box IS the physical paper: its size is the full oriented page and
  // its margins are the user's real margins. That leaves a content box exactly
  // contentWidthPx × contentHeightPx, which each .lp-print-sheet fills — the same
  // geometry the preview produces with its padding, so preview == PDF == paper.
  const pageSize =
    `@page { size: ${layout.pageWidthPx}px ${layout.pageHeightPx}px;` +
    ` margin: ${mmToPx(margins.top)}px ${mmToPx(margins.right)}px ` +
    `${mmToPx(margins.bottom)}px ${mmToPx(margins.left)}px; }`;

  // N-up: group the physical page list into sheets of `pagesPerSheet` and emit
  // ONE physical sheet per group (not one per page — that would duplicate the
  // content of every group). Paged output emits one sheet per physical page.
  const fragments: string[] =
    settings.pagesPerSheet > 1
      ? Array.from(
          { length: Math.ceil(physicalPages.length / settings.pagesPerSheet) },
          (_, s) =>
            buildSheetFragmentHtml(
              layout,
              physicalPages.slice(s * settings.pagesPerSheet, (s + 1) * settings.pagesPerSheet),
            ),
        )
      : physicalPages.map((page) => buildPageFragmentHtml(layout, page, settings));

  // Imported families are runtime-registered in the app document, so they are
  // invisible to this self-contained document. Embed only the ones the document
  // actually references, from the user's own imported glyph data.
  const importedFaces = importedFontFaceCss(layout.bookHtml);

  const bodyClass = settings.colorMode === "grayscale" ? "lp-print-gray" : "";

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(layout.title || "Print")}</title>
<style>
html, body { margin: 0; padding: 0; }
.lp-print-gray { -webkit-filter: grayscale(1); filter: grayscale(1); }
${pageSize}
${sheetCss()}
${importedFaces}
${buildContentCss()}
</style>
</head>
<body class="${bodyClass}" dir="${layout.direction}">
${fragments.join("\n")}
</body>
</html>`;
}