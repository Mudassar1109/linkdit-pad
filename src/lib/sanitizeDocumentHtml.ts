import DOMPurify from "dompurify";

/**
 * Imported and restored document HTML is untrusted. Keep normal rich editor
 * formatting (including inline styles, tables and images), but remove active
 * content and document-level elements before inserting it into the WebView.
 */
export function sanitizeDocumentHtml(html: string): string {
  return DOMPurify.sanitize(html, {
    USE_PROFILES: { html: true },
    FORBID_TAGS: ["iframe", "object", "embed", "form", "style", "link", "meta", "base"],
    RETURN_TRUSTED_TYPE: false,
  });
}
