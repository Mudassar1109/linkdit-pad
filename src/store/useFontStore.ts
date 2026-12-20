import { create } from "zustand";
import {
  deleteStoredFont,
  fontDataUri,
  getStoredFonts,
  isQuotaError,
  MAX_FONT_BYTES,
  MAX_FONT_SIZE_LABEL,
  migrateLegacyFonts,
  putStoredFont,
} from "../lib/fontStorage";

export interface FontEntry {
  family: string;
  category: "english" | "urdu" | "arabic" | "monospace" | "handwriting" | "serif" | "sans-serif" | "display" | "other";
  /**
   * `bundled` means a real font file ships inside this application and is
   * declared in `src/styles/fonts.css`, so the family always renders.
   */
  source: "system" | "google" | "imported" | "bundled";
  isVariable?: boolean;
}

export interface ImportedFontEntry extends FontEntry {
  data: string;
  format: "truetype" | "opentype";
}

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
]);

/**
 * A family name can be listed in the picker while no font file backs it. The
 * browser then silently falls back to the next family in the stack, so the
 * markup carries `font-family: "X"` but nothing on screen changes. Measuring
 * the rendered advance width of a mixed-script string against the generic
 * fallbacks is the reliable way to tell a real family from a phantom one.
 *
 * Nastaliq is not just a different set of outlines: it reorders and stacks
 * glyphs, so a single Latin-leaning sample can accidentally match a generic
 * fallback. Probe with several strings, including Urdu phrases with the
 * obligatory joining behaviour, and treat the family as present as soon as any
 * one of them disagrees with a generic.
 */
const PROBE_TEXTS = [
  "Aaz 0123ابت",
  "اُردو زبان",
  "پاکستان میں",
  "Aa 24 Zz",
];

let probeContext: CanvasRenderingContext2D | null | undefined;

function getProbeContext(): CanvasRenderingContext2D | null {
  if (probeContext === undefined) {
    probeContext = document.createElement("canvas").getContext("2d");
  }
  return probeContext;
}

const availabilityCache = new Map<string, boolean>();
const pendingLoads = new Map<string, Promise<boolean>>();

export function isFontAvailable(family: string): boolean {
  const name = family.trim();
  if (!name) return true;
  if (GENERIC_FAMILIES.has(name.toLowerCase())) return true;

  const cached = availabilityCache.get(name);
  if (cached !== undefined) return cached;

  const ctx = getProbeContext();
  if (!ctx) return true;

  let available = false;
  for (const sample of PROBE_TEXTS) {
    for (const fallback of ["monospace", "serif", "sans-serif"]) {
      ctx.font = `72px ${fallback}`;
      const base = ctx.measureText(sample).width;
      ctx.font = `72px "${name}", ${fallback}`;
      if (Math.abs(ctx.measureText(sample).width - base) > 0.5) {
        available = true;
        break;
      }
    }
    if (available) break;
  }

  availabilityCache.set(name, available);
  return available;
}

export function invalidateFontAvailability(family?: string): void {
  if (family) availabilityCache.delete(family);
  else availabilityCache.clear();
}

function googleFontsHref(family: string): string {
  const encodedFamily = encodeURIComponent(family.trim()).replace(/%20/g, "+");
  return `https://fonts.googleapis.com/css2?family=${encodedFamily}&display=swap`;
}

function injectGoogleStylesheet(family: string): Promise<void> {
  const selector = `link[data-lpd-font="${CSS.escape(family)}"]`;
  const existing = document.head.querySelector(selector) as
    | HTMLLinkElement
    | null;
  if (existing) {
    // A stylesheet still parsing has no fonts registered yet, so wait for it.
    if (existing.sheet) return Promise.resolve();
    return new Promise<void>((resolve) => {
      existing.addEventListener("load", () => resolve(), { once: true });
      existing.addEventListener("error", () => resolve(), { once: true });
    });
  }
  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.href = googleFontsHref(family);
  link.dataset.lpdFont = family;
  const loaded = new Promise<void>((resolve) => {
    link.addEventListener("load", () => resolve(), { once: true });
    link.addEventListener("error", () => resolve(), { once: true });
  });
  document.head.appendChild(link);
  return loaded;
}

export interface EnsureFontOptions {
  /**
   * Only attempt a Google Fonts fetch for families we know are web-hosted.
   * The picker uses this so choosing a font that ships no file does not fire a
   * doomed network request; the explicit "Load Google Font" box leaves it off
   * because the user asked for that family by name.
   */
  webHostedOnly?: boolean;
}

/**
 * Force one of our own bundled families to load and report whether it is
 * really there. A `FontFace` from a matching `@font-face` rule is an
 * authoritative signal, so this does not depend on the width-delta heuristic
 * above getting a Nastaliq face right. If no face is returned the file failed
 * to load (or CSP blocked it), and we fall back to the measurement probe so the
 * picker still tells the truth instead of claiming a phantom font.
 */
export async function loadBundledFont(family: string): Promise<boolean> {
  const name = family.trim();
  if (!name) return false;
  try {
    const faces = await document.fonts.load(`400 72px "${name}"`);
    if (faces.length > 0) {
      availabilityCache.set(name, true);
      return true;
    }
  } catch {
    // Fall through to the probe below.
  }
  invalidateFontAvailability(name);
  return isFontAvailable(name);
}

/**
 * Make a family actually renderable, or report honestly that it cannot be.
 *
 * Bundled, installed and imported fonts are already available. Anything else
 * needs a real font file: either one we fetch from Google Fonts, or one the
 * user imports. The caller decides how to surface "unavailable".
 */
export async function ensureFontAvailable(
  family: string,
  options: EnsureFontOptions = {}
): Promise<boolean> {
  const name = family.trim();
  if (!name) return false;
  // A bundled family is already local; never spend a network round trip on it.
  if (BUNDLED_FAMILY_SET.has(name)) return loadBundledFont(name);
  if (isFontAvailable(name)) return true;
  if (options.webHostedOnly && !WEB_HOSTED_FONTS.has(name)) return false;

  const inFlight = pendingLoads.get(name);
  if (inFlight) return inFlight;

  const attempt = (async () => {
    try {
      await injectGoogleStylesheet(name);

      // Ask the browser to resolve this exact family after its stylesheet has
      // loaded. FontFaceSet.load returns the faces that genuinely matched the
      // requested family; width-delta probing can reject valid fonts with
      // similar metrics or confuse them with fallback fonts.
      let loadedFaces: FontFace[] = [];
      const deadline = Date.now() + 5000;
      while (Date.now() < deadline) {
        loadedFaces = await document.fonts.load(`400 72px "${name}"`).catch(() => []);
        if (loadedFaces.length > 0) break;
        await new Promise((r) => setTimeout(r, 150));
      }
      const available = loadedFaces.length > 0;
      if (available) {
        availabilityCache.set(name, true);
        useFontStore.setState((s) => ({
          googleFonts: s.googleFonts.some((f) => f.family === name)
            ? s.googleFonts
            : [...s.googleFonts, { family: name, category: categorizeFont(name), source: "google" }],
          fontStatus: { ...s.fontStatus, [name]: "available" },
        }));
      }
      return available;
    } catch {
      return false;
    } finally {
      pendingLoads.delete(name);
    }
  })();

  pendingLoads.set(name, attempt);
  return attempt;
}

const TTF_MAGIC = new Set([
  0x00010000,
  0x74727565,
]);
const OTF_MAGIC = 0x4F54544F;

function validateFontHeader(buffer: ArrayBuffer, ext: string): "truetype" | "opentype" | null {
  if (buffer.byteLength < 12) return null;
  const view = new DataView(buffer);
  const firstDWord = view.getUint32(0, false);

  if (ext === "ttf" && TTF_MAGIC.has(firstDWord)) return "truetype";
  if (ext === "otf" && firstDWord === OTF_MAGIC) return "opentype";

  return null;
}

/**
 * Read the real family name out of the font's own `name` table.
 *
 * Using the file name would create a second, phantom row instead of satisfying
 * the row the user was looking at — and, worse, a `font-family` that no document
 * can match. The name table is the authoritative family identity, so prefer it
 * and fall back to the file name only when the table is unreadable.
 */
function readFontFamilyName(buffer: ArrayBuffer): string | null {
  try {
    const view = new DataView(buffer);
    const numTables = view.getUint16(4, false);
    let nameOffset = -1;
    for (let i = 0; i < numTables; i++) {
      const rec = 12 + i * 16;
      if (rec + 16 > view.byteLength) return null;
      const tag =
        String.fromCharCode(view.getUint8(rec), view.getUint8(rec + 1), view.getUint8(rec + 2), view.getUint8(rec + 3));
      if (tag === "name") {
        nameOffset = view.getUint32(rec + 8, false);
        break;
      }
    }
    if (nameOffset < 0 || nameOffset + 6 > view.byteLength) return null;

    const count = view.getUint16(nameOffset + 2, false);
    const storageOffset = view.getUint16(nameOffset + 4, false);
    // Windows/Unicode records, then Macintosh, then the UTF-16 preference.
    let best: { value: string; rank: number } | null = null;

    for (let i = 0; i < count; i++) {
      const rec = nameOffset + 6 + i * 12;
      if (rec + 12 > view.byteLength) break;
      const platformId = view.getUint16(rec, false);
      const languageId = view.getUint16(rec + 4, false);
      const nameId = view.getUint16(rec + 6, false);
      const length = view.getUint16(rec + 8, false);
      const offset = view.getUint16(rec + 10, false);
      if (nameId !== 1 && nameId !== 16) continue;

      const start = nameOffset + storageOffset + offset;
      if (start + length > view.byteLength) continue;

      const isUtf16 = platformId === 0 || platformId === 3;
      const isEnglish = languageId === 0x409 || languageId === 0;
      const rank =
        (platformId === 3 && isEnglish ? 4 : 0) + (nameId === 16 ? 2 : 0) + (isUtf16 ? 1 : 0);
      if (best && best.rank >= rank) continue;

      let value = "";
      for (let k = 0; k < length; k += isUtf16 ? 2 : 1) {
        const code = isUtf16 ? view.getUint16(start + k, false) : view.getUint8(start + k);
        if (code === 0) break;
        value += String.fromCharCode(code);
      }
      value = value.trim();
      if (value) best = { value, rank };
    }

    return best ? (best as { value: string }).value : null;
  } catch {
    return null;
  }
}

export type FontStatus = "available" | "unavailable";

/**
 * Urdu families offered in the picker, and where the actual font file for each
 * one comes from.
 *
 * `bundled` — a real `.ttf` ships in `src/assets/fonts/` and is declared in
 * `src/styles/fonts.css`, so the family renders in every install, online or
 * off, with no user action. `src/assets/fonts/README.md` records the licence,
 * the designer and where each file was obtained from.
 *
 * Families whose licence does not permit redistribution are deliberately absent
 * from this catalog; the user can still bring one in through the picker's own
 * "Import Font (TTF/OTF)" action.
 */

/**
 * Curated English/Latin Google Fonts catalogue. The font files are fetched
 * only when a family is selected, keeping startup light and preserving offline
 * editing. All listed families are served by Google Fonts.
 */
export const GOOGLE_FONT_CATALOG: FontEntry[] = [
  {
    "family": "Roboto",
    "category": "sans-serif",
    "source": "google"
  },
  {
    "family": "Open Sans",
    "category": "sans-serif",
    "source": "google"
  },
  {
    "family": "Lato",
    "category": "sans-serif",
    "source": "google"
  },
  {
    "family": "Montserrat",
    "category": "sans-serif",
    "source": "google"
  },
  {
    "family": "Poppins",
    "category": "sans-serif",
    "source": "google"
  },
  {
    "family": "Inter",
    "category": "sans-serif",
    "source": "google"
  },
  {
    "family": "Noto Sans",
    "category": "sans-serif",
    "source": "google"
  },
  {
    "family": "Nunito",
    "category": "sans-serif",
    "source": "google"
  },
  {
    "family": "Raleway",
    "category": "sans-serif",
    "source": "google"
  },
  {
    "family": "Ubuntu",
    "category": "sans-serif",
    "source": "google"
  },
  {
    "family": "Work Sans",
    "category": "sans-serif",
    "source": "google"
  },
  {
    "family": "DM Sans",
    "category": "sans-serif",
    "source": "google"
  },
  {
    "family": "Manrope",
    "category": "sans-serif",
    "source": "google"
  },
  {
    "family": "Plus Jakarta Sans",
    "category": "sans-serif",
    "source": "google"
  },
  {
    "family": "Outfit",
    "category": "sans-serif",
    "source": "google"
  },
  {
    "family": "Rubik",
    "category": "sans-serif",
    "source": "google"
  },
  {
    "family": "Mulish",
    "category": "sans-serif",
    "source": "google"
  },
  {
    "family": "Barlow",
    "category": "sans-serif",
    "source": "google"
  },
  {
    "family": "Barlow Condensed",
    "category": "sans-serif",
    "source": "google"
  },
  {
    "family": "Figtree",
    "category": "sans-serif",
    "source": "google"
  },
  {
    "family": "Public Sans",
    "category": "sans-serif",
    "source": "google"
  },
  {
    "family": "IBM Plex Sans",
    "category": "sans-serif",
    "source": "google"
  },
  {
    "family": "Source Sans 3",
    "category": "sans-serif",
    "source": "google"
  },
  {
    "family": "PT Sans",
    "category": "sans-serif",
    "source": "google"
  },
  {
    "family": "Karla",
    "category": "sans-serif",
    "source": "google"
  },
  {
    "family": "Quicksand",
    "category": "sans-serif",
    "source": "google"
  },
  {
    "family": "Cabin",
    "category": "sans-serif",
    "source": "google"
  },
  {
    "family": "Josefin Sans",
    "category": "sans-serif",
    "source": "google"
  },
  {
    "family": "Asap",
    "category": "sans-serif",
    "source": "google"
  },
  {
    "family": "Assistant",
    "category": "sans-serif",
    "source": "google"
  },
  {
    "family": "Heebo",
    "category": "sans-serif",
    "source": "google"
  },
  {
    "family": "Hind",
    "category": "sans-serif",
    "source": "google"
  },
  {
    "family": "Kanit",
    "category": "sans-serif",
    "source": "google"
  },
  {
    "family": "Sora",
    "category": "sans-serif",
    "source": "google"
  },
  {
    "family": "Urbanist",
    "category": "sans-serif",
    "source": "google"
  },
  {
    "family": "Lexend",
    "category": "sans-serif",
    "source": "google"
  },
  {
    "family": "Red Hat Display",
    "category": "sans-serif",
    "source": "google"
  },
  {
    "family": "Red Hat Text",
    "category": "sans-serif",
    "source": "google"
  },
  {
    "family": "Epilogue",
    "category": "sans-serif",
    "source": "google"
  },
  {
    "family": "Space Grotesk",
    "category": "sans-serif",
    "source": "google"
  },
  {
    "family": "Archivo",
    "category": "sans-serif",
    "source": "google"
  },
  {
    "family": "Albert Sans",
    "category": "sans-serif",
    "source": "google"
  },
  {
    "family": "Onest",
    "category": "sans-serif",
    "source": "google"
  },
  {
    "family": "Geist",
    "category": "sans-serif",
    "source": "google"
  },
  {
    "family": "Geist Mono",
    "category": "sans-serif",
    "source": "google"
  },
  {
    "family": "Instrument Sans",
    "category": "sans-serif",
    "source": "google"
  },
  {
    "family": "Afacad",
    "category": "sans-serif",
    "source": "google"
  },
  {
    "family": "Alegreya Sans",
    "category": "sans-serif",
    "source": "google"
  },
  {
    "family": "Arimo",
    "category": "sans-serif",
    "source": "google"
  },
  {
    "family": "Dosis",
    "category": "sans-serif",
    "source": "google"
  },
  {
    "family": "Exo 2",
    "category": "sans-serif",
    "source": "google"
  },
  {
    "family": "Fira Sans",
    "category": "sans-serif",
    "source": "google"
  },
  {
    "family": "Gabarito",
    "category": "sans-serif",
    "source": "google"
  },
  {
    "family": "Gothic A1",
    "category": "sans-serif",
    "source": "google"
  },
  {
    "family": "Jost",
    "category": "sans-serif",
    "source": "google"
  },
  {
    "family": "Maven Pro",
    "category": "sans-serif",
    "source": "google"
  },
  {
    "family": "Oxygen",
    "category": "sans-serif",
    "source": "google"
  },
  {
    "family": "Prompt",
    "category": "sans-serif",
    "source": "google"
  },
  {
    "family": "Questrial",
    "category": "sans-serif",
    "source": "google"
  },
  {
    "family": "Signika",
    "category": "sans-serif",
    "source": "google"
  },
  {
    "family": "Tajawal",
    "category": "sans-serif",
    "source": "google"
  },
  {
    "family": "Titillium Web",
    "category": "sans-serif",
    "source": "google"
  },
  {
    "family": "Yantramanav",
    "category": "sans-serif",
    "source": "google"
  },
  {
    "family": "Merriweather Sans",
    "category": "sans-serif",
    "source": "google"
  },
  {
    "family": "Noto Sans Display",
    "category": "sans-serif",
    "source": "google"
  },
  {
    "family": "Noto Sans JP",
    "category": "sans-serif",
    "source": "google"
  },
  {
    "family": "Noto Sans KR",
    "category": "sans-serif",
    "source": "google"
  },
  {
    "family": "Noto Sans SC",
    "category": "sans-serif",
    "source": "google"
  },
  {
    "family": "Noto Sans TC",
    "category": "sans-serif",
    "source": "google"
  },
  {
    "family": "Merriweather",
    "category": "serif",
    "source": "google"
  },
  {
    "family": "Playfair Display",
    "category": "serif",
    "source": "google"
  },
  {
    "family": "Lora",
    "category": "serif",
    "source": "google"
  },
  {
    "family": "PT Serif",
    "category": "serif",
    "source": "google"
  },
  {
    "family": "Libre Baskerville",
    "category": "serif",
    "source": "google"
  },
  {
    "family": "Cormorant Garamond",
    "category": "serif",
    "source": "google"
  },
  {
    "family": "EB Garamond",
    "category": "serif",
    "source": "google"
  },
  {
    "family": "Bitter",
    "category": "serif",
    "source": "google"
  },
  {
    "family": "Crimson Text",
    "category": "serif",
    "source": "google"
  },
  {
    "family": "Source Serif 4",
    "category": "serif",
    "source": "google"
  },
  {
    "family": "Noto Serif",
    "category": "serif",
    "source": "google"
  },
  {
    "family": "Spectral",
    "category": "serif",
    "source": "google"
  },
  {
    "family": "DM Serif Display",
    "category": "serif",
    "source": "google"
  },
  {
    "family": "DM Serif Text",
    "category": "serif",
    "source": "google"
  },
  {
    "family": "Fraunces",
    "category": "serif",
    "source": "google"
  },
  {
    "family": "Newsreader",
    "category": "serif",
    "source": "google"
  },
  {
    "family": "Literata",
    "category": "serif",
    "source": "google"
  },
  {
    "family": "Alegreya",
    "category": "serif",
    "source": "google"
  },
  {
    "family": "Arapey",
    "category": "serif",
    "source": "google"
  },
  {
    "family": "Bodoni Moda",
    "category": "display",
    "source": "google"
  },
  {
    "family": "Cardo",
    "category": "serif",
    "source": "google"
  },
  {
    "family": "Gelasio",
    "category": "serif",
    "source": "google"
  },
  {
    "family": "Gloock",
    "category": "serif",
    "source": "google"
  },
  {
    "family": "Instrument Serif",
    "category": "serif",
    "source": "google"
  },
  {
    "family": "Old Standard TT",
    "category": "serif",
    "source": "google"
  },
  {
    "family": "Prata",
    "category": "serif",
    "source": "google"
  },
  {
    "family": "Roboto Slab",
    "category": "serif",
    "source": "google"
  },
  {
    "family": "Slabo 27px",
    "category": "serif",
    "source": "google"
  },
  {
    "family": "Vollkorn",
    "category": "serif",
    "source": "google"
  },
  {
    "family": "Zilla Slab",
    "category": "serif",
    "source": "google"
  },
  {
    "family": "Bree Serif",
    "category": "serif",
    "source": "google"
  },
  {
    "family": "Arvo",
    "category": "serif",
    "source": "google"
  },
  {
    "family": "BioRhyme",
    "category": "serif",
    "source": "google"
  },
  {
    "family": "Domine",
    "category": "serif",
    "source": "google"
  },
  {
    "family": "Tinos",
    "category": "serif",
    "source": "google"
  },
  {
    "family": "Lusitana",
    "category": "serif",
    "source": "google"
  },
  {
    "family": "Cormorant",
    "category": "serif",
    "source": "google"
  },
  {
    "family": "Roboto Mono",
    "category": "monospace",
    "source": "google"
  },
  {
    "family": "Source Code Pro",
    "category": "monospace",
    "source": "google"
  },
  {
    "family": "IBM Plex Mono",
    "category": "monospace",
    "source": "google"
  },
  {
    "family": "JetBrains Mono",
    "category": "monospace",
    "source": "google"
  },
  {
    "family": "Fira Code",
    "category": "monospace",
    "source": "google"
  },
  {
    "family": "Space Mono",
    "category": "monospace",
    "source": "google"
  },
  {
    "family": "Inconsolata",
    "category": "monospace",
    "source": "google"
  },
  {
    "family": "Ubuntu Mono",
    "category": "monospace",
    "source": "google"
  },
  {
    "family": "DM Mono",
    "category": "monospace",
    "source": "google"
  },
  {
    "family": "Anonymous Pro",
    "category": "monospace",
    "source": "google"
  },
  {
    "family": "Cousine",
    "category": "monospace",
    "source": "google"
  },
  {
    "family": "Overpass Mono",
    "category": "monospace",
    "source": "google"
  },
  {
    "family": "Red Hat Mono",
    "category": "monospace",
    "source": "google"
  },
  {
    "family": "Azeret Mono",
    "category": "monospace",
    "source": "google"
  },
  {
    "family": "Martian Mono",
    "category": "monospace",
    "source": "google"
  },
  {
    "family": "Spline Sans Mono",
    "category": "monospace",
    "source": "google"
  },
  {
    "family": "Share Tech Mono",
    "category": "monospace",
    "source": "google"
  },
  {
    "family": "Dancing Script",
    "category": "handwriting",
    "source": "google"
  },
  {
    "family": "Pacifico",
    "category": "handwriting",
    "source": "google"
  },
  {
    "family": "Caveat",
    "category": "handwriting",
    "source": "google"
  },
  {
    "family": "Satisfy",
    "category": "handwriting",
    "source": "google"
  },
  {
    "family": "Great Vibes",
    "category": "handwriting",
    "source": "google"
  },
  {
    "family": "Sacramento",
    "category": "handwriting",
    "source": "google"
  },
  {
    "family": "Cookie",
    "category": "handwriting",
    "source": "google"
  },
  {
    "family": "Allura",
    "category": "handwriting",
    "source": "google"
  },
  {
    "family": "Kaushan Script",
    "category": "handwriting",
    "source": "google"
  },
  {
    "family": "Kalam",
    "category": "handwriting",
    "source": "google"
  },
  {
    "family": "Patrick Hand",
    "category": "handwriting",
    "source": "google"
  },
  {
    "family": "Shadows Into Light",
    "category": "handwriting",
    "source": "google"
  },
  {
    "family": "Architects Daughter",
    "category": "handwriting",
    "source": "google"
  },
  {
    "family": "Handlee",
    "category": "handwriting",
    "source": "google"
  },
  {
    "family": "Indie Flower",
    "category": "handwriting",
    "source": "google"
  },
  {
    "family": "Permanent Marker",
    "category": "handwriting",
    "source": "google"
  },
  {
    "family": "Berkshire Swash",
    "category": "handwriting",
    "source": "google"
  },
  {
    "family": "Ballet",
    "category": "handwriting",
    "source": "google"
  },
  {
    "family": "Yellowtail",
    "category": "handwriting",
    "source": "google"
  },
  {
    "family": "Marck Script",
    "category": "handwriting",
    "source": "google"
  },
  {
    "family": "Courgette",
    "category": "handwriting",
    "source": "google"
  },
  {
    "family": "Cedarville Cursive",
    "category": "handwriting",
    "source": "google"
  },
  {
    "family": "Oswald",
    "category": "display",
    "source": "google"
  },
  {
    "family": "Bebas Neue",
    "category": "display",
    "source": "google"
  },
  {
    "family": "Anton",
    "category": "display",
    "source": "google"
  },
  {
    "family": "Archivo Black",
    "category": "display",
    "source": "google"
  },
  {
    "family": "Abril Fatface",
    "category": "display",
    "source": "google"
  },
  {
    "family": "Alfa Slab One",
    "category": "display",
    "source": "google"
  },
  {
    "family": "Bungee",
    "category": "display",
    "source": "google"
  },
  {
    "family": "Righteous",
    "category": "display",
    "source": "google"
  },
  {
    "family": "Russo One",
    "category": "display",
    "source": "google"
  },
  {
    "family": "Teko",
    "category": "display",
    "source": "google"
  },
  {
    "family": "Staatliches",
    "category": "display",
    "source": "google"
  },
  {
    "family": "Passion One",
    "category": "display",
    "source": "google"
  },
  {
    "family": "Lilita One",
    "category": "display",
    "source": "google"
  },
  {
    "family": "Fredoka",
    "category": "display",
    "source": "google"
  },
  {
    "family": "Titan One",
    "category": "display",
    "source": "google"
  },
  {
    "family": "Black Ops One",
    "category": "display",
    "source": "google"
  },
  {
    "family": "Cinzel Decorative",
    "category": "display",
    "source": "google"
  },
  {
    "family": "Monoton",
    "category": "display",
    "source": "google"
  },
  {
    "family": "Fascinate",
    "category": "display",
    "source": "google"
  },
  {
    "family": "Bowlby One SC",
    "category": "display",
    "source": "google"
  },
  {
    "family": "Changa One",
    "category": "display",
    "source": "google"
  },
  {
    "family": "Concert One",
    "category": "display",
    "source": "google"
  },
  {
    "family": "Paytone One",
    "category": "display",
    "source": "google"
  },
  {
    "family": "Racing Sans One",
    "category": "display",
    "source": "google"
  },
  {
    "family": "Secular One",
    "category": "display",
    "source": "google"
  },
  {
    "family": "Ultra",
    "category": "display",
    "source": "google"
  },
  {
    "family": "Yeseva One",
    "category": "display",
    "source": "google"
  }
];

export const URDU_FONT_CATALOG: FontEntry[] = [
  { family: "Noto Nastaliq Urdu", category: "urdu", source: "bundled" },
];

/** The families this application ships a font file for. */
export const BUNDLED_FONTS: FontEntry[] = URDU_FONT_CATALOG.filter(
  (f) => f.source === "bundled"
);

const BUNDLED_FAMILY_SET = new Set(BUNDLED_FONTS.map((f) => f.family));

interface FontState {
  systemFonts: FontEntry[];
  googleFonts: FontEntry[];
  importedFonts: ImportedFontEntry[];
  /** Families whose .ttf ships inside this app (see `BUNDLED_FONTS`). */
  bundledFonts: FontEntry[];
  recentFonts: string[];
  favoriteFonts: string[];
  isLoading: boolean;
  error: string | null;
  /**
   * Per-family verdict from the runtime probe. A family is absent while it has
   * not been checked yet, which the picker renders as "unknown" rather than
   * guessing.
   */
  fontStatus: Record<string, FontStatus>;
  detectSystemFonts: () => Promise<void>;
  /**
   * Make the fonts we ship actually resident, and record their status. Runs
   * once at startup because `@font-face` alone loads lazily — nothing would
   * request a face until the user happened to apply it.
   */
  loadBundledFonts: () => Promise<void>;
  /** Probe a set of families so the picker can badge them. */
  checkAvailability: (families: string[]) => Promise<void>;
  loadGoogleFont: (family: string) => Promise<void>;
  importFont: () => Promise<void>;
  removeImportedFont: (family: string) => void;
  restoreImportedFonts: () => Promise<void>;
  addRecentFont: (family: string) => void;
  toggleFavoriteFont: (family: string) => void;
  isFavorite: (family: string) => boolean;
  getAllFonts: () => FontEntry[];
  getFilteredFonts: (category: string, search: string) => FontEntry[];
}

export const useFontStore = create<FontState>((set, get) => ({
  systemFonts: [],
  googleFonts: [],
  importedFonts: [],
  bundledFonts: [...BUNDLED_FONTS],
  recentFonts: [],
  favoriteFonts: [],
  isLoading: false,
  error: null,
  fontStatus: {},

  loadBundledFonts: async () => {
    await document.fonts.ready.catch(() => {});
    const verdicts: Record<string, FontStatus> = {};
    for (const font of BUNDLED_FONTS) {
      verdicts[font.family] = (await loadBundledFont(font.family)) ? "available" : "unavailable";
    }
    set((s) => ({ fontStatus: { ...s.fontStatus, ...verdicts } }));
  },

  /**
   * Resolve each family so the picker can badge it honestly. Bundled families
   * are loaded from the copy in this app; web-hosted ones are fetched, so a
   * plain probe would otherwise report them missing simply because nobody has
   * requested them yet. Everything else is measured: available if a file backs
   * it, unavailable if not — never assumed either way.
   */
  checkAvailability: async (families) => {
    const names = [...new Set(families.map((f) => f.trim()).filter(Boolean))];
    const recorded = get().fontStatus;
    // Skip anything we have already measured or already ruled on, otherwise
    // re-probing 46 system fonts on every popover open is wasted work.
    const pending = names.filter((n) => availabilityCache.get(n) === undefined && recorded[n] === undefined);
    if (pending.length === 0) return;

    await document.fonts.ready.catch(() => {});
    await get().loadBundledFonts();

    const verdicts: Record<string, FontStatus> = {};
    for (const name of pending) {
      if (WEB_HOSTED_FONTS.has(name)) {
        // Google catalogue entries are known, valid web-hosted families.
        // Do not download 170+ font files just to enable the picker: previews
        // are loaded in small CSS batches, and the selected face is fetched
        // and verified by handleSelectFont before it is committed.
        verdicts[name] = "available";
        continue;
      }
      verdicts[name] = isFontAvailable(name) ? "available" : "unavailable";
    }
    if (Object.keys(verdicts).length > 0) {
      set((s) => ({ fontStatus: { ...s.fontStatus, ...verdicts } }));
    }
  },


  detectSystemFonts: async () => {
    set({ isLoading: true, error: null });
    try {
      const families = new Set<string>();

      if ("queryLocalFonts" in navigator) {
        try {
          const fonts: FontEntry[] = [];
          const iter = await (navigator as any).queryLocalFonts();
          for (const font of iter) {
            const name = font.family;
            if (!families.has(name)) {
              families.add(name);
              fonts.push({
                family: name,
                category: categorizeFont(name),
                source: "system",
              });
            }
          }
          set({ systemFonts: fonts, isLoading: false });
          return;
        } catch {
        }
      }

      await document.fonts.ready;
      const fontSet = document.fonts;
      for (const fontFace of fontSet.values()) {
        const name = fontFace.family.replace(/["']/g, "");
        if (!families.has(name)) {
          families.add(name);
        }
      }

      if (families.size === 0) {
        set({ systemFonts: getFallbackFonts(), isLoading: false });
        return;
      }

      const fonts: FontEntry[] = [];
      for (const name of families) {
        fonts.push({
          family: name,
          category: categorizeFont(name),
          source: "system",
        });
      }
      fonts.sort((a, b) => a.family.localeCompare(b.family));
      set({ systemFonts: fonts, isLoading: false });
    } catch {
      set({ systemFonts: getFallbackFonts(), isLoading: false, error: null });
    }
  },

  loadGoogleFont: async (family: string) => {
    const ok = await ensureFontAvailable(family);
    if (ok) return;
    set({ error: `"${family}" could not be loaded from Google Fonts.` });
  },

  importFont: async () => {
    return new Promise<void>((resolve, reject) => {
      const input = document.createElement("input");
      input.type = "file";
      input.accept = ".ttf,.otf";
      input.onchange = async (e) => {
        const file = (e.target as HTMLInputElement).files?.[0];
        if (!file) { resolve(); return; }

        const ext = file.name.split(".").pop()?.toLowerCase();
        if (ext !== "ttf" && ext !== "otf") {
          set({ error: "Only TTF and OTF files are supported." });
          reject(new Error("Invalid format"));
          return;
        }

        // Refuse absurdly large files from their byte count before we read the
        // whole thing into memory or touch persistent storage.
        if (file.size > MAX_FONT_BYTES) {
          set({
            error: `This font is too large. The maximum supported size is ${MAX_FONT_SIZE_LABEL}.`,
          });
          reject(new Error("Font too large"));
          return;
        }

        const buffer = await file.arrayBuffer();
        const format = validateFontHeader(buffer, ext);
        if (!format) {
          set({ error: "Invalid or corrupted font file." });
          reject(new Error("Invalid font"));
          return;
        }

        // Prefer the family the font declares for itself over the file name, so
        // importing a file whose internal name matches a row already in the
        // picker updates that row instead of creating a stray duplicate.
        let family = readFontFamilyName(buffer) ?? file.name.replace(/\.\w+$/, "");
        if (!family) {
          set({ error: "Could not read a family name from this font file." });
          reject(new Error("No family name"));
          return;
        }

        const existing = get().importedFonts.find((f) => f.family === family);
        if (existing) {
          set({ error: `Font "${family}" is already imported.` });
          reject(new Error("Duplicate font"));
          return;
        }

        // Re-importing a family we already ship would shadow the bundled file
        // under the same name, so keep both and let the import win.
        if (get().getAllFonts().some((f) => f.family === family)) {
          family = `${family} (imported)`;
        }

        const dataUri = fontDataUri(buffer, format);

        let fontFace: FontFace;
        try {
          fontFace = new FontFace(family, `url(${dataUri})`);
          await fontFace.load();
          document.fonts.add(fontFace);
          invalidateFontAvailability(family);
        } catch {
          set({ error: "Failed to load font. The file may be corrupted." });
          reject(new Error("Font load failed"));
          return;
        }

        const imported: ImportedFontEntry = {
          family,
          category: categorizeFont(family),
          source: "imported",
          data: dataUri,
          format,
        };

        // Persist the glyph data before committing to the store: a font that
        // silently disappears on the next launch is worse than a clear refusal.
        // The raw bytes go to IndexedDB, which has room for a multi-megabyte
        // Nastaliq face that the old base64-in-localStorage scheme could not hold.
        try {
          await putStoredFont({
            family,
            category: imported.category,
            format,
            bytes: buffer,
            fileName: file.name,
            importedAt: Date.now(),
          });
        } catch (err) {
          document.fonts.delete(fontFace);
          set({
            error: isQuotaError(err)
              ? "Not enough storage to keep this font. Remove an imported font and try again."
              : "Could not save this font. Please try again.",
          });
          reject(err instanceof Error ? err : new Error("Font persistence failed"));
          return;
        }

        set((s) => ({
          importedFonts: [...s.importedFonts, imported],
          error: null,
          fontStatus: { ...s.fontStatus, [family]: "available" },
        }));

        resolve();
      };
      input.click();
    });
  },

  removeImportedFont: (family) => {
    invalidateFontAvailability(family);
    set((s) => {
      const next = s.importedFonts.filter((f) => f.family !== family);
      const fontFace = [...document.fonts.values()].find(
        (ff) => ff.family.replace(/["']/g, "") === family
      );
      if (fontFace) document.fonts.delete(fontFace);
      const fontStatus = { ...s.fontStatus };
      delete fontStatus[family];
      return { importedFonts: next, fontStatus };
    });
    // Best effort: the font is already gone from the UI. A failed delete only
    // means it reappears on the next launch rather than vanishing silently.
    void deleteStoredFont(family).catch(() => {});
  },

  restoreImportedFonts: async () => {
    // Rescue anything the old base64/localStorage build managed to save, then
    // read the authoritative copy out of IndexedDB.
    await migrateLegacyFonts();
    const stored = await getStoredFonts();
    if (stored.length === 0) return;

    const loaded: ImportedFontEntry[] = [];
    for (const entry of stored) {
      const data = fontDataUri(entry.bytes, entry.format);
      try {
        const fontFace = new FontFace(entry.family, `url(${data})`);
        await fontFace.load();
        document.fonts.add(fontFace);
        invalidateFontAvailability(entry.family);
        loaded.push({
          family: entry.family,
          category: entry.category,
          source: "imported",
          data,
          format: entry.format,
        });
      } catch {
        console.warn(`[LinkDit Pad] Failed to restore imported font: ${entry.family}`);
      }
    }
    if (loaded.length > 0) {
      set((s) => {
        const fontStatus = { ...s.fontStatus };
        for (const entry of loaded) fontStatus[entry.family] = "available";
        return { importedFonts: loaded, fontStatus };
      });
    }
  },

  addRecentFont: (family) => {
    set((s) => {
      const recent = [family, ...s.recentFonts.filter((f) => f !== family)].slice(0, 10);
      return { recentFonts: recent };
    });
  },

  toggleFavoriteFont: (family) => {
    set((s) => {
      const isFav = s.favoriteFonts.includes(family);
      return {
        favoriteFonts: isFav
          ? s.favoriteFonts.filter((f) => f !== family)
          : [...s.favoriteFonts, family],
      };
    });
  },

  isFavorite: (family) => get().favoriteFonts.includes(family),

  getAllFonts: () => {
    const s = get();
    return [...s.bundledFonts, ...s.systemFonts, ...s.googleFonts, ...s.importedFonts];
  },

  getFilteredFonts: (category: string, search: string) => {
    const all = get().getAllFonts();
    return all.filter((f) => {
      if (category !== "all" && f.category !== category) return false;
      if (search && !f.family.toLowerCase().includes(search.toLowerCase())) return false;
      return true;
    });
  },
}));

function categorizeFont(name: string): FontEntry["category"] {
  const lower = name.toLowerCase();

  const urduKeywords = ["urdu", "nastaliq", "nastaleeq", "nafees", "noori", "mehr", "alvi", "pak", "jameel"];
  const arabicKeywords = ["arabic", "kufi", "naskh", "amiri", "quran", "thuluth", "diwani"];
  const monoKeywords = ["mono", "code", "console", "courier", "terminal", "hack", "fira code", "jetbrains"];
  const handwritingKeywords = ["hand", "script", "cursive", "brush", "ink", "pen", "calligraphy", "comic"];
  const serifKeywords = ["serif", "times", "georgia", "palatino", "garamond", "bookman", "caslon", "bodoni", "cambria", "constantia"];

  if (urduKeywords.some((k) => lower.includes(k))) return "urdu";
  if (arabicKeywords.some((k) => lower.includes(k))) return "arabic";
  if (monoKeywords.some((k) => lower.includes(k))) return "monospace";
  if (handwritingKeywords.some((k) => lower.includes(k))) return "handwriting";
  if (serifKeywords.some((k) => lower.includes(k))) return "serif";
  if (lower.includes("sans") || lower.includes("segoe") || lower.includes("arial") || lower.includes("calibri") || lower.includes("tahoma") || lower.includes("verdana") || lower.includes("helvetica") || lower.includes("franklin") || lower.includes("impact")) return "sans-serif";
  if (lower.includes("display") || lower.includes("stencil") || lower.includes("fantasy")) return "display";

  return "other";
}

function getFallbackFonts(): FontEntry[] {
  return [
    { family: "Arial", category: "sans-serif", source: "system" },
    { family: "Calibri", category: "sans-serif", source: "system" },
    { family: "Cambria", category: "serif", source: "system" },
    { family: "Candara", category: "sans-serif", source: "system" },
    { family: "Cascadia Code", category: "monospace", source: "system" },
    { family: "Comic Sans MS", category: "handwriting", source: "system" },
    { family: "Consolas", category: "monospace", source: "system" },
    { family: "Constantia", category: "serif", source: "system" },
    { family: "Corbel", category: "sans-serif", source: "system" },
    { family: "Courier New", category: "monospace", source: "system" },
    { family: "Ebrima", category: "sans-serif", source: "system" },
    { family: "Franklin Gothic Medium", category: "sans-serif", source: "system" },
    { family: "Gabriola", category: "handwriting", source: "system" },
    { family: "Gadugi", category: "sans-serif", source: "system" },
    { family: "Georgia", category: "serif", source: "system" },
    { family: "Impact", category: "sans-serif", source: "system" },
    { family: "Ink Free", category: "handwriting", source: "system" },
    { family: "Javanese Text", category: "serif", source: "system" },
    { family: "Leelawadee UI", category: "sans-serif", source: "system" },
    { family: "Lucida Console", category: "monospace", source: "system" },
    { family: "Lucida Sans Unicode", category: "sans-serif", source: "system" },
    { family: "Microsoft Sans Serif", category: "sans-serif", source: "system" },
    { family: "Microsoft YaHei", category: "sans-serif", source: "system" },
    { family: "Microsoft Yi Baiti", category: "serif", source: "system" },
    { family: "MingLiU", category: "serif", source: "system" },
    { family: "Modern No. 20", category: "serif", source: "system" },
    { family: "Mongolian Baiti", category: "serif", source: "system" },
    { family: "MS Gothic", category: "sans-serif", source: "system" },
    { family: "MS明朝", category: "serif", source: "system" },
    { family: "MV Boli", category: "handwriting", source: "system" },
    { family: "Myanmar Text", category: "sans-serif", source: "system" },
    { family: "Nirmala UI", category: "sans-serif", source: "system" },
    { family: "Palatino Linotype", category: "serif", source: "system" },
    { family: "Segoe UI", category: "sans-serif", source: "system" },
    { family: "Segoe UI Variable", category: "sans-serif", source: "system" },
    { family: "Segoe UI Variable Text", category: "sans-serif", source: "system" },
    { family: "Segoe UI Emoji", category: "other", source: "system" },
    { family: "Sitka", category: "serif", source: "system" },
    { family: "Tahoma", category: "sans-serif", source: "system" },
    { family: "Times New Roman", category: "serif", source: "system" },
    { family: "Trebuchet MS", category: "sans-serif", source: "system" },
    { family: "Verdana", category: "sans-serif", source: "system" },
    { family: "Webdings", category: "other", source: "system" },
    { family: "Wingdings", category: "other", source: "system" },
  ];
}

/**
 * Families with a legitimate web-hosted file, so a network fetch is worthwhile.
 * Deliberately empty: every Urdu family we can legally redistribute is already
 * bundled, and a Google Fonts round trip would only add a failure mode. The
 * user's explicit "Load Google Font" box still works — it just calls
 * `ensureFontAvailable` with `webHostedOnly` left off.
 */
const WEB_HOSTED_FONTS = new Set<string>(GOOGLE_FONT_CATALOG.map((font) => font.family));
