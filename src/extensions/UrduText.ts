import { Extension } from "@tiptap/core";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { hasArabicScript, isRtlParagraph, URDU_FONT_STACK } from "@/lib/urduFont";

const key = new PluginKey<DecorationSet>("urduText");

/**
 * Nastaleeq needs far more leading than a Latin face: the script stacks
 * diacritics and drops the baseline across several ems, so a normal 1.7
 * line-height visually collides neighbouring lines. This is only applied to
 * runs that actually contain Urdu, so Latin paragraphs keep the user's chosen
 * line-height untouched.
 */
const URDU_LINE_HEIGHT = "2.4";

/** Text nodes we should not touch: code, and anything inside a table cell we skip. */
function isSkipped(node: { type: { name: string } }): boolean {
  return node.type.name === "codeBlock" || node.type.name === "code";
}

function build(doc: Parameters<typeof DecorationSet.create>[0]): DecorationSet {
  const decorations: Decoration[] = [];

  doc.descendants((node, pos) => {
    if (!node.isText || !node.text) return;
    if (isSkipped(node)) return;

    const marks = node.marks ?? [];
    // An explicit user choice always wins for the *typeface*. We still add the
    // Nastaleq leading, because the user picking a Nastaleeq family is a request
    // for Nastaleq metrics, and at the Latin 1.7 line-height those glyphs
    // collide. Only the family name is withheld.
    const hasExplicitFont = marks.some(
      (m) => m.type.name === "textStyle" && !!m.attrs?.fontFamily
    );
    if (!hasArabicScript(node.text)) return;

    decorations.push(
      Decoration.inline(pos, pos + node.nodeSize, {
        class: "urdu-run",
        style: hasExplicitFont
          ? `line-height: ${URDU_LINE_HEIGHT};`
          : `font-family: ${URDU_FONT_STACK}; line-height: ${URDU_LINE_HEIGHT};`,
      })
    );
  });

  // Paragraph-level direction. Setting `dir` on the block (not on the whole
  // document) is what makes alignment, caret motion and the Unicode bidi
  // algorithm behave for that paragraph only, leaving the rest of the app
  // left-to-right.
  doc.descendants((node, pos) => {
    if (!node.isTextblock) return;
    if (node.type.name === "codeBlock") return;
    const text = node.textContent;
    if (!text || !hasArabicScript(text)) return;

    if (isRtlParagraph(text)) {
      decorations.push(Decoration.node(pos, pos + node.nodeSize, { dir: "rtl" }));
    }
  });

  return DecorationSet.create(doc, decorations);
}

/**
 * Applies real Nastaleeq typography to Urdu text inside the rich editor.
 *
 * Why this exists: the editor root carries a single inline `font-family` (the
 * user's Latin editor font), and a Nastaleq face cannot be reached by changing
 * that container alone — the Urdu run has to be styled where the text actually
 * is. Tiptap's `FontFamily` mark only helps once the user picks a font, so on a
 * fresh document typed Urdu would otherwise render in whatever the WebView
 * picks for the Latin family, which is a Naskh-shaped fallback.
 *
 * Behaviour:
 *  - runs containing Arabic script get the bundled Nastaleeq stack, unless the
 *    run already has an explicit `fontFamily` (the user's choice wins);
 *  - paragraphs whose first strong character is Urdu get `dir="rtl"`;
 *  - everything else, including all-Latin paragraphs, is left exactly as-is.
 */
export const UrduText = Extension.create({
  name: "urduText",

  addProseMirrorPlugins() {
    return [
      new Plugin<DecorationSet>({
        key,
        state: {
          init: (_config, state) => build(state.doc),
          apply(tr, value, _oldState, newState) {
            return tr.docChanged ? build(newState.doc) : value;
          },
        },
        props: {
          decorations(state) {
            return key.getState(state);
          },
        },
      }),
    ];
  },
});
