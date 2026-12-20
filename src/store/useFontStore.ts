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

const previewFontsLoaded = new Set<string>();
const previewFontLoads = new Map<string, Promise<boolean>>();

function googleFontsHref(family: string, previewText?: string): string {
  const encodedName = encodeURIComponent(family);
  if (previewText !== undefined) {
    return `https://fonts.googleapis.com/css2?family=${encodedName}:wght@400;700&text=${encodeURIComponent(previewText)}&display=swap`;
  }
  return `https://fonts.googleapis.com/css2?family=${encodedName}&display=swap`;
}

function injectGoogleStylesheet(family: string, previewText?: string): Promise<boolean> {
  const mode = previewText === undefined ? "full" : "preview";
  const selector = `link[data-lpd-font="${CSS.escape(family)}"][data-lpd-font-mode="${mode}"]`;
  let existing = document.head.querySelector(selector) as HTMLLinkElement | null;

  if (existing?.sheet || existing?.dataset.lpdFontState === "loaded") return Promise.resolve(true);
  if (existing?.dataset.lpdFontState === "error") {
    existing.remove();
    existing = null;
  }

  if (existing) {
    return new Promise<boolean>((resolve) => {
      let settled = false;
      const finish = (loaded: boolean) => {
        if (settled) return;
        settled = true;
        resolve(loaded);
      };
      existing!.addEventListener("load", () => {
        existing!.dataset.lpdFontState = "loaded";
        finish(true);
      }, { once: true });
      existing!.addEventListener("error", () => {
        existing!.dataset.lpdFontState = "error";
        finish(false);
      }, { once: true });
      if (existing!.sheet || existing!.dataset.lpdFontState === "loaded") finish(true);
    });
  }

  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.href = googleFontsHref(family, previewText);
  link.dataset.lpdFont = family;
  link.dataset.lpdFontMode = mode;
  link.dataset.lpdFontState = "loading";
  const loaded = new Promise<boolean>((resolve) => {
    link.addEventListener("load", () => {
      link.dataset.lpdFontState = "loaded";
      resolve(true);
    }, { once: true });
    link.addEventListener("error", () => {
      link.dataset.lpdFontState = "error";
      resolve(false);
    }, { once: true });
  });
  document.head.appendChild(link);
  return loaded;
}

/** Load only the glyphs needed to display a font's own name in the picker. */
export function ensureFontPreviewAvailable(family: string, previewText = family): Promise<boolean> {
  const name = family.trim();
  if (!name) return Promise.resolve(false);
  if (previewFontsLoaded.has(name)) return Promise.resolve(true);

  const inFlight = previewFontLoads.get(name);
  if (inFlight) return inFlight;

  const attempt = (async () => {
    const loaded = await injectGoogleStylesheet(name, previewText);
    if (!loaded) return false;
    previewFontsLoaded.add(name);
    await document.fonts.load(`400 16px "${name}"`).catch(() => []);
    return true;
  })().finally(() => {
    previewFontLoads.delete(name);
  });

  previewFontLoads.set(name, attempt);
  return attempt;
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

  // A preview stylesheet contains only the glyphs in the font's display name.
  // Known Google families must therefore receive the full stylesheet even if
  // the subset preview already makes the family appear available to the probe.
  if (!WEB_HOSTED_FONTS.has(name)) {
    if (options.webHostedOnly) return false;
    if (isFontAvailable(name)) return true;
  }

  const inFlight = pendingLoads.get(name);
  if (inFlight) return inFlight;

  const attempt = (async () => {
    try {
      // Picker previews contain only the font-name glyphs. Request a separate
      // full-family stylesheet before applying the font to the document.
      const fullStylesheetLoaded = await injectGoogleStylesheet(name);
      if (!fullStylesheetLoaded) return false;
      await document.fonts.load(`400 72px "${name}"`).catch(() => []);

      // Large web fonts register after the load promise settles, so re-probe
      // for a short while before declaring the family missing.
      const deadline = Date.now() + 3000;
      let available = false;
      while (Date.now() < deadline) {
        await document.fonts.ready;
        // Drop the cached miss first, otherwise the re-probe returns the stale
        // false and reports failure for a font that has just arrived.
        invalidateFontAvailability(name);
        available = isFontAvailable(name);
        if (available) break;
        await new Promise((r) => setTimeout(r, 150));
      }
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
export const URDU_FONT_CATALOG: FontEntry[] = [
  { family: "Noto Nastaliq Urdu", category: "urdu", source: "bundled" },
];


/**
 * Curated Google Fonts catalog. Entries are metadata only: no font stylesheet
 * is requested until a row enters the visible preview area or the user selects
 * that family. This keeps the initial application payload and network requests
 * small while still offering a broad, searchable font library.
 */
function googleFontEntries(
  families: string[],
  category: FontEntry["category"]
): FontEntry[] {
  return families.map((family) => ({ family, category, source: "google" }));
}

export const GOOGLE_FONT_CATALOG: FontEntry[] = [
  ...googleFontEntries([
    "Inter", "Roboto", "Poppins", "Montserrat", "Open Sans", "Lato",
    "Plus Jakarta Sans", "DM Sans", "Nunito", "Work Sans", "Rubik",
    "Outfit", "Raleway", "Manrope", "Urbanist", "Quicksand", "Mulish",
    "Karla", "Barlow", "Jost", "Syne", "Space Grotesk", "Figtree", "Sora",
    "Noto Sans", "Source Sans 3", "Ubuntu", "Oswald", "Archivo",
    "Public Sans", "IBM Plex Sans", "Exo 2", "Lexend", "Cabin",
    "Assistant", "Heebo", "Onest",
  ], "sans-serif"),
  ...googleFontEntries([
    "Playfair Display", "Merriweather", "Lora", "PT Serif",
    "Libre Baskerville", "Cormorant Garamond", "EB Garamond",
    "Crimson Text", "Bitter", "Spectral", "Fraunces", "Source Serif 4",
    "Cinzel", "Domine", "DM Serif Display", "Bodoni Moda", "Alegreya",
    "Vollkorn", "Arvo", "Cardo", "Literata", "Newsreader",
  ], "serif"),
  ...googleFontEntries([
    "Gulzar", "Mirza", "Lateef", "Scheherazade New", "Amiri",
    "Aref Ruqaa", "Markazi Text",
  ], "urdu"),
  ...googleFontEntries([
    "Cairo", "Tajawal", "Almarai", "Readex Pro", "IBM Plex Sans Arabic",
    "Noto Kufi Arabic", "Noto Naskh Arabic", "Alexandria", "Changa",
    "El Messiri", "Reem Kufi", "Mada", "Harmattan",
  ], "arabic"),
  ...googleFontEntries([
    "Caveat", "Dancing Script", "Pacifico", "Great Vibes", "Satisfy",
    "Kalam", "Sacramento", "Shadows Into Light", "Indie Flower",
    "Patrick Hand", "Permanent Marker", "Kaushan Script", "Allura",
    "Courgette", "Lobster", "Marck Script", "Yellowtail", "Tangerine",
    "Cookie", "Caveat Brush", "Bad Script", "Handlee",
    "Architects Daughter",
  ], "handwriting"),
  ...googleFontEntries([
    "Fira Code", "JetBrains Mono", "Source Code Pro", "IBM Plex Mono",
    "Roboto Mono", "Space Mono", "Inconsolata", "Ubuntu Mono",
    "Courier Prime", "Anonymous Pro", "Azeret Mono", "DM Mono",
    "Share Tech Mono", "Geist Mono",
  ], "monospace"),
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
        // Google Fonts are loaded only when their picker row enters the
        // viewport, or when the user explicitly selects that family.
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
 * Curated families with a Google Fonts stylesheet. This set is used only to
 * authorize on-demand requests from the picker; it does not preload any font.
 * The bundled Noto Nastaliq Urdu face is handled by BUNDLED_FAMILY_SET above.
 */
const WEB_HOSTED_FONTS = new Set(
  GOOGLE_FONT_CATALOG.map((font) => font.family)
);
