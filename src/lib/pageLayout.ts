import {
  DEFAULT_PAGE_LAYOUT,
  PAPER_DIMENSIONS_MM,
  type PageLayout,
  type PageMargins,
  type PageOrientation,
  type PaperPreset,
} from "@/types/pageLayout";

const MIN_PAGE_MM = 50;
const MAX_PAGE_MM = 2000;
const MIN_MARGIN_MM = 0;
const MAX_MARGIN_MM = 500;

function finiteNumber(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function normalizeMargins(value: unknown): PageMargins {
  const source = value && typeof value === "object" ? value as Partial<PageMargins> : {};
  const clamp = (candidate: unknown, fallback: number) =>
    Math.min(MAX_MARGIN_MM, Math.max(MIN_MARGIN_MM, finiteNumber(candidate, fallback)));
  return {
    top: clamp(source.top, DEFAULT_PAGE_LAYOUT.margins.top),
    right: clamp(source.right, DEFAULT_PAGE_LAYOUT.margins.right),
    bottom: clamp(source.bottom, DEFAULT_PAGE_LAYOUT.margins.bottom),
    left: clamp(source.left, DEFAULT_PAGE_LAYOUT.margins.left),
  };
}

/**
 * Normalize untrusted or older persisted page settings without mutating input.
 * Invalid values fall back to the safe A4 defaults.
 */
export function normalizePageLayout(value: unknown): PageLayout {
  if (!value || typeof value !== "object") return { ...DEFAULT_PAGE_LAYOUT, margins: { ...DEFAULT_PAGE_LAYOUT.margins } };

  const source = value as Partial<PageLayout>;
  const paper: PaperPreset =
    source.paper === "A4" || source.paper === "Letter" || source.paper === "Legal" || source.paper === "Custom"
      ? source.paper
      : DEFAULT_PAGE_LAYOUT.paper;
  const orientation: PageOrientation = source.orientation === "landscape" ? "landscape" : "portrait";
  const preset = paper === "Custom" ? null : PAPER_DIMENSIONS_MM[paper];
  let width = finiteNumber(source.width, preset?.width ?? DEFAULT_PAGE_LAYOUT.width);
  let height = finiteNumber(source.height, preset?.height ?? DEFAULT_PAGE_LAYOUT.height);

  if (preset) {
    width = preset.width;
    height = preset.height;
  } else {
    width = Math.min(MAX_PAGE_MM, Math.max(MIN_PAGE_MM, width));
    height = Math.min(MAX_PAGE_MM, Math.max(MIN_PAGE_MM, height));
  }

  if (orientation === "landscape") [width, height] = [Math.max(width, height), Math.min(width, height)];
  else [width, height] = [Math.min(width, height), Math.max(width, height)];

  return { paper, orientation, width, height, margins: normalizeMargins(source.margins) };
}
