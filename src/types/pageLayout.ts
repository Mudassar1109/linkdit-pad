/**
 * Persistable page configuration for professional rich-text documents.
 *
 * Values are expressed in millimetres so page geometry is independent of
 * display DPI. This model is intentionally separate from editor preferences:
 * page layout belongs to a document, not to the user's global settings.
 */
export type PaperPreset = "A4" | "Letter" | "Legal" | "Custom";
export type PageOrientation = "portrait" | "landscape";

export interface PageMargins {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface PageLayout {
  paper: PaperPreset;
  orientation: PageOrientation;
  width: number;
  height: number;
  margins: PageMargins;
}

export const PAPER_DIMENSIONS_MM: Record<Exclude<PaperPreset, "Custom">, { width: number; height: number }> = {
  A4: { width: 210, height: 297 },
  Letter: { width: 215.9, height: 279.4 },
  Legal: { width: 215.9, height: 355.6 },
};

export const DEFAULT_PAGE_LAYOUT: PageLayout = {
  paper: "A4",
  orientation: "portrait",
  width: PAPER_DIMENSIONS_MM.A4.width,
  height: PAPER_DIMENSIONS_MM.A4.height,
  margins: { top: 25.4, right: 25.4, bottom: 25.4, left: 25.4 },
};
