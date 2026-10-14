/**
 * Urdu font metadata (src/lib/urduFont.ts).
 *
 * This module is the single source of truth for "which Urdu typeface is this,
 * and which real file backs it". It deliberately contains NO rendering logic
 * and NO DOM access — the editor applies what it reads from here, the picker
 * labels rows from it, and the print layer embeds the same stack.
 *
 * The mapping that matters, in order:
 *
 *   display name  ->  real font family (the name table string)
 *                  ->  the .ttf that provides it
 *                  ->  the @font-face that registers it (src/styles/fonts.css)
 *                  ->  the element it is finally applied to
 *
 * The family strings below are NOT labels: each one is the literal value of
 * the font's internal family name, and it must match the `font-family` in
 * `fonts.css` byte for byte. A mismatch makes the browser silently fall back
 * to a Naskh-shaped system font, which is the bug this file exists to make
 * impossible to reintroduce.
 */

/** A Nastaleeq family this app is allowed to ship. */
export interface BundledUrduFont {
  /** Name shown in the picker. Identical to `family` for bundled fonts. */
  displayName: string;
  /** The font's real internal family name. Must equal the @font-face value. */
  family: string;
  /** File under `src/assets/fonts/`. */
  file: string;
  /** Human-readable licence, mirrored in the file's own -LICENSE.txt. */
  license: string;
}

/**
 * Families with a real font file in this repository.
 *
 * Every entry was inspected for its name table and licence before being added;
 * see `src/assets/fonts/README.md` for provenance. Families whose licence does
 * not permit redistribution are deliberately absent and are handled as
 * importable-only in `useFontStore.ts`.
 */
export const BUNDLED_URDU_FONTS: readonly BundledUrduFont[] = [
  {
    displayName: "Noto Nastaliq Urdu",
    family: "Noto Nastaliq Urdu",
    file: "NotoNastaliqUrdu-Regular.ttf",
    license: "SIL Open Font License 1.1",
  },
] as const;

/** Real family names of the bundled fonts, for O(1) membership tests. */
export const BUNDLED_URDU_FAMILY_SET: ReadonlySet<string> = new Set(
  BUNDLED_URDU_FONTS.map((f) => f.family)
);

/**
 * The Nastaleeq fallback chain used for Urdu text that carries no explicit
 * font choice.
 *
 * Order matters: only genuinely bundled faces are listed, so a document that
 * was never touched still renders as true Nastaliq. The final `serif` keeps the
 * text readable if every Nastaliq face is blocked.
 */
export const URDU_FONT_STACK = '"Noto Nastaliq Urdu", serif';

/**
 * Arabic-script test, expressed as a Unicode script property.
 *
 * Urdu is written in the Arabic script — its distinctive letters (ٹ ڈ ڑ ں ہ ی ے ھ)
 * are all in that script — so `\p{Script=Arabic}` matches Urdu and Arabic
 * together, including the presentation forms. A hand-written range list would
 * have to be maintained by hand and tends to drift into ranges that swallow
 * combining marks, which is exactly the class of bug that makes a Nastaleq run
 * silently fall back.
 */
const ARABIC_SCRIPT = /\p{Script=Arabic}/u;

/**
 * Strong left-to-right scripts, for the bidi first-strong rule.
 *
 * Only strong (not neutral) characters may set the paragraph base direction, so
 * digits, punctuation and whitespace are deliberately excluded. Listing the
 * scripts rather than a code-point range keeps this free of the
 * `no-misleading-character-class` trap, where a range like U+0370-U+058F quietly
 * includes combining marks and would flip paragraphs at the wrong time.
 */
const STRONG_LTR =
  /[\p{Script=Latin}\p{Script=Greek}\p{Script=Cyrillic}\p{Script=Hebrew}\p{Script=Armenian}\p{Script=Georgian}\p{Script=Devanagari}\p{Script=Bengali}\p{Script=Gurmukhi}\p{Script=Gujarati}\p{Script=Oriya}\p{Script=Tamil}\p{Script=Telugu}\p{Script=Kannada}\p{Script=Malayalam}\p{Script=Sinhala}\p{Script=Thai}\p{Script=Lao}\p{Script=Tibetan}\p{Script=Myanmar}\p{Script=Khmer}\p{Script=Hangul}]/u;


/** True when `text` contains at least one Arabic-script character. */
export function hasArabicScript(text: string | null | undefined): boolean {
  return !!text && ARABIC_SCRIPT.test(text);
}

/**
 * The base direction a paragraph should render in, per the Unicode bidi
 * "first strong character" rule.
 *
 * This is the standard way to decide, and it is what makes a mixed
 * English + Urdu paragraph behave correctly: the base direction follows the
 * first strong character rather than the document default, so a paragraph
 * opening with an English word stays left-to-right and one opening with an
 * Urdu word becomes right-to-left.
 */
export function paragraphDirection(text: string | null | undefined): "ltr" | "rtl" {
  if (!text) return "ltr";
  for (const char of text) {
    if (ARABIC_SCRIPT.test(char)) return "rtl";
    if (STRONG_LTR.test(char)) return "ltr";
  }
  return "ltr";
}

/**
 * True when a paragraph should be laid out right-to-left.
 *
 * Equivalent to `paragraphDirection(...) === "rtl"`, kept as a named predicate
 * because the call sites read better as a question.
 */
export function isRtlParagraph(text: string | null | undefined): boolean {
  return paragraphDirection(text) === "rtl";
}
