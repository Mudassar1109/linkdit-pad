/**
 * Print font faces (src/lib/print/fonts.ts).
 *
 * The print/preview typography must render the SAME typeface the user chose in
 * the editor. The editor registers bundled faces through `styles/fonts.css` and
 * imported faces at runtime (a `FontFace` added to `document.fonts`), but the
 * print document is a self-contained same-origin iframe with an empty font set.
 * Any `font-family` a document references therefore has to be re-declared there
 * or the browser silently substitutes a fallback — the reported "selected Urdu
 * font is lost in preview/print" defect.
 *
 * This module is the single place that answers "given the families a document
 * actually references, which @font-face rules must the print document carry?".
 * It uses the app's existing font sources — bundled asset URLs and the exact
 * glyph data the user imported — and never hard-codes one family as the answer:
 * the families the document names are what get registered.
 */
import { useFontStore } from "@/store/useFontStore";
import { BUNDLED_URDU_FONTS } from "@/lib/urduFont";

/**
 * Bundled font file name -> hashed URL, resolved by Vite at build time. Using a
 * glob keeps this in lock-step with `BUNDLED_URDU_FONTS` (which names files, not
 * URLs) so adding a bundled face cannot leave the print document behind.
 */
const BUNDLED_FONT_URLS: Record<string, string> = (() => {
  const modules = import.meta.glob("../../assets/fonts/*.{ttf,otf}", {
    eager: true,
    query: "?url",
    import: "default",
  }) as Record<string, string>;
  const byFile: Record<string, string> = {};
  for (const [path, url] of Object.entries(modules)) {
    const file = path.split("/").pop();
    if (file) byFile[file] = url;
  }
  return byFile;
})();

/** CSS functional families: never backed by a file, so never registered. */
const GENERIC_FAMILIES = new Set([
  "serif",
  "sans-serif",
  "monospace",
  "cursive",
  "fantasy",
  "system-ui",
  "ui-serif",
  "ui-sans-serif",
  "ui-monospace",
  "ui-rounded",
  "inherit",
  "initial",
  "unset",
  "revert",
  "revert-layer",
]);

/** Quote a font family for safe use in CSS `font-family`/`src` position. */
export function quoteFontFamily(family: string): string {
  return `"${family.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
}

/**
 * @font-face rules for every bundled family, under its REAL family name (the
 * name the picker writes into the document), including Latin coverage so an
 * explicit selection behaves exactly as it does in the editor.
 */
export function bundledFontFaceCss(): string {
  const rules: string[] = [];
  for (const font of BUNDLED_URDU_FONTS) {
    const url = BUNDLED_FONT_URLS[font.file];
    if (!url) continue;
    rules.push(
      `@font-face{font-family:${quoteFontFamily(font.family)};` +
        `src:url("${url}") format("truetype");` +
        `font-weight:400;font-style:normal;font-display:block;}`,
    );
  }
  return rules.join("\n");
}

/**
 * Every non-generic family a document's HTML references through an inline
 * `font-family`. This is what makes registration demand-driven: only the faces
 * a document actually uses are embedded, so an unused 10 MB imported font never
 * bloats the print document.
 */
export function collectReferencedFamilies(
  html: string | null | undefined,
): Set<string> {
  const families = new Set<string>();
  if (!html || typeof DOMParser === "undefined") return families;
  let parsed: Document;
  try {
    parsed = new DOMParser().parseFromString(html, "text/html");
  } catch {
    return families;
  }
  for (const el of Array.from(parsed.querySelectorAll<HTMLElement>("[style]"))) {
    const value = el.style.fontFamily;
    if (!value) continue;
    for (const part of value.split(",")) {
      const name = part.trim().replace(/^["']|["']$/g, "").trim();
      if (name && !GENERIC_FAMILIES.has(name.toLowerCase())) families.add(name);
    }
  }
  return families;
}

/**
 * @font-face rules for the imported fonts a document references. The glyph data
 * is the data URI produced at import time from the user's own file — never a
 * system-installed copy that may be absent on another machine.
 */
export function importedFontFaceCss(
  html: string | null | undefined,
): string {
  const referenced = collectReferencedFamilies(html);
  if (referenced.size === 0) return "";
  const rules: string[] = [];
  for (const font of useFontStore.getState().importedFonts) {
    if (!referenced.has(font.family)) continue;
    const format = font.format === "opentype" ? "opentype" : "truetype";
    rules.push(
      `@font-face{font-family:${quoteFontFamily(font.family)};` +
        `src:url("${font.data}") format("${format}");` +
        `font-weight:400;font-style:normal;font-display:block;}`,
    );
  }
  return rules.join("\n");
}
